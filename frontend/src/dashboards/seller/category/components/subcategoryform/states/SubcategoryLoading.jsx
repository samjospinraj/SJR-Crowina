"use strict";

/* =========================================================================
   SubcategoryLoading — "Cascade Rings" (final)
   -------------------------------------------------------------------------
   FIXES
   • Removed non-standard breakpoints (`xs:`, `4xl:`) that silently no-op'd
   • All keyframes live in a single injected <style> tag (was ~10 inline
     animate-[…] utilities per render → now 0)
   • Stagger for step chips uses CSS nth-child, no inline style objects
   • Sub-components memoized (CascadeRings, StepChip, BrandMark, AmbientBG)
   • Faster timing: card enters in 0.16s, rings cascade 0.9 / 1.2 / 1.5s
   • Only standard breakpoints (sm / lg / xl / 2xl)
   • Ambient background is static (zero paint cost when idle)
   ========================================================================= */

import React, { memo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-subcategory-loading-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    /* ------------- Core animations ------------- */
    @keyframes sclCardIn {
      from { opacity: 0; transform: translateY(8px) scale(.985); }
      to   { opacity: 1; transform: translateY(0)   scale(1); }
    }
    @keyframes sclRise {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sclRiseFast {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sclSpin {
      to { transform: rotate(360deg); }
    }
    @keyframes sclSpinRev {
      to { transform: rotate(-360deg); }
    }
    @keyframes sclPulse {
      0%,100% { transform: scale(1);    opacity: .55; }
      50%     { transform: scale(1.18); opacity: 1;   }
    }
    @keyframes sclDot {
      0%,100% { transform: scale(1);   opacity: .6; }
      50%     { transform: scale(1.9); opacity: 0;  }
    }
    @keyframes sclShimmer {
      0%   { background-position: -140% 0; }
      100% { background-position:  240% 0; }
    }
    @keyframes sclEmblemGlow {
      0%,100% { box-shadow: 0 8px 20px rgba(7,29,73,.28), 0 0 0 0 rgba(212,175,55,.28); }
      50%     { box-shadow: 0 8px 20px rgba(7,29,73,.28), 0 0 0 10px rgba(212,175,55,0); }
    }

    /* ------------- Utility classes ------------- */
    .scl-card-in    { animation: sclCardIn .16s cubic-bezier(.22,1,.36,1) both; }
    .scl-rise       { animation: sclRise .22s cubic-bezier(.22,1,.36,1) both; }
    .scl-rise-fast  { animation: sclRiseFast .16s cubic-bezier(.22,1,.36,1) both; }
    .scl-ring-outer { animation: sclSpin 1.5s linear infinite; }
    .scl-ring-mid   { animation: sclSpinRev 1.2s linear infinite; }
    .scl-ring-inner { animation: sclSpin .9s linear infinite; }
    .scl-emblem     { animation: sclEmblemGlow 1s ease-in-out infinite; }
    .scl-pulse      { animation: sclPulse 1s ease-in-out infinite; }
    .scl-dot        { animation: sclDot 1.4s ease-in-out infinite; }
    .scl-shimmer {
      background-size: 200% 100%;
      animation: sclShimmer .95s linear infinite;
    }

    /* Step chip stagger via nth-child — no JS, no inline styles */
    .scl-steps > .scl-step:nth-child(1) { animation-delay: .02s; }
    .scl-steps > .scl-step:nth-child(2) { animation-delay: .06s; }
    .scl-steps > .scl-step:nth-child(3) { animation-delay: .10s; }

    @media (prefers-reduced-motion: reduce) {
      .scl-card-in, .scl-rise, .scl-rise-fast,
      .scl-ring-outer, .scl-ring-mid, .scl-ring-inner,
      .scl-emblem, .scl-pulse, .scl-dot, .scl-shimmer {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   STATIC DATA — one array, frozen
========================================================= */

const LOADING_STEPS = Object.freeze([
  Object.freeze({ id: "fetch",    icon: "bi-cloud-arrow-down-fill", label: "Fetch" }),
  Object.freeze({ id: "validate", icon: "bi-shield-lock-fill",      label: "Validate" }),
  Object.freeze({ id: "prepare",  icon: "bi-magic",                 label: "Prepare" }),
]);

/* =========================================================
   AMBIENT BACKGROUND — static, zero animation
========================================================= */

const AmbientBackground = memo(function AmbientBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div className="absolute -left-24 -top-24 h-56 w-56 rounded-full bg-seller-gold-100/50 blur-3xl sm:h-72 sm:w-72 lg:h-96 lg:w-96" />
      <div className="absolute -bottom-28 -right-24 h-64 w-64 rounded-full bg-seller-navy-soft/30 blur-3xl sm:h-80 sm:w-80 lg:h-[28rem] lg:w-[28rem]" />
      <div className="absolute inset-0 opacity-[0.03] [background-image:linear-gradient(to_right,#071d49_1px,transparent_1px),linear-gradient(to_bottom,#071d49_1px,transparent_1px)] [background-size:36px_36px] sm:[background-size:44px_44px]" />
    </div>
  );
});

/* =========================================================
   CASCADE RINGS — three concentric arcs, tiered by speed
========================================================= */

const CascadeRings = memo(function CascadeRings() {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto flex h-24 w-24 items-center justify-center sm:h-28 sm:w-28 lg:h-32 lg:w-32"
    >
      {/* TIER 3 — outer — sub-sub categories */}
      <span className="scl-ring-outer absolute inset-0 rounded-full border-2 border-seller-border-light/60 border-t-seller-navy" />

      {/* TIER 2 — mid — subcategories */}
      <span className="scl-ring-mid absolute inset-2 rounded-full border-2 border-seller-gold-200/50 border-r-seller-gold sm:inset-3" />

      {/* TIER 1 — inner — categories */}
      <span className="scl-ring-inner absolute inset-4 rounded-full border-2 border-transparent border-b-seller-navy-light border-t-seller-gold-light sm:inset-5 sm:border-[3px]" />

      {/* Center emblem */}
      <span className="scl-emblem relative flex h-11 w-11 items-center justify-center rounded-2xl border border-seller-gold/40 bg-gradient-to-br from-seller-navy to-seller-navy-deep text-seller-gold sm:h-12 sm:w-12 lg:h-14 lg:w-14">
        <i className="bi bi-diagram-3-fill text-base sm:text-lg lg:text-xl" />
      </span>
    </div>
  );
});

/* =========================================================
   STEP CHIP — memoized, stagger via nth-child
========================================================= */

const StepChip = memo(function StepChip({ step, active }) {
  return (
    <li
      className={[
        "scl-step scl-rise-fast flex min-w-0 flex-1 flex-col items-center gap-1 rounded-lg border px-1.5 py-1.5",
        "transition-colors duration-100 sm:flex-row sm:gap-2 sm:rounded-xl sm:px-2.5 sm:py-2",
        active
          ? "border-seller-gold/45 bg-seller-gold-50"
          : "border-seller-border-light bg-seller-surface-soft",
      ].join(" ")}
    >
      <span
        aria-hidden="true"
        className={[
          "flex h-6 w-6 shrink-0 items-center justify-center rounded-md sm:h-7 sm:w-7 sm:rounded-lg",
          active
            ? "bg-gradient-to-br from-seller-navy to-seller-navy-light text-seller-gold"
            : "bg-seller-surface text-seller-text-light",
        ].join(" ")}
      >
        {active ? (
          <i className="bi bi-arrow-repeat scl-ring-inner text-[11px] sm:text-xs" />
        ) : (
          <i className={`bi ${step.icon} text-[11px] sm:text-xs`} />
        )}
      </span>
      <span
        className={[
          "truncate text-[9px] font-black uppercase tracking-[0.1em] sm:text-[10px]",
          active ? "text-seller-gold-700" : "text-seller-text-light",
        ].join(" ")}
      >
        {step.label}
      </span>
    </li>
  );
});

/* =========================================================
   BRAND MARK — header brand pill
========================================================= */

const BrandMark = memo(function BrandMark() {
  return (
    <div className="relative flex min-w-0 items-center gap-3">
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-seller-gold/30 bg-white/10 text-seller-gold shadow-[0_4px_12px_rgba(212,175,55,0.18)] sm:h-10 sm:w-10 sm:rounded-2xl"
      >
        <i className="bi bi-diagram-3-fill text-sm sm:text-base" />
      </span>

      <div className="min-w-0">
        <span className="block text-[9px] font-extrabold uppercase tracking-[0.18em] text-seller-gold-light sm:text-[10px]">
          Category Management
        </span>
        <span className="mt-0.5 block truncate text-sm font-bold text-white sm:text-base lg:text-lg">
          SJR CROWNIA
        </span>
      </div>
    </div>
  );
});

/* =========================================================
   LIVE LOADING PILL — top-right badge in the header
========================================================= */

const LoadingPill = memo(function LoadingPill() {
  return (
    <span className="ml-auto flex shrink-0 items-center gap-1.5">
      <span aria-hidden="true" className="relative flex h-2 w-2">
        <span className="scl-dot absolute inset-0 rounded-full bg-seller-gold" />
        <span className="relative h-2 w-2 rounded-full bg-seller-gold" />
      </span>
      <span className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-seller-gold-light sm:text-[10px]">
        Loading
      </span>
    </span>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SubcategoryLoading = memo(function SubcategoryLoading() {
  ensureStyles();

  return (
    <main
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading subcategory form"
      className="relative flex min-h-screen min-h-dvh w-full items-center justify-center overflow-hidden bg-gradient-to-br from-seller-cream via-seller-surface to-seller-ivory px-3 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-16 xl:px-10 2xl:px-12 2xl:py-20"
    >
      <AmbientBackground />

      {/* Card */}
      <section
        className="scl-card-in relative z-10 w-full max-w-sm overflow-hidden rounded-3xl border border-seller-border bg-seller-surface/95 shadow-seller-xl backdrop-blur-sm sm:max-w-lg lg:max-w-xl 2xl:max-w-2xl"
      >
        {/* ================= HEADER ================= */}
        <header className="relative overflow-hidden bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light px-5 py-4 sm:px-7 sm:py-5 lg:px-9 lg:py-6">
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-seller-gold to-transparent"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-20 h-40 w-40 rounded-full bg-seller-gold/10 blur-3xl sm:h-52 sm:w-52"
          />

          <div className="relative flex items-center gap-3">
            <BrandMark />
            <LoadingPill />
          </div>
        </header>

        {/* ================= BODY ================= */}
        <div className="px-5 py-6 text-center sm:px-8 sm:py-7 lg:px-10 lg:py-8 xl:px-12">
          <CascadeRings />

          <h1 className="scl-rise mt-5 text-lg font-black tracking-[-0.02em] text-seller-navy sm:mt-6 sm:text-2xl lg:text-3xl">
            Loading categories
          </h1>

          <p className="scl-rise mt-1.5 mx-auto max-w-md text-xs leading-5 text-seller-muted sm:mt-2 sm:text-sm sm:leading-6 lg:text-[15px]">
            Preparing your subcategory form. This will only take a moment.
          </p>

          {/* Progress bar */}
          <div
            aria-hidden="true"
            className="mx-auto mt-5 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-seller-border-light sm:mt-6"
          >
            <div className="scl-shimmer h-full w-2/3 rounded-full bg-gradient-to-r from-seller-navy via-seller-gold to-seller-gold-light" />
          </div>

          {/* Steps */}
          <ul className="scl-steps mx-auto mt-5 flex max-w-md items-stretch gap-1.5 sm:mt-6 sm:gap-2">
            {LOADING_STEPS.map((step, index) => (
              <StepChip key={step.id} step={step} active={index === 0} />
            ))}
          </ul>

          {/* Security note */}
          <div className="mt-5 inline-flex items-center justify-center gap-1.5 text-[10px] font-semibold text-seller-muted sm:mt-6 sm:text-[11px] lg:text-xs">
            <i
              aria-hidden="true"
              className="bi bi-shield-check text-seller-emerald-600"
            />
            <span>Secure connection to SJR CROWNIA</span>
          </div>
        </div>

        {/* Bottom accent */}
        <span
          aria-hidden="true"
          className="block h-1 w-full bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-70"
        />
      </section>

      <span className="sr-only">
        Loading categories and preparing the subcategory form.
      </span>
    </main>
  );
});

export default SubcategoryLoading;