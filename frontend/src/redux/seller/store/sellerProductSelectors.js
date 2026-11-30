"use strict";

/* =========================================================
   SJR CROWNIA — SELLER PRODUCT SELECTORS (2026 · v1)
   FILE: src/redux/seller/store/sellerProductSelectors.js

   USAGE
   ---------------------------------------------------------
   import {
     selectSellerProducts,
     selectSellerProductsLoading,
     selectSellerProductsError,
     selectSellerProductsPagination,
   } from "../../../redux/seller/store/sellerProductSelectors";

   The slice lives at  state.sellerProducts  and looks like:

     {
       items: [],
       loading: false,
       error: null,
       pagination: {
         page: 1, limit: 10, total: 0, totalPages: 0,
         hasNextPage: false, hasPreviousPage: false,
       },
       summary: null,
       lastFetched: 0,
       loaded: false,
       filters: {},
       createLoading: false,
       updateLoading: false,
       deleteLoading: false,
       deletingId: null,
       itemLoadingById: {},
       itemErrorById: {},
     }

   Every selector tolerates a missing slice so the app never
   crashes before the slice is registered.
========================================================= */

/* =========================================================
   INTERNAL HELPERS
   ========================================================= */

const toStr = (v) => (v === null || v === undefined ? "" : String(v));

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const productId = (p) => toStr(p?.id ?? p?.productId ?? p?._id ?? "");

/**
 * Single source of truth for product status. Mirrors the
 * logic used in SellerProducts.jsx and product normalizers.
 */
function deriveStatus(product) {
  if (!product) return "Draft";

  const explicit = product.status ?? product.basic?.productStatus ?? null;

  const stock = num(
    product.stock ?? product.stack ?? product.basic?.stockQuantity ?? 0
  );

  if (explicit) {
    const s = String(explicit).trim().toLowerCase();

    if (s === "draft") return "Draft";
    if (s === "inactive") return "Inactive";
    if (s === "rejected") return "Inactive";
    if (s === "pending") return "Draft";
    if (s === "out of stock") return "Out of Stock";
    if (s === "low stock") return "Low Stock";

    if (s === "active") {
      if (stock <= 0) return "Out of Stock";
      if (stock <= 10) return "Low Stock";
      return "Active";
    }
  }

  if (stock <= 0) return "Out of Stock";
  if (stock <= 10) return "Low Stock";
  return "Active";
}

/* =========================================================
   ROOT SLICE ACCESSOR
   ========================================================= */

export const selectSellerProductsSlice = (state) =>
  state?.sellerProducts || {};

/* =========================================================
   CORE LIST SELECTORS
   ========================================================= */

/**
 * Full list of seller products. Always an array.
 */
export const selectSellerProducts = (state) => {
  const slice = selectSellerProductsSlice(state);

  if (Array.isArray(slice.items)) return slice.items;
  if (Array.isArray(slice.products)) return slice.products;
  if (Array.isArray(slice.list)) return slice.list;
  if (Array.isArray(slice.data)) return slice.data;

  return [];
};

/**
 * True while a list request is in flight.
 */
export const selectSellerProductsLoading = (state) =>
  Boolean(selectSellerProductsSlice(state).loading);

/**
 * True while any create / update / delete is in flight.
 */
export const selectSellerProductsMutating = (state) => {
  const slice = selectSellerProductsSlice(state);
  return Boolean(
    slice.createLoading || slice.updateLoading || slice.deleteLoading
  );
};

/**
 * Latest error message (string) or null.
 */
export const selectSellerProductsError = (state) => {
  const slice = selectSellerProductsSlice(state);
  const err = slice.error;

  if (!err) return null;
  if (typeof err === "string") return err;
  if (typeof err === "object") {
    return err.message || err.code || "Something went wrong.";
  }

  return "Something went wrong.";
};

/**
 * Error code, when the slice stored a structured error.
 */
export const selectSellerProductsErrorCode = (state) => {
  const slice = selectSellerProductsSlice(state);
  const err = slice.error;

  if (!err || typeof err !== "object") return null;
  return err.code || null;
};

/**
 * Normalized pagination object — same shape every call.
 */
export const selectSellerProductsPagination = (state) => {
  const slice = selectSellerProductsSlice(state);
  const p = slice.pagination || {};

  const page = Number.isFinite(p.page) && p.page > 0 ? p.page : 1;
  const limit = Number.isFinite(p.limit) && p.limit > 0 ? p.limit : 10;

  const total =
    Number.isFinite(p.total) && p.total >= 0
      ? p.total
      : Array.isArray(slice.items)
      ? slice.items.length
      : 0;

  const totalPages =
    Number.isFinite(p.totalPages) && p.totalPages >= 0
      ? p.totalPages
      : limit > 0
      ? Math.ceil(total / limit)
      : 0;

  const hasNextPage =
    typeof p.hasNextPage === "boolean"
      ? p.hasNextPage
      : page < totalPages;

  const hasPreviousPage =
    typeof p.hasPreviousPage === "boolean"
      ? p.hasPreviousPage
      : page > 1 && totalPages > 0;

  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage,
    hasPreviousPage,
  };
};

/* =========================================================
   TIMESTAMP / FRESHNESS
   ========================================================= */

/**
 * Last successful fetch timestamp (ms) or 0.
 */
export const selectSellerProductsLastFetched = (state) => {
  const slice = selectSellerProductsSlice(state);
  const value = slice.lastFetched;
  return Number.isFinite(value) && value > 0 ? value : 0;
};

/**
 * true when the list has been fetched at least once.
 */
export const selectSellerProductsLoaded = (state) => {
  const slice = selectSellerProductsSlice(state);
  if (typeof slice.loaded === "boolean") return slice.loaded;
  return selectSellerProductsLastFetched(state) > 0;
};

/**
 * Selector factory: true when cache is older than maxAgeMs.
 */
export const selectSellerProductsStale =
  (maxAgeMs = 5 * 60 * 1000) =>
  (state) => {
    const last = selectSellerProductsLastFetched(state);
    if (!last) return true;
    return Date.now() - last > maxAgeMs;
  };

/* =========================================================
   COUNTS / SUMMARY
   ========================================================= */

export const selectSellerProductsCount = (state) =>
  selectSellerProducts(state).length;

export const selectSellerProductsIsEmpty = (state) => {
  const loading = selectSellerProductsLoading(state);
  const count = selectSellerProductsCount(state);
  return !loading && count === 0;
};

/**
 * Summary object. Falls back to a local derivation when the
 * API didn't return one, so the summary cards always render.
 */
export const selectSellerProductsSummary = (state) => {
  const slice = selectSellerProductsSlice(state);
  const s = slice.summary;

  if (s && typeof s === "object") {
    return {
      total: Number.isFinite(s.total) ? s.total : 0,
      active: Number.isFinite(s.active) ? s.active : 0,
      lowStock: Number.isFinite(s.lowStock) ? s.lowStock : 0,
      outOfStock: Number.isFinite(s.outOfStock) ? s.outOfStock : 0,
      drafts: Number.isFinite(s.drafts) ? s.drafts : 0,
      inactive: Number.isFinite(s.inactive) ? s.inactive : 0,
    };
  }

  const items = selectSellerProducts(state);
  const derived = {
    total: items.length,
    active: 0,
    lowStock: 0,
    outOfStock: 0,
    drafts: 0,
    inactive: 0,
  };

  for (const p of items) {
    const status = deriveStatus(p);
    if (status === "Active") derived.active += 1;
    else if (status === "Low Stock") derived.lowStock += 1;
    else if (status === "Out of Stock") derived.outOfStock += 1;
    else if (status === "Draft") derived.drafts += 1;
    else if (status === "Inactive") derived.inactive += 1;
  }

  return derived;
};

/* =========================================================
   FILTERS (echo of the last request)
   ========================================================= */

export const selectSellerProductsFilters = (state) => {
  const slice = selectSellerProductsSlice(state);
  const f = slice.filters;
  return f && typeof f === "object" ? f : {};
};

/* =========================================================
   PER-ITEM LOOKUPS
   ========================================================= */

/**
 * Factory: product by id or null.
 *   const product = useSelector(selectSellerProductById(id));
 */
export const selectSellerProductById = (id) => (state) => {
  if (id === null || id === undefined || id === "") return null;
  const target = String(id);
  const items = selectSellerProducts(state);
  return items.find((p) => productId(p) === target) || null;
};

/**
 * Factory: true when that product is busy.
 */
export const selectSellerProductBusyById = (id) => (state) => {
  if (id === null || id === undefined || id === "") return false;
  const target = String(id);
  const slice = selectSellerProductsSlice(state);
  return Boolean(slice.itemLoadingById?.[target]);
};

/**
 * Factory: last error for that product or null.
 */
export const selectSellerProductErrorById = (id) => (state) => {
  if (id === null || id === undefined || id === "") return null;
  const target = String(id);
  const slice = selectSellerProductsSlice(state);
  return slice.itemErrorById?.[target] || null;
};

/* =========================================================
   GLOBAL MUTATION LOADING
   ========================================================= */

export const selectSellerProductsCreateLoading = (state) =>
  Boolean(selectSellerProductsSlice(state).createLoading);

export const selectSellerProductsUpdateLoading = (state) =>
  Boolean(selectSellerProductsSlice(state).updateLoading);

export const selectSellerProductsDeleteLoading = (state) =>
  Boolean(selectSellerProductsSlice(state).deleteLoading);

/**
 * Id of the product currently being deleted or null.
 */
export const selectSellerProductsDeletingId = (state) =>
  selectSellerProductsSlice(state).deletingId || null;

/* =========================================================
   DERIVED LISTS
   ========================================================= */

export const selectActiveSellerProducts = (state) =>
  selectSellerProducts(state).filter(
    (p) => deriveStatus(p) === "Active"
  );

export const selectLowStockSellerProducts = (state) =>
  selectSellerProducts(state).filter(
    (p) => deriveStatus(p) === "Low Stock"
  );

export const selectOutOfStockSellerProducts = (state) =>
  selectSellerProducts(state).filter(
    (p) => deriveStatus(p) === "Out of Stock"
  );

export const selectDraftSellerProducts = (state) =>
  selectSellerProducts(state).filter(
    (p) => deriveStatus(p) === "Draft"
  );

/* =========================================================
   DEFAULT EXPORT (optional convenience)
   ========================================================= */

export default {
  selectSellerProductsSlice,
  selectSellerProducts,
  selectSellerProductsLoading,
  selectSellerProductsMutating,
  selectSellerProductsError,
  selectSellerProductsErrorCode,
  selectSellerProductsPagination,
  selectSellerProductsLastFetched,
  selectSellerProductsLoaded,
  selectSellerProductsStale,
  selectSellerProductsCount,
  selectSellerProductsIsEmpty,
  selectSellerProductsSummary,
  selectSellerProductsFilters,
  selectSellerProductById,
  selectSellerProductBusyById,
  selectSellerProductErrorById,
  selectSellerProductsCreateLoading,
  selectSellerProductsUpdateLoading,
  selectSellerProductsDeleteLoading,
  selectSellerProductsDeletingId,
  selectActiveSellerProducts,
  selectLowStockSellerProducts,
  selectOutOfStockSellerProducts,
  selectDraftSellerProducts,
};