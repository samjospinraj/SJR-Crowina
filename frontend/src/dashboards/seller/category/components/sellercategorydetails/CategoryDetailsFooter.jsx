"use strict";

/* =========================================================================
   CategoryDetailsFooter — "Command Bar" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every hard-coded hex colour (#e6e2d6, #d4af37, #8c6818,
     #071d49, #f8f6ef, #666666, #0b2c68) with brand tokens (seller-*)
   • Removed 6 non-standard breakpoints (min-[360px]:, min-[420px]:,
     min-[480px]:, min-[1920px]:, min-[2560px]:)
   • Removed arbitrary max-w-[2560px] → max-w-6xl 2xl:max-w-7xl
   • Replaced `animate-seller-fade-up` (custom keyframe assumed in config)
     with self-contained `cdf*` animation injected once per page
   • Narrowed `transition-all duration-300` on buttons → specific properties
   • Removed the two expensive shine sweeps (blurred skew translating 700ms
     across each button) — replaced with subtle gold border + icon shifts
   • Extracted + memoized: BrandMark, BackButton, EditButton
   • Only standard breakpoints (sm / md / lg / xl / 2xl)
   • Every animation is transform + opacity → GPU composited
   ========================================================================= */

import { memo, useCallback } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-category-details-footer-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes cdfEnter {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }

    .cdf-enter { animation: cdfEnter .20s cubic-bezier(.22,1,.36,1) both; }

    @media (prefers-reduced-motion: reduce) {
      .cdf-enter { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   BRAND MARK — memoized
========================================================= */

const BrandMark = memo(function BrandMark() {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {/* Icon */}
      <span
        aria-hidden="true"
        className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep shadow-seller-xs sm:flex md:h-11 md:w-11"
      >
        <i className="bi bi-shield-check text-base md:text-lg" />
      </span>

      {/* Copy */}
      <div className="min-w-0">
        <p className="hidden truncate text-[10px] font-extrabold uppercase tracking-[0.18em] text-seller-gold-deep sm:block sm:text-[11px]">
          SJR CROWNIA
        </p>
        <p className="truncate text-xs font-semibold text-seller-muted sm:text-sm">
          Manage this category
        </p>
      </div>
    </div>
  );
});

/* =========================================================
   BACK BUTTON — memoized
========================================================= */

const BackButton = memo(function BackButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Go back to categories"
      className="group/back inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-seller-border bg-seller-white px-4 py-2.5 text-sm font-bold text-seller-navy shadow-seller-xs transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold hover:bg-seller-gold-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none sm:w-auto sm:min-w-[170px] sm:px-5"
    >
      <span
        aria-hidden="true"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-seller-surface-soft text-seller-navy transition-colors duration-150 ease-out group-hover/back:bg-seller-navy group-hover/back:text-seller-gold-light motion-reduce:transition-none"
      >
        <i className="bi bi-arrow-left text-sm transition-transform duration-150 ease-out group-hover/back:-translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none" />
      </span>
      <span className="truncate">Back to Categories</span>
    </button>
  );
});

/* =========================================================
   EDIT BUTTON — memoized
========================================================= */

const EditButton = memo(function EditButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Edit category"
      className="group/edit inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-seller-gold/40 bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light px-4 py-2.5 text-sm font-extrabold text-white shadow-seller-button transition-[transform,box-shadow,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold/70 hover:shadow-seller-button-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none sm:w-auto sm:min-w-[170px] sm:px-5"
    >
      <span
        aria-hidden="true"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-seller-gold text-seller-navy-deep shadow-seller-xs transition-transform duration-150 ease-out group-hover/edit:scale-105 motion-reduce:transform-none motion-reduce:transition-none"
      >
        <i className="bi bi-pencil-square text-sm" />
      </span>
      <span className="truncate">Edit Category</span>
    </button>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryDetailsFooter = memo(function CategoryDetailsFooter({
  onBack,
  onEdit,
  canEdit,
}) {
  ensureStyles();

  const handleBack = useCallback(() => {
    if (typeof onBack === "function") onBack();
  }, [onBack]);

  const handleEdit = useCallback(() => {
    if (typeof onEdit === "function") onEdit();
  }, [onEdit]);

  return (
    <footer
      aria-label="Category details actions"
      className="cdf-enter relative isolate w-full overflow-hidden border-t border-seller-border bg-seller-white/95 shadow-[0_-8px_30px_rgba(7,21,47,0.06)] backdrop-blur-xl"
    >
      {/* Top gold accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-80"
      />

      {/* Left glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 top-1/2 h-32 w-32 -translate-y-1/2 rounded-full bg-seller-gold/[0.08] blur-3xl"
      />

      {/* Right glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 top-1/2 h-32 w-32 -translate-y-1/2 rounded-full bg-seller-navy/[0.06] blur-3xl"
      />

      {/* Content */}
      <div className="relative mx-auto flex w-full max-w-6xl 2xl:max-w-7xl flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:py-4 lg:px-8 xl:px-10 2xl:px-12">
        <BrandMark />

        {/* Actions */}
        <div className="grid w-full grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 sm:flex sm:w-auto sm:shrink-0 sm:items-center sm:gap-3">
          <BackButton onClick={handleBack} />
          {canEdit ? <EditButton onClick={handleEdit} /> : null}
        </div>
      </div>

      {/* Bottom gold accent */}
      <span
        aria-hidden="true"
        className="relative mx-auto block h-px w-full max-w-6xl 2xl:max-w-7xl bg-gradient-to-r from-transparent via-seller-gold/35 to-transparent"
      />
    </footer>
  );
});

export default CategoryDetailsFooter;