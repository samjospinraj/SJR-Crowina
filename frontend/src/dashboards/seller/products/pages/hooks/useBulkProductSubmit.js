/* =========================================================
   src/pages/seller/product/hooks/useBulkProductSubmit.js
   Bulk create orchestrator — validate → POST /bulk → attach media
   ---------------------------------------------------------
   FIXES IN THIS REVISION
   ---------------------------------------------------------
   • attachMedia reads `thumbnailUrl` (backend field name).
========================================================= */

import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";

import {
  createProductsBulk,
  addProductMedia,
} from "../../../../../redux/seller/slices/productSlice";

import {
  buildBulkProductPayload,
  mapBulkResponse,
} from "../components/utils/productBulkPayload";
import { validateBulkProducts } from "../components/utils/productBulkValidation";

const COMPLETE_DISPLAY_MS = 900;

class CancelledError extends Error {
  constructor(message = "Bulk submit cancelled.") {
    super(message);
    this.name = "CancelledError";
    this.cancelled = true;
  }
}

const safeArray = (v) => (Array.isArray(v) ? v : []);

const extractId = (response) => {
  if (!response || typeof response !== "object") return null;
  const data = response.data ?? response;
  return (
    data?.id || data?._id ||
    data?.product?.id || data?.product?._id ||
    data?.data?.id || data?.data?._id ||
    data?.data?.product?.id || data?.data?.product?._id ||
    null
  );
};

const isFileLike = (value) =>
  typeof File !== "undefined" && value instanceof File;

const isBlobLike = (value) =>
  typeof Blob !== "undefined" && value instanceof Blob;

export function useBulkProductSubmit() {
  const dispatch = useDispatch();

  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [step, setStep] = useState("");
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState(null);
  const [rowErrors, setRowErrors] = useState([]);
  const [flatErrors, setFlatErrors] = useState([]);
  const [result, setResult] = useState(null);

  const abortTokenRef = useRef(null);
  const runningRef = useRef(false);
  const timerRef = useRef(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortTokenRef.current = { aborted: true };
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const safeSetSubmitting = useCallback((v) => { if (mountedRef.current) setSubmitting(v); }, []);
  const safeSetCancelling = useCallback((v) => { if (mountedRef.current) setCancelling(v); }, []);
  const safeSetStep = useCallback((v) => { if (mountedRef.current) setStep(v); }, []);
  const safeSetPercent = useCallback((v) => { if (mountedRef.current) setPercent(v); }, []);
  const safeSetError = useCallback((v) => { if (mountedRef.current) setError(v); }, []);
  const safeSetRowErrors = useCallback((v) => { if (mountedRef.current) setRowErrors(v); }, []);
  const safeSetFlatErrors = useCallback((v) => { if (mountedRef.current) setFlatErrors(v); }, []);
  const safeSetResult = useCallback((v) => { if (mountedRef.current) setResult(v); }, []);

  const reset = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    abortTokenRef.current = { aborted: true };
    runningRef.current = false;
    safeSetSubmitting(false);
    safeSetCancelling(false);
    safeSetStep("");
    safeSetPercent(0);
    safeSetError(null);
    safeSetRowErrors([]);
    safeSetFlatErrors([]);
    safeSetResult(null);
  }, [
    safeSetSubmitting, safeSetCancelling, safeSetStep, safeSetPercent,
    safeSetError, safeSetRowErrors, safeSetFlatErrors, safeSetResult,
  ]);

  const cancel = useCallback(() => {
    if (!runningRef.current) return;
    if (abortTokenRef.current) abortTokenRef.current.aborted = true;
    safeSetCancelling(true);
  }, [safeSetCancelling]);

  const assertNotCancelled = (token) => {
    if (token && token.aborted) throw new CancelledError();
  };

  const submit = useCallback(
    async ({
      forms,
      mediaList = [],
      isDraft = false,
      skipValidation = false,
    } = {}) => {
      if (runningRef.current) {
        return {
          success: false,
          reason: "already-running",
          error: "A bulk submit is already in progress.",
        };
      }

      const safeForms = safeArray(forms);

      if (safeForms.length === 0) {
        const message = "No rows to submit.";
        safeSetError(message);
        return { success: false, error: message };
      }

      const token = { aborted: false };
      abortTokenRef.current = token;
      runningRef.current = true;

      safeSetSubmitting(true);
      safeSetCancelling(false);
      safeSetError(null);
      safeSetRowErrors([]);
      safeSetFlatErrors([]);
      safeSetResult(null);
      safeSetPercent(0);
      safeSetStep("Validating rows…");

      try {
        if (!skipValidation) {
          const validation = validateBulkProducts({ forms: safeForms, mediaList });

          if (!validation?.isValid) {
            const rows = safeArray(validation?.rows);
            const flatList = safeArray(validation?.flatList);

            safeSetRowErrors(rows);
            safeSetFlatErrors(flatList);

            const message =
              validation?.firstMessage ||
              `${flatList.length} validation issue(s) across ${safeForms.length} row(s).`;

            safeSetSubmitting(false);
            safeSetStep("");
            safeSetPercent(0);
            safeSetError(message);
            runningRef.current = false;

            return {
              success: false,
              validation: true,
              rows,
              flatList,
              error: message,
            };
          }
        }

        assertNotCancelled(token);

        const builtPayload = buildBulkProductPayload({
          forms: safeForms, mediaList, isDraft,
        });

        const items = safeArray(builtPayload?.items);
        const products = safeArray(builtPayload?.products);

        if (products.length === 0) {
          throw new Error("Bulk payload builder produced no products.");
        }

        safeSetStep(`Creating ${products.length} product(s)…`);
        safeSetPercent(10);

        const bulkRes = await dispatch(createProductsBulk(products)).unwrap();
        assertNotCancelled(token);

        const mapped = mapBulkResponse(bulkRes);
        safeSetPercent(60);

        const createdRows = safeArray(mapped?.created);
        const withMedia = [];
        const denom = Math.max(createdRows.length, 1);

        for (let i = 0; i < createdRows.length; i += 1) {
          assertNotCancelled(token);

          const row = createdRows[i];
          const productId =
            extractId(row) ||
            extractId(row?.product) ||
            row?.id ||
            row?.productId ||
            null;

          if (!productId) {
            withMedia.push({
              row, productId: null,
              mediaAttached: 0, mediaFailed: 0, mediaErrors: [],
            });
            safeSetPercent(60 + Math.round(((i + 1) / denom) * 35));
            safeSetStep(`Skipped media for product ${i + 1}/${createdRows.length} (no id)…`);
            continue;
          }

          const sourceIndex =
            typeof row?.index === "number"
              ? row.index
              : typeof row?.originalIndex === "number"
              ? row.originalIndex
              : i;

          const media =
            mediaList?.[sourceIndex] ??
            items?.[sourceIndex]?.media ??
            null;

          const attachResult = await attachMedia({
            dispatch, productId, media, token,
          });

          withMedia.push({
            row, productId,
            mediaAttached: attachResult.attached,
            mediaFailed: attachResult.failed,
            mediaErrors: attachResult.errors,
          });

          safeSetPercent(60 + Math.round(((i + 1) / denom) * 35));
          safeSetStep(`Attached media for product ${i + 1}/${createdRows.length}…`);
        }

        safeSetPercent(100);
        safeSetStep("Complete");

        const finalResult = {
          success: true,
          created: withMedia,
          failed: safeArray(mapped?.failed),
          createdCount: Number(mapped?.createdCount) || withMedia.length,
          failedCount: Number(mapped?.failedCount) || safeArray(mapped?.failed).length,
          total:
            Number(mapped?.total) ||
            withMedia.length + safeArray(mapped?.failed).length,
          message:
            typeof mapped?.message === "string" ? mapped.message : "",
        };

        safeSetResult(finalResult);

        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          if (!mountedRef.current) return;
          setSubmitting(false);
          setStep("");
          setPercent(0);
        }, COMPLETE_DISPLAY_MS);

        runningRef.current = false;
        return finalResult;
      } catch (err) {
        if (err instanceof CancelledError || err?.cancelled) {
          runningRef.current = false;
          safeSetSubmitting(false);
          safeSetCancelling(false);
          safeSetStep("");
          safeSetPercent(0);
          safeSetError(null);
          return { success: false, cancelled: true, error: null };
        }

        runningRef.current = false;
        const message =
          typeof err === "string" ? err : err?.message || "Failed to bulk create products.";
        safeSetError(message);
        safeSetSubmitting(false);
        safeSetCancelling(false);
        safeSetStep("");
        safeSetPercent(0);
        return { success: false, error: message };
      }
    },
    [
      dispatch,
      safeSetSubmitting, safeSetCancelling, safeSetStep, safeSetPercent,
      safeSetError, safeSetRowErrors, safeSetFlatErrors, safeSetResult,
    ]
  );

  return {
    submit, cancel, reset,
    submitting, cancelling,
    step, percent, error,
    rowErrors, flatErrors, result,
  };
}

/* =========================================================
   MEDIA ATTACHMENT HELPER
========================================================= */

async function attachMedia({ dispatch, productId, media, token = null }) {
  const result = { attached: 0, failed: 0, errors: [] };

  if (!media || typeof media !== "object") return result;
  if (!productId) return result;

  const items = [];

  if (media.mainImage?.src) {
    items.push({
      type: "MAIN_IMAGE",
      src: media.mainImage.src,
      file: media.mainImage.file,
      isFile: media.mainImage.isFile,
    });
  }

  for (const g of safeArray(media.gallery)) {
    if (!g) continue;
    items.push({
      type: "GALLERY_IMAGE",
      src: g?.src, file: g?.file, isFile: g?.isFile,
    });
  }

  for (const v of safeArray(media.videos)) {
    if (!v) continue;
    items.push({
      type: "VIDEO",
      src: v?.src || v?.url,
      file: v?.file,
      isFile: v?.isFile,
      title: v?.title,
      /* ✅ backend field is thumbnailUrl */
      thumbnail: v?.thumbnailUrl || v?.thumbnail,
    });
  }

  if (items.length === 0) return result;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];

    if (token && token.aborted) throw new CancelledError();

    if (typeof item.type !== "string" || item.type.trim() === "") {
      result.failed += 1;
      result.errors.push(`Item ${i}: missing media type.`);
      continue;
    }

    const fd = new FormData();
    fd.append("type", item.type);

    const hasRealFile =
      item.isFile &&
      item.file &&
      (isFileLike(item.file) || isBlobLike(item.file));

    if (hasRealFile) {
      fd.append("file", item.file);
    } else if (item.src) {
      fd.append("url", item.src);
    } else {
      result.failed += 1;
      result.errors.push(`Item ${i}: no file or URL.`);
      continue;
    }

    if (item.title) fd.append("title", item.title);
    if (item.thumbnail) fd.append("thumbnailUrl", item.thumbnail);

    try {
      await dispatch(addProductMedia({ productId, formData: fd })).unwrap();
      result.attached += 1;
    } catch (err) {
      result.failed += 1;
      result.errors.push(
        `Item ${i}: ${err?.message || err?.toString?.() || "upload failed"}`
      );
    }
  }

  return result;
}

export { attachMedia };
export default useBulkProductSubmit;