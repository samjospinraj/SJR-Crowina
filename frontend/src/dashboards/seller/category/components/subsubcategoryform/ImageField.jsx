"use strict";

import React, { memo, useCallback } from "react";
import FieldError from "./FieldError";

const ImageField = ({
  image,
  error,
  inputRef,
  onChange,
  onRemove,
  title = "Sub-Subcategory Image",
  required = false,
  disabled = false,
}) => {
  const hasError = Boolean(error);

  const handleTriggerUpload = useCallback(() => {
    if (disabled) return;
    inputRef.current?.click();
  }, [disabled, inputRef]);

  const handleRemove = useCallback(
    (e) => {
      e.stopPropagation();
      if (disabled) return;
      onRemove();
    },
    [disabled, onRemove]
  );

  return (
    <section className="group/field mb-7 border-b border-seller-border pb-7 animate-seller-fade-up">

      {/* =======================================================
          HEADER — with Required Asterisk
      ======================================================= */}
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold tracking-[0.18em] text-seller-gold-deep uppercase">
            Image
          </span>
          <h2 className="mt-1 flex items-center gap-1.5 text-lg font-bold text-seller-navy">
            {title}
            {required && (
              <span className="text-seller-gold-deep animate-seller-pulse-soft" aria-label="required">
                *
              </span>
            )}
          </h2>
          <p className="mt-1 text-sm text-seller-muted">
            Add a clear image to visually identify this sub-subcategory.
          </p>
        </div>

        {/* Required Badge */}
        {required && (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-red-100 bg-red-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-red-600 sm:px-3 sm:py-1.5 sm:text-[11px]">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-500 animate-seller-status-pulse" />
            Required
          </span>
        )}
      </div>

      {/* =======================================================
          CONDITIONAL RENDERING: PREVIEW OR UPLOAD
      ======================================================= */}
      {image ? (
        /* PREVIEW STATE */
        <div className="flex flex-col gap-4 rounded-3xl border border-seller-gold-200 bg-seller-gold-50/30 p-4 sm:p-5 transition-all duration-300 hover:shadow-seller-sm animate-seller-fade-up">

          {/* Image Preview Container */}
          <div className="relative w-full overflow-hidden rounded-2xl border border-seller-border bg-seller-surface aspect-[16/10] sm:aspect-[21/9]">
            <img
              src={image}
              alt="Sub-subcategory preview"
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-700 ease-out hover:scale-105"
            />

            {/* Preview Badge */}
            <div className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-[10px] font-bold text-white backdrop-blur-md sm:text-xs">
              <i className="bi bi-eye" />
              Preview
            </div>

            {/* Ready Badge */}
            <div className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/90 px-3 py-1.5 text-[10px] font-bold text-white backdrop-blur-md sm:text-xs">
              <i className="bi bi-check-circle-fill" />
              Ready
            </div>
          </div>

          {/* Info Panel & Action Buttons */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mt-1">

            {/* Ready Status Info */}
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <i className="bi bi-check-lg text-lg" />
              </span>
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Image Ready
                </span>
                <strong className="block text-sm font-bold text-seller-navy">
                  Current category image
                </strong>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex w-full gap-3 sm:w-auto">
              <button
                type="button"
                disabled={disabled}
                onClick={handleTriggerUpload}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-seller-border bg-white px-5 py-3 text-sm font-bold text-seller-navy shadow-sm transition-all duration-200 hover:bg-seller-surface-soft hover:border-seller-gold hover:-translate-y-0.5 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
              >
                <i className="bi bi-arrow-repeat text-base" />
                Replace
              </button>

              <button
                type="button"
                disabled={disabled}
                onClick={handleRemove}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-red-100 bg-red-50 px-5 py-3 text-sm font-bold text-red-600 shadow-sm transition-all duration-200 hover:bg-red-100 hover:border-red-200 hover:-translate-y-0.5 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
              >
                <i className="bi bi-trash3 text-base" />
                Remove
              </button>
            </div>

          </div>
        </div>
      ) : (
        /* EMPTY STATE (UPLOAD ZONE) */
        <div
          className={`
            flex flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-12 text-center transition-all duration-300
            ${
              hasError
                ? "border-red-300 bg-red-50/40"
                : "border-seller-border bg-seller-cream/30 hover:border-seller-gold hover:bg-seller-gold-50/50"
            }
          `}
        >
          {/* Animated Icon */}
          <div
            className={`
              relative mb-6 flex h-20 w-20 items-center justify-center rounded-full shadow-sm animate-seller-float
              ${hasError ? "bg-red-100 text-red-500" : "bg-seller-gold-50 text-seller-gold-deep"}
            `}
          >
            <div
              className={`
                absolute inset-0 rounded-full border-2 opacity-60 animate-ping
                ${hasError ? "border-red-200" : "border-seller-gold-200"}
              `}
            />
            <i className="bi bi-cloud-arrow-up text-3xl" />
          </div>

          {/* Text Content */}
          <h3 className="text-base font-bold text-seller-navy sm:text-lg">
            Upload sub-subcategory image
          </h3>
          <p className="mt-2 max-w-sm text-sm text-seller-muted">
            Drag and drop an image here, or click to browse.
          </p>

          {/* Choose Image Button */}
          <button
            type="button"
            disabled={disabled}
            onClick={handleTriggerUpload}
            className="mt-6 inline-flex items-center gap-2 rounded-xl border border-seller-gold-200 bg-white px-6 py-3 text-sm font-bold text-seller-navy shadow-sm transition-all duration-200 hover:bg-seller-gold-50 hover:border-seller-gold hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <i className="bi bi-folder2-open text-lg text-seller-gold-deep" />
            Choose Image
          </button>

          {/* Format Hints */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-seller-muted sm:gap-3 sm:text-xs">
            <span className="inline-flex items-center gap-1.5">
              <i className="bi bi-file-earmark-image text-seller-gold-deep" />
              JPG, JPEG, PNG, WEBP or GIF
            </span>
            <span className="text-seller-border-dark">•</span>
            <span>Maximum 5 MB</span>
          </div>
        </div>
      )}

      {/* HIDDEN FILE INPUT */}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg, image/jpg, image/png, image/webp, image/gif"
        hidden
        disabled={disabled}
        onChange={onChange}
      />

      {/* ERROR MESSAGE */}
      {hasError && (
        <div className="animate-seller-fade-in mt-3">
          <FieldError message={error} />
        </div>
      )}
    </section>
  );
};

export default memo(ImageField);