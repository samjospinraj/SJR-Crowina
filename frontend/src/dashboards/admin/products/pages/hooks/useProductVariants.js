/* =========================================================
   src/pages/seller/product/hooks/useProductVariants.js
   Unlimited variants + duplicate SKU guard
   ---------------------------------------------------------
   FIXES IN THIS REVISION
   ---------------------------------------------------------
   • duplicate() reads the source from the functional updater
     so the callback doesn't depend on the `variants` prop.
   • The fresh id is generated inside the updater and returned
     via a stable closure variable.
========================================================= */

import { useCallback, useMemo, useRef } from "react";

import { createEmptyVariant } from "../components/utils/productInitialState";

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MAX_SKU_SUFFIX_ATTEMPTS = 1000;

const asArray = (value) => (Array.isArray(value) ? value : []);

const normalizeSku = (value) =>
  typeof value === "string" ? value.trim().toUpperCase() : "";

const makeUniqueSku = (baseSku, taken) => {
  const base = normalizeSku(baseSku);
  if (!base) return "";

  const first = `${base}-COPY`;
  if (!taken.has(first)) return first;

  for (let n = 2; n <= MAX_SKU_SUFFIX_ATTEMPTS; n += 1) {
    const candidate = `${base}-COPY-${n}`;
    if (!taken.has(candidate)) return candidate;
  }

  return `${base}-COPY-${Date.now()}`;
};

export function useProductVariants(variants, setVariants) {
  const list = asArray(variants);
  const variantsRef = useRef(list);
  variantsRef.current = list;

  const add = useCallback(() => {
    const next = createEmptyVariant();
    const nextId = next?.id ?? null;
    setVariants((prev) => [...asArray(prev), next]);
    return nextId;
  }, [setVariants]);

  const update = useCallback((id, key, value) => {
    if (typeof id !== "string" || id.length === 0) return;
    if (typeof key !== "string" || key.length === 0) return;
    if (FORBIDDEN_KEYS.has(key)) return;
    setVariants((prev) =>
      asArray(prev).map((variant) =>
        variant.id === id ? { ...variant, [key]: value } : variant
      )
    );
  }, [setVariants]);

  const updateMany = useCallback((id, patch) => {
    if (typeof id !== "string" || id.length === 0) return;
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) return;

    const safePatch = {};
    for (const [key, value] of Object.entries(patch)) {
      if (FORBIDDEN_KEYS.has(key)) continue;
      safePatch[key] = value;
    }
    if (Object.keys(safePatch).length === 0) return;

    setVariants((prev) =>
      asArray(prev).map((variant) =>
        variant.id === id ? { ...variant, ...safePatch } : variant
      )
    );
  }, [setVariants]);

  const remove = useCallback((id) => {
    if (typeof id !== "string" || id.length === 0) return;
    setVariants((prev) => {
      const current = asArray(prev);
      if (!current.some((v) => v.id === id)) return prev;
      return current.filter((variant) => variant.id !== id);
    });
  }, [setVariants]);

  /* ✅ FIX: id returned synchronously via closure */
  const duplicate = useCallback((id) => {
    if (typeof id !== "string" || id.length === 0) return null;

    let freshId = null;

    setVariants((prev) => {
      const arr = asArray(prev);
      const sourceIndex = arr.findIndex((v) => v.id === id);
      if (sourceIndex === -1) return prev;

      const source = arr[sourceIndex];

      const fresh = createEmptyVariant();
      freshId = fresh?.id ?? null;

      const taken = new Set();
      for (let i = 0; i < arr.length; i += 1) {
        if (i === sourceIndex) continue;
        const sku = normalizeSku(arr[i]?.sku);
        if (sku) taken.add(sku);
      }

      const uniqueSku = makeUniqueSku(source?.sku, taken);

      const clone = {
        ...fresh,
        ...source,
        ...(freshId !== null ? { id: freshId } : {}),
        name: source?.name ? `${source.name} (Copy)` : "",
        sku: uniqueSku,
      };

      const next = [...arr];
      next.splice(sourceIndex + 1, 0, clone);
      return next;
    });

    return freshId;
  }, [setVariants]);

  const move = useCallback((fromIndex, toIndex) => {
    if (!Number.isInteger(fromIndex) || !Number.isInteger(toIndex)) return;
    setVariants((prev) => {
      const arr = asArray(prev);
      if (
        fromIndex < 0 || fromIndex >= arr.length ||
        toIndex < 0 || toIndex >= arr.length ||
        fromIndex === toIndex
      ) return prev;
      const next = [...arr];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, [setVariants]);

  const replaceAll = useCallback((next) => {
    if (!Array.isArray(next)) return;
    setVariants(next);
  }, [setVariants]);

  const clear = useCallback(() => {
    setVariants((prev) => (asArray(prev).length === 0 ? prev : []));
  }, [setVariants]);

  const find = useCallback((id) => {
    if (typeof id !== "string" || id.length === 0) return null;
    return variantsRef.current.find((v) => v.id === id) ?? null;
  }, []);

  const count = list.length;

  const duplicateSkus = useMemo(() => {
    const seen = new Map();
    const dupes = [];
    list.forEach((variant, index) => {
      const sku = normalizeSku(variant?.sku);
      if (!sku) return;
      if (seen.has(sku)) {
        dupes.push({
          sku,
          firstIndex: seen.get(sku),
          duplicateIndex: index,
        });
      } else {
        seen.set(sku, index);
      }
    });
    return dupes;
  }, [list]);

  return {
    add, update, updateMany, remove, duplicate,
    move, replaceAll, clear, find,
    count, duplicateSkus,
  };
}

export default useProductVariants;