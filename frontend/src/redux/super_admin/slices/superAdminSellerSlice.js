"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN — SELLER SLICE

   FILE: src/redux/slices/superAdminSellerSlice.js

   FIXES IN THIS REVISION (round 5)
   ---------------------------------------------------------
   • 🔴 CRITICAL FIX: `seedSeller` now forwards `password`.
     The controller (round 4) requires `name`, `email`,
     `phone`, AND `password` on `_seed`, and the API client
     (round 6) validates `password` client-side. Prior
     revisions dropped it, so every submit from the New
     Seller page failed with `400 SELLER_INVALID_INPUT`
     and `field: "password"` (or failed locally in the API
     client) regardless of what the user typed.

   • ✅ KEPT: round-4 fixes — `seedSeller` forwards
     `phone`; `extractSingleSeller` handles deep envelopes;
     `seedSeller.fulfilled` sets `lastSeededSeller` from
     whichever depth contains the row; auth-reset listeners
     cover both plain actions and thunk actions;
     `fetchSellers.pending` matches `fulfilled` dedup keys;
     abort doesn't set `listLoaded`; optimistic status maps
     use `"rejected"`; deep-cloned resets.
========================================================= */

import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import superAdminSellerApi from "../../../api/super_admin/superAdminSellerApi";
import { isUsableToken } from "../../../api/super_admin/sharedStorage";

/* =========================================================
   CONSTANTS
========================================================= */

const ACTIONS = Object.freeze({
  APPROVE: "approve",
  REJECT: "reject",
  SUSPEND: "suspend",
  REINSTATE: "reinstate",
  REACTIVATE: "reactivate",
  ACTIVATE: "activate",
  DEACTIVATE: "deactivate",
});

const BULK_ACTIONS = Object.freeze([
  "approve",
  "reject",
  "suspend",
  "reinstate",
  "activate",
  "deactivate",
]);

const ALLOWED_STATUSES = Object.freeze([
  "pending",
  "approved",
  "rejected",
  "suspended",
  "active",
  "inactive",
  "blocked",
]);

const ALLOWED_SORTS = Object.freeze([
  "newest",
  "oldest",
  "name_asc",
  "name_desc",
  "store_asc",
  "store_desc",
  "status_asc",
]);

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

/* Auth-reset action types. The seller slice listens to these
   plain-string action types so it does not need to import the
   auth slice (which would create a circular dependency).

   NOTE: BOTH the reducer action AND the thunk action types
   must be watched. A normal user-initiated logout goes
   through the `logoutSuperAdmin` thunk, whose reducers clear
   auth state inline — it does NOT dispatch a plain `logout`
   action. The bridge-driven 401 path DOES dispatch the plain
   `logout` action. Both must reset the seller cache. */
const AUTH_LOGOUT_TYPE = "superAdminAuth/logout";
const AUTH_CLEAR_TYPE = "superAdminAuth/clearAuth";
const AUTH_RESET_TYPE = "superAdminAuth/resetAuth";
const AUTH_LOGOUT_THUNK_FULFILLED = "superAdminAuth/logoutSuperAdmin/fulfilled";
const AUTH_LOGOUT_THUNK_REJECTED = "superAdminAuth/logoutSuperAdmin/rejected";

/* =========================================================
   INITIAL STATE
========================================================= */

const initialListQuery = Object.freeze({
  page: 1,
  limit: DEFAULT_PAGE_SIZE,
  status: null,
  q: null,
  sort: "newest",
});

const makeInitialListMeta = () => ({
  page: 1,
  limit: DEFAULT_PAGE_SIZE,
  total: 0,
  totalPages: 1,
});

const makeInitialFilters = () => ({
  status: null,
  q: "",
  sort: "newest",
});

const initialState = {
  /* ---- List view ---- */
  sellers: [],
  listQuery: { ...initialListQuery },
  listMeta: makeInitialListMeta(),

  /* ---- Single-seller view ---- */
  currentSellerId: null,
  currentSeller: null,

  /* ---- Filters ---- */
  filters: makeInitialFilters(),

  /* ---- Per-operation loading flags ---- */
  listLoading: false,
  listRefreshing: false,
  detailLoading: false,
  mutationLoading: false,
  bulkLoading: false,
  seedLoading: false,

  /* ---- Track the single-seller action currently in flight ---- */
  inFlightAction: null, // { action, sellerId } | null

  /* ---- Track bulk action progress ---- */
  bulkInFlightAction: null,

  /* ---- Last operation metadata ---- */
  lastOperation: null,
  lastAction: null,

  /* ---- Errors ---- */
  error: null,
  lastError: null,
  lastErrorCode: null,
  lastErrorStatus: null,
  lastErrorField: null,

  /* ---- Success messages ---- */
  message: null,

  /* ---- Bulk result panel ---- */
  lastBulkResult: null,
  lastBulkAction: null,
  lastBulkRequestedIds: null,
  lastBulkReason: null,

  /* ---- Last updated seller (for optimistic UI / toast) ---- */
  lastUpdatedSeller: null,
  lastUpdatedAt: null,

  /* ---- Last seeded seller (dev-only) ---- */
  lastSeededSeller: null,

  /* ---- List request dedup key ---- */
  listRequestKey: null,

  /* ---- Has the list been loaded at least once? ---- */
  listLoaded: false,

  /* ---- Meta ---- */
  loadedAt: null,
  hydrated: false,
};

/**
 * Build a fresh post-reset state object. Deep-clones the
 * nested objects so the new state does NOT share references
 * with `initialState` — sharing refs lets a later mutation
 * (e.g. `state.listMeta.total += 1`) corrupt
 * `initialState` for every future slice instance.
 */
const makeResetState = (preserveHydrated) => ({
  ...initialState,
  listQuery: { ...initialListQuery },
  listMeta: makeInitialListMeta(),
  filters: makeInitialFilters(),
  hydrated: Boolean(preserveHydrated),
});

/* =========================================================
   HELPERS
========================================================= */

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

const toId = (v) => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s || null;
};

const encodeKeyPart = (v) => {
  if (v === null || v === undefined) return "";
  try {
    return encodeURIComponent(String(v));
  } catch {
    return String(v);
  }
};

const buildListRequestKey = (query) => {
  if (!isPlainObject(query)) return "";
  return [
    `p=${encodeKeyPart(query.page ?? "")}`,
    `l=${encodeKeyPart(query.limit ?? "")}`,
    `s=${encodeKeyPart(query.status ?? "")}`,
    `q=${encodeKeyPart(query.q ?? "")}`,
    `o=${encodeKeyPart(query.sort ?? "")}`,
  ].join("|");
};

const unwrapResponse = (response) => {
  if (!response || typeof response !== "object") return null;
  if (Object.prototype.hasOwnProperty.call(response, "requestId")) {
    return response.data ?? null;
  }
  return response;
};

const extractSellerList = (response) => {
  const envelope = unwrapResponse(response);
  if (!envelope || typeof envelope !== "object") return [];
  if (Array.isArray(envelope)) return envelope;
  if (Array.isArray(envelope.data)) return envelope.data;
  if (Array.isArray(envelope.sellers)) return envelope.sellers;
  return [];
};

const extractListMeta = (response, fallbackQuery) => {
  const headerMeta =
    response && typeof response === "object" ? response.meta : null;

  const envelope = unwrapResponse(response);
  const bodyMeta =
    envelope && isPlainObject(envelope.meta) ? envelope.meta : null;

  const pickNum = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };

  const page = pickNum(
    headerMeta?.page ?? bodyMeta?.page,
    fallbackQuery?.page || 1
  );
  const limit = pickNum(
    headerMeta?.pageSize ??
      headerMeta?.limit ??
      bodyMeta?.pageSize ??
      bodyMeta?.page_size ??
      bodyMeta?.limit,
    fallbackQuery?.limit || DEFAULT_PAGE_SIZE
  );
  const total = pickNum(headerMeta?.total ?? bodyMeta?.total, 0);
  const totalPages =
    pickNum(bodyMeta?.totalPages ?? bodyMeta?.total_pages, 0) ||
    Math.max(1, Math.ceil(total / Math.max(1, limit)));

  return { page, limit, total, totalPages };
};

/**
 * Extract a single seller from any of the shapes the API
 * client + server can produce:
 *
 *   { requestId, data: { success, data: <seller> } }   (jsonRequest wrapper)
 *   { requestId, data: <seller> }                       (client-side shortcut)
 *   { success, data: <seller> }                         (raw server body)
 *   <seller>                                             (bare object)
 *
 * Also handles `{ seller: <seller> }` from older revisions.
 */
const extractSingleSeller = (response) => {
  const envelope = unwrapResponse(response);
  if (!envelope || typeof envelope !== "object") return null;

  /* Direct `{ seller: {...} }` wrapper. */
  if (isPlainObject(envelope.seller)) return envelope.seller;

  /* `{ data: { id, ... } }` — the seller is the data. */
  if (isPlainObject(envelope.data)) {
    if (envelope.data.id !== undefined) return envelope.data;
    /* `{ data: { data: <seller> } }` — double-wrapped. */
    if (isPlainObject(envelope.data.data) && envelope.data.data.id !== undefined) {
      return envelope.data.data;
    }
  }

  /* Bare seller. */
  if (envelope.id !== undefined) return envelope;

  return null;
};

const extractBulkResult = (response) => {
  const envelope = unwrapResponse(response);
  if (!envelope || typeof envelope !== "object") return null;
  if (isPlainObject(envelope.data)) return envelope.data;
  return envelope;
};

const toRejectedPayload = (error, fallback = "Something went wrong.") => {
  if (error?.name === "AbortError" || error?.code === "REQUEST_ABORTED") {
    return { message: "REQUEST_ABORTED", code: "REQUEST_ABORTED" };
  }

  if (error?.name === "SuperAdminSellerApiError" || error?.status) {
    return {
      message:
        error.response?.message ||
        error.response?.error ||
        error.response?.errors?.[0]?.message ||
        error.message ||
        fallback,
      code: error.code || error.response?.code || null,
      status: error.status || null,
      field: error.field || null,
      details: error.details || null,
      errors: error.errors || error.response?.errors || null,
      response: error.response || null,
    };
  }

  if (isPlainObject(error)) {
    return {
      message:
        error.message || error.error || error.response?.message || fallback,
      code: error.code || error.response?.code || null,
      status: error.status || null,
      field: error.field || null,
      details: error.details || null,
      errors: error.errors || error.response?.errors || null,
      response: error.response || null,
    };
  }

  return {
    message: String(error || fallback),
    code: null,
    status: null,
    field: null,
    details: null,
    errors: null,
    response: null,
  };
};

const applyRejectedError = (state, payload, fallback) => {
  if (isPlainObject(payload)) {
    state.lastError = payload;
    state.error = payload.message || fallback;
    state.lastErrorCode = payload.code || null;
    state.lastErrorStatus = payload.status || null;
    state.lastErrorField = payload.field || null;
  } else {
    state.lastError = null;
    state.error = String(payload || fallback);
    state.lastErrorCode = null;
    state.lastErrorStatus = null;
    state.lastErrorField = null;
  }
};

/**
 * Merge an updated seller into the current list and (if
 * applicable) the current-seller selection. Also sets
 * `lastUpdatedSeller` so a toast effect can fire.
 *
 * NOTE: `lastUpdatedSeller` fires even when the seller is
 * NOT in the current list. This is intentional — the
 * "action happened" signal is useful independent of
 * whether the row is visible.
 */
const applySellerToState = (state, updatedSeller) => {
  if (!isPlainObject(updatedSeller)) return;
  const id = toId(updatedSeller.id);
  if (!id) return;

  const idx = state.sellers.findIndex((s) => toId(s?.id) === id);
  if (idx !== -1) {
    state.sellers[idx] = { ...state.sellers[idx], ...updatedSeller };
  }

  if (toId(state.currentSellerId) === id && state.currentSeller) {
    state.currentSeller = { ...state.currentSeller, ...updatedSeller };
  }

  state.lastUpdatedSeller = updatedSeller;
  state.lastUpdatedAt = Date.now();
};

const clearErrors = (state) => {
  state.error = null;
  state.lastError = null;
  state.lastErrorCode = null;
  state.lastErrorStatus = null;
  state.lastErrorField = null;
};

/**
 * Canonical optimistic status for each action. Matches the
 * server's enum: rejection yields `"rejected"` (NOT
 * `"inactive"`), deactivation yields `"inactive"`.
 */
const OPTIMISTIC_STATUS_BY_ACTION = Object.freeze({
  approve: "active",
  reinstate: "active",
  reactivate: "active",
  activate: "active",
  reject: "rejected",
  suspend: "suspended",
  deactivate: "inactive",
});

/* =========================================================
   THUNKS — LIST / DETAIL
========================================================= */

export const fetchSellers = createAsyncThunk(
  "superAdminSeller/fetchSellers",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const query = isPlainObject(arg) ? arg : {};
      const response = await superAdminSellerApi.listSellers(
        {
          page: query.page,
          limit: query.limit,
          status: query.status,
          q: query.q,
          sort: query.sort,
        },
        { signal: query.signal }
      );
      /* Same normalization as `pending` uses for the dedup
         key — do NOT change one without the other. */
      return {
        response,
        query: {
          page: query.page ?? 1,
          limit: query.limit ?? DEFAULT_PAGE_SIZE,
          status: query.status ?? null,
          q: query.q ?? null,
          sort: query.sort ?? "newest",
        },
      };
    } catch (error) {
      return rejectWithValue(
        toRejectedPayload(error, "Failed to load sellers.")
      );
    }
  }
);

export const fetchSellerById = createAsyncThunk(
  "superAdminSeller/fetchSellerById",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const id = toId(arg?.id);
      if (!id) {
        return rejectWithValue(
          toRejectedPayload(
            { message: "seller id is required.", field: "id" },
            "Failed to load seller."
          )
        );
      }
      const response = await superAdminSellerApi.getSeller(id, {
        signal: arg?.signal,
      });
      return { response, sellerId: id };
    } catch (error) {
      return rejectWithValue(
        toRejectedPayload(error, "Failed to load seller.")
      );
    }
  }
);

/* =========================================================
   THUNKS — SINGLE-SELLER MUTATIONS
========================================================= */

const makeSellerMutationThunk = (name, apiFn, defaultMsg) =>
  createAsyncThunk(
    `superAdminSeller/${name}`,
    async (arg = {}, { rejectWithValue }) => {
      try {
        const sellerId = toId(arg?.sellerId ?? arg?.id);
        if (!sellerId) {
          return rejectWithValue(
            toRejectedPayload(
              { message: "sellerId is required.", field: "sellerId" },
              defaultMsg
            )
          );
        }

        const body = {};
        if (typeof arg?.reason === "string") body.reason = arg.reason;
        if (typeof arg?.note === "string") body.note = arg.note;

        const response = await apiFn(sellerId, body, {
          signal: arg?.signal,
        });

        return {
          response,
          sellerId,
          action: name,
          requestedReason: body.reason ?? null,
          requestedNote: body.note ?? null,
        };
      } catch (error) {
        return rejectWithValue(toRejectedPayload(error, defaultMsg));
      }
    }
  );

export const approveSeller = makeSellerMutationThunk(
  "approveSeller",
  superAdminSellerApi.approveSeller,
  "Failed to approve seller."
);

export const rejectSeller = makeSellerMutationThunk(
  "rejectSeller",
  superAdminSellerApi.rejectSeller,
  "Failed to reject seller."
);

export const suspendSeller = makeSellerMutationThunk(
  "suspendSeller",
  superAdminSellerApi.suspendSeller,
  "Failed to suspend seller."
);

export const reinstateSeller = makeSellerMutationThunk(
  "reinstateSeller",
  superAdminSellerApi.reinstateSeller,
  "Failed to reinstate seller."
);

export const reactivateSeller = createAsyncThunk(
  "superAdminSeller/reactivateSeller",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const sellerId = toId(arg?.sellerId ?? arg?.id);
      if (!sellerId) {
        return rejectWithValue(
          toRejectedPayload(
            { message: "sellerId is required.", field: "sellerId" },
            "Failed to reactivate seller."
          )
        );
      }
      const response = await superAdminSellerApi.reactivateSeller(sellerId, {
        signal: arg?.signal,
      });
      return { response, sellerId, action: "reactivateSeller" };
    } catch (error) {
      return rejectWithValue(
        toRejectedPayload(error, "Failed to reactivate seller.")
      );
    }
  }
);

export const activateSeller = createAsyncThunk(
  "superAdminSeller/activateSeller",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const sellerId = toId(arg?.sellerId ?? arg?.id);
      if (!sellerId) {
        return rejectWithValue(
          toRejectedPayload(
            { message: "sellerId is required.", field: "sellerId" },
            "Failed to activate seller."
          )
        );
      }
      const response = await superAdminSellerApi.activateSeller(sellerId, {
        signal: arg?.signal,
      });
      return { response, sellerId, action: "activateSeller" };
    } catch (error) {
      return rejectWithValue(
        toRejectedPayload(error, "Failed to activate seller.")
      );
    }
  }
);

export const deactivateSeller = createAsyncThunk(
  "superAdminSeller/deactivateSeller",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const sellerId = toId(arg?.sellerId ?? arg?.id);
      if (!sellerId) {
        return rejectWithValue(
          toRejectedPayload(
            { message: "sellerId is required.", field: "sellerId" },
            "Failed to deactivate seller."
          )
        );
      }
      const response = await superAdminSellerApi.deactivateSeller(sellerId, {
        signal: arg?.signal,
      });
      return { response, sellerId, action: "deactivateSeller" };
    } catch (error) {
      return rejectWithValue(
        toRejectedPayload(error, "Failed to deactivate seller.")
      );
    }
  }
);

/* =========================================================
   THUNK — BULK ACTION
========================================================= */

export const bulkSellerAction = createAsyncThunk(
  "superAdminSeller/bulkSellerAction",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const action = String(arg?.action || "").trim().toLowerCase();
      if (!BULK_ACTIONS.includes(action)) {
        return rejectWithValue(
          toRejectedPayload(
            {
              message: `action must be one of: ${BULK_ACTIONS.join(", ")}.`,
              field: "action",
            },
            "Failed to run bulk action."
          )
        );
      }

      const ids = Array.isArray(arg?.ids) ? arg.ids : [];
      if (ids.length === 0) {
        return rejectWithValue(
          toRejectedPayload(
            { message: "ids must be a non-empty array.", field: "ids" },
            "Failed to run bulk action."
          )
        );
      }

      const requiresReason = action === "reject" || action === "suspend";
      const reason =
        typeof arg?.reason === "string" ? arg.reason.trim() : null;
      if (requiresReason && !reason) {
        return rejectWithValue(
          toRejectedPayload(
            {
              message: `reason is required for bulk "${action}".`,
              field: "reason",
            },
            "Failed to run bulk action."
          )
        );
      }

      const payload = { action, ids };
      if (reason) payload.reason = reason;

      const response = await superAdminSellerApi.bulkSellerAction(payload, {
        signal: arg?.signal,
      });

      return {
        response,
        action,
        ids,
        reason,
      };
    } catch (error) {
      return rejectWithValue(
        toRejectedPayload(error, "Failed to run bulk action.")
      );
    }
  }
);

/* =========================================================
   THUNK — DEV-ONLY SEED
   ---------------------------------------------------------
   🔴 `password` is now forwarded. The controller (round 4)
   requires `name`, `email`, `phone`, AND `password`. The
   API client (round 6) validates all four and formats the
   phone before sending. This thunk passes them through.
========================================================= */

export const seedSeller = createAsyncThunk(
  "superAdminSeller/seedSeller",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const payload = {};
      if (typeof arg?.name === "string") payload.name = arg.name;
      if (typeof arg?.email === "string") payload.email = arg.email;
      if (typeof arg?.phone === "string") payload.phone = arg.phone;
      /* 🔴 FIX: forward password — the seed endpoint requires it. */
      if (typeof arg?.password === "string") payload.password = arg.password;

      const response = await superAdminSellerApi.seedSeller(payload, {
        signal: arg?.signal,
      });
      return { response };
    } catch (error) {
      return rejectWithValue(
        toRejectedPayload(error, "Failed to seed seller.")
      );
    }
  }
);

/* =========================================================
   SLICE
========================================================= */

const superAdminSellerSlice = createSlice({
  name: "superAdminSeller",
  initialState,

  reducers: {
    /* ---- Filters ---- */

    setFilters: (state, action) => {
      if (!isPlainObject(action.payload)) return;

      const next = { ...state.filters };
      if (Object.prototype.hasOwnProperty.call(action.payload, "status")) {
        const raw = action.payload.status;
        const s =
          typeof raw === "string" ? raw.trim().toLowerCase() : null;
        next.status = s && ALLOWED_STATUSES.includes(s) ? s : null;
      }
      if (Object.prototype.hasOwnProperty.call(action.payload, "q")) {
        const raw = action.payload.q;
        next.q = typeof raw === "string" ? raw : "";
      }
      if (Object.prototype.hasOwnProperty.call(action.payload, "sort")) {
        const raw = action.payload.sort;
        const s =
          typeof raw === "string" ? raw.trim().toLowerCase() : null;
        next.sort = s && ALLOWED_SORTS.includes(s) ? s : "newest";
      }

      state.filters = next;
    },

    resetFilters: (state) => {
      state.filters = makeInitialFilters();
      state.listQuery = { ...initialListQuery };
    },

    setListQuery: (state, action) => {
      if (!isPlainObject(action.payload)) return;
      const q = action.payload;

      if (q.page !== undefined) {
        const n = Number(q.page);
        if (Number.isInteger(n) && n >= 1) state.listQuery.page = n;
      }
      if (q.limit !== undefined) {
        const n = Number(q.limit);
        if (Number.isInteger(n) && n >= 1 && n <= MAX_PAGE_SIZE) {
          state.listQuery.limit = n;
        }
      }
      if (q.status !== undefined) {
        const s =
          typeof q.status === "string"
            ? q.status.trim().toLowerCase()
            : null;
        state.listQuery.status =
          s && ALLOWED_STATUSES.includes(s) ? s : null;
      }
      if (q.q !== undefined) {
        state.listQuery.q = typeof q.q === "string" ? q.q : null;
      }
      if (q.sort !== undefined) {
        const s =
          typeof q.sort === "string"
            ? q.sort.trim().toLowerCase()
            : null;
        state.listQuery.sort =
          s && ALLOWED_SORTS.includes(s) ? s : "newest";
      }
    },

    /* ---- Single-seller selection ---- */

    setCurrentSeller: (state, action) => {
      if (!isPlainObject(action.payload)) {
        state.currentSeller = null;
        state.currentSellerId = null;
        return;
      }
      state.currentSeller = action.payload;
      state.currentSellerId = toId(action.payload.id);
    },

    clearCurrentSeller: (state) => {
      state.currentSeller = null;
      state.currentSellerId = null;
    },

    /* ---- Clear flags / messages ---- */

    clearError: (state) => {
      clearErrors(state);
    },

    clearMessage: (state) => {
      state.message = null;
      state.lastOperation = null;
      state.lastAction = null;
    },

    clearBulkResult: (state) => {
      state.lastBulkResult = null;
      state.lastBulkAction = null;
      state.lastBulkRequestedIds = null;
      state.lastBulkReason = null;
    },

    clearLastUpdatedSeller: (state) => {
      state.lastUpdatedSeller = null;
      state.lastUpdatedAt = null;
    },

    clearLastSeededSeller: (state) => {
      state.lastSeededSeller = null;
    },

    /* ---- List / detail resets ---- */

    resetList: (state) => {
      state.sellers = [];
      state.listMeta = makeInitialListMeta();
      state.listLoaded = false;
      state.listRequestKey = null;
      state.loadedAt = null;
    },

    resetSellerSlice: () => makeResetState(false),

    resetOnAuthLoss: (state) => {
      Object.assign(state, makeResetState(state.hydrated));
    },

    /* ---- Manual state hydration (bootstrapping) ---- */

    hydrateSellerSlice: (state, action) => {
      if (!isPlainObject(action.payload)) return;
      const p = action.payload;
      if (Array.isArray(p.sellers)) state.sellers = p.sellers.slice();
      if (isPlainObject(p.listMeta)) {
        state.listMeta = { ...state.listMeta, ...p.listMeta };
      }
      state.listLoaded = Boolean(p.listLoaded ?? state.listLoaded);
      state.hydrated = true;
    },
  },

  extraReducers: (builder) => {
    /* ────────────────────────────────────────────────
       AUTH RESET LISTENERS
       ──────────────────────────────────────────────── */
    const resetFromAuth = (state) => {
      Object.assign(state, makeResetState(state.hydrated));
    };

    builder
      .addCase(AUTH_LOGOUT_TYPE, resetFromAuth)
      .addCase(AUTH_CLEAR_TYPE, resetFromAuth)
      .addCase(AUTH_RESET_TYPE, resetFromAuth)
      .addCase(AUTH_LOGOUT_THUNK_FULFILLED, resetFromAuth)
      .addCase(AUTH_LOGOUT_THUNK_REJECTED, resetFromAuth);

    /* ────────────────────────────────────────────────
       LIST
       ──────────────────────────────────────────────── */
    builder
      .addCase(fetchSellers.pending, (state, action) => {
        const q = isPlainObject(action.meta?.arg) ? action.meta.arg : {};
        const nextKey = buildListRequestKey({
          page: q.page ?? 1,
          limit: q.limit ?? DEFAULT_PAGE_SIZE,
          status: q.status ?? null,
          q: q.q ?? null,
          sort: q.sort ?? "newest",
        });

        state.listRequestKey = nextKey;
        clearErrors(state);

        if (state.listLoaded) {
          state.listRefreshing = true;
        } else {
          state.listLoading = true;
        }
      })
      .addCase(fetchSellers.fulfilled, (state, action) => {
        state.listLoading = false;
        state.listRefreshing = false;

        clearErrors(state);

        // Dedup: if a newer request superseded this one, discard.
        const q = action.payload?.query || {};
        const fulfilledKey = buildListRequestKey(q);
        if (state.listRequestKey && fulfilledKey !== state.listRequestKey) {
          return;
        }

        const sellers = extractSellerList(action.payload?.response);
        const meta = extractListMeta(action.payload?.response, q);

        state.sellers = sellers;
        state.listMeta = meta;
        state.listQuery = {
          page: meta.page,
          limit: meta.limit,
          status: q.status ?? null,
          q: q.q ?? null,
          sort: q.sort ?? "newest",
        };
        state.filters = {
          status: q.status ?? null,
          q: q.q ?? "",
          sort: q.sort ?? "newest",
        };
        state.listLoaded = true;
        state.loadedAt = Date.now();
        state.message = null;
        state.lastOperation = "LIST";
        state.lastAction = null;
      })
      .addCase(fetchSellers.rejected, (state, action) => {
        state.listLoading = false;
        state.listRefreshing = false;

        const p = action.payload;
        const isAborted =
          isPlainObject(p) &&
          (p.code === "REQUEST_ABORTED" || p.message === "REQUEST_ABORTED");

        if (!isAborted) {
          state.listLoaded = true;
        }

        applyRejectedError(state, p, "Failed to load sellers.");
        state.lastOperation = "LIST_ERROR";
      });

    /* ────────────────────────────────────────────────
       DETAIL
       ──────────────────────────────────────────────── */
    builder
      .addCase(fetchSellerById.pending, (state) => {
        state.detailLoading = true;
        clearErrors(state);
      })
      .addCase(fetchSellerById.fulfilled, (state, action) => {
        state.detailLoading = false;
        clearErrors(state);
        const sellerId = toId(action.payload?.sellerId);
        const seller = extractSingleSeller(action.payload?.response);

        if (seller) {
          state.currentSeller = seller;
          state.currentSellerId = toId(seller.id) || sellerId;
          applySellerToState(state, seller);
        } else if (sellerId) {
          state.currentSellerId = sellerId;
        }
        state.lastOperation = "DETAIL";
      })
      .addCase(fetchSellerById.rejected, (state, action) => {
        state.detailLoading = false;
        applyRejectedError(state, action.payload, "Failed to load seller.");
        state.lastOperation = "DETAIL_ERROR";
      });

    /* ────────────────────────────────────────────────
       SINGLE-SELLER MUTATIONS
       ──────────────────────────────────────────────── */

    const singleMutationThunks = [
      { thunk: approveSeller, action: ACTIONS.APPROVE, message: "Seller approved." },
      { thunk: rejectSeller, action: ACTIONS.REJECT, message: "Seller rejected." },
      { thunk: suspendSeller, action: ACTIONS.SUSPEND, message: "Seller suspended." },
      { thunk: reinstateSeller, action: ACTIONS.REINSTATE, message: "Seller reinstated." },
      { thunk: reactivateSeller, action: ACTIONS.REACTIVATE, message: "Seller reactivated." },
      { thunk: activateSeller, action: ACTIONS.ACTIVATE, message: "Seller activated." },
      { thunk: deactivateSeller, action: ACTIONS.DEACTIVATE, message: "Seller deactivated." },
    ];

    for (const { thunk, action: actionName, message } of singleMutationThunks) {
      builder
        .addCase(thunk.pending, (state, action) => {
          state.mutationLoading = true;
          const sellerId = toId(
            action.meta?.arg?.sellerId ?? action.meta?.arg?.id
          );
          state.inFlightAction = { action: actionName, sellerId };
          clearErrors(state);
          state.message = null;
        })
        .addCase(thunk.fulfilled, (state, action) => {
          state.mutationLoading = false;
          state.inFlightAction = null;
          clearErrors(state);

          const sellerId = toId(action.payload?.sellerId);
          const seller = extractSingleSeller(action.payload?.response);

          if (seller) {
            applySellerToState(state, seller);
          } else if (sellerId) {
            const idx = state.sellers.findIndex(
              (s) => toId(s?.id) === sellerId
            );
            if (idx !== -1) {
              const optimisticStatus =
                OPTIMISTIC_STATUS_BY_ACTION[actionName] ||
                state.sellers[idx].status;

              state.sellers[idx] = {
                ...state.sellers[idx],
                status: optimisticStatus,
              };
              state.lastUpdatedSeller = state.sellers[idx];
              state.lastUpdatedAt = Date.now();
            }
          }

          state.message = message;
          state.lastOperation = "MUTATION";
          state.lastAction = actionName;
        })
        .addCase(thunk.rejected, (state, action) => {
          state.mutationLoading = false;
          state.inFlightAction = null;
          applyRejectedError(
            state,
            action.payload,
            `Failed to ${actionName} seller.`
          );
          state.lastOperation = "MUTATION_ERROR";
          state.lastAction = actionName;
        });
    }

    /* ────────────────────────────────────────────────
       BULK
       ──────────────────────────────────────────────── */
    builder
      .addCase(bulkSellerAction.pending, (state, action) => {
        state.bulkLoading = true;
        state.bulkInFlightAction = String(
          action.meta?.arg?.action || ""
        ).toLowerCase();
        clearErrors(state);
        state.message = null;
      })
      .addCase(bulkSellerAction.fulfilled, (state, action) => {
        state.bulkLoading = false;
        state.bulkInFlightAction = null;
        clearErrors(state);

        const actionName = action.payload?.action;
        const ids = Array.isArray(action.payload?.ids)
          ? action.payload.ids.slice()
          : [];
        const reason = action.payload?.reason ?? null;
        const result = extractBulkResult(action.payload?.response);

        state.lastBulkResult = result;
        state.lastBulkAction = actionName;
        state.lastBulkRequestedIds = ids;
        state.lastBulkReason = reason;

        if (result && Array.isArray(result.applied)) {
          const nextStatus = OPTIMISTIC_STATUS_BY_ACTION[actionName];
          if (nextStatus) {
            for (const entry of result.applied) {
              const id = toId(entry?.id ?? entry);
              if (!id) continue;
              const idx = state.sellers.findIndex(
                (s) => toId(s?.id) === id
              );
              if (idx !== -1) {
                state.sellers[idx] = {
                  ...state.sellers[idx],
                  status: nextStatus,
                };
              }
              if (toId(state.currentSellerId) === id && state.currentSeller) {
                state.currentSeller = {
                  ...state.currentSeller,
                  status: nextStatus,
                };
              }
            }
          }
        }

        const appliedCount = Array.isArray(result?.applied)
          ? result.applied.length
          : 0;
        const notFoundCount = Array.isArray(result?.not_found)
          ? result.not_found.length
          : 0;
        const invalidStateCount = Array.isArray(result?.invalid_state)
          ? result.invalid_state.length
          : 0;
        const errorsCount = Array.isArray(result?.errors)
          ? result.errors.length
          : 0;

        state.message = `Bulk ${actionName}: ${appliedCount} applied, ${invalidStateCount} skipped, ${notFoundCount} not found, ${errorsCount} errors.`;
        state.lastOperation = "BULK";
        state.lastAction = actionName;
      })
      .addCase(bulkSellerAction.rejected, (state, action) => {
        state.bulkLoading = false;
        state.bulkInFlightAction = null;
        applyRejectedError(
          state,
          action.payload,
          "Failed to run bulk action."
        );
        state.lastOperation = "BULK_ERROR";
      });

    /* ────────────────────────────────────────────────
       SEED
       ──────────────────────────────────────────────── */
    builder
      .addCase(seedSeller.pending, (state) => {
        state.seedLoading = true;
        clearErrors(state);
        state.message = null;
      })
      .addCase(seedSeller.fulfilled, (state, action) => {
        state.seedLoading = false;
        clearErrors(state);
        const seller = extractSingleSeller(action.payload?.response);
        if (seller) {
          state.lastSeededSeller = seller;
          state.sellers = [seller, ...state.sellers];
          const nextTotal = state.listMeta.total + 1;
          const limit = Math.max(1, state.listMeta.limit || DEFAULT_PAGE_SIZE);
          state.listMeta = {
            ...state.listMeta,
            total: nextTotal,
            totalPages: Math.max(1, Math.ceil(nextTotal / limit)),
          };
        }
        state.message = "Seed seller created.";
        state.lastOperation = "SEED";
      })
      .addCase(seedSeller.rejected, (state, action) => {
        state.seedLoading = false;
        applyRejectedError(state, action.payload, "Failed to seed seller.");
        state.lastOperation = "SEED_ERROR";
      });
  },
});

/* =========================================================
   ACTIONS
========================================================= */

export const {
  setFilters,
  resetFilters,
  setListQuery,
  setCurrentSeller,
  clearCurrentSeller,
  clearError,
  clearMessage,
  clearBulkResult,
  clearLastUpdatedSeller,
  clearLastSeededSeller,
  resetList,
  resetSellerSlice,
  resetOnAuthLoss,
  hydrateSellerSlice,
} = superAdminSellerSlice.actions;

/* =========================================================
   SELECTORS — list
========================================================= */

export const selectSellerList = (state) =>
  state.superAdminSeller?.sellers || [];

export const selectSellerListMeta = (state) =>
  state.superAdminSeller?.listMeta || makeInitialListMeta();

export const selectSellerListQuery = (state) =>
  state.superAdminSeller?.listQuery || { ...initialListQuery };

export const selectSellerFilters = (state) =>
  state.superAdminSeller?.filters || makeInitialFilters();

export const selectSellerListLoaded = (state) =>
  Boolean(state.superAdminSeller?.listLoaded);

export const selectSellerListLoading = (state) =>
  Boolean(state.superAdminSeller?.listLoading);

export const selectSellerListRefreshing = (state) =>
  Boolean(state.superAdminSeller?.listRefreshing);

export const selectSellersCount = (state) =>
  state.superAdminSeller?.sellers?.length || 0;

export const selectSellersTotal = (state) =>
  state.superAdminSeller?.listMeta?.total ?? 0;

export const selectIsSellerSliceReady = (state) => {
  const seller = state.superAdminSeller || {};
  const auth = state.superAdminAuth || {};
  if (!isUsableToken(auth.token)) return false;
  if (auth.mfaRequired) return false;
  if (auth.mfaSetupRequired) return false;
  if (!auth.authenticated) return false;
  return Boolean(seller.listLoaded);
};

/* =========================================================
   SELECTORS — detail
========================================================= */

export const selectCurrentSeller = (state) =>
  state.superAdminSeller?.currentSeller || null;

export const selectCurrentSellerId = (state) =>
  state.superAdminSeller?.currentSellerId || null;

export const selectSellerDetailLoading = (state) =>
  Boolean(state.superAdminSeller?.detailLoading);

export const selectSellerById = (state, sellerId) => {
  const id = toId(sellerId);
  if (!id) return null;
  const list = state.superAdminSeller?.sellers || [];
  const found = list.find((s) => toId(s?.id) === id);
  if (found) return found;
  if (
    toId(state.superAdminSeller?.currentSellerId) === id &&
    state.superAdminSeller?.currentSeller
  ) {
    return state.superAdminSeller.currentSeller;
  }
  return null;
};

/* =========================================================
   SELECTORS — loading / in-flight
========================================================= */

export const selectSellerMutationLoading = (state) =>
  Boolean(state.superAdminSeller?.mutationLoading);

export const selectSellerInFlightAction = (state) =>
  state.superAdminSeller?.inFlightAction || null;

export const selectIsSellerActionInFlight = (state, sellerId, actionName) => {
  const inFlight = state.superAdminSeller?.inFlightAction;
  if (!inFlight) return false;
  if (actionName && inFlight.action !== actionName) return false;
  const id = toId(sellerId);
  return !id || toId(inFlight.sellerId) === id;
};

export const selectSellerBulkLoading = (state) =>
  Boolean(state.superAdminSeller?.bulkLoading);

export const selectSellerBulkInFlightAction = (state) =>
  state.superAdminSeller?.bulkInFlightAction || null;

export const selectSellerSeedLoading = (state) =>
  Boolean(state.superAdminSeller?.seedLoading);

/* =========================================================
   SELECTORS — results / errors
========================================================= */

export const selectLastBulkResult = (state) =>
  state.superAdminSeller?.lastBulkResult || null;

export const selectLastBulkAction = (state) =>
  state.superAdminSeller?.lastBulkAction || null;

export const selectLastBulkRequestedIds = (state) =>
  Array.isArray(state.superAdminSeller?.lastBulkRequestedIds)
    ? state.superAdminSeller.lastBulkRequestedIds
    : null;

export const selectLastBulkReason = (state) =>
  state.superAdminSeller?.lastBulkReason || null;

export const selectSellerError = (state) =>
  state.superAdminSeller?.error || null;

export const selectSellerLastError = (state) =>
  isPlainObject(state.superAdminSeller?.lastError)
    ? state.superAdminSeller.lastError
    : null;

export const selectSellerLastErrorCode = (state) =>
  state.superAdminSeller?.lastErrorCode || null;

export const selectSellerLastErrorStatus = (state) =>
  state.superAdminSeller?.lastErrorStatus || null;

export const selectSellerLastErrorField = (state) =>
  state.superAdminSeller?.lastErrorField || null;

export const selectSellerMessage = (state) =>
  state.superAdminSeller?.message || null;

export const selectLastSellerOperation = (state) =>
  state.superAdminSeller?.lastOperation || null;

export const selectLastSellerAction = (state) =>
  state.superAdminSeller?.lastAction || null;

export const selectLastUpdatedSeller = (state) =>
  state.superAdminSeller?.lastUpdatedSeller || null;

export const selectLastUpdatedAt = (state) =>
  state.superAdminSeller?.lastUpdatedAt || null;

export const selectLastSeededSeller = (state) =>
  state.superAdminSeller?.lastSeededSeller || null;

/* =========================================================
   SELECTORS — composite
========================================================= */

export const selectSellerPageInfo = (state) => {
  const m = state.superAdminSeller?.listMeta || {};
  return {
    page: m.page ?? 1,
    limit: m.limit ?? DEFAULT_PAGE_SIZE,
    total: m.total ?? 0,
    totalPages: m.totalPages ?? 1,
    hasPrevPage: (m.page ?? 1) > 1,
    hasNextPage: (m.page ?? 1) < (m.totalPages ?? 1),
  };
};

export const selectSellerSnapshot = (state) => {
  const s = state.superAdminSeller || {};
  return {
    sellers: s.sellers || [],
    listMeta: s.listMeta || null,
    listQuery: s.listQuery || null,
    filters: s.filters || null,
    currentSellerId: s.currentSellerId || null,
    currentSeller: s.currentSeller || null,
    listLoading: Boolean(s.listLoading),
    listRefreshing: Boolean(s.listRefreshing),
    detailLoading: Boolean(s.detailLoading),
    mutationLoading: Boolean(s.mutationLoading),
    bulkLoading: Boolean(s.bulkLoading),
    seedLoading: Boolean(s.seedLoading),
    inFlightAction: s.inFlightAction || null,
    bulkInFlightAction: s.bulkInFlightAction || null,
    lastOperation: s.lastOperation || null,
    lastAction: s.lastAction || null,
    lastBulkResult: s.lastBulkResult || null,
    lastBulkAction: s.lastBulkAction || null,
    message: s.message || null,
    error: s.error || null,
    lastError: s.lastError || null,
    listLoaded: Boolean(s.listLoaded),
    hydrated: Boolean(s.hydrated),
  };
};

/* =========================================================
   EXPORTS
========================================================= */

export {
  ACTIONS,
  BULK_ACTIONS,
  ALLOWED_STATUSES,
  ALLOWED_SORTS,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  AUTH_LOGOUT_TYPE,
  AUTH_CLEAR_TYPE,
  AUTH_RESET_TYPE,
  AUTH_LOGOUT_THUNK_FULFILLED,
  AUTH_LOGOUT_THUNK_REJECTED,
};

export default superAdminSellerSlice.reducer;