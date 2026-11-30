/* =========================================================
   src/pages/seller/product/hooks/useCategories.js
   Loop-proof category tree with STABLE callbacks.
   ---------------------------------------------------------
   DESIGN  : Product-type-aware root list, per-parent
             error/retry tracking, search helpers, prefetch,
             chain validation.
             Categories come ONLY from the backend — there is no
             built-in fallback tree. An empty response yields an
             empty list, so a dead or unseeded endpoint surfaces
             honestly instead of masking itself behind
             placeholder data that can never be a valid id.
   MOTION  : Loading + error states are exposed as stable
             booleans so consumers can animate transitions
             without re-render churn.
   SPEED   : Every callback is stable (ref-backed),
             derived lists memoized, zero new Set/Map in the
             hot render path.
========================================================= */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { useDispatch, useSelector } from "react-redux";

/* ---------------------------------------------------------
   Namespace import so a missing named export (e.g.
   selectChildrenErrorMap before the slice is updated)
   degrades to `undefined` instead of throwing at parse
   time. Named destructuring from a namespace object is
   safe.
--------------------------------------------------------- */
import * as categorySlice from "../../../../../redux/seller/categorySlice";

const {
  fetchRootCategories,
  fetchCategoryChildren,
  selectRootCategories,
  selectRootCategoryLoading,
  selectRootCategoriesLoaded,
  selectChildrenMap,
  selectChildrenLoadingMap,
  selectChildrenErrorMap, // may be undefined — safe wrapper handles it
} = categorySlice;

/* =========================================================
   SAFE SELECTOR WRAPPER
   ---------------------------------------------------------
   If the slice does not (yet) export selectChildrenErrorMap,
   fall back to an empty map so the hook still runs.
========================================================= */

const EMPTY_MAP = Object.freeze({});

const selectChildrenErrorMapSafe = (state) =>
  typeof selectChildrenErrorMap === "function"
    ? selectChildrenErrorMap(state) || EMPTY_MAP
    : EMPTY_MAP;

/* =========================================================
   NORMALIZERS
========================================================= */

const toOption = (category) => {
  if (!category) return null;
  const value = String(category.id ?? category._id ?? "").trim();
  if (!value) return null;
  return {
    value,
    label: category.name ?? value,
    meta: category.isActive === false ? "Inactive" : undefined,
  };
};

const toOptions = (list) => {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const item of list) {
    const opt = toOption(item);
    if (opt) out.push(opt);
  }
  return out;
};

/* =========================================================
   FILTER HELPER  (case-insensitive substring)
========================================================= */

const filterOptions = (options, query) => {
  if (!query) return options;
  const q = String(query).trim().toLowerCase();
  if (!q) return options;
  const out = [];
  for (const opt of options) {
    if (String(opt.label).toLowerCase().includes(q)) out.push(opt);
  }
  return out;
};

/* =========================================================
   STABLE REF-BACKED CALLBACK
   ---------------------------------------------------------
   Returns a wrapper whose identity never changes but
   always calls the latest implementation. This is what
   breaks the render loop when a parent re-creates an
   inline handler on every render.
========================================================= */

function useStableCallback(fn) {
  const ref = useRef(fn);
  ref.current = fn;
  return useCallback((...args) => ref.current(...args), []);
}

/* =========================================================
   MAIN HOOK
========================================================= */

export function useCategories() {
  const dispatch = useDispatch();

  /* ---- Redux selectors ---- */
  const rawRoots           = useSelector(selectRootCategories);
  const rootsLoading       = useSelector(selectRootCategoryLoading);
  const rootsLoaded        = useSelector(selectRootCategoriesLoaded);
  const childrenMap        = useSelector(selectChildrenMap);
  const childrenLoadingMap = useSelector(selectChildrenLoadingMap);
  const childrenErrorMap   = useSelector(selectChildrenErrorMapSafe);

  /* ---- Refs mirror latest maps → callbacks stay stable ---- */
  const childrenMapRef        = useRef(childrenMap);
  const childrenLoadingMapRef = useRef(childrenLoadingMap);
  const childrenErrorMapRef   = useRef(childrenErrorMap);

  /* Local, hook-owned error markers. Merged with Redux error map. */
  const localErrorRef  = useRef(new Map()); // parentId → message
  const attemptedRef   = useRef(new Map()); // parentId → timestamp

  childrenMapRef.current        = childrenMap;
  childrenLoadingMapRef.current = childrenLoadingMap;
  childrenErrorMapRef.current   = childrenErrorMap;

  /* =======================================================
     ROOT OPTIONS
     Straight from the API. No fallback list.
  ======================================================= */
  const rootOptions = useMemo(() => toOptions(rawRoots), [rawRoots]);

  /* =======================================================
     PRODUCT-TYPE FILTER
     ---------------------------------------------------------
     The built-in tree used to map each product type to one
     branch, so a type could be filtered locally. Nothing in the
     API response currently identifies a root's product type
     (toOption() only reads id / name / isActive), so there is
     no honest basis for filtering here.

     Rather than guess — which would silently hide valid roots —
     every root is returned for every type. If the backend later
     exposes a type field, filter on that:

       const type = String(opt.productType ?? "").toUpperCase();
       return type === key ? [opt] : [];

     or pass a query param to fetchRootCategories().
  ======================================================= */
  const rootOptionsFor = useStableCallback((productType) => {
    if (!productType) return rootOptions;
    return rootOptions;
  });

  /* =======================================================
     AUTOLOAD ROOTS
     Fires once when the app has neither loaded nor is loading.
  ======================================================= */
  useEffect(() => {
    if (!rootsLoaded && !rootsLoading) {
      dispatch(fetchRootCategories());
    }
  }, [rootsLoaded, rootsLoading, dispatch]);

  /* =======================================================
     PRUNE STALE LOCKS
     ---------------------------------------------------------
     Whenever childrenMap or childrenErrorMap changes, drop
     attempted-lock entries for parents that now have data
     or a known error. Prevents the 2-minute lock from
     outliving its usefulness and prevents ref-map growth.
  ======================================================= */
  useEffect(() => {
    const attempted = attemptedRef.current;

    // Success: data present → drop lock.
    for (const id of Object.keys(childrenMap)) {
      if (attempted.has(id)) attempted.delete(id);
    }

    // Error: known failure → drop lock so retry is immediate.
    for (const id of Object.keys(childrenErrorMap)) {
      if (attempted.has(id)) attempted.delete(id);
    }

    // Prune local errors that Redux now reports as loaded.
    const local = localErrorRef.current;
    for (const id of Object.keys(childrenMap)) {
      if (local.has(id)) local.delete(id);
    }
  }, [childrenMap, childrenErrorMap]);

  /* =======================================================
     LOAD CHILDREN  (stable)
     ---------------------------------------------------------
     Skips when:
       • parentId is missing
       • children are already in the cache (even an empty array
         is a valid "loaded, no children" state)
       • a request is already in flight
       • the parent was attempted within the last 2 minutes
         (stale-entry cleanup prevents permanent locks)
  ======================================================= */
  const STALE_MS = 120_000; // 2 minutes

  const loadChildren = useStableCallback((parentId) => {
    if (!parentId) return;

    const map = childrenMapRef.current;
    const loadingMap = childrenLoadingMapRef.current;

    // Array.isArray([]) === true → empty result is a valid cache hit.
    if (Array.isArray(map[parentId])) return;
    if (loadingMap[parentId]) return;

    const now = Date.now();
    const last = attemptedRef.current.get(parentId);
    if (last && now - last < STALE_MS) return;

    attemptedRef.current.set(parentId, now);

    /* Clear stale local error marker on a fresh attempt. */
    localErrorRef.current.delete(parentId);

    dispatch(fetchCategoryChildren(parentId));
  });

  /* =======================================================
     RETRY  (stable)
     Clears the attempted lock so the next call re-fetches.
  ======================================================= */
  const retryChildren = useStableCallback((parentId) => {
    if (!parentId) return;
    attemptedRef.current.delete(parentId);
    localErrorRef.current.delete(parentId);
    dispatch(fetchCategoryChildren(parentId));
  });

  /* =======================================================
     REFRESH  (stable)
     Alias of retryChildren for cache-invalidation semantics.
     Kept separate so call sites read honestly.
  ======================================================= */
  const refreshChildren = useStableCallback((parentId) => {
    if (!parentId) return;
    attemptedRef.current.delete(parentId);
    localErrorRef.current.delete(parentId);
    dispatch(fetchCategoryChildren(parentId));
  });

  /* =======================================================
     SUBCATEGORY OPTIONS  (stable)
  ======================================================= */
  const subcategoryOptions = useStableCallback((parentId) => {
    if (!parentId) return [];

    /* Children of this parent, straight from the Redux cache. */
    return toOptions(childrenMapRef.current[parentId] || []);
  });

  /* =======================================================
     SUB-SUBCATEGORY OPTIONS  (stable)
     ---------------------------------------------------------
     Note: parentId is accepted for call-site symmetry and
     as a guard; the lookup key is the child id.
  ======================================================= */
  const subSubcategoryOptions = useStableCallback((parentId, childId) => {
    if (!parentId || !childId) return [];

    /* Children of the subcategory, straight from the Redux cache. */
    return toOptions(childrenMapRef.current[childId] || []);
  });

  /* =======================================================
     LOADING FLAGS  (stable)
  ======================================================= */
  const isSubcategoryLoading = useStableCallback((parentId) => {
    if (!parentId) return false;
    return Boolean(childrenLoadingMapRef.current[parentId]);
  });

  const isSubSubcategoryLoading = useStableCallback((parentId, childId) => {
    if (!parentId || !childId) return false;
    return Boolean(childrenLoadingMapRef.current[childId]);
  });

  /* =======================================================
     ERROR FLAG  (stable)
     ---------------------------------------------------------
     Reports whether the last attempt to load a parent failed.
     Sources, in priority order:
       1. Local errorRef (set by retryChildren / markChildrenError)
       2. Redux childrenErrorMap (set by the slice on failure)
  ======================================================= */
  const hasChildrenError = useStableCallback((parentId) => {
    if (!parentId) return false;
    if (localErrorRef.current.has(parentId)) return true;
    return Boolean(childrenErrorMapRef.current[parentId]);
  });

  const getChildrenError = useStableCallback((parentId) => {
    if (!parentId) return null;
    const local = localErrorRef.current.get(parentId);
    if (local) return local;
    const remote = childrenErrorMapRef.current[parentId];
    if (!remote) return null;
    return typeof remote === "string" ? remote : "Failed to load children.";
  });

  const markChildrenError = useStableCallback((parentId, message) => {
    if (!parentId) return;
    localErrorRef.current.set(
      parentId,
      typeof message === "string" && message
        ? message
        : "Failed to load children."
    );
  });

  const clearChildrenError = useStableCallback((parentId) => {
    if (!parentId) return;
    localErrorRef.current.delete(parentId);
  });

  /* =======================================================
     SEARCH  (stable)
     Case-insensitive filtering for searchable dropdowns.
  ======================================================= */
  const searchRoots = useStableCallback((query) => {
    return filterOptions(rootOptions, query);
  });

  const searchChildren = useStableCallback((parentId, query) => {
    const options = subcategoryOptions(parentId);
    return filterOptions(options, query);
  });

  /* =======================================================
     PREFETCH  (stable)
     Warms the cache for several parent ids in one call.
  ======================================================= */
  const prefetchChildren = useStableCallback((ids) => {
    if (!Array.isArray(ids)) return;
    for (const id of ids) loadChildren(id);
  });

  /* =======================================================
     CHAIN VALIDATION  (stable)
     Verifies category → subcategory → sub-subcategory
     belongs together.
  ======================================================= */
  const isValidSelection = useStableCallback((category, subcategory, subSub) => {
    if (!category) return false;
    if (!subcategory) return true;

    const subs = subcategoryOptions(category);
    if (!subs.some((o) => String(o.value) === String(subcategory))) return false;

    if (!subSub) return true;
    const subSubs = subSubcategoryOptions(category, subcategory);
    return subSubs.some((o) => String(o.value) === String(subSub));
  });

  /* =======================================================
     CLEAR CACHE  (stable)
     Wipes the attempted lock and local error map. Useful
     when switching product types. Redux-owned error/children
     maps are NOT touched — the slice owns those.
  ======================================================= */
  const clearCache = useStableCallback(() => {
    attemptedRef.current.clear();
    localErrorRef.current.clear();
  });

  /* ---- Expose ---- */
  return {
    /* root list */
    rootOptions,
    rootsLoading,
    rootsLoaded,
    rootOptionsFor,

    /* children management */
    loadChildren,
    retryChildren,
    refreshChildren,
    prefetchChildren,

    /* options */
    subcategoryOptions,
    subSubcategoryOptions,

    /* loading flags */
    isSubcategoryLoading,
    isSubSubcategoryLoading,

    /* error flag + setters */
    hasChildrenError,
    getChildrenError,
    markChildrenError,
    clearChildrenError,

    /* search */
    searchRoots,
    searchChildren,

    /* validation */
    isValidSelection,

    /* cache */
    clearCache,
  };
}

export default useCategories;