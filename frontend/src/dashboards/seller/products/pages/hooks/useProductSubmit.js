/* =========================================================
   src/pages/seller/product/hooks/useProductSubmit.js
   Multi-step save orchestrator WITH pre-flight validation
   ---------------------------------------------------------
   FIXES IN THIS REVISION
   ---------------------------------------------------------
   • Only sends child sections that `payload.sections.*`
     reports as meaningful. Avoids creating empty rows.
   • Documents the orphan-product risk: if the product is
     created but a later step fails, the server row remains.
     Surface `productId` in the return payload so the caller
     can retry or delete.
========================================================= */

import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";

import {
  createProduct,
  addProductMedia,
  saveProductVariants,
  saveProductSpecifications,
  saveProductDetails,
  saveProductUsageSteps,
  saveProductNutrition,
  saveProductShipping,
  saveProductOffer,
  saveProductCoupon,
  saveProductReward,
  saveProductReturnPolicy,
  saveProductWarranty,
  saveProductCompliance,
} from "../../../../../redux/seller/store/slices/productSlice";

import { buildProductPayload } from "../components/utils/productPayload";
import { validateProduct } from "../components/utils/productValidation";

const COMPLETE_DISPLAY_MS = 900;

class CancelledError extends Error {
  constructor(message = "Save cancelled.") {
    super(message);
    this.name = "CancelledError";
    this.cancelled = true;
  }
}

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

const hasText = (v) => typeof v === "string" && v.trim() !== "";
const hasRows = (v) => Array.isArray(v) && v.length > 0;
const safeArray = (v) => (Array.isArray(v) ? v : []);
const safeObject = (v) =>
  v && typeof v === "object" && !Array.isArray(v) ? v : {};

export function useProductSubmit() {
  const dispatch = useDispatch();

  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [step, setStep] = useState("");
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [mediaFailures, setMediaFailures] = useState([]);

  const abortRef = useRef(false);
  const runningRef = useRef(false);
  const timerRef = useRef(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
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
  const safeSetFieldErrors = useCallback((v) => { if (mountedRef.current) setFieldErrors(v); }, []);
  const safeSetMediaFailures = useCallback((v) => { if (mountedRef.current) setMediaFailures(v); }, []);

  const reset = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    abortRef.current = false;
    runningRef.current = false;
    safeSetSubmitting(false);
    safeSetCancelling(false);
    safeSetStep("");
    safeSetPercent(0);
    safeSetError(null);
    safeSetFieldErrors({});
    safeSetMediaFailures([]);
  }, [
    safeSetSubmitting, safeSetCancelling, safeSetStep, safeSetPercent,
    safeSetError, safeSetFieldErrors, safeSetMediaFailures,
  ]);

  const cancel = useCallback(() => {
    if (!runningRef.current) return;
    abortRef.current = true;
    safeSetCancelling(true);
  }, [safeSetCancelling]);

  const assertNotCancelled = useCallback(() => {
    if (abortRef.current) throw new CancelledError();
  }, []);

  const submit = useCallback(
    async ({ form, media, isDraft = false }) => {
      if (runningRef.current) {
        return {
          success: false,
          reason: "already-running",
          error: "A save is already in progress.",
        };
      }

      runningRef.current = true;
      abortRef.current = false;

      safeSetSubmitting(true);
      safeSetCancelling(false);
      safeSetError(null);
      safeSetFieldErrors({});
      safeSetMediaFailures([]);
      safeSetPercent(0);
      safeSetStep("Validating…");

      const collectedMediaFailures = [];

      try {
        if (!isDraft) {
          const { isValid, errors, list } = validateProduct({ form, media });

          if (!isValid) {
            safeSetFieldErrors(errors || {});
            safeSetSubmitting(false);
            safeSetStep("");
            safeSetPercent(0);
            const firstMessage = list?.[0]?.message || "Please fix the validation errors.";
            safeSetError(firstMessage);
            runningRef.current = false;
            return {
              success: false,
              validation: true,
              errors: errors || {},
              list: list || [],
              error: firstMessage,
            };
          }
        }

        const payload = buildProductPayload({ form, media, isDraft });

        assertNotCancelled();
        safeSetStep("Creating product…");
        safeSetPercent(5);

        const createRes = await dispatch(createProduct(payload.product)).unwrap();
        assertNotCancelled();

        const productId = extractId(createRes);
        if (!productId) {
          throw new Error("Product created but no ID was returned by the server.");
        }

        safeSetPercent(15);

        /* -------------- MEDIA -------------- */
        const mediaItems = [];

        if (media?.mainImage?.src) {
          mediaItems.push({
            type: "MAIN_IMAGE",
            src: media.mainImage.src,
            file: media.mainImage.file,
            isFile: media.mainImage.isFile,
            title: "",
            thumbnail: "",
          });
        }

        for (const g of safeArray(media?.gallery)) {
          if (!g || !g.src) continue;
          mediaItems.push({
            type: "GALLERY_IMAGE",
            src: g.src,
            file: g.file,
            isFile: g.isFile,
            title: "",
            thumbnail: "",
          });
        }

        for (const v of safeArray(media?.videos)) {
          const src = v?.src || v?.url;
          if (!v || !src) continue;
          mediaItems.push({
            type: "VIDEO",
            src,
            file: v.file,
            isFile: v.isFile,
            title: v.title || "",
            thumbnail: v.thumbnailUrl || v.thumbnail || "",
          });
        }

        if (mediaItems.length > 0) {
          safeSetStep(`Uploading media (0/${mediaItems.length})…`);

          for (let i = 0; i < mediaItems.length; i += 1) {
            assertNotCancelled();
            const item = mediaItems[i];
            const fd = new FormData();
            fd.append("type", item.type);

            if (item.isFile && item.file) {
              fd.append("file", item.file);
            } else if (item.src) {
              fd.append("url", item.src);
            } else {
              continue;
            }

            if (item.title) fd.append("title", item.title);
            /* ✅ backend field is thumbnailUrl */
            if (item.thumbnail) fd.append("thumbnailUrl", item.thumbnail);

            try {
              await dispatch(addProductMedia({ productId, formData: fd })).unwrap();
            } catch (mediaError) {
              collectedMediaFailures.push({
                index: i,
                type: item.type,
                message:
                  mediaError?.message ||
                  mediaError?.toString?.() ||
                  "Media upload failed.",
              });
            }

            safeSetStep(`Uploading media (${i + 1}/${mediaItems.length})…`);
            safeSetPercent(15 + Math.round(((i + 1) / mediaItems.length) * 20));
          }
        }

        if (collectedMediaFailures.length > 0) {
          safeSetMediaFailures(collectedMediaFailures);
        }

        assertNotCancelled();
        safeSetPercent(35);

        /* -------------- VARIANTS -------------- */
        if (hasRows(payload.variants)) {
          assertNotCancelled();
          safeSetStep("Saving variants…");
          await dispatch(
            saveProductVariants({
              productId,
              variants: payload.variants.map(({ id, ...v }) => v),
            })
          ).unwrap();
        }

        assertNotCancelled();
        safeSetPercent(45);

        /* -------------- SPECIFICATIONS -------------- */
        if (hasRows(payload.specifications)) {
          assertNotCancelled();
          safeSetStep("Saving specifications…");
          await dispatch(
            saveProductSpecifications({
              productId,
              specifications: payload.specifications,
            })
          ).unwrap();
        }

        assertNotCancelled();
        safeSetPercent(52);

        /* -------------- DETAILS -------------- */
        if (payload.sections?.details) {
          assertNotCancelled();
          safeSetStep("Saving product details…");
          await dispatch(
            saveProductDetails({ productId, details: payload.details })
          ).unwrap();
        }

        /* -------------- USAGE STEPS -------------- */
        if (hasRows(payload.usageSteps)) {
          assertNotCancelled();
          safeSetStep("Saving usage steps…");
          await dispatch(
            saveProductUsageSteps({
              productId,
              usageSteps: payload.usageSteps,
            })
          ).unwrap();
        }

        assertNotCancelled();
        safeSetPercent(60);

        /* -------------- NUTRITION -------------- */
        if (payload.sections?.nutrition) {
          assertNotCancelled();
          safeSetStep("Saving nutrition…");
          await dispatch(
            saveProductNutrition({
              productId,
              nutrition: payload.nutrition,
            })
          ).unwrap();
        }

        assertNotCancelled();
        safeSetPercent(68);

        /* -------------- SHIPPING -------------- */
        if (payload.sections?.shipping) {
          assertNotCancelled();
          safeSetStep("Saving shipping…");
          await dispatch(
            saveProductShipping({
              productId,
              shipping: payload.shipping,
            })
          ).unwrap();
        }

        assertNotCancelled();
        safeSetPercent(74);

        /* -------------- OFFER / COUPON / REWARD -------------- */
        if (payload.sections?.offer && payload.offer) {
          assertNotCancelled();
          safeSetStep("Saving offer…");
          await dispatch(
            saveProductOffer({ productId, offer: payload.offer })
          ).unwrap();
        }

        if (payload.sections?.coupon && payload.coupon) {
          assertNotCancelled();
          safeSetStep("Saving coupon…");
          await dispatch(
            saveProductCoupon({ productId, coupon: payload.coupon })
          ).unwrap();
        }

        if (payload.sections?.reward && payload.reward) {
          assertNotCancelled();
          safeSetStep("Saving reward coins…");
          await dispatch(
            saveProductReward({ productId, reward: payload.reward })
          ).unwrap();
        }

        assertNotCancelled();
        safeSetPercent(82);

        /* -------------- RETURN POLICY -------------- */
        if (payload.sections?.returnPolicy) {
          assertNotCancelled();
          safeSetStep("Saving return policy…");
          await dispatch(
            saveProductReturnPolicy({
              productId,
              returnPolicy: payload.returnPolicy,
            })
          ).unwrap();
        }

        assertNotCancelled();
        safeSetPercent(88);

        /* -------------- WARRANTY -------------- */
        if (payload.sections?.warranty) {
          assertNotCancelled();
          safeSetStep("Saving warranty…");
          await dispatch(
            saveProductWarranty({
              productId,
              warranty: payload.warranty,
            })
          ).unwrap();
        }

        assertNotCancelled();
        safeSetPercent(94);

        /* -------------- COMPLIANCE -------------- */
        if (payload.sections?.compliance) {
          assertNotCancelled();
          safeSetStep("Saving compliance…");
          await dispatch(
            saveProductCompliance({
              productId,
              compliance: payload.compliance,
            })
          ).unwrap();
        }

        safeSetPercent(100);
        safeSetStep("Complete");

        runningRef.current = false;

        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          if (!mountedRef.current) return;
          setSubmitting(false);
          setStep("");
          setPercent(0);
        }, COMPLETE_DISPLAY_MS);

        return {
          success: true,
          productId,
          mediaFailures: collectedMediaFailures,
        };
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
          typeof err === "string" ? err : err?.message || "Failed to save product.";
        safeSetError(message);
        safeSetSubmitting(false);
        safeSetCancelling(false);
        safeSetStep("");
        safeSetPercent(0);
        return {
          success: false,
          cancelled: false,
          error: message,
          mediaFailures: collectedMediaFailures,
        };
      }
    },
    [
      dispatch, assertNotCancelled,
      safeSetSubmitting, safeSetCancelling, safeSetStep, safeSetPercent,
      safeSetError, safeSetFieldErrors, safeSetMediaFailures,
    ]
  );

  return {
    submit, cancel, reset,
    submitting, cancelling,
    step, percent, error, fieldErrors, mediaFailures,
  };
}

export default useProductSubmit;