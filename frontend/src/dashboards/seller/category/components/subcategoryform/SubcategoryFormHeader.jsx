"use strict";

/* =========================================================================
   SubcategoryFormHeader — "Royal Banner" (light edition)
   -------------------------------------------------------------------------
   CHANGES IN THIS REVISION
   • Removed the dark navy banner background entirely
   • New palette: cream / white with subtle gold tint, navy text
   • Back button restyled for light background (navy text, gold hover)
   • Orbs, hairlines, and glows re-tuned for light surfaces
   • All animations kept — same speed profile, same single <style> tag
   • Only standard breakpoints (sm / md / lg / xl / 2xl)
   ========================================================================= */

import { memo, useCallback, useMemo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-subcategory-header-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes sfhEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sfhRise {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sfhSlideL {
      from { opacity: 0; transform: translateX(-6px); }
      to   { opacity: 1; transform: translateX(0); }
    }
    @keyframes sfhPulse {
      0%,100% { transform: scale(1);   opacity: .55; }
      50%     { transform: scale(2);   opacity: 0;   }
    }
    @keyframes sfhGlow {
      0%,100% { opacity: .35; transform: scale(1);    }
      50%     { opacity: .55; transform: scale(1.06); }
    }
    @keyframes sfhShine {
      0%, 88%  { transform: translateX(-160%) skewX(-14deg); opacity: 0; }
      92%      { opacity: .55; }
      98%      { transform: translateX(280%)  skewX(-14deg); opacity: 0; }
      100%     { transform: translateX(-160%) skewX(-14deg); opacity: 0; }
    }

    .sfh-enter  { animation: sfhEnter .22s cubic-bezier(.22,1,.36,1) both; }
    .sfh-rise   { animation: sfhRise .22s cubic-bezier(.22,1,.36,1) both; }
    .sfh-slide  { animation: sfhSlideL .22s cubic-bezier(.22,1,.36,1) both; }
    .sfh-pulse  { animation: sfhPulse 1.4s ease-in-out infinite; }
    .sfh-glow   { animation: sfhGlow 6s ease-in-out infinite; }
    .sfh-shine  { animation: sfhShine 6s ease-in-out infinite; }

    /* Staggered title block via nth-child */
    .sfh-title-block > .sfh-title-row:nth-child(1) { animation-delay: .02s; }
    .sfh-title-block > .sfh-title-row:nth-child(2) { animation-delay: .06s; }
    .sfh-title-block > .sfh-title-row:nth-child(3) { animation-delay: .10s; }

    @media (prefers-reduced-motion: reduce) {
      .sfh-enter, .sfh-rise, .sfh-slide,
      .sfh-pulse, .sfh-glow, .sfh-shine {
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
  create: Object.freeze({
    title: "Add New Subcategory",
    subtitle:
      "Create a new subcategory under a product category and keep your store catalog organized.",
    modeLabel: "Create Mode",
    modeIcon: "bi-plus-circle-fill",
    badgeTone:
      "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700",
    badgeDot: "bg-seller-emerald-500",
  }),
  edit: Object.freeze({
    title: "Edit Subcategory",
    subtitle:
      "Update the selected subcategory information and keep your category structure organized.",
    modeLabel: "Edit Mode",
    modeIcon: "bi-pencil-square",
    badgeTone:
      "border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep",
    badgeDot: "bg-seller-gold",
  }),
});

/* =========================================================
   BANNER BACKGROUND — light tone, subtle orbs
========================================================= */

const BannerBackground = memo(function BannerBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Static top-right gold glow */}
      <div className="absolute -right-24 -top-24 h-56 w-56 rounded-full bg-seller-gold-100/60 blur-3xl sm:-right-28 sm:-top-32 sm:h-80 sm:w-80 lg:h-96 lg:w-96" />

      {/* Static bottom-left navy whisper */}
      <div className="absolute -bottom-24 -left-20 h-52 w-52 rounded-full bg-seller-navy/[0.045] blur-3xl sm:-bottom-32 sm:h-72 sm:w-72 lg:h-80 lg:w-80" />

      {/* Animated center-right soft gold pulse — the only moving orb */}
      <div className="sfh-glow absolute -bottom-24 right-1/3 h-44 w-44 rounded-full bg-seller-gold-100/50 blur-3xl sm:h-64 sm:w-64 lg:h-72 lg:w-72" />
    </div>
  );
});

/* =========================================================
   BACK BUTTON — light theme
========================================================= */

const BackButton = memo(function BackButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Back to Categories"
      className="group/back relative inline-flex min-h-10 shrink-0 items-center gap-2 overflow-hidden rounded-xl border border-seller-border bg-seller-white px-2.5 py-2 text-xs font-bold text-seller-navy shadow-seller-xs transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold/60 hover:bg-seller-gold-50 hover:shadow-seller-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 focus-visible:ring-offset-seller-cream active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none sm:min-h-11 sm:rounded-2xl sm:px-4 sm:text-sm"
    >
      {/* CSS-only shimmer */}
      <span
        aria-hidden="true"
        className="sfh-shine pointer-events-none absolute inset-y-0 left-0 hidden w-1/3 bg-gradient-to-r from-transparent via-seller-gold/15 to-transparent sm:block"
      />

      <span
        aria-hidden="true"
        className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-seller-gold-50 text-seller-gold-deep transition-colors duration-150 group-hover/back:bg-seller-navy group-hover/back:text-seller-gold-light sm:h-7 sm:w-7"
      >
        <i className="bi bi-arrow-left text-xs transition-transform duration-150 group-hover/back:-translate-x-1 motion-reduce:transform-none sm:text-sm" />
      </span>

      <span className="relative truncate whitespace-nowrap">Back</span>
    </button>
  );
});

/* =========================================================
   MODE CHIP — memoized
========================================================= */

const ModeChip = memo(function ModeChip({ mode }) {
  return (
    <span
      className={[
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.12em]",
        "sm:gap-2 sm:px-3 sm:py-1.5 sm:text-[10px]",
        mode.badgeTone,
      ].join(" ")}
    >
      <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
        <span
          className={`sfh-pulse absolute inset-0 rounded-full ${mode.badgeDot}`}
        />
        <span
          className={`relative h-1.5 w-1.5 rounded-full ${mode.badgeDot}`}
        />
      </span>

      <i className={`bi ${mode.modeIcon} text-[10px] sm:text-xs`} />

      <span className="truncate whitespace-nowrap">{mode.modeLabel}</span>
    </span>
  );
});

/* =========================================================
   EYEBROW — animated dot + label
========================================================= */

const Eyebrow = memo(function Eyebrow() {
  return (
    <div className="inline-flex max-w-full items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-seller-gold-deep sm:text-[11px] sm:tracking-[0.18em]">
      <span aria-hidden="true" className="relative flex h-2 w-2 shrink-0">
        <span className="sfh-pulse absolute inset-0 rounded-full bg-seller-gold" />
        <span className="relative h-1.5 w-1.5 rounded-full bg-seller-gold-deep" />
      </span>
      Category Management
    </div>
  );
});

/* =========================================================
   META CHIP — memoized, tone-aware
========================================================= */

const MetaChip = memo(function MetaChip({ icon, children, tone = "muted" }) {
  const toneClass =
    tone === "gold"
      ? "border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep"
      : "border-seller-border bg-seller-surface-soft text-seller-muted";

  return (
    <div
      className={[
        "inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] font-semibold",
        "sm:min-h-8 sm:rounded-xl sm:px-3 sm:text-[11px]",
        toneClass,
      ].join(" ")}
    >
      <i
        aria-hidden="true"
        className={`bi ${icon} shrink-0 text-[10px] sm:text-xs`}
      />
      {children}
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SubcategoryFormHeader = memo(function SubcategoryFormHeader({
  isEditMode = false,
  onBack,
}) {
  ensureStyles();

  const handleBack = useCallback(() => {
    if (typeof onBack === "function") onBack();
  }, [onBack]);

  const mode = useMemo(
    () => (isEditMode ? MODE_CONFIG.edit : MODE_CONFIG.create),
    [isEditMode]
  );

  return (
    <header className="sfh-enter relative isolate w-full overflow-hidden border-b border-seller-border bg-gradient-to-br from-seller-cream via-white to-seller-surface-soft shadow-seller-sm">
      <BannerBackground />

      {/* Top gold hairline */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-90"
      />

      {/* ============== CONTENT ============== */}
      <div className="relative mx-auto w-full max-w-5xl px-3 py-4 sm:px-6 sm:py-5 md:py-6 lg:px-8 lg:py-7 xl:px-10 2xl:max-w-6xl 2xl:px-12 2xl:py-8">
        {/* TOP ROW — Back + Mode chip */}
        <div className="sfh-slide flex items-center justify-between gap-2.5 sm:gap-4">
          <BackButton onClick={handleBack} />
          <ModeChip mode={mode} />
        </div>

        {/* TITLE BLOCK — staggered via nth-child */}
        <div className="sfh-title-block mt-4 sm:mt-6 lg:mt-7">
          <div className="sfh-title-row sfh-rise">
            <Eyebrow />
          </div>

          <h1 className="sfh-title-row sfh-rise mt-2 max-w-4xl text-[1.5rem] font-extrabold leading-[1.12] tracking-[-0.025em] text-seller-navy sm:mt-3 sm:text-3xl md:text-4xl lg:text-[2.5rem] xl:text-5xl">
            {mode.title}
          </h1>

          <p className="sfh-title-row sfh-rise mt-2 max-w-xl text-xs leading-5 text-seller-muted sm:mt-3 sm:max-w-2xl sm:text-sm sm:leading-6 md:text-base lg:max-w-3xl lg:text-[15px] lg:leading-7">
            {mode.subtitle}
          </p>
        </div>

        {/* META CHIPS */}
        <div className="sfh-title-row sfh-rise mt-4 flex max-w-full flex-wrap items-center gap-2 sm:mt-6 sm:gap-2.5 lg:mt-7">
          <MetaChip icon="bi-diagram-3">
            <span className="whitespace-nowrap">Category</span>
            <i
              aria-hidden="true"
              className="bi bi-chevron-right shrink-0 text-[7px] text-seller-muted/60"
            />
            <span className="whitespace-nowrap font-bold text-seller-navy">
              Subcategory
            </span>
          </MetaChip>

          <MetaChip icon="bi-layers" tone="gold">
            <span className="whitespace-nowrap">3-Level Structure</span>
          </MetaChip>
        </div>
      </div>

      {/* Bottom gold hairline */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/2 h-px w-24 -translate-x-1/2 bg-seller-gold opacity-60 blur-[1px] sm:w-32 lg:w-40"
      />
    </header>
  );
});

export default SubcategoryFormHeader;