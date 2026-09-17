"use strict";

/* =========================================================================
   CategoryImageSection — "Canvas + Guard" redesign
   -------------------------------------------------------------------------
   NEW
   • Client-side dimension validation (25 MP limit matches backend)
   • Uses createImageBitmap() for off-thread decoding when available
   • Shows real dimensions in the file chip:  4000 × 6000 · 2.4 MB
   • Near-limit warnings at 20 MP (amber) before the hard limit (red)
   • Friendly, actionable error messages with "Choose another" CTA
   • Drag & drop, dynamic copy, hover shine — all preserved
   • Faster: memoized, module-level cache, CSS-only animations,
     single style tag, zero timers
   • Responsive: mobile stacked → desktop split, only `sm:` / `lg:`
   ========================================================================= */

import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/* =========================================================
   CONFIG
========================================================= */

const MAX_FILE_MB = 5;
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;

/* Must mirror the backend limit (25,000,000 pixels). */
const MAX_PIXELS = 25_000_000;
const WARN_PIXELS = 20_000_000;

const ACCEPT =
  ".jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif";

const ACCEPT_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-img-section-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes sisEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sisPop {
      from { opacity: 0; transform: scale(.85); }
      to   { opacity: 1; transform: scale(1); }
    }
    @keyframes sisShine {
      0%   { transform: translateX(-160%) skewX(-14deg); opacity: 0; }
      18%  { opacity: .55; }
      46%  { transform: translateX(220%)  skewX(-14deg); opacity: 0; }
      100% { transform: translateX(220%)  skewX(-14deg); opacity: 0; }
    }
    @keyframes sisPing {
      0%   { transform: scale(1);   opacity: .55; }
      100% { transform: scale(1.5); opacity: 0; }
    }
    @keyframes sisWarnPulse {
      0%,100% { box-shadow: 0 0 0 0 rgba(245,158,11,.35); }
      50%     { box-shadow: 0 0 0 8px rgba(245,158,11,0); }
    }
    @keyframes sisSpin {
      to { transform: rotate(360deg); }
    }

    .sis-enter { animation: sisEnter .3s cubic-bezier(.22,1,.36,1) both; }
    .sis-pop   { animation: sisPop .26s cubic-bezier(.34,1.56,.64,1) both; }
    .sis-shine { animation: sisShine 5.5s ease-in-out infinite; }
    .sis-ping  { animation: sisPing 1.6s ease-out infinite; }
    .sis-warn  { animation: sisWarnPulse 2s ease-in-out infinite; }
    .sis-spin  { animation: sisSpin .8s linear infinite; }

    @media (prefers-reduced-motion: reduce) {
      .sis-enter, .sis-pop, .sis-shine, .sis-ping, .sis-warn, .sis-spin {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   HELPERS
========================================================= */

const formatBytes = (bytes) => {
  if (!bytes || typeof bytes !== "number") return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const formatPixels = (px) => {
  if (!px || typeof px !== "number") return "";
  if (px >= 1_000_000) return `${(px / 1_000_000).toFixed(1)} MP`;
  if (px >= 1_000) return `${(px / 1_000).toFixed(0)} K`;
  return `${px} px`;
};

const formatDimensions = (width, height) =>
  width && height ? `${width} × ${height}` : "";

/* Synchronous file checks (type + size). */
const validateFileSync = (file) => {
  if (!file || typeof file !== "object") return "";
  const type = (file.type || "").toLowerCase();
  const nameOk = /\.(jpe?g|png|webp|gif)$/i.test(file.name || "");
  if (!ACCEPT_TYPES.has(type) && !nameOk) {
    return "Unsupported file type. Please use JPG, PNG, WEBP or GIF.";
  }
  if (typeof file.size === "number" && file.size > MAX_FILE_BYTES) {
    return `File is too large (${formatBytes(
      file.size
    )}). Maximum allowed is ${MAX_FILE_MB} MB.`;
  }
  return "";
};

/* ---------------- Dimension cache (module-level) ---------------- */

const dimCache = new Map();
const DIM_CACHE_MAX = 30;

const cacheSet = (key, value) => {
  dimCache.set(key, value);
  if (dimCache.size > DIM_CACHE_MAX) {
    dimCache.delete(dimCache.keys().next().value);
  }
};

/* Reads natural dimensions without blocking the main thread when
   `createImageBitmap` is available. Falls back to an off-DOM `<img>`. */
const readImageDimensions = async (file) => {
  if (!file || typeof file !== "object") {
    return { ok: false, reason: "invalid" };
  }

  const key = `${file.name}|${file.size}|${file.lastModified}`;
  const cached = dimCache.get(key);
  if (cached) return cached;

  let width = 0;
  let height = 0;
  let decoded = false;

  /* Fast path: off-thread decode. */
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
      decoded = width > 0 && height > 0;
      bitmap.close?.();
    } catch {
      decoded = false;
    }
  }

  /* Fallback: <img> decode. */
  if (!decoded) {
    decoded = await new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        width = img.naturalWidth;
        height = img.naturalHeight;
        URL.revokeObjectURL(url);
        resolve(width > 0 && height > 0);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(false);
      };
      img.src = url;
    });
  }

  if (!decoded) {
    const result = { ok: false, reason: "decode" };
    cacheSet(key, result);
    return result;
  }

  const pixels = width * height;
  const tooLarge = pixels > MAX_PIXELS;
  const near = !tooLarge && pixels >= WARN_PIXELS;

  const result = {
    ok: !tooLarge,
    width,
    height,
    pixels,
    tooLarge,
    near,
  };

  cacheSet(key, result);
  return result;
};

/* =========================================================
   COMPONENT
========================================================= */

const CategoryImageSection = memo(function CategoryImageSection({
  formData = {},
  imageFile = null,
  imageFailed = false,
  errors = {},
  fieldsDisabled = false,
  formLoading = false,
  canEditCurrentCategory = true,
  fileInputRef,
  onImageChange,
  onRemoveImage,
  onImageError,
  onOpenFilePicker,
}) {
  ensureStyles();

  /* ---------------- SYNC VALIDATION ---------------- */
  const syncError = useMemo(() => validateFileSync(imageFile), [imageFile]);

  /* ---------------- OBJECT URL FOR PREVIEW ---------------- */
  const localPreview = useMemo(() => {
    if (!imageFile || typeof imageFile !== "object") return "";
    try {
      return URL.createObjectURL(imageFile);
    } catch {
      return "";
    }
  }, [imageFile]);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  /* ---------------- ASYNC DIMENSION CHECK ---------------- */
  const [dims, setDims] = useState(null);
  const [dimsChecking, setDimsChecking] = useState(false);
  const dimToken = useRef(0);

  useEffect(() => {
    if (!imageFile || syncError) {
      setDims(null);
      setDimsChecking(false);
      return undefined;
    }

    const token = ++dimToken.current;
    setDimsChecking(true);
    setDims(null);

    let cancelled = false;
    readImageDimensions(imageFile).then((result) => {
      if (cancelled || token !== dimToken.current) return;
      setDims(result);
      setDimsChecking(false);
    });

    return () => {
      cancelled = true;
    };
  }, [imageFile, syncError]);

  /* ---------------- DERIVED ---------------- */
  const existingImage =
    typeof formData?.image === "string" ? formData.image.trim() : "";

  const previewImage = localPreview || existingImage || "";
  const hasImage = Boolean(previewImage) && !imageFailed;

  const uploadDisabled = Boolean(
    fieldsDisabled || formLoading || !canEditCurrentCategory
  );

  /* Error priority: server > sync (type/size) > dimensions */
  const dimensionError = useMemo(() => {
    if (!dims) return "";
    if (dims.reason === "decode") {
      return "We couldn't read this image. Try a different file.";
    }
    if (dims.tooLarge) {
      return `Image dimensions are too large (${formatDimensions(
        dims.width,
        dims.height
      )} · ${formatPixels(dims.pixels)}). Maximum supported is ${formatPixels(
        MAX_PIXELS
      )}. Please resize or choose a smaller image.`;
    }
    return "";
  }, [dims]);

  const errorMessage = errors?.image || syncError || dimensionError;

  const showNearWarning =
    !errorMessage && dims?.near && !dims?.tooLarge && Boolean(imageFile);

  /* ---------------- DRAG STATE ---------------- */
  const [isDragging, setIsDragging] = useState(false);
  const dragDepth = useRef(0);

  const resetDrag = useCallback(() => {
    dragDepth.current = 0;
    setIsDragging(false);
  }, []);

  /* ---------------- HANDLERS ---------------- */
  const handlePreviewError = useCallback(
    (event) => {
      if (event?.currentTarget) event.currentTarget.style.display = "none";
      if (typeof onImageError === "function") onImageError(event);
    },
    [onImageError]
  );

  const handleRemove = useCallback(() => {
    if (uploadDisabled) return;
    if (typeof onRemoveImage === "function") onRemoveImage();
  }, [uploadDisabled, onRemoveImage]);

  const handleOpenPicker = useCallback(() => {
    if (uploadDisabled) return;
    if (typeof onOpenFilePicker === "function") {
      onOpenFilePicker();
      return;
    }
    fileInputRef?.current?.click();
  }, [uploadDisabled, onOpenFilePicker, fileInputRef]);

  const handleDragEnter = useCallback(
    (event) => {
      if (uploadDisabled) return;
      event.preventDefault();
      dragDepth.current += 1;
      if (dragDepth.current === 1) setIsDragging(true);
    },
    [uploadDisabled]
  );

  const handleDragOver = useCallback(
    (event) => {
      if (uploadDisabled) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    },
    [uploadDisabled]
  );

  const handleDragLeave = useCallback(
    (event) => {
      if (uploadDisabled) return;
      event.preventDefault();
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setIsDragging(false);
    },
    [uploadDisabled]
  );

  const handleDrop = useCallback(
    (event) => {
      event.preventDefault();
      resetDrag();
      if (uploadDisabled) return;
      const file = event.dataTransfer?.files?.[0];
      if (!file) return;

      const fakeEvent = {
        target: { files: event.dataTransfer.files, value: "" },
        currentTarget: { files: event.dataTransfer.files, value: "" },
      };
      if (typeof onImageChange === "function") onImageChange(fakeEvent);
    },
    [uploadDisabled, onImageChange, resetDrag]
  );

  useEffect(() => {
    const onWindowDrop = () => resetDrag();
    window.addEventListener("drop", onWindowDrop);
    window.addEventListener("dragend", onWindowDrop);
    return () => {
      window.removeEventListener("drop", onWindowDrop);
      window.removeEventListener("dragend", onWindowDrop);
    };
  }, [resetDrag]);

  /* =======================================================
     DERIVED UI FLAGS
  ======================================================= */

  const hasBlockingError = Boolean(errorMessage);
  const isTooLarge = Boolean(dims?.tooLarge) || Boolean(syncError);

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section className="sis-enter relative isolate overflow-hidden rounded-2xl border border-seller-border bg-seller-surface shadow-seller-xs transition-[border-color,box-shadow] duration-200 ease-out hover:border-seller-gold/40 hover:shadow-seller-sm sm:rounded-3xl">
      {/* Top gold accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] overflow-hidden"
      >
        <span className="absolute inset-0 bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-80" />
        <span className="sis-shine absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-white/70 to-transparent" />
      </span>

      {/* Ambient orbs */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-48 w-48 rounded-full bg-seller-gold/10 blur-3xl sm:h-64 sm:w-64"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-20 h-48 w-48 rounded-full bg-seller-navy/[0.04] blur-3xl"
      />

      {/* =================================================
          HEADER
      ================================================= */}
      <header className="relative flex items-center gap-3 border-b border-seller-border-light bg-seller-cream/60 px-4 py-3.5 backdrop-blur-sm sm:px-6 sm:py-4">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-seller-navy to-seller-navy-light text-seller-gold shadow-[0_6px_16px_rgba(7,29,73,0.22)] sm:h-11 sm:w-11"
        >
          <i className="bi bi-image-fill text-base sm:text-lg" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-extrabold tracking-[-0.01em] text-seller-navy sm:text-[15px]">
              Category Image
            </h2>

            {hasBlockingError ? (
              <span className="sis-pop inline-flex items-center gap-1 rounded-full border border-seller-danger-200 bg-seller-danger-50 px-2 py-0.5 text-[10px] font-bold text-seller-danger-700">
                <i className="bi bi-exclamation-circle-fill text-[10px]" />
                Needs fixing
              </span>
            ) : hasImage ? (
              <span className="sis-pop inline-flex items-center gap-1 rounded-full border border-seller-emerald-200 bg-seller-emerald-50 px-2 py-0.5 text-[10px] font-bold text-seller-emerald-700">
                <i className="bi bi-check-circle-fill text-[10px]" />
                Ready
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full border border-seller-border-light bg-seller-surface-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-seller-muted">
                Optional
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] leading-5 text-seller-muted sm:text-xs">
            Add a clear, high-quality image. Up to {MAX_FILE_MB} MB and{" "}
            {formatPixels(MAX_PIXELS)} pixels.
          </p>
        </div>
      </header>

      {/* =================================================
          CONTENT
      ================================================= */}
      <div className="relative p-4 sm:p-6">
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPT}
          onChange={onImageChange}
          disabled={uploadDisabled}
          className="sr-only"
          aria-label="Choose category image"
        />

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          {/* ============================================
              LEFT — UPLOAD ZONE
          ============================================ */}
          <div className="min-w-0">
            <button
              type="button"
              onClick={handleOpenPicker}
              onDragEnter={handleDragEnter}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              disabled={uploadDisabled}
              aria-label={
                isTooLarge
                  ? "Image too large — choose another file"
                  : hasImage
                  ? "Change category image"
                  : "Choose category image"
              }
              className={[
                "group/up relative flex min-h-52 w-full flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed px-5 py-8 text-center sm:min-h-60 lg:min-h-72",
                "transition-[border-color,background-color,transform,box-shadow] duration-200 ease-out",
                "focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
                uploadDisabled
                  ? "cursor-not-allowed opacity-60"
                  : "cursor-pointer hover:-translate-y-0.5 active:translate-y-0 motion-reduce:transform-none",
                isTooLarge || syncError
                  ? "border-seller-danger-300 bg-seller-danger-50/40"
                  : isDragging
                  ? "border-seller-gold bg-seller-gold-50/70 shadow-[0_14px_40px_rgba(212,175,55,0.2)]"
                  : "border-seller-gold/45 bg-gradient-to-br from-seller-cream via-seller-surface-soft to-seller-surface hover:border-seller-gold hover:shadow-[0_14px_40px_rgba(212,175,55,0.14)]",
              ].join(" ")}
            >
              {/* Soft hover wash */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-br from-seller-gold/0 via-seller-gold/[0.06] to-seller-gold/0 opacity-0 transition-opacity duration-300 group-hover/up:opacity-100"
              />

              {/* Corner sparkle */}
              <i
                aria-hidden="true"
                className="bi bi-stars pointer-events-none absolute right-4 top-4 text-[14px] text-seller-gold/50 transition-transform duration-300 group-hover/up:rotate-12 motion-reduce:transform-none"
              />

              {/* Upload badge */}
              <span
                aria-hidden="true"
                className={[
                  "relative flex h-14 w-14 items-center justify-center rounded-2xl shadow-[0_10px_24px_rgba(7,29,73,0.22)] transition-transform duration-200 ease-out group-hover/up:-translate-y-1 group-hover/up:scale-105 motion-reduce:transform-none sm:h-16 sm:w-16",
                  isTooLarge || syncError
                    ? "bg-gradient-to-br from-seller-danger-500 to-seller-danger-600 text-white"
                    : "bg-gradient-to-br from-seller-navy to-seller-navy-light text-seller-gold",
                ].join(" ")}
              >
                {dimsChecking ? (
                  <span className="sis-spin h-6 w-6 rounded-full border-2 border-white/30 border-t-white sm:h-7 sm:w-7" />
                ) : (
                  <i
                    className={[
                      "text-2xl sm:text-3xl",
                      isTooLarge || syncError
                        ? "bi bi-exclamation-triangle-fill"
                        : isDragging
                        ? "bi bi-download"
                        : "bi bi-cloud-arrow-up-fill",
                    ].join(" ")}
                  />
                )}

                {isDragging && !isTooLarge && !syncError ? (
                  <span
                    aria-hidden="true"
                    className="sis-ping pointer-events-none absolute inset-0 rounded-2xl ring-2 ring-seller-gold/60"
                  />
                ) : null}
              </span>

              {/* Primary label */}
              <span
                className={[
                  "relative mt-4 text-sm font-extrabold sm:text-base",
                  isTooLarge || syncError
                    ? "text-seller-danger-700"
                    : "text-seller-navy",
                ].join(" ")}
              >
                {isTooLarge
                  ? "Image is too large"
                  : syncError
                  ? "Invalid file"
                  : dimsChecking
                  ? "Checking image…"
                  : isDragging
                  ? "Drop to upload"
                  : hasImage
                  ? "Change category image"
                  : "Choose or drop an image"}
              </span>

              {/* Helper text */}
              <span className="relative mt-1 max-w-md text-[11px] leading-5 text-seller-muted sm:text-xs">
                {isTooLarge
                  ? "Pick a smaller image and try again."
                  : syncError
                  ? "Choose a supported image file."
                  : dimsChecking
                  ? "Verifying dimensions, please wait."
                  : isDragging
                  ? "Release to select this file."
                  : "Drag & drop, or click to browse. JPG, PNG, WEBP or GIF."}
              </span>

              {/* Meta row */}
              <span className="relative mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] font-semibold text-seller-gold-700 sm:text-xs">
                <span className="inline-flex items-center gap-1">
                  <i className="bi bi-file-earmark-text" aria-hidden="true" />
                  Max {MAX_FILE_MB} MB
                </span>
                <span
                  aria-hidden="true"
                  className="hidden h-1 w-1 rounded-full bg-seller-gold-300 sm:inline-block"
                />
                <span className="inline-flex items-center gap-1">
                  <i className="bi bi-aspect-ratio" aria-hidden="true" />
                  Up to {formatPixels(MAX_PIXELS)}
                </span>
                <span
                  aria-hidden="true"
                  className="hidden h-1 w-1 rounded-full bg-seller-gold-300 sm:inline-block"
                />
                <span className="inline-flex items-center gap-1">
                  <i className="bi bi-square" aria-hidden="true" />
                  Square recommended
                </span>
              </span>

              {/* Selected file chip with real dimensions */}
              {imageFile?.name && !isDragging ? (
                <span
                  className={[
                    "sis-pop relative mt-4 flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border px-3 py-1.5 text-[10px] font-bold sm:text-xs",
                    isTooLarge || syncError
                      ? "border-seller-danger-200 bg-seller-danger-50 text-seller-danger-700"
                      : showNearWarning
                      ? "border-seller-warning-200 bg-seller-warning-50 text-seller-warning-700"
                      : "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700",
                  ].join(" ")}
                >
                  <i
                    className={[
                      "shrink-0",
                      isTooLarge || syncError
                        ? "bi bi-x-circle-fill"
                        : showNearWarning
                        ? "bi bi-exclamation-circle-fill"
                        : "bi bi-check-circle-fill",
                    ].join(" ")}
                    aria-hidden="true"
                  />
                  <span
                    className="max-w-[140px] truncate sm:max-w-[220px]"
                    title={imageFile.name}
                  >
                    {imageFile.name}
                  </span>

                  {dims?.width && dims?.height ? (
                    <span className="shrink-0 font-medium opacity-80">
                      • {formatDimensions(dims.width, dims.height)}
                    </span>
                  ) : null}

                  {imageFile.size ? (
                    <span className="shrink-0 font-medium opacity-80">
                      • {formatBytes(imageFile.size)}
                    </span>
                  ) : null}
                </span>
              ) : null}
            </button>

            {/* =================================================
                ERROR BANNER
            ================================================= */}
            {errorMessage ? (
              <div
                role="alert"
                className="sis-pop mt-3 flex items-start gap-2 rounded-xl border border-seller-danger-200 bg-seller-danger-50 px-3 py-3 text-xs font-semibold leading-5 text-seller-danger-700"
              >
                <i
                  className="bi bi-exclamation-circle-fill mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p>{errorMessage}</p>
                  {isTooLarge ? (
                    <button
                      type="button"
                      onClick={handleOpenPicker}
                      disabled={uploadDisabled}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-seller-danger-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-seller-danger-700 transition-colors hover:bg-seller-danger-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <i
                        className="bi bi-arrow-repeat text-[11px]"
                        aria-hidden="true"
                      />
                      Choose another image
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* =================================================
                NEAR-LIMIT WARNING
            ================================================= */}
            {showNearWarning ? (
              <div
                role="status"
                className="sis-pop sis-warn mt-3 flex items-start gap-2 rounded-xl border border-seller-warning-200 bg-seller-warning-50 px-3 py-3 text-xs font-semibold leading-5 text-seller-warning-800"
              >
                <i
                  className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  This image is {formatPixels(dims.pixels)} — close to the{" "}
                  {formatPixels(MAX_PIXELS)} limit. Uploading may take a
                  moment.
                </span>
              </div>
            ) : null}
          </div>

          {/* ============================================
              RIGHT — PREVIEW
          ============================================ */}
          <div className="mx-auto w-full max-w-[420px] lg:mx-0 lg:max-w-none">
            <div className="group/pv relative overflow-hidden rounded-2xl border border-seller-border bg-seller-cream shadow-seller-sm transition-[border-color,box-shadow] duration-200 ease-out hover:border-seller-gold/45 hover:shadow-seller-md sm:rounded-3xl">
              <div className="relative aspect-square w-full">
                {hasImage ? (
                  <>
                    <img
                      src={previewImage}
                      alt="Category preview"
                      onError={handlePreviewError}
                      decoding="async"
                      loading="lazy"
                      className="sis-enter h-full w-full object-cover transition-transform duration-500 ease-out group-hover/pv:scale-[1.04] motion-reduce:transform-none motion-reduce:transition-none"
                    />

                    {/* Bottom gradient */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-seller-navy-deep/80 via-seller-navy-deep/25 to-transparent"
                    />

                    {/* Hover shine */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent opacity-0 transition-opacity duration-300 group-hover/pv:opacity-100 group-hover/pv:animate-[sis-shine_1.4s_ease-in-out] motion-reduce:animate-none"
                    />

                    {/* Label */}
                    <div className="pointer-events-none absolute bottom-3 left-4 right-14 min-w-0 sm:bottom-4">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-white sm:text-xs">
                        <i className="bi bi-eye-fill text-[10px]" />
                        Category Preview
                      </span>
                      {dims?.width && dims?.height ? (
                        <span className="mt-0.5 block truncate text-[10px] font-medium text-white/80 sm:text-[11px]">
                          {formatDimensions(dims.width, dims.height)} ·{" "}
                          {formatPixels(dims.pixels)}
                        </span>
                      ) : imageFile ? (
                        <span className="mt-0.5 block truncate text-[10px] font-medium text-white/80 sm:text-[11px]">
                          New image selected
                        </span>
                      ) : null}
                    </div>

                    {/* Remove */}
                    <button
                      type="button"
                      onClick={handleRemove}
                      disabled={uploadDisabled}
                      aria-label="Remove category image"
                      title="Remove image"
                      className="group/rm absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full border border-white/70 bg-white/95 text-seller-danger-600 shadow-lg backdrop-blur-md transition-all duration-200 ease-out hover:scale-105 hover:bg-seller-danger-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-danger-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none sm:h-11 sm:w-11"
                    >
                      <i
                        className="bi bi-trash3-fill text-[15px] transition-transform duration-200 group-hover/rm:scale-110 motion-reduce:transform-none"
                        aria-hidden="true"
                      />
                    </button>
                  </>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                    <span
                      aria-hidden="true"
                      className="flex h-16 w-16 items-center justify-center rounded-2xl border border-seller-border-light bg-white text-seller-gold-700 shadow-seller-xs transition-transform duration-200 ease-out group-hover/pv:scale-105 motion-reduce:transform-none sm:h-20 sm:w-20"
                    >
                      <i
                        className={[
                          "text-2xl sm:text-3xl",
                          imageFailed ? "bi bi-x-octagon" : "bi bi-image",
                        ].join(" ")}
                      />
                    </span>
                    <p className="mt-4 text-sm font-extrabold text-seller-text sm:text-base">
                      {imageFailed ? "Image unavailable" : "No image selected"}
                    </p>
                    <p className="mt-1 max-w-xs text-[11px] leading-5 text-seller-muted sm:text-xs">
                      {imageFailed
                        ? "The selected image could not be displayed. Try another file."
                        : "Your category image preview will appear here."}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Status strip */}
            <div className="mt-3 flex items-center justify-between gap-3 px-1">
              <span className="flex min-w-0 items-center gap-1.5 text-[10px] font-semibold text-seller-muted sm:text-xs">
                <i
                  className={[
                    "bi shrink-0",
                    hasBlockingError
                      ? "bi-exclamation-circle-fill text-seller-danger-500"
                      : dimsChecking
                      ? "bi-arrow-repeat sis-spin text-seller-gold-600"
                      : hasImage
                      ? "bi-shield-check text-seller-emerald-600"
                      : "bi-dot text-seller-muted",
                  ].join(" ")}
                  aria-hidden="true"
                />
                <span className="truncate">
                  {hasBlockingError
                    ? "Fix the issue above to continue"
                    : dimsChecking
                    ? "Checking image…"
                    : imageFile
                    ? "New image ready"
                    : hasImage
                    ? "Current image"
                    : "Awaiting upload"}
                </span>
              </span>

              {hasImage && !hasBlockingError ? (
                <span className="shrink-0 rounded-full border border-seller-gold/25 bg-seller-gold-50 px-2.5 py-1 text-[10px] font-bold text-seller-gold-700">
                  Ready
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
});

export default CategoryImageSection;