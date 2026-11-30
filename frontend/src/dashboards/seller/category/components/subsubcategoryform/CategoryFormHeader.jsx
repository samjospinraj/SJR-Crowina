"use strict";

/* =========================================================================
   CategoryFormHeader — "Royal Banner" (light edition)
   -------------------------------------------------------------------------
   CHANGES IN THIS REVISION
   • Removed the dark navy banner background entirely — light theme only
   • All keyframes consolidated into one injected <style> tag
   • Extracted + memoized: BackButton, ModeBadge, BreadcrumbPills, HeaderOrbs
   • Only standard breakpoints (sm / md / lg / xl / 2xl)
   • Every animation uses transform + opacity → GPU composited
   • prefers-reduced-motion disables everything
   ========================================================================= */

import { memo, useCallback } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-category-form-header-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes cfhEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes cfhRise {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes cfhPop {
      from { opacity: 0; transform: scale(.9); }
      to   { opacity: 1; transform: scale(1); }
    }
    @keyframes cfhPulse {
      0%,100% { transform: scale(1);   opacity: .65; }
      50%     { transform: scale(1.9); opacity: 0;   }
    }
    @keyframes cfhOrb {
      0%,100% { transform: scale(1);    opacity: .55; }
      50%     { transform: scale(1.08); opacity: .75; }
    }

    .cfh-enter { animation: cfhEnter .20s cubic-bezier(.22,1,.36,1) both; }
    .cfh-rise  { animation: cfhRise .20s cubic-bezier(.22,1,.36,1) both; }
    .cfh-pop   { animation: cfhPop .22s cubic-bezier(.34,1.56,.64,1) both; }
    .cfh-pulse { animation: cfhPulse 1.4s ease-in-out infinite; }
    .cfh-orb   { animation: cfhOrb 6s ease-in-out infinite; }

    /* Staggered title block via nth-child */
    .cfh-stack > .cfh-row:nth-child(1) { animation-delay: .02s; }
    .cfh-stack > .cfh-row:nth-child(2) { animation-delay: .06s; }
    .cfh-stack > .cfh-row:nth-child(3) { animation-delay: .10s; }
    .cfh-stack > .cfh-row:nth-child(4) { animation-delay: .14s; }

    @media (prefers-reduced-motion: reduce) {
      .cfh-enter, .cfh-rise, .cfh-pop, .cfh-pulse, .cfh-orb {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   MODE CONFIG — frozen at module scope
========================================================= */

const MODE_CONFIG = Object.freeze({
  edit: Object.freeze({
    badgeText: "Edit Mode",
    badgeTone: "border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep",
    badgeDot: "bg-seller-gold",
    title: "Edit Sub-Subcategory",
    subtitle:
      "Update the selected sub-subcategory details to keep your catalog accurate.",
  }),
  create: Object.freeze({
    badgeText: "Create Mode",
    badgeTone:
      "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700",
    badgeDot: "bg-seller-emerald-500",
    title: "Add New Sub-Subcategory",
    subtitle:
      "Create the final level of your product category hierarchy and keep your store catalog organized.",
  }),
});

/* =========================================================
   HEADER ORBS — static + one slow pulse
========================================================= */

const HeaderOrbs = memo(function HeaderOrbs() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      {/* Top-right gold glow */}
      <div className="absolute -right-24 -top-24 h-64 w-64 rounded-full bg-seller-gold-200/40 blur-3xl sm:h-80 sm:w-80 lg:-right-32 lg:-top-32 lg:h-96 lg:w-96" />

      {/* Bottom-left navy whisper */}
      <div className="absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-seller-navy/[0.05] blur-3xl sm:h-80 sm:w-80 lg:-bottom-32 lg:-left-32 lg:h-96 lg:w-96" />

      {/* Slow-orb centre-right — only animated element */}
      <div className="cfh-orb absolute right-1/4 top-1/2 hidden h-56 w-56 -translate-y-1/2 rounded-full bg-seller-gold-100/50 blur-3xl lg:block xl:h-72 xl:w-72" />

      {/* Very subtle grid */}
      <div className="absolute inset-0 opacity-[0.025] [background-image:linear-gradient(to_right,#071d49_1px,transparent_1px),linear-gradient(to_bottom,#071d49_1px,transparent_1px)] [background-size:32px_32px] sm:[background-size:44px_44px]" />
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
      aria-label="Go back"
      className="group/back inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-seller-border bg-seller-white px-3 py-2 text-xs font-bold text-seller-navy shadow-seller-xs transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold hover:bg-seller-gold-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 focus-visible:ring-offset-seller-cream active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none sm:min-h-11 sm:gap-2.5 sm:px-4 sm:text-sm"
    >
      <span
        aria-hidden="true"
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-seller-gold-50 text-seller-gold-deep transition-colors duration-150 group-hover/back:bg-seller-navy group-hover/back:text-seller-gold-light sm:h-7 sm:w-7"
      >
        <i className="bi bi-arrow-left text-xs transition-transform duration-150 group-hover/back:-translate-x-0.5 motion-reduce:transform-none sm:text-sm" />
      </span>
      <span className="truncate whitespace-nowrap">Back</span>
    </button>
  );
});

/* =========================================================
   MODE BADGE — memoized
========================================================= */

const ModeBadge = memo(function ModeBadge({ mode }) {
  return (
    <span
      className={[
        "cfh-pop inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] sm:gap-2 sm:px-3 sm:py-1.5 sm:text-[11px]",
        mode.badgeTone,
      ].join(" ")}
    >
      <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
        <span
          className={`cfh-pulse absolute inset-0 rounded-full ${mode.badgeDot}`}
        />
        <span
          className={`relative h-1.5 w-1.5 rounded-full ${mode.badgeDot}`}
        />
      </span>
      {mode.badgeText}
    </span>
  );
});

/* =========================================================
   BREADCRUMB PILLS — memoized
========================================================= */

const BreadcrumbPills = memo(function BreadcrumbPills() {
  return (
    <div className="cfh-row cfh-rise mt-6 flex max-w-full flex-wrap items-center gap-2 sm:mt-8 sm:gap-3">
      {/* Path pill */}
      <div className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-xl border border-seller-border bg-seller-surface-soft px-2.5 py-1.5 sm:min-h-9 sm:gap-2 sm:px-3 sm:py-2">
        <i
          aria-hidden="true"
          className="bi bi-diagram-3-fill shrink-0 text-[10px] text-seller-gold-deep sm:text-xs"
        />
        <span className="truncate text-[10px] font-semibold text-seller-navy sm:text-xs">
          Category
        </span>
        <i
          aria-hidden="true"
          className="bi bi-chevron-right shrink-0 text-[8px] text-seller-muted/60"
        />
        <span className="truncate text-[10px] font-semibold text-seller-navy sm:text-xs">
          Subcategory
        </span>
      </div>

      {/* Depth pill */}
      <div className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-xl border border-seller-gold-200 bg-seller-gold-50 px-2.5 py-1.5 sm:min-h-9 sm:gap-2 sm:px-3 sm:py-2">
        <i
          aria-hidden="true"
          className="bi bi-layers-fill shrink-0 text-[10px] text-seller-gold-deep sm:text-xs"
        />
        <span className="truncate text-[10px] font-bold text-seller-gold-deep sm:text-xs">
          3-Level Structure
        </span>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryFormHeader = memo(function CategoryFormHeader({
  isEditMode,
  onBack,
}) {
  ensureStyles();

  const handleBack = useCallback(() => {
    if (typeof onBack === "function") onBack();
  }, [onBack]);

  const mode = isEditMode ? MODE_CONFIG.edit : MODE_CONFIG.create;

  return (
    <header className="cfh-enter relative isolate overflow-hidden border-b border-seller-border bg-gradient-to-br from-seller-cream via-white to-seller-surface-soft">
      <HeaderOrbs />

      {/* Top gold hairline */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-90"
      />

      <div className="relative z-10 mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-12">
        {/* Top row — Back + Mode badge */}
        <div className="cfh-rise mb-8 flex items-center justify-between gap-3 sm:mb-10 sm:gap-4">
          <BackButton onClick={handleBack} />
          <ModeBadge mode={mode} />
        </div>

        {/* Title block */}
        <div className="cfh-stack max-w-3xl">
          {/* Eyebrow */}
          <div className="cfh-row cfh-rise flex items-center gap-2">
            <span aria-hidden="true" className="relative flex h-2 w-2">
              <span className="cfh-pulse absolute inset-0 rounded-full bg-seller-gold" />
              <span className="relative h-1.5 w-1.5 rounded-full bg-seller-gold-deep" />
            </span>
            <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-seller-gold-deep sm:text-xs">
              Category Management
            </span>
          </div>

          {/* Title */}
          <h1 className="cfh-row cfh-rise mt-3 text-3xl font-extrabold leading-[1.12] tracking-[-0.025em] text-seller-navy sm:mt-4 sm:text-4xl lg:text-5xl">
            {mode.title}
          </h1>

          {/* Subtitle */}
          <p className="cfh-row cfh-rise mt-3 max-w-2xl text-sm leading-6 text-seller-muted sm:mt-4 sm:text-base sm:leading-7">
            {mode.subtitle}
          </p>

          {/* Breadcrumb pills */}
          <BreadcrumbPills />
        </div>
      </div>

      {/* Bottom gold hairline */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/2 z-10 h-px w-24 -translate-x-1/2 bg-seller-gold opacity-60 blur-[1px] sm:w-32 lg:w-44"
      />
    </header>
  );
});

export default CategoryFormHeader;