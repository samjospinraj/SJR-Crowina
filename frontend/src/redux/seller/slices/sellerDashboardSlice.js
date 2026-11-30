"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER DASHBOARD SLICE

   FILE:
   src/redux/slices/sellerDashboardSlice.js

   ✅ FIXES IN THIS REVISION
   ---------------------------------------------------------
   • Memoized composite selectors that return new references
     (selectFirstDashboardError, selectDashboardStatus,
     selectDashboardSnapshot) with createSelector so they
     return a stable reference when the underlying state is
     unchanged.
   • Extracted primitive input selectors for each composite
     so Reselect's dependency comparison works correctly.
   • Kept the shallow selectors (data / loading / error per
     section) as plain functions — they return primitives
     or stable references from state, so they're already
     safe.

   WHY
   ---------------------------------------------------------
   useSelector relies on `===` to decide whether to re-render.
   A selector that returns a new object literal on every call
   forces a re-render after every dispatched action — even
   when nothing meaningful changed. Reselect's createSelector
   caches the result and returns the SAME reference when the
   inputs are identical, eliminating those wasted renders.
========================================================= */

import { createAsyncThunk, createSelector, createSlice } from "@reduxjs/toolkit";

import sellerDashboardApi from "../../../api/seller/sellerDashboardApi";

/* =========================================================
   ENVIRONMENT
========================================================= */

const IS_DEV = (() => {
  try {
    if (
      typeof import.meta !== "undefined" &&
      import.meta &&
      import.meta.env
    ) {
      if (typeof import.meta.env.DEV === "boolean") {
        return import.meta.env.DEV;
      }
      if (typeof import.meta.env.MODE === "string") {
        return import.meta.env.MODE !== "production";
      }
    }
  } catch {
    /* ignore */
  }
  try {
    if (
      typeof process !== "undefined" &&
      process &&
      process.env &&
      typeof process.env.NODE_ENV === "string"
    ) {
      return process.env.NODE_ENV !== "production";
    }
  } catch {
    /* ignore */
  }
  return false;
})();

/* =========================================================
   CONSTANTS
========================================================= */

export const DEFAULT_CACHE_TTL_MS = 60_000;

export const DASHBOARD_SECTIONS = Object.freeze([
  "summary",
  "recentOrders",
  "recentProducts",
  "lowStock",
  "analytics",
  "topProducts",
  "orderStatus",
  "notifications",
  "payouts",
]);

const SECTION_TO_API_METHOD = Object.freeze({
  summary: "getDashboardSummary",
  recentOrders: "getRecentOrders",
  recentProducts: "getRecentProducts",
  lowStock: "getLowStock",
  analytics: "getAnalytics",
  topProducts: "getTopProducts",
  orderStatus: "getOrderStatus",
  notifications: "getNotifications",
  payouts: "getPayouts",
});

/* =========================================================
   HELPERS
========================================================= */

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

function normalizeError(error, fallback = "Something went wrong.") {
  if (!error) {
    return { message: fallback, code: null, status: null };
  }

  if (typeof error === "string") {
    return { message: error, code: null, status: null };
  }

  if (isPlainObject(error)) {
    const code = error.code || null;
    return {
      message: error.message || fallback,
      code,
      status: typeof error.status === "number" ? error.status : null,
      errors: Array.isArray(error.errors) ? error.errors : undefined,
      requestId: error.requestId || null,
      endpoint: error.endpoint || null,
      rawCode: code,
    };
  }

  return { message: fallback, code: null, status: null };
}

function isFresh(sectionState, ttlMs) {
  if (!sectionState) return false;
  if (sectionState.data === null) return false;
  if (typeof sectionState.lastFetched !== "number") return false;
  if (ttlMs <= 0) return false;
  return Date.now() - sectionState.lastFetched < ttlMs;
}

function readCacheOptions(arg = {}) {
  const safe = isPlainObject(arg) ? arg : {};

  const force = Boolean(safe.force);
  const ttlMs =
    Number.isFinite(safe.ttlMs) && safe.ttlMs >= 0
      ? safe.ttlMs
      : DEFAULT_CACHE_TTL_MS;

  const params = isPlainObject(safe.params) ? safe.params : {};
  const signal = safe.signal;

  const cleanParams = { ...params };
  delete cleanParams.force;
  delete cleanParams.ttlMs;
  delete cleanParams.signal;

  return { force, ttlMs, params: cleanParams, signal };
}

/* =========================================================
   INITIAL STATE
========================================================= */

const emptySection = () => ({
  data: null,
  loading: false,
  error: null,
  lastFetched: null,
});

function buildInitialState() {
  const state = {};

  for (const key of DASHBOARD_SECTIONS) {
    state[key] = emptySection();
  }

  state.__everythingLoading = false;
  state.__lastEverythingReport = null;

  return state;
}

const initialState = buildInitialState();

/* =========================================================
   THUNK FACTORY
========================================================= */

function makeSectionThunk(sectionName, apiMethod) {
  return createAsyncThunk(
    `sellerDashboard/fetch${sectionName
      .charAt(0)
      .toUpperCase()}${sectionName.slice(1)}`,
    async (arg = {}, { rejectWithValue, getState }) => {
      try {
        const { force, ttlMs, params, signal } = readCacheOptions(arg);

        if (!force) {
          const state = getState();
          const sectionState = state?.sellerDashboard?.[sectionName];
          if (isFresh(sectionState, ttlMs)) {
            return {
              data: sectionState.data,
              cached: true,
              lastFetched: sectionState.lastFetched,
            };
          }
        }

        const response = await sellerDashboardApi[apiMethod](params, {
          signal,
        });

        return {
          data: response ?? null,
          cached: false,
          lastFetched: Date.now(),
        };
      } catch (error) {
        if (
          error?.name === "AbortError" ||
          error?.code === "REQUEST_ABORTED"
        ) {
          return rejectWithValue({
            message: "Request aborted.",
            code: "REQUEST_ABORTED",
            status: null,
            aborted: true,
          });
        }

        return rejectWithValue(
          normalizeError(error, `Failed to load ${sectionName}.`)
        );
      }
    }
  );
}

/* =========================================================
   THUNKS
========================================================= */

export const fetchDashboardSummary = makeSectionThunk(
  "summary",
  "getDashboardSummary"
);
export const fetchRecentOrders = makeSectionThunk(
  "recentOrders",
  "getRecentOrders"
);
export const fetchRecentProducts = makeSectionThunk(
  "recentProducts",
  "getRecentProducts"
);
export const fetchLowStock = makeSectionThunk("lowStock", "getLowStock");
export const fetchAnalytics = makeSectionThunk("analytics", "getAnalytics");
export const fetchTopProducts = makeSectionThunk(
  "topProducts",
  "getTopProducts"
);
export const fetchOrderStatus = makeSectionThunk(
  "orderStatus",
  "getOrderStatus"
);
export const fetchNotifications = makeSectionThunk(
  "notifications",
  "getNotifications"
);
export const fetchPayouts = makeSectionThunk("payouts", "getPayouts");

/* =========================================================
   COMPOSITE THUNK
========================================================= */

export const fetchDashboardEverything = createAsyncThunk(
  "sellerDashboard/fetchEverything",
  async (arg = {}, { dispatch, signal: outerSignal }) => {
    const { force, ttlMs, params, signal } = readCacheOptions(arg);
    const finalSignal = outerSignal || signal;

    const tasks = {
      summary: dispatch(
        fetchDashboardSummary({ params, force, ttlMs, signal: finalSignal })
      ),
      recentOrders: dispatch(
        fetchRecentOrders({ params, force, ttlMs, signal: finalSignal })
      ),
      recentProducts: dispatch(
        fetchRecentProducts({ params, force, ttlMs, signal: finalSignal })
      ),
      lowStock: dispatch(
        fetchLowStock({ params, force, ttlMs, signal: finalSignal })
      ),
      analytics: dispatch(
        fetchAnalytics({ params, force, ttlMs, signal: finalSignal })
      ),
      topProducts: dispatch(
        fetchTopProducts({ params, force, ttlMs, signal: finalSignal })
      ),
      orderStatus: dispatch(
        fetchOrderStatus({ params, force, ttlMs, signal: finalSignal })
      ),
      notifications: dispatch(
        fetchNotifications({ params, force, ttlMs, signal: finalSignal })
      ),
      payouts: dispatch(
        fetchPayouts({ params, force, ttlMs, signal: finalSignal })
      ),
    };

    const entries = Object.entries(tasks);
    const settled = await Promise.allSettled(entries.map(([, p]) => p));

    const report = {};
    entries.forEach(([key], index) => {
      const result = settled[index];
      if (result.status === "fulfilled") {
        const payload = result.value?.payload;
        report[key] = {
          ok: true,
          cached: Boolean(payload?.cached),
        };
      } else {
        const err = normalizeError(result.reason?.payload || result.reason);
        report[key] = {
          ok: false,
          error: err,
          errorCode: err.code || null,
          status: typeof err.status === "number" ? err.status : null,
        };
      }
    });

    return report;
  }
);

/* =========================================================
   SLICE
========================================================= */

const sellerDashboardSlice = createSlice({
  name: "sellerDashboard",
  initialState,

  reducers: {
    clearDashboardError: (state, action) => {
      const section = action.payload;

      if (
        section &&
        state[section] &&
        section !== "__everythingLoading" &&
        section !== "__lastEverythingReport"
      ) {
        state[section].error = null;
        return;
      }

      for (const key of DASHBOARD_SECTIONS) {
        state[key].error = null;
      }

      state.__lastEverythingReport = null;
    },

    clearDashboardLoading: (state, action) => {
      const section = action.payload;

      if (
        section &&
        state[section] &&
        section !== "__everythingLoading" &&
        section !== "__lastEverythingReport"
      ) {
        state[section].loading = false;
        return;
      }

      for (const key of DASHBOARD_SECTIONS) {
        state[key].loading = false;
      }
    },

    setDashboardSection: (state, action) => {
      const { section, data, lastFetched } = action.payload || {};
      if (!section || !state[section]) return;
      if (!DASHBOARD_SECTIONS.includes(section)) return;

      state[section].data = data ?? null;
      state[section].error = null;
      state[section].loading = false;
      state[section].lastFetched =
        typeof lastFetched === "number" ? lastFetched : Date.now();
    },

    hydrateDashboardCache: (state, action) => {
      const snapshot = action.payload;
      if (!isPlainObject(snapshot)) return;

      for (const key of DASHBOARD_SECTIONS) {
        const incoming = snapshot[key];
        if (!isPlainObject(incoming)) continue;

        state[key] = {
          data: incoming.data ?? null,
          loading: false,
          error:
            isPlainObject(incoming.error) || incoming.error === null
              ? incoming.error ?? null
              : null,
          lastFetched:
            typeof incoming.lastFetched === "number"
              ? incoming.lastFetched
              : null,
        };
      }
    },

    resetSellerDashboard: () => buildInitialState(),
  },

  extraReducers: (builder) => {
    const sectionThunks = [
      [fetchDashboardSummary, "summary"],
      [fetchRecentOrders, "recentOrders"],
      [fetchRecentProducts, "recentProducts"],
      [fetchLowStock, "lowStock"],
      [fetchAnalytics, "analytics"],
      [fetchTopProducts, "topProducts"],
      [fetchOrderStatus, "orderStatus"],
      [fetchNotifications, "notifications"],
      [fetchPayouts, "payouts"],
    ];

    for (const [thunk, key] of sectionThunks) {
      builder
        .addCase(thunk.pending, (state) => {
          state[key].loading = true;
          state[key].error = null;
        })
        .addCase(thunk.fulfilled, (state, action) => {
          state[key].loading = false;
          state[key].error = null;
          state[key].data = action.payload?.data ?? null;
          state[key].lastFetched =
            action.payload?.lastFetched ?? Date.now();
        })
        .addCase(thunk.rejected, (state, action) => {
          state[key].loading = false;

          const payload = action.payload || {};
          state[key].error = {
            message: payload.message || "Request failed.",
            code: payload.code || null,
            status:
              typeof payload.status === "number" ? payload.status : null,
            errors: Array.isArray(payload.errors)
              ? payload.errors
              : undefined,
            aborted: Boolean(payload.aborted),
          };
        });
    }

    builder
      .addCase(fetchDashboardEverything.pending, (state) => {
        state.__everythingLoading = true;
      })
      .addCase(fetchDashboardEverything.fulfilled, (state, action) => {
        state.__everythingLoading = false;
        state.__lastEverythingReport = action.payload || null;
      })
      .addCase(fetchDashboardEverything.rejected, (state) => {
        state.__everythingLoading = false;
      });
  },
});

/* =========================================================
   ACTIONS
========================================================= */

export const {
  clearDashboardError,
  clearDashboardLoading,
  setDashboardSection,
  hydrateDashboardCache,
  resetSellerDashboard,
} = sellerDashboardSlice.actions;

/* =========================================================
   BASE SELECTOR
========================================================= */

const selectSlice = (state) => state?.sellerDashboard || initialState;

/* =========================================================
   SECTION SELECTORS (raw)
========================================================= */

const makeSectionSelector = (key) => (state) => {
  if (!DASHBOARD_SECTIONS.includes(key)) return emptySection();
  return selectSlice(state)[key] || emptySection();
};

export const selectSummarySection = makeSectionSelector("summary");
export const selectRecentOrdersSection = makeSectionSelector("recentOrders");
export const selectRecentProductsSection =
  makeSectionSelector("recentProducts");
export const selectLowStockSection = makeSectionSelector("lowStock");
export const selectAnalyticsSection = makeSectionSelector("analytics");
export const selectTopProductsSection = makeSectionSelector("topProducts");
export const selectOrderStatusSection = makeSectionSelector("orderStatus");
export const selectNotificationsSection =
  makeSectionSelector("notifications");
export const selectPayoutsSection = makeSectionSelector("payouts");

export const selectDashboardSection = (name) =>
  makeSectionSelector(String(name || ""));

/* =========================================================
   DATA SELECTORS
   ---------------------------------------------------------
   These return primitives (data is a stable reference from
   state) → no memoization required.
========================================================= */

export const selectDashboardSummary = (state) =>
  selectSummarySection(state).data;
export const selectRecentOrders = (state) =>
  selectRecentOrdersSection(state).data;
export const selectRecentProducts = (state) =>
  selectRecentProductsSection(state).data;
export const selectLowStock = (state) =>
  selectLowStockSection(state).data;
export const selectAnalytics = (state) =>
  selectAnalyticsSection(state).data;
export const selectTopProducts = (state) =>
  selectTopProductsSection(state).data;
export const selectOrderStatus = (state) =>
  selectOrderStatusSection(state).data;
export const selectDashboardNotifications = (state) =>
  selectNotificationsSection(state).data;
export const selectPayouts = (state) => selectPayoutsSection(state).data;

/* =========================================================
   LOADING SELECTORS
========================================================= */

export const selectSectionLoading = (key) => (state) => {
  if (!DASHBOARD_SECTIONS.includes(key)) return false;
  return Boolean(selectSlice(state)[key]?.loading);
};

export const selectSummaryLoading = selectSectionLoading("summary");
export const selectRecentOrdersLoading =
  selectSectionLoading("recentOrders");
export const selectRecentProductsLoading =
  selectSectionLoading("recentProducts");
export const selectLowStockLoading = selectSectionLoading("lowStock");
export const selectAnalyticsLoading = selectSectionLoading("analytics");
export const selectTopProductsLoading =
  selectSectionLoading("topProducts");
export const selectOrderStatusLoading =
  selectSectionLoading("orderStatus");
export const selectNotificationsLoading =
  selectSectionLoading("notifications");
export const selectPayoutsLoading = selectSectionLoading("payouts");

export const selectSectionLoadingByName = (name) =>
  selectSectionLoading(String(name || ""));

/**
 * ✅ FIXED — `selectAnyDashboardLoading` returns a boolean, but
 * the arrow function reads `.loading` from every section on
 * every call. Wrapping it in createSelector keeps the boolean
 * stable across calls (cheap, but consistent).
 */
export const selectAnyDashboardLoading = createSelector(
  [(state) => selectSlice(state)],
  (slice) => {
    if (slice.__everythingLoading) return true;
    return DASHBOARD_SECTIONS.some((key) => Boolean(slice[key]?.loading));
  }
);

export const selectEverythingLoading = (state) =>
  Boolean(selectSlice(state).__everythingLoading);

export const selectEverythingReport = (state) =>
  selectSlice(state).__lastEverythingReport || null;

/* =========================================================
   ERROR SELECTORS
========================================================= */

export const selectSectionError = (key) => (state) => {
  if (!DASHBOARD_SECTIONS.includes(key)) return null;
  return selectSlice(state)[key]?.error || null;
};

export const selectSummaryError = selectSectionError("summary");
export const selectRecentOrdersError = selectSectionError("recentOrders");
export const selectRecentProductsError =
  selectSectionError("recentProducts");
export const selectLowStockError = selectSectionError("lowStock");
export const selectAnalyticsError = selectSectionError("analytics");
export const selectTopProductsError = selectSectionError("topProducts");
export const selectOrderStatusError = selectSectionError("orderStatus");
export const selectNotificationsError =
  selectSectionError("notifications");
export const selectPayoutsError = selectSectionError("payouts");

export const selectSectionErrorByName = (name) =>
  selectSectionError(String(name || ""));

export const selectSectionAborted = (key) => (state) => {
  if (!DASHBOARD_SECTIONS.includes(key)) return false;
  return Boolean(selectSlice(state)[key]?.error?.aborted);
};

/* =========================================================
   ✅ FIXED — COMPOSITE ERROR SELECTOR (MEMOIZED)
   ---------------------------------------------------------
   Before: rebuilt a new { section, error } object on every
   call → forced re-render on every dispatch.
   After: createSelector returns the same reference while the
   slice + first-error section are unchanged.
========================================================= */

/** Input selector — the raw slice (stable reference). */
const selectDashboardSlice = (state) => selectSlice(state);

export const selectFirstDashboardError = createSelector(
  [selectDashboardSlice],
  (slice) => {
    for (const key of DASHBOARD_SECTIONS) {
      const err = slice[key]?.error;
      if (err && !err.aborted) return { section: key, error: err };
    }
    return null;
  }
);

/* =========================================================
   FRESHNESS SELECTORS
========================================================= */

export const selectSectionLastFetched = (key) => (state) => {
  if (!DASHBOARD_SECTIONS.includes(key)) return null;
  return selectSlice(state)[key]?.lastFetched || null;
};

export const selectSectionIsFresh =
  (key, ttlMs = DEFAULT_CACHE_TTL_MS) => (state) => {
    if (!DASHBOARD_SECTIONS.includes(key)) return false;
    return isFresh(selectSlice(state)[key], ttlMs);
  };

export const selectDashboardFullyLoaded = (state) => {
  const slice = selectSlice(state);
  return DASHBOARD_SECTIONS.every(
    (key) => slice[key]?.data !== null && slice[key]?.data !== undefined
  );
};

/* =========================================================
   ✅ FIXED — SNAPSHOT SELECTOR (MEMOIZED)
   ---------------------------------------------------------
   Returns a stable object reference while the slice is
   unchanged.
========================================================= */

export const selectDashboardSnapshot = createSelector(
  [selectDashboardSlice],
  (slice) => {
    const snapshot = {};
    for (const key of DASHBOARD_SECTIONS) {
      snapshot[key] = slice[key]?.data ?? null;
    }
    return snapshot;
  }
);

/* =========================================================
   ✅ FIXED — STATUS SELECTOR (MEMOIZED)
   ---------------------------------------------------------
   This was the exact selector triggering the console error:

     "Selector selectDashboardStatus returned a different
      result when called with the same parameters."

   Every call returned a fresh { loading, error, ... }
   object, forcing the consuming component to re-render on
   every dispatched action — even when nothing relevant
   changed.

   Now wrapped in createSelector: the slice reference is the
   only dependency. When the slice doesn't change, the same
   status object is returned.
========================================================= */

export const selectDashboardStatus = createSelector(
  [selectDashboardSlice],
  (slice) => {
    const loading = DASHBOARD_SECTIONS.some(
      (k) => slice[k]?.loading
    );

    /* Inline first-error walk (avoid calling the memoized
       selector with the raw slice, which would need another
       selector layer). */
    let firstError = null;
    for (const key of DASHBOARD_SECTIONS) {
      const err = slice[key]?.error;
      if (err && !err.aborted) {
        firstError = { section: key, error: err };
        break;
      }
    }

    const loadedCount = DASHBOARD_SECTIONS.filter(
      (k) => slice[k]?.data !== null && slice[k]?.data !== undefined
    ).length;

    return {
      loading,
      error: firstError?.error || null,
      errorSection: firstError?.section || null,
      loadedCount,
      totalSections: DASHBOARD_SECTIONS.length,
      fullyLoaded: loadedCount === DASHBOARD_SECTIONS.length,
      empty: loadedCount === 0 && !loading && !firstError,
    };
  }
);

/* =========================================================
   DEV-ONLY API SURFACE CHECK
========================================================= */

if (IS_DEV) {
  const missingMethods = [];

  for (const section of DASHBOARD_SECTIONS) {
    const method = SECTION_TO_API_METHOD[section];
    if (typeof sellerDashboardApi?.[method] !== "function") {
      missingMethods.push(`${section} → ${method}`);
    }
  }

  if (missingMethods.length > 0) {
    // eslint-disable-next-line no-console
    console.warn(
      "[sellerDashboardSlice] API client is missing method(s): " +
        missingMethods.join(", ") +
        ". Verify src/api/seller/sellerDashboardApi.js exports them."
    );
  }
}

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default sellerDashboardSlice.reducer;