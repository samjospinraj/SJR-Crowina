"use strict";

/* =========================================================================
   SubcategoryStatusField — "Royal Status Card" (final)
   -------------------------------------------------------------------------
   FIXES
   • Removed non-standard breakpoint (min-[375px]:)
   • Removed invalid tokens: duration-250 (not in default Tailwind duration scale)
   • Removed arbitrary max-w-[1920px] — replaced with max-w-6xl 2xl:max-w-7xl
   • Replaced every inline animate-[…] custom keyframe with self-contained
     ssf* animations injected once per page
   • Merged the duplicated mobile + desktop availability strips into a
     single responsive block (was 2 DOM subtrees, now 1)
   • Content moved to module-level constants — zero per-render allocation
   • Only standard breakpoints (sm / md / lg / xl / 2xl)
   ========================================================================= */

import { memo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-subcategory-status-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes ssfEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes ssfRise {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes ssfPulse {
      0%,100% { transform: scale(1);   opacity: .65; }
      50%     { transform: scale(2);   opacity: 0;   }
    }
    @keyframes ssfGlow {
      0%,100% { transform: scale(1);    opacity: .55; }
      50%     { transform: scale(1.08); opacity: .75; }
    }

    .ssf-enter { animation: ssfEnter .20s cubic-bezier(.22,1,.36,1) both; }
    .ssf-rise  { animation: ssfRise .20s cubic-bezier(.22,1,.36,1) both; }
    .ssf-pulse { animation: ssfPulse 1.6s ease-in-out infinite; }
    .ssf-glow  { animation: ssfGlow 8s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .ssf-enter, .ssf-rise, .ssf-pulse, .ssf-glow {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   CONSTANTS — frozen, module scope
========================================================= */

const HEADER = Object.freeze({
  eyebrowIcon: "bi-toggle-on",
  eyebrow: "Subcategory Status",
  badge: "Active",
  titleId: "subcategory-status-title",
  title: "Subcategory is active",
  description:
    "This subcategory is available when creating or assigning products.",
});

const AVAILABILITY = Object.freeze({
  label: "Availability",
  value: "Available for products",
});

const INFO_TEXT =
  "New subcategories are created as active by default. You can manage their status later from the subcategory list.";

/* =========================================================
   ICON BADGE — memoized
========================================================= */

const IconBadge = memo(function IconBadge() {
  return (
    <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-seller-emerald-200 bg-gradient-to-br from-seller-emerald-50 to-seller-emerald-100 text-seller-emerald-700 shadow-seller-xs transition-transform duration-200 ease-out group-hover/status:scale-105 motion-reduce:transition-none motion-reduce:transform-none sm:h-12 sm:w-12 sm:rounded-2xl lg:h-14 lg:w-14">
      {/* Pulsing ring */}
      <span
        aria-hidden="true"
        className="ssf-pulse pointer-events-none absolute inset-0 rounded-xl border border-seller-emerald-300/60 sm:rounded-2xl"
      />
      <i
        aria-hidden="true"
        className="bi bi-check-circle-fill relative z-10 text-lg sm:text-xl lg:text-2xl"
      />
    </span>
  );
});

/* =========================================================
   ACTIVE BADGE — memoized
========================================================= */

const ActiveBadge = memo(function ActiveBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-seller-emerald-200 bg-seller-emerald-50 px-2 py-0.5 text-[8px] font-bold uppercase tracking-[0.1em] text-seller-emerald-700 sm:px-2.5 sm:py-1 sm:text-[9px] md:text-[10px]">
      <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
        <span className="ssf-pulse absolute inset-0 rounded-full bg-seller-emerald-500" />
        <span className="relative h-1.5 w-1.5 rounded-full bg-seller-emerald-500" />
      </span>
      {HEADER.badge}
    </span>
  );
});

/* =========================================================
   AVAILABILITY STRIP — single, responsive for all devices
========================================================= */

const AvailabilityStrip = memo(function AvailabilityStrip() {
  return (
    <div className="flex w-full min-w-0 items-center gap-2.5 rounded-xl border border-seller-emerald-100 bg-seller-emerald-50/60 px-3 py-2.5 sm:w-auto sm:shrink-0 sm:gap-3 sm:rounded-2xl sm:px-3.5 lg:px-4 lg:py-3">
      <span
        aria-hidden="true"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-seller-emerald-100 text-seller-emerald-600 sm:h-8 sm:w-8 lg:h-9 lg:w-9"
      >
        <i className="bi bi-check2 text-sm sm:text-base" />
      </span>

      <div className="min-w-0 flex-1">
        <span className="block text-[9px] font-extrabold uppercase tracking-[0.14em] text-seller-emerald-600 sm:text-[10px]">
          {AVAILABILITY.label}
        </span>
        <strong className="mt-0.5 block truncate text-[11px] font-extrabold text-seller-navy sm:text-xs lg:text-sm">
          {AVAILABILITY.value}
        </strong>
      </div>
    </div>
  );
});

/* =========================================================
   INFO STRIP — memoized
========================================================= */

const InfoStrip = memo(function InfoStrip() {
  return (
    <div className="ssf-rise mt-4 flex min-w-0 items-start gap-2.5 rounded-xl border border-seller-border-light bg-seller-surface-soft px-3 py-2.5 sm:mt-5 sm:items-center sm:px-4 sm:py-3 md:rounded-2xl">
      <i
        aria-hidden="true"
        className="bi bi-info-circle-fill mt-0.5 shrink-0 text-[11px] text-seller-gold-700 sm:mt-0 sm:text-xs md:text-sm"
      />
      <p className="min-w-0 text-[10px] font-medium leading-4 text-seller-muted sm:text-[11px] sm:leading-5 md:text-xs">
        {INFO_TEXT}
      </p>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SubcategoryStatusField = memo(function SubcategoryStatusField() {
  ensureStyles();

  return (
    <section
      aria-labelledby={HEADER.titleId}
      className="ssf-enter group/status relative isolate w-full min-w-0 overflow-hidden border-b border-seller-border bg-gradient-to-br from-seller-surface via-seller-ivory to-seller-surface-soft"
    >
      {/* Top gold accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-[2px] w-16 bg-gradient-to-r from-seller-gold-deep via-seller-gold to-transparent sm:w-24 lg:w-32"
      />

      {/* Corner glow — one slow 8s pulse */}
      <span
        aria-hidden="true"
        className="ssf-glow pointer-events-none absolute -right-16 -top-20 h-40 w-40 rounded-full bg-seller-gold-200/30 blur-3xl sm:-right-12 sm:-top-24 sm:h-48 sm:w-48 lg:h-56 lg:w-56"
      />

      <div className="relative z-10 mx-auto w-full max-w-6xl px-3 py-4 sm:px-6 sm:py-5 md:px-7 md:py-6 lg:px-8 lg:py-6 xl:px-10 2xl:max-w-7xl 2xl:px-12">
        {/* Main row */}
        <div className="flex min-w-0 flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
          {/* Left — icon + text */}
          <div className="flex min-w-0 flex-1 items-start gap-3 sm:gap-4">
            <IconBadge />

            <div className="min-w-0 flex-1">
              {/* Eyebrow + badge */}
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
                <span className="inline-flex min-w-0 items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-seller-gold-700 sm:text-[10px] sm:tracking-[0.14em] md:text-[11px]">
                  <i
                    aria-hidden="true"
                    className={`bi ${HEADER.eyebrowIcon} shrink-0`}
                  />
                  <span className="truncate">{HEADER.eyebrow}</span>
                </span>

                <ActiveBadge />
              </div>

              {/* Title */}
              <h2
                id={HEADER.titleId}
                className="mt-1.5 text-[13px] font-extrabold leading-5 tracking-[-0.01em] text-seller-navy sm:mt-2 sm:text-base sm:leading-6 md:text-lg lg:text-xl"
              >
                {HEADER.title}
              </h2>

              {/* Description */}
              <p className="mt-1 max-w-2xl text-[11px] font-medium leading-5 text-seller-muted sm:mt-1.5 sm:text-xs sm:leading-5 md:text-sm md:leading-6 lg:text-[15px]">
                {HEADER.description}
              </p>
            </div>
          </div>

          {/* Right — availability (single responsive block) */}
          <AvailabilityStrip />
        </div>

        <InfoStrip />
      </div>

      {/* Bottom gold accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 h-px w-24 bg-gradient-to-l from-seller-gold to-transparent opacity-40 sm:w-40 lg:w-56"
      />
    </section>
  );
});

export default SubcategoryStatusField;