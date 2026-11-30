/* =========================================================
   src/dashboards/seller/products/pages/hooks/useProductValidation.js
   Validation orchestrator — safe, stable, scoped.
   ---------------------------------------------------------
   ✔ Named export useProductValidation (matches AddProduct.jsx)
   ✔ Default export too (belt-and-braces)
   ✔ Does NOT depend on any other hook
   ✔ validate() identity is STABLE (refs, not dep churn)
   ✔ clearError() keeps errors{} and list[] in sync
   ✔ scoped(prefix) values are memoized per prefix
   ✔ Unmount-safe
   ✔ reset() wipes all validation state
   ✔ validateField(path) for on-blur validation
   ---------------------------------------------------------
   ASSUMPTION: validateProduct() is synchronous. If it ever
   becomes async, add a run-token race guard before
   committing state.
========================================================= */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  scopeErrors,
  validateProduct,
} from "../components/utils/productValidation";

/* =========================================================
   CONSTANTS
========================================================= */

const EMPTY_OBJECT = Object.freeze({});
const EMPTY_ARRAY = Object.freeze([]);

/* =========================================================
   INTERNAL HELPERS
========================================================= */

/**
 * Extract a stable "path key" from an error entry.
 * validateProduct's list items look like:
 *   { path, message, code?, ... }
 * Some validators may use `field` instead. Normalize.
 */
const getErrorPath = (entry) => {
  if (!entry || typeof entry !== "object") return null;
  const p = entry.path ?? entry.field ?? null;
  return typeof p === "string" && p.length > 0 ? p : null;
};

/**
 * Does `errorPath` belong to the given `targetPath`?
 * True when:
 *   • errorPath === targetPath
 *   • errorPath starts with `${targetPath}.` or `${targetPath}[`
 */
const pathMatches = (errorPath, targetPath) => {
  if (typeof errorPath !== "string" || typeof targetPath !== "string") {
    return false;
  }
  if (errorPath === targetPath) return true;
  if (errorPath.startsWith(`${targetPath}.`)) return true;
  if (errorPath.startsWith(`${targetPath}[`)) return true;
  return false;
};

/* =========================================================
   HOOK
========================================================= */

export function useProductValidation({ form, media } = {}) {
  /* ---- State ---- */
  const [errors, setErrors] = useState(EMPTY_OBJECT);
  const [list, setList] = useState(EMPTY_ARRAY);
  const [modalOpen, setModalOpen] = useState(false);

  /* ---- Refs mirror the latest inputs (stable callbacks) ---- */
  const formRef = useRef(form);
  const mediaRef = useRef(media);
  const mountedRef = useRef(false);

  formRef.current = form;
  mediaRef.current = media;

  /* ---- Mount lifecycle ---- */
  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  /* =======================================================
     RUN FULL VALIDATION
     ---------------------------------------------------------
     Identity is STABLE — reads form/media from refs, so
     consumers can safely put `validate` in effect deps.
  ======================================================= */
  const validate = useCallback(() => {
    const result = validateProduct({
      form: formRef.current,
      media: mediaRef.current,
    });

    const nextErrors =
      result && typeof result.errors === "object" && result.errors !== null
        ? result.errors
        : EMPTY_OBJECT;

    const nextList = Array.isArray(result?.list)
      ? result.list
      : EMPTY_ARRAY;

    const isValid = Boolean(result?.isValid);

    if (mountedRef.current) {
      setErrors(nextErrors);
      setList(nextList);
      setModalOpen(!isValid);
    }

    return {
      errors: nextErrors,
      list: nextList,
      isValid,
    };
  }, []);

  /* =======================================================
     VALIDATE A SINGLE PATH
     ---------------------------------------------------------
     Runs the full synchronous validation, then MERGES only
     the errors belonging to `path` (and its descendants)
     into the current state. All other errors are preserved.
     Also prunes stale entries from `list` for that path.
  ======================================================= */
  const validateField = useCallback(
    (path) => {
      if (typeof path !== "string" || path.length === 0) {
        return { errors: EMPTY_OBJECT, list: EMPTY_ARRAY, isValid: true };
      }

      const result = validateProduct({
        form: formRef.current,
        media: mediaRef.current,
      });

      const freshErrors =
        result && typeof result.errors === "object" && result.errors !== null
          ? result.errors
          : EMPTY_OBJECT;

      const freshList = Array.isArray(result?.list)
        ? result.list
        : EMPTY_ARRAY;

      /* Partition: which of the fresh errors belong to `path`? */
      const scopedFreshErrors = {};
      for (const [key, value] of Object.entries(freshErrors)) {
        if (pathMatches(key, path)) {
          scopedFreshErrors[key] = value;
        }
      }

      const scopedFreshList = freshList.filter((entry) =>
        pathMatches(getErrorPath(entry), path)
      );

      if (!mountedRef.current) {
        return {
          errors: scopedFreshErrors,
          list: scopedFreshList,
          isValid: Object.keys(scopedFreshErrors).length === 0,
        };
      }

      setErrors((prev) => {
        const next = { ...prev };

        /* Remove existing errors for this path */
        for (const key of Object.keys(next)) {
          if (pathMatches(key, path)) delete next[key];
        }

        /* Merge in fresh ones */
        for (const [key, value] of Object.entries(scopedFreshErrors)) {
          next[key] = value;
        }

        return next;
      });

      setList((prev) => {
        const kept = prev.filter(
          (entry) => !pathMatches(getErrorPath(entry), path)
        );
        return kept.length === 0 && scopedFreshList.length === 0
          ? EMPTY_ARRAY
          : [...kept, ...scopedFreshList];
      });

      return {
        errors: scopedFreshErrors,
        list: scopedFreshList,
        isValid: Object.keys(scopedFreshErrors).length === 0,
      };
    },
    []
  );

  /* =======================================================
     CLEAR A SINGLE FIELD ERROR
     ---------------------------------------------------------
     Removes the error from BOTH `errors` and `list` so the
     modal (which renders from `list`) stays in sync.
  ======================================================= */
  const clearError = useCallback((path) => {
    if (typeof path !== "string" || path.length === 0) return;

    setErrors((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, path)) return prev;
      const next = { ...prev };
      delete next[path];
      return next;
    });

    setList((prev) => {
      const next = prev.filter((entry) => getErrorPath(entry) !== path);
      return next.length === prev.length ? prev : next;
    });
  }, []);

  /* =======================================================
     CLEAR ALL ERRORS
  ======================================================= */
  const clearErrors = useCallback(() => {
    setErrors((prev) =>
      Object.keys(prev).length === 0 ? prev : EMPTY_OBJECT
    );
    setList((prev) => (prev.length === 0 ? prev : EMPTY_ARRAY));
  }, []);

  /* =======================================================
     RESET EVERYTHING
  ======================================================= */
  const reset = useCallback(() => {
    setErrors((prev) =>
      Object.keys(prev).length === 0 ? prev : EMPTY_OBJECT
    );
    setList((prev) => (prev.length === 0 ? prev : EMPTY_ARRAY));
    setModalOpen(false);
  }, []);

  /* =======================================================
     SCOPED ERRORS (memoized per prefix)
     ---------------------------------------------------------
     `scoped(prefix)` returns the same object identity for the
     same (prefix, errors) pair — so consumers can use the
     result in a memo dep without identity churn.
  ======================================================= */
  const scopedCacheRef = useRef(new Map());

  /* Invalidate the cache whenever `errors` changes. */
  useEffect(() => {
    scopedCacheRef.current = new Map();
  }, [errors]);

  const scoped = useCallback(
    (prefix) => {
      const key = typeof prefix === "string" ? prefix : "";
      const cache = scopedCacheRef.current;

      if (cache.has(key)) return cache.get(key);

      const value = scopeErrors(errors, key);
      cache.set(key, value);
      return value;
    },
    [errors]
  );

  /* =======================================================
     MODAL CONTROLS
  ======================================================= */
  const openModal = useCallback(() => setModalOpen(true), []);
  const closeModal = useCallback(() => setModalOpen(false), []);

  /* =======================================================
     DERIVED
  ======================================================= */
  const hasErrors = useMemo(
    () => Object.keys(errors).length > 0,
    [errors]
  );

  const errorCount = useMemo(
    () => (Array.isArray(list) ? list.length : 0),
    [list]
  );

  /* =======================================================
     PUBLIC API
  ======================================================= */
  return {
    /* state */
    errors,
    list,
    modalOpen,
    hasErrors,
    errorCount,

    /* actions */
    validate,
    validateField,
    clearError,
    clearErrors,
    reset,

    /* scoping */
    scoped,

    /* modal */
    openModal,
    closeModal,
  };
}

export default useProductValidation;