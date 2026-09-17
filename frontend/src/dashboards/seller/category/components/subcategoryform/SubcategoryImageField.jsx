"use strict";

/* =========================================================================
   SubcategoryImageField — "Royal Image Vault" (final)
   -------------------------------------------------------------------------
   FIXES
   • Removed non-standard breakpoints (min-[360px]:, min-[480px]:)
   • Removed invalid Tailwind tokens: h-18/w-18, text-seller-gray-*, 
     seller-success-* (not in default config)
   • Replaced every inline animate-[…] custom keyframe with self-contained
     sif* animations injected once per page
   • Preview badge no longer uses bg-black/45 (clashes with the light theme)
   • Removed contradictory grid override on the actions column
   • Extracted + memoized: UploadZone, PreviewPane, InfoSidebar, ErrorBanner
   • Preview image uses loading="lazy" + decoding="async"
   • Object URL lifecycle is now created/revoked by the component itself,
     eliminating the previous race where previewUrlRef could be stale
   • Accept attribute includes both MIME types and dot extensions
   ========================================================================= */

import {
  memo,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-subcategory-image-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes sifEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sifRise {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sifPop {
      from { opacity: 0; transform: scale(.985); }
      to   { opacity: 1; transform: scale(1); }
    }
    @keyframes sifAlert {
      from { opacity: 0; transform: translateY(-3px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sifSpin {
      to { transform: rotate(360deg); }
    }
    @keyframes sifShimmer {
      0%   { background-position: -160% 0; }
      100% { background-position:  260% 0; }
    }

    .sif-enter { animation: sifEnter .22s cubic-bezier(.22,1,.36,1) both; }
    .sif-rise  { animation: sifRise .22s cubic-bezier(.22,1,.36,1) both; }
    .sif-pop   { animation: sifPop .20s cubic-bezier(.22,1,.36,1) both; }
    .sif-alert { animation: sifAlert .22s ease-out both; }
    .sif-spin  { animation: sifSpin .7s linear infinite; }
    .sif-shimmer {
      background-image: linear-gradient(
        90deg,
        transparent 0%,
        rgba(255,255,255,.65) 50%,
        transparent 100%
      );
      background-size: 200% 100%;
      background-repeat: no-repeat;
      animation: sifShimmer 1.4s linear infinite;
    }

    @media (prefers-reduced-motion: reduce) {
      .sif-enter, .sif-rise, .sif-pop,
      .sif-alert, .sif-spin, .sif-shimmer {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   CONSTANTS — frozen at module scope
========================================================= */

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = Object.freeze([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_IMAGE_EXTENSIONS = Object.freeze([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
]);

const ACCEPT_ATTR = [...ALLOWED_IMAGE_TYPES, ...ALLOWED_IMAGE_EXTENSIONS].join(
  ","
);

const ALLOWED_IMAGE_LABEL = "JPG, PNG, WEBP or GIF";

const MAX_SIZE_LABEL = "5 MB";

/* =========================================================
   HELPERS
========================================================= */

const formatFileSize = (bytes = 0) => {
  if (!bytes || typeof bytes !== "number") return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const validateFile = (file) => {
  if (!file) return "Please select an image.";
  const type = String(file.type || "").toLowerCase();
  const name = String(file.name || "").toLowerCase();
  const okType =
    ALLOWED_IMAGE_TYPES.includes(type) ||
    ALLOWED_IMAGE_EXTENSIONS.some((ext) => name.endsWith(ext));
  if (!okType) return `Only ${ALLOWED_IMAGE_LABEL} images are allowed.`;
  if (file.size > MAX_IMAGE_SIZE)
    return `Image size must be ${MAX_SIZE_LABEL} or less.`;
  return "";
};

/* =========================================================
   UPLOAD ZONE — empty state
========================================================= */

const UploadZone = memo(function UploadZone({
  isDragging,
  disabled,
  hasError,
  inputId,
  hintId,
  onOpen,
  onKeyDown,
  onDragEnter,
  onDragOver,
  onDragLeave,
  onDrop,
}) {
  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      aria-labelledby={inputId}
      aria-describedby={hintId}
      onClick={onOpen}
      onKeyDown={onKeyDown}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={[
        "group/up sif-enter relative flex min-h-[210px] w-full cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed px-3 py-8 text-center outline-none",
        "transition-[border-color,background-color,transform] duration-150 ease-out",
        "sm:min-h-[260px] sm:rounded-3xl sm:px-8 sm:py-10",
        "lg:min-h-[290px]",
        "focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
        hasError
          ? "border-seller-danger-400 bg-seller-danger-50/30"
          : isDragging
          ? "scale-[1.005] border-seller-gold bg-seller-gold-50/40 shadow-[0_0_0_4px_rgba(212,175,55,0.10)] motion-reduce:transform-none"
          : "border-seller-border hover:border-seller-gold hover:bg-seller-gold-50/20",
        disabled ? "cursor-not-allowed opacity-60" : "",
      ].join(" ")}
    >
      {/* Static corner glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 h-32 w-32 rounded-full bg-seller-gold-200/25 blur-3xl transition-transform duration-200 group-hover/up:scale-105 motion-reduce:transition-none sm:h-40 sm:w-40"
      />

      <div className="relative flex w-full max-w-lg flex-col items-center">
        {/* Icon bubble */}
        <span
          className={[
            "relative flex h-14 w-14 items-center justify-center rounded-2xl border bg-seller-white text-seller-gold-deep shadow-seller-sm",
            "transition-transform duration-200 motion-reduce:transition-none",
            "sm:h-16 sm:w-16 sm:rounded-3xl",
            isDragging
              ? "scale-[1.05] border-seller-gold motion-reduce:transform-none"
              : "border-seller-gold-200 group-hover/up:-translate-y-0.5 motion-reduce:transform-none",
          ].join(" ")}
        >
          <span
            aria-hidden="true"
            className="absolute inset-1.5 rounded-xl border border-seller-gold-100 sm:rounded-2xl"
          />
          <i
            aria-hidden="true"
            className={[
              "bi relative text-2xl sm:text-3xl",
              isDragging ? "bi-cloud-arrow-down-fill" : "bi-cloud-arrow-up-fill",
            ].join(" ")}
          />
        </span>

        {/* Heading */}
        <h3 className="mt-4 text-sm font-extrabold text-seller-navy sm:mt-5 sm:text-base lg:text-lg">
          {isDragging ? "Drop your image here" : "Upload subcategory image"}
        </h3>

        {/* Description */}
        <p className="mt-1.5 max-w-md text-[11px] leading-5 text-seller-muted sm:text-sm sm:leading-6">
          {isDragging
            ? "Release the file to upload it."
            : "Drag & drop an image here, or click to browse."}
        </p>

        {/* Browse pill */}
        <span className="mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-seller-gold-200 bg-seller-white px-4 py-2 text-xs font-bold text-seller-navy shadow-seller-xs transition-colors duration-150 group-hover/up:border-seller-gold group-hover/up:bg-seller-gold-50 group-hover/up:text-seller-gold-deep sm:mt-5 sm:min-h-11 sm:px-5 sm:text-sm">
          <i className="bi bi-folder2-open" aria-hidden="true" />
          Choose Image
        </span>

        {/* Format hint */}
        <div
          id={hintId}
          className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[10px] font-medium text-seller-muted sm:mt-4 sm:text-[11px]"
        >
          <span className="inline-flex items-center gap-1">
            <i
              aria-hidden="true"
              className="bi bi-file-earmark-image text-seller-gold-deep"
            />
            {ALLOWED_IMAGE_LABEL}
          </span>
          <span aria-hidden="true" className="text-seller-border-dark">•</span>
          <span>Maximum {MAX_SIZE_LABEL}</span>
        </div>
      </div>
    </div>
  );
});

/* =========================================================
   PREVIEW PANE — image with loading/error overlays
========================================================= */

const PreviewPane = memo(function PreviewPane({
  source,
  alt,
  isLoaded,
  isError,
  onLoad,
  onError,
}) {
  return (
    <div className="relative aspect-[4/3] w-full min-w-0 overflow-hidden rounded-xl border border-seller-border bg-seller-cream sm:aspect-video sm:rounded-2xl lg:min-h-[260px]">
      {/* Loading overlay */}
      {!isLoaded && !isError ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-seller-cream">
          <div className="flex flex-col items-center gap-2">
            <span className="sif-spin h-7 w-7 rounded-full border-2 border-seller-gold-200 border-t-seller-gold" />
            <span className="text-[10px] font-semibold text-seller-muted">
              Loading preview…
            </span>
          </div>
        </div>
      ) : null}

      {/* Error overlay */}
      {isError ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-seller-danger-50 px-4 text-center">
          <i
            aria-hidden="true"
            className="bi bi-image text-2xl text-seller-danger-500"
          />
          <span className="text-xs font-semibold text-seller-danger-600">
            Unable to preview this image.
          </span>
        </div>
      ) : null}

      {/* Image */}
      {!isError && source ? (
        <img
          src={source}
          alt={alt}
          loading="lazy"
          decoding="async"
          onLoad={onLoad}
          onError={onError}
          className={[
            "relative h-full w-full object-contain transition-opacity duration-200 ease-out motion-reduce:transition-none",
            isLoaded ? "opacity-100" : "opacity-0",
          ].join(" ")}
        />
      ) : null}

      {/* Preview badge — light theme friendly */}
      <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-seller-gold-200 bg-seller-white/95 px-2.5 py-1 text-[10px] font-bold text-seller-navy shadow-seller-xs backdrop-blur-sm sm:px-3">
        <i aria-hidden="true" className="bi bi-eye text-seller-gold-deep" />
        Preview
      </span>
    </div>
  );
});

/* =========================================================
   INFO SIDEBAR — filename + size + format + actions
========================================================= */

const InfoRow = memo(function InfoRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-seller-muted">{label}</span>
      <strong className="truncate text-seller-text">{value}</strong>
    </div>
  );
});

const InfoSidebar = memo(function InfoSidebar({
  fileName,
  fileFormat,
  fileSize,
  hasFile,
  disabled,
  onReplace,
  onRemove,
}) {
  return (
    <div className="flex min-w-0 flex-col justify-between rounded-xl border border-seller-border bg-seller-white p-3.5 sm:rounded-2xl sm:p-5">
      <div className="min-w-0">
        {/* Ready badge + filename */}
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-seller-emerald-50 text-seller-emerald-600">
            <i aria-hidden="true" className="bi bi-check2-circle text-lg" />
          </span>
          <div className="min-w-0">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-seller-muted sm:text-[10px]">
              Image Ready
            </span>
            <strong
              className="mt-0.5 block truncate text-xs font-extrabold text-seller-navy sm:text-sm"
              title={fileName}
            >
              {fileName}
            </strong>
          </div>
        </div>

        {/* File metadata */}
        {hasFile ? (
          <div className="mt-3.5 space-y-1.5 rounded-xl bg-seller-surface-soft p-3 text-[11px] sm:mt-4 sm:p-3.5 sm:text-xs">
            <InfoRow label="Size" value={fileSize} />
            <InfoRow label="Format" value={fileFormat} />
          </div>
        ) : null}
      </div>

      {/* Actions */}
      <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-1">
        <button
          type="button"
          onClick={onReplace}
          disabled={disabled}
          className="group/rep inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-seller-border bg-seller-white px-4 py-2.5 text-xs font-bold text-seller-navy shadow-seller-xs outline-none transition-[transform,background-color,border-color,color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold hover:bg-seller-gold-50 hover:text-seller-gold-deep focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50 sm:text-sm"
        >
          <i
            aria-hidden="true"
            className="bi bi-arrow-repeat text-sm transition-transform duration-150 group-hover/rep:rotate-180 motion-reduce:transform-none"
          />
          Replace
        </button>

        <button
          type="button"
          onClick={onRemove}
          disabled={disabled}
          className="group/rm inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-seller-danger-100 bg-seller-danger-50 px-4 py-2.5 text-xs font-bold text-seller-danger-600 outline-none transition-[transform,background-color,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-danger-200 hover:bg-seller-danger-100 focus-visible:ring-2 focus-visible:ring-seller-danger-400 focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50 sm:text-sm"
        >
          <i
            aria-hidden="true"
            className="bi bi-trash3 transition-transform duration-150 group-hover/rm:scale-110 motion-reduce:transform-none"
          />
          Remove
        </button>
      </div>
    </div>
  );
});

/* =========================================================
   ERROR BANNER
========================================================= */

const ErrorBanner = memo(function ErrorBanner({ id, message }) {
  if (!message) return null;
  return (
    <div
      id={id}
      role="alert"
      className="sif-alert mt-3 flex items-start gap-2 rounded-xl border border-seller-danger-100 bg-seller-danger-50 px-3 py-2.5 sm:mt-4 sm:px-4 sm:py-3"
    >
      <i
        aria-hidden="true"
        className="bi bi-exclamation-circle-fill mt-0.5 shrink-0 text-sm text-seller-danger-600"
      />
      <span className="min-w-0 text-[11px] font-medium leading-5 text-seller-danger-600 sm:text-sm">
        {message}
      </span>
    </div>
  );
});

/* =========================================================
   FOOTER HINTS — empty state only
========================================================= */

const FooterHints = memo(function FooterHints() {
  return (
    <div className="sif-rise mt-3 flex flex-col gap-2 text-[10px] text-seller-muted sm:flex-row sm:items-center sm:justify-between sm:text-[11px]">
      <span className="inline-flex items-center gap-1.5">
        <i
          aria-hidden="true"
          className="bi bi-shield-check text-seller-emerald-600"
        />
        Image upload is securely validated.
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i
          aria-hidden="true"
          className="bi bi-aspect-ratio text-seller-gold-deep"
        />
        Use a clear, high-quality image.
      </span>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SubcategoryImageField = memo(function SubcategoryImageField({
  imageFile = null,
  imagePreview = "",
  error = "",
  disabled = false,
  onChange,
  onRemove,
}) {
  ensureStyles();

  const inputId = useId();
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  const inputRef = useRef(null);
  const objectUrlRef = useRef("");

  const [isDragging, setIsDragging] = useState(false);
  const [isPreviewLoaded, setIsPreviewLoaded] = useState(false);
  const [isPreviewError, setIsPreviewError] = useState(false);
  const [localError, setLocalError] = useState("");
  const [localPreview, setLocalPreview] = useState("");

  /* ---------------- Derived ---------------- */
  const displayError = error || localError;
  const previewSource = imagePreview || localPreview;
  const hasImage = Boolean(previewSource);
  const hasFile = Boolean(imageFile);

  const fileName = imageFile?.name || (hasImage ? "Current image" : "");
  const fileFormat = imageFile?.type
    ? imageFile.type.split("/").pop().toUpperCase()
    : "";
  const fileSize = imageFile ? formatFileSize(imageFile.size) : "";

  /* ---------------- Object URL lifecycle ---------------- */
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = "";
      }
    };
  }, []);

  /* ---------------- Reset preview state when source changes ---------------- */
  useEffect(() => {
    setIsPreviewLoaded(false);
    setIsPreviewError(false);
  }, [previewSource]);

  /* ---------------- Process a picked/dropped file ---------------- */
  const processFile = useCallback(
    (file) => {
      if (disabled || !file) return;

      setLocalError("");
      setIsPreviewLoaded(false);
      setIsPreviewError(false);

      const err = validateFile(file);
      if (err) {
        setLocalError(err);
        if (inputRef.current) inputRef.current.value = "";
        return;
      }

      /* Revoke previous URL */
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = "";
      }

      const url = URL.createObjectURL(file);
      objectUrlRef.current = url;
      setLocalPreview(url);

      if (typeof onChange === "function") onChange(file, url);
    },
    [disabled, onChange]
  );

  /* ---------------- Handlers ---------------- */
  const openFilePicker = useCallback(() => {
    if (disabled) return;
    inputRef.current?.click();
  }, [disabled]);

  const handleInputChange = useCallback(
    (event) => {
      const file = event.target.files?.[0] || null;
      processFile(file);
    },
    [processFile]
  );

  const handleKeyDown = useCallback(
    (event) => {
      if (disabled) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openFilePicker();
      }
    },
    [disabled, openFilePicker]
  );

  const handleDragEnter = useCallback(
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (disabled) return;
      setIsDragging(true);
    },
    [disabled]
  );

  const handleDragOver = useCallback(
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (disabled) return;
      setIsDragging(true);
    },
    [disabled]
  );

  const handleDragLeave = useCallback((event) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (disabled) return;
      setIsDragging(false);
      const file = event.dataTransfer.files?.[0] || null;
      processFile(file);
    },
    [disabled, processFile]
  );

  const handleRemove = useCallback(
    (event) => {
      event?.preventDefault?.();
      event?.stopPropagation?.();
      if (disabled) return;

      setLocalError("");
      setIsPreviewLoaded(false);
      setIsPreviewError(false);
      setIsDragging(false);

      if (inputRef.current) inputRef.current.value = "";

      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = "";
      }
      setLocalPreview("");

      if (typeof onRemove === "function") onRemove();
    },
    [disabled, onRemove]
  );

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section className="relative w-full overflow-hidden border-b border-seller-border bg-seller-surface px-3 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7 xl:px-10 2xl:px-12 2xl:py-8">
      {/* Top gold accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-[2px] w-16 bg-gradient-to-r from-seller-gold-deep via-seller-gold to-transparent sm:w-28 lg:w-36"
      />

      {/* ============== HEADER ============== */}
      <div className="sif-enter flex w-full flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-5">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep shadow-seller-xs">
              <i aria-hidden="true" className="bi bi-image-fill text-sm sm:text-base" />
            </span>
            <span className="min-w-0 truncate text-[10px] font-extrabold uppercase tracking-[0.16em] text-seller-gold-deep sm:text-[11px]">
              Subcategory Image
            </span>
          </div>

          <h2 className="mt-2 text-base font-extrabold tracking-tight text-seller-navy sm:text-lg lg:text-xl">
            Upload Image
          </h2>

          <p className="mt-1 max-w-2xl text-xs leading-5 text-seller-muted sm:text-sm">
            Add a clear image to visually identify this subcategory.
          </p>
        </div>

        {/* Status chip */}
        <span
          className={[
            "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide sm:px-3 sm:py-1.5 sm:text-[11px]",
            hasImage
              ? "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700"
              : "border-seller-danger-200 bg-seller-danger-50 text-seller-danger-600",
          ].join(" ")}
        >
          <span
            aria-hidden="true"
            className={[
              "h-1.5 w-1.5 shrink-0 rounded-full",
              hasImage ? "bg-seller-emerald-500" : "bg-seller-danger-500",
            ].join(" ")}
          />
          {hasImage ? "Ready" : "Required"}
        </span>
      </div>

      {/* ============== HIDDEN INPUT ============== */}
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={ACCEPT_ATTR}
        onChange={handleInputChange}
        disabled={disabled}
        className="sr-only"
        aria-describedby={displayError ? errorId : hintId}
      />

      {/* ============== CONTENT ============== */}
      <div className="mt-5 sm:mt-6 lg:mt-7">
        {!hasImage ? (
          <UploadZone
            isDragging={isDragging}
            disabled={disabled}
            hasError={Boolean(displayError)}
            inputId={inputId}
            hintId={hintId}
            onOpen={openFilePicker}
            onKeyDown={handleKeyDown}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          />
        ) : (
          <div className="sif-pop relative w-full overflow-hidden rounded-2xl border border-seller-gold-200 bg-gradient-to-br from-seller-gold-50 via-seller-white to-seller-ivory p-2.5 shadow-seller-sm sm:rounded-3xl sm:p-4 lg:p-5">
            {/* Static corner glow */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-seller-gold-200/25 blur-3xl sm:h-48 sm:w-48"
            />

            <div className="relative grid min-w-0 gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_260px] xl:grid-cols-[minmax(0,1fr)_300px]">
              <PreviewPane
                source={previewSource}
                alt={fileName || "Subcategory preview"}
                isLoaded={isPreviewLoaded}
                isError={isPreviewError}
                onLoad={() => {
                  setIsPreviewLoaded(true);
                  setIsPreviewError(false);
                }}
                onError={() => {
                  setIsPreviewLoaded(true);
                  setIsPreviewError(true);
                }}
              />

              <InfoSidebar
                fileName={fileName}
                fileFormat={fileFormat}
                fileSize={fileSize}
                hasFile={hasFile}
                disabled={disabled}
                onReplace={openFilePicker}
                onRemove={handleRemove}
              />
            </div>
          </div>
        )}

        {/* Error */}
        <ErrorBanner id={errorId} message={displayError} />

        {/* Footer hints (empty state only) */}
        {!hasImage && !displayError ? <FooterHints /> : null}
      </div>
    </section>
  );
});

export default SubcategoryImageField;