"use strict";

/* =========================================================================
   CategoryFormHeader — "Command Header" redesign
   -------------------------------------------------------------------------
   • New layout: [brand + back]  →  [icon + title + badge + subtitle]
   • CSS-only animations injected once (no inline keyframes on every mount)
   • No state, no timers, memoized → near-zero re-render cost
   • Only standard Tailwind breakpoints (sm / lg) — safe on every device
   • Full a11y + reduced-motion support
   ========================================================================= */

import React, { memo, useMemo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page, id-guarded
========================================================= */

const STYLE_ID = "seller-form-header-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes sfhEnter {
      from { opacity: 0; transform: translateY(8px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sfhTitleIn {
      from { opacity: 0; transform: translateY(5px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sfhOrbA {
      0%,100% { transform: translate3d(0, 0, 0) scale(1); }
      50%     { transform: translate3d(-10px, 12px, 0) scale(1.06); }
    }
    @keyframes sfhOrbB {
      0%,100% { transform: translate3d(0, 0, 0) scale(1); }
      50%     { transform: translate3d(12px, -8px, 0) scale(1.05); }
    }
    @keyframes sfhDot {
      0%,100% { transform: scale(1);   opacity: .6; }
      50%     { transform: scale(1.7); opacity: 0;  }
    }
    @keyframes sfhShine {
      0%, 88%  { transform: translateX(-160%) skewX(-14deg); opacity: 0; }
      92%      { opacity: .55; }
      98%      { transform: translateX(260%)  skewX(-14deg); opacity: 0; }
      100%     { transform: translateX(-160%) skewX(-14deg); opacity: 0; }
    }

    .sfh-enter   { animation: sfhEnter .32s cubic-bezier(.22,1,.36,1) both; }
    .sfh-title   { animation: sfhTitleIn .42s cubic-bezier(.22,1,.36,1) both; }
    .sfh-title-2 { animation: sfhTitleIn .5s  cubic-bezier(.22,1,.36,1) .06s both; }
    .sfh-orb-a   { animation: sfhOrbA 14s ease-in-out infinite; }
    .sfh-orb-b   { animation: sfhOrbB 16s ease-in-out infinite; }
    .sfh-dot     { animation: sfhDot 2.2s ease-in-out infinite; }
    .sfh-shine   { animation: sfhShine 7s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .sfh-enter,
      .sfh-title,
      .sfh-title-2,
      .sfh-orb-a,
      .sfh-orb-b,
      .sfh-dot,
      .sfh-shine { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   MODE CONFIG — pre-computed, module level
========================================================= */

const MODE_CONFIG = {
  edit: {
    label: "Edit Mode",
    title: "Edit Category",
    subtitle: "Update category information, image and status.",
    icon: "bi-pencil-square",
    badge: "border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep",
    dot: "bg-seller-gold",
    iconBubble:
      "border-seller-gold/30 bg-gradient-to-br from-seller-gold-50 to-seller-gold-soft text-seller-gold-deep",
  },
  create: {
    label: "Create Mode",
    title: "Create Category",
    subtitle: "Create a new category for your SJR CROWNIA store.",
    icon: "bi-plus-circle-fill",
    badge:
      "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700",
    dot: "bg-seller-emerald-500",
    iconBubble:
      "border-seller-emerald-200 bg-gradient-to-br from-seller-emerald-50 to-seller-emerald-100 text-seller-emerald-700",
  },
};

/* =========================================================
   COMPONENT
========================================================= */

const CategoryFormHeader = memo(function CategoryFormHeader({
  isEditMode = false,
  formLoading = false,
  onBack,
}) {
  ensureStyles();

  const mode = useMemo(
    () => (isEditMode ? MODE_CONFIG.edit : MODE_CONFIG.create),
    [isEditMode]
  );

  return (
    <header className="sfh-enter relative isolate overflow-hidden rounded-2xl border border-seller-border bg-seller-surface shadow-seller-sm sm:rounded-3xl">
      {/* Top accent with CSS shimmer */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] overflow-hidden"
      >
        <span className="absolute inset-0 bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-80" />
        <span className="sfh-shine absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-white/60 to-transparent" />
      </span>

      {/* Ambient orbs */}
      <span
        aria-hidden="true"
        className="sfh-orb-a pointer-events-none absolute -right-20 -top-20 h-44 w-44 rounded-full bg-seller-gold/10 blur-3xl sm:h-56 sm:w-56"
      />
      <span
        aria-hidden="true"
        className="sfh-orb-b pointer-events-none absolute -bottom-24 -left-16 h-40 w-40 rounded-full bg-seller-navy/[0.05] blur-3xl sm:h-52 sm:w-52"
      />

      <div className="relative p-4 sm:p-5 lg:p-6">
        {/* -------------------- TOP ROW -------------------- */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Brand pill */}
          <span className="inline-flex min-w-0 items-center gap-2 rounded-full border border-seller-gold/25 bg-gradient-to-r from-seller-gold-50 to-seller-gold-soft/60 py-1 pl-1 pr-3 shadow-seller-xs">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-seller-navy to-seller-navy-light text-seller-gold shadow-[0_2px_6px_rgba(7,29,73,0.28)] sm:h-7 sm:w-7">
              <i className="bi bi-grid-3x3-gap-fill text-[11px] sm:text-xs" />
            </span>
            <span className="truncate text-[10px] font-extrabold uppercase tracking-[0.18em] text-seller-gold-deep sm:text-[11px]">
              SJR CROWNIA
            </span>
          </span>

          {/* Back button (right) */}
          <button
            type="button"
            onClick={onBack}
            disabled={formLoading}
            className="
              group/back ml-auto inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5
              rounded-full border border-seller-border bg-seller-cream px-3 py-1.5
              text-[12px] font-bold text-seller-text shadow-seller-xs
              transition-all duration-200 ease-out
              hover:-translate-y-0.5 hover:border-seller-gold/50 hover:bg-seller-surface
              hover:shadow-seller-sm
              focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2
              active:translate-y-0
              disabled:cursor-not-allowed disabled:opacity-50
              disabled:hover:translate-y-0
              sm:min-h-10 sm:px-4 sm:text-sm
              motion-reduce:transform-none
            "
          >
            <i
              className="
                bi bi-arrow-left text-[14px]
                transition-transform duration-200
                group-hover/back:-translate-x-0.5
                motion-reduce:transform-none
              "
              aria-hidden="true"
            />
            <span>Back</span>
          </button>
        </div>

        {/* -------------------- MAIN ROW -------------------- */}
        <div className="mt-4 flex items-start gap-3 sm:mt-5 sm:gap-4">
          {/* Icon bubble */}
          <span
            className={[
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border shadow-seller-xs",
              "sm:h-12 sm:w-12",
              mode.iconBubble,
            ].join(" ")}
            aria-hidden="true"
          >
            <i className={`bi ${mode.icon} text-lg sm:text-xl`} />
          </span>

          {/* Title + badge + subtitle */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <h1 className="sfh-title min-w-0 truncate text-xl font-extrabold leading-tight tracking-[-0.02em] text-seller-navy sm:text-2xl lg:text-[26px]">
                {mode.title}
              </h1>

              <span
                className={[
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1",
                  "text-[10px] font-bold uppercase tracking-[0.1em] sm:text-[11px]",
                  mode.badge,
                ].join(" ")}
              >
                <span className="relative flex h-1.5 w-1.5 shrink-0">
                  <span
                    className={`sfh-dot absolute inset-0 rounded-full ${mode.dot}`}
                  />
                  <span
                    className={`relative h-1.5 w-1.5 rounded-full ${mode.dot}`}
                  />
                </span>
                <i className={`bi ${mode.icon} text-[11px]`} aria-hidden="true" />
                <span>{mode.label}</span>
              </span>
            </div>

            <p className="sfh-title-2 mt-1.5 max-w-2xl text-[12px] leading-5 text-seller-muted sm:text-sm sm:leading-6">
              {mode.subtitle}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
});

export default CategoryFormHeader;