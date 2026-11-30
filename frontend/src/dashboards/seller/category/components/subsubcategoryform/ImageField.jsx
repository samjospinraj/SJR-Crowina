"use strict";

/* =========================================================================
   ImageField — "Vault" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every inline `animate-seller-*` custom keyframe with a single
     self-contained `if*` animation set injected once per page
   • Removed Tailwind `animate-ping` (applies a scale bounce to the whole
     ring) → replaced with a gentle `ifRing` opacity pulse
   • Switched raw `red-*` / `emerald-*` to `seller-danger-*` / `seller-emerald-*`
     for brand consistency
   • Narrowed `transition-all` → border/background only (cheap repaint)
   • Reduced the image hover `duration-700` → 300ms (was a jank source)
   • Removed the duplicate `animate-seller-fade-in` wrapper around FieldError
     (FieldError already animates on mount)
   • ADDED: real drag & drop on the empty state (with tone-aware highlight)
   • ADDED: keyboard activation on the upload zone
   • ADDED: file-size / filename display when a new file is pending
   • Extracted + memoized: UploadZone, PreviewCard, InfoPanel
   • Only standard breakpoints (sm / md / lg)
   • prefers-reduced-motion disables every animation
   ========================================================================= */

import { memo, useCallback, useState } from "react";
import FieldError from "./FieldError";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-image-field-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes ifEnter {
      from { opacity: 0; transform: translateY(3px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes ifPop {
      from { opacity: 0; transform: scale(.985); }
      to   { opacity: 1; transform: scale(1); }
    }
    @keyframes ifFloat {
      0%,100% { transform: translateY(0); }
      50%     { transform: translateY(-4px); }
    }
    @keyframes ifRing {
      0%,100% { opacity: .35; transform: scale(1);    }
      50%     { opacity: .7;  transform: scale(1.08); }
    }
    @keyframes ifDot {
      0%,100% { transform: scale(1);   opacity: .65; }
      50%     { transform: scale(1.9); opacity: 0;   }
    }

    .if-enter { animation: ifEnter .18s cubic-bezier(.22,1,.36,1) both; }
    .if-pop   { animation: ifPop .20s cubic-bezier(.22,1,.36,1) both; }
    .if-float { animation: ifFloat 3s ease-in-out infinite; }
    .if-ring  { animation: ifRing 2s ease-in-out infinite; }
    .if-dot   { animation: ifDot 1.6s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .if-enter, .if-pop, .if-float, .if-ring, .if-dot {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   STATIC CLASS STRINGS — module scope
========================================================= */

const SECTION_CLASS =
  "if-enter group/field mb-6 border-b border-seller-border pb-6 sm:mb-7 sm:pb-7";

const REQUIRED_BADGE_CLASS =
  "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-seller-danger-200 bg-seller-danger-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-seller-danger-600 sm:px-3 sm:py-1.5 sm:text-[11px]";

const BTN_BASE =
  "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:translate-y-0 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 motion-reduce:transform-none motion-reduce:transition-none sm:w-auto sm:px-5";

const BTN_REPLACE = `${BTN_BASE} border border-seller-border bg-seller-white text-seller-navy shadow-seller-xs hover:-translate-y-0.5 hover:border-seller-gold hover:bg-seller-gold-50 focus-visible:ring-seller-gold`;

const BTN_REMOVE = `${BTN_BASE} border border-seller-danger-200 bg-seller-danger-50 text-seller-danger-600 hover:-translate-y-0.5 hover:border-seller-danger-300 hover:bg-seller-danger-100 focus-visible:ring-seller-danger-400`;

/* =========================================================
   FORMAT HELPERS
========================================================= */

const formatBytes = (bytes) => {
  if (!bytes || typeof bytes !== "number") return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/* =========================================================
   HEADER — memoized
========================================================= */

const Header = memo(function Header({ title, required }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-4 sm:mb-5">
      <div className="min-w-0">
        <span className="block text-[10px] font-extrabold uppercase tracking-[0.16em] text-seller-gold-deep sm:text-[11px]">
          Image
        </span>
        <h2 className="mt-1 flex min-w-0 items-center gap-1.5 text-base font-extrabold tracking-tight text-seller-navy sm:text-lg">
          <span className="min-w-0 truncate">{title}</span>
          {required ? (
            <span
              aria-hidden="true"
              className="text-seller-danger-500"
            >
              *
            </span>
          ) : null}
        </h2>
        <p className="mt-1 max-w-lg text-xs leading-5 text-seller-muted sm:text-sm">
          Add a clear image to visually identify this sub-subcategory.
        </p>
      </div>

      {required ? (
        <span className={REQUIRED_BADGE_CLASS}>
          <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
            <span className="if-dot absolute inset-0 rounded-full bg-seller-danger-500" />
            <span className="relative h-1.5 w-1.5 rounded-full bg-seller-danger-500" />
          </span>
          Required
        </span>
      ) : null}
    </div>
  );
});

/* =========================================================
   UPLOAD ZONE — empty state, memoized
========================================================= */

const UploadZone = memo(function UploadZone({
  disabled,
  hasError,
  isDragging,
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
      aria-label="Upload sub-subcategory image"
      onClick={onOpen}
      onKeyDown={onKeyDown}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={[
        "if-pop flex w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-10 text-center outline-none transition-[border-color,background-color,transform] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none sm:rounded-3xl sm:px-6 sm:py-12",
        hasError
          ? "border-seller-danger-300 bg-seller-danger-50/40"
          : isDragging
          ? "scale-[1.005] border-seller-gold bg-seller-gold-50/60 shadow-[0_0_0_4px_rgba(212,175,55,0.10)]"
          : "border-seller-border bg-seller-cream/30 hover:border-seller-gold hover:bg-seller-gold-50/40",
        disabled ? "cursor-not-allowed opacity-60" : "",
      ].join(" ")}
    >
      {/* Upload glyph */}
      <div
        className={[
          "relative mb-4 flex h-16 w-16 items-center justify-center rounded-full shadow-seller-xs sm:mb-5 sm:h-20 sm:w-20",
          hasError
            ? "bg-seller-danger-100 text-seller-danger-500"
            : "if-float bg-seller-gold-50 text-seller-gold-deep",
        ].join(" ")}
      >
        <span
          aria-hidden="true"
          className={[
            "if-ring pointer-events-none absolute inset-0 rounded-full border-2",
            hasError ? "border-seller-danger-200" : "border-seller-gold-200",
          ].join(" ")}
        />
        <i
          aria-hidden="true"
          className={[
            "bi text-2xl sm:text-3xl",
            isDragging
              ? "bi-cloud-arrow-down-fill"
              : "bi-cloud-arrow-up-fill",
          ].join(" ")}
        />
      </div>

      <h3 className="text-sm font-extrabold text-seller-navy sm:text-base lg:text-lg">
        {isDragging ? "Drop your image here" : "Upload sub-subcategory image"}
      </h3>

      <p className="mt-1.5 max-w-sm text-xs leading-5 text-seller-muted sm:text-sm">
        {isDragging
          ? "Release the file to upload it."
          : "Drag & drop an image here, or click to browse."}
      </p>

      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
        className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-seller-gold-200 bg-seller-white px-4 py-2.5 text-sm font-bold text-seller-navy shadow-seller-xs transition-[transform,background-color,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold hover:bg-seller-gold-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50 sm:px-6"
      >
        <i aria-hidden="true" className="bi bi-folder2-open text-base text-seller-gold-deep" />
        Choose Image
      </button>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[10px] font-medium text-seller-muted sm:mt-6 sm:gap-x-3 sm:text-xs">
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="bi bi-file-earmark-image text-seller-gold-deep" />
          JPG, PNG, WEBP or GIF
        </span>
        <span aria-hidden="true" className="text-seller-border-dark">•</span>
        <span>Maximum 5 MB</span>
      </div>
    </div>
  );
});

/* =========================================================
   PREVIEW CARD — preview state, memoized
========================================================= */

const PreviewCard = memo(function PreviewCard({
  image,
  disabled,
  onReplace,
  onRemove,
  pendingName,
  pendingSize,
}) {
  return (
    <div className="if-pop flex flex-col gap-4 rounded-2xl border border-seller-gold-200 bg-gradient-to-br from-seller-gold-50/60 via-white to-seller-ivory p-3.5 shadow-seller-xs sm:rounded-3xl sm:p-4 lg:p-5">
      {/* Preview surface */}
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-seller-border bg-seller-cream sm:aspect-[16/9] sm:rounded-2xl">
        <img
          src={image}
          alt="Sub-subcategory preview"
          loading="lazy"
          decoding="async"
          className="h-full w-full object-contain transition-transform duration-300 ease-out motion-reduce:transition-none motion-reduce:transform-none sm:hover:scale-[1.02]"
        />

        {/* Preview chip */}
        <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-seller-gold-200 bg-seller-white/95 px-2.5 py-1 text-[10px] font-bold text-seller-navy shadow-seller-xs backdrop-blur-sm sm:left-4 sm:top-4 sm:px-3">
          <i aria-hidden="true" className="bi bi-eye text-seller-gold-deep" />
          Preview
        </span>

        {/* Ready chip */}
        <span className="pointer-events-none absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-seller-emerald-200 bg-seller-emerald-50 px-2.5 py-1 text-[10px] font-bold text-seller-emerald-700 shadow-seller-xs backdrop-blur-sm sm:right-4 sm:top-4 sm:px-3">
          <i aria-hidden="true" className="bi bi-check-circle-fill" />
          Ready
        </span>
      </div>

      {/* Info + actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-seller-emerald-50 text-seller-emerald-600"
          >
            <i className="bi bi-check-lg text-lg" />
          </span>
          <div className="min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-seller-muted sm:text-[11px]">
              Image Ready
            </span>
            <strong
              className="mt-0.5 block truncate text-sm font-extrabold text-seller-navy"
              title={pendingName || "Current category image"}
            >
              {pendingName || "Current category image"}
            </strong>
            {pendingSize ? (
              <span className="mt-0.5 block text-[10px] font-medium text-seller-muted sm:text-[11px]">
                {pendingSize}
              </span>
            ) : null}
          </div>
        </div>

        <div className="grid w-full grid-cols-2 gap-2.5 sm:w-auto sm:grid-cols-2">
          <button
            type="button"
            disabled={disabled}
            onClick={onReplace}
            className={BTN_REPLACE}
          >
            <i aria-hidden="true" className="bi bi-arrow-repeat text-base" />
            Replace
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onRemove}
            className={BTN_REMOVE}
          >
            <i aria-hidden="true" className="bi bi-trash3 text-base" />
            Remove
          </button>
        </div>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const ImageField = memo(function ImageField({
  image,
  error,
  inputRef,
  onChange,
  onRemove,
  title = "Sub-Subcategory Image",
  required = false,
  disabled = false,
  pendingFile = null,
}) {
  ensureStyles();

  const hasError = Boolean(error);
  const [isDragging, setIsDragging] = useState(false);

  /* ---------------- Handlers ---------------- */
  const handleTriggerUpload = useCallback(() => {
    if (disabled) return;
    inputRef.current?.click();
  }, [disabled, inputRef]);

  const handleRemove = useCallback(
    (e) => {
      e?.stopPropagation?.();
      if (disabled) return;
      onRemove?.();
    },
    [disabled, onRemove]
  );

  const handleKeyDown = useCallback(
    (e) => {
      if (disabled) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleTriggerUpload();
      }
    },
    [disabled, handleTriggerUpload]
  );

  const handleDragEnter = useCallback(
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (disabled) return;
      setIsDragging(true);
    },
    [disabled]
  );

  const handleDragOver = useCallback(
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (disabled) return;
      setIsDragging(true);
    },
    [disabled]
  );

  const handleDragLeave = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      if (disabled) return;

      const file = e.dataTransfer?.files?.[0];
      if (!file) return;

      /* Synthesize an event shape onChange already understands */
      onChange?.({
        target: { files: e.dataTransfer.files, value: "" },
        currentTarget: { files: e.dataTransfer.files, value: "" },
      });
    },
    [disabled, onChange]
  );

  /* ---------------- Pending file metadata ---------------- */
  const pendingName = pendingFile?.name || "";
  const pendingSize = pendingFile?.size
    ? formatBytes(pendingFile.size)
    : "";

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section className={SECTION_CLASS}>
      <Header title={title} required={required} />

      {image ? (
        <PreviewCard
          image={image}
          disabled={disabled}
          onReplace={handleTriggerUpload}
          onRemove={handleRemove}
          pendingName={pendingName}
          pendingSize={pendingSize}
        />
      ) : (
        <UploadZone
          disabled={disabled}
          hasError={hasError}
          isDragging={isDragging}
          onOpen={handleTriggerUpload}
          onKeyDown={handleKeyDown}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        />
      )}

      {/* Hidden input */}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
        hidden
        disabled={disabled}
        onChange={onChange}
      />

      {/* Error */}
      {hasError ? <FieldError message={error} /> : null}
    </section>
  );
});

export default ImageField;