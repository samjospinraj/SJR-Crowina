"use strict";

/* =========================================================================
   StatsSection — "Metric Trio" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced `animate-seller-card-in` (custom keyframe assumed in config)
     with self-contained `st*` animations injected once per page
   • Replaced inline `style={{ animationDelay }}` with CSS nth-child stagger
   • Progress bar no longer uses `transition-all duration-1000 ease-out`
     (1-second transition triggered on every re-render). Now animates from
     0 → target via a single CSS keyframe on mount — one pass, done.
   • Replaced raw `bg-seller-navy text-seller-white` (unused elsewhere) with
     the same navy gradient used across your form components
   • Added `prefers-reduced-motion` handling
   • `StatCard` extracted and memoized — count/activeCount changes only
     re-render the affected card
   • `StatsSection` itself memoized
   • Only standard breakpoints (sm / md / lg)
   • All animations are transform + opacity + width → GPU-friendly
   ========================================================================= */

import { memo, useMemo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-stats-section-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes stEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes stGrow {
      from { width: 0%; }
    }

    .st-enter { animation: stEnter .24s cubic-bezier(.22,1,.36,1) both; }
    .st-grow  { animation: stGrow .9s cubic-bezier(.22,1,.36,1) both; }

    /* CSS nth-child stagger — no JS, no inline style objects */
    .st-grid > .st-card:nth-child(1) { animation-delay: 0s; }
    .st-grid > .st-card:nth-child(2) { animation-delay: .06s; }
    .st-grid > .st-card:nth-child(3) { animation-delay: .12s; }

    @media (prefers-reduced-motion: reduce) {
      .st-enter, .st-grow { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   STAT CARD — memoized
========================================================= */

const StatCard = memo(function StatCard({
  title,
  count,
  activeCount,
  icon,
  accent = "navy",
}) {
  /* Percentage — safe when count is 0 */
  const percentage = useMemo(() => {
    if (!count || count <= 0) return 0;
    const pct = Math.round((activeCount / count) * 100);
    if (!Number.isFinite(pct)) return 0;
    return Math.max(0, Math.min(100, pct));
  }, [count, activeCount]);

  /* Accent colour drives the progress bar tone */
  const barGradient =
    accent === "gold"
      ? "from-seller-gold-deep via-seller-gold to-seller-gold-light"
      : accent === "emerald"
      ? "from-seller-emerald-600 via-seller-emerald-500 to-seller-emerald-400"
      : "from-seller-navy-deep via-seller-navy to-seller-navy-light";

  /* Percentage label tone */
  const pctTone =
    count === 0
      ? "text-seller-muted"
      : percentage >= 80
      ? "text-seller-emerald-600"
      : percentage >= 50
      ? "text-seller-navy"
      : "text-seller-warning-600";

  /* Subtitle — reads naturally whether there are 0 or many */
  const activeLabel =
    count === 0
      ? "No items yet"
      : `${activeCount} active of ${count}`;

  return (
    <article className="st-card st-enter group/card relative flex flex-col justify-between overflow-hidden rounded-2xl border border-seller-border bg-seller-white p-5 shadow-seller-xs transition-[border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-1 hover:border-seller-gold/40 hover:shadow-seller-md motion-reduce:transform-none motion-reduce:transition-none sm:rounded-3xl sm:p-6">
      {/* Top gold accent — reveals on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-seller-gold-deep via-seller-gold to-transparent opacity-0 transition-opacity duration-300 group-hover/card:opacity-100"
      />

      {/* Header row — icon + bookmark */}
      <div className="mb-4 flex items-start justify-between gap-3 sm:mb-5">
        <span
          aria-hidden="true"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light text-seller-gold shadow-[0_6px_18px_rgba(7,29,73,0.20)] transition-transform duration-200 ease-out group-hover/card:scale-105 motion-reduce:transform-none"
        >
          <i className={`bi ${icon} text-lg sm:text-xl`} />
        </span>

        <span
          aria-hidden="true"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-seller-border bg-seller-surface-soft text-[10px] text-seller-muted"
        >
          <i className="bi bi-bookmark-fill" />
        </span>
      </div>

      {/* Count + labels */}
      <div className="mb-4 sm:mb-5">
        <h3 className="text-2xl font-extrabold tracking-[-0.02em] text-seller-navy tabular-nums sm:text-3xl">
          {count}
        </h3>
        <p className="mt-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-seller-muted sm:text-[11px]">
          {title}
        </p>
        <p className="mt-1 text-[11px] font-medium text-seller-text-light sm:text-xs">
          {activeLabel}
        </p>
      </div>

      {/* Progress bar */}
      <div className="flex items-center gap-3">
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percentage}
          aria-label={`${title} active percentage`}
          className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-seller-surface-soft"
        >
          <div
            className={`st-grow h-full rounded-full bg-gradient-to-r ${barGradient} motion-reduce:animation-none`}
            style={{ width: `${percentage}%` }}
          />
        </div>
        <span
          className={`shrink-0 text-xs font-extrabold tabular-nums sm:text-sm ${pctTone}`}
        >
          {percentage}%
        </span>
      </div>
    </article>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const StatsSection = memo(function StatsSection({
  categoriesCount = 0,
  categoriesActive = 0,
  subCategoriesCount = 0,
  subCategoriesActive = 0,
  subSubCategoriesCount = 0,
  subSubCategoriesActive = 0,
}) {
  ensureStyles();

  /* Static config — module-level once StatsSection is defined */
  const cards = useMemo(
    () => [
      {
        key: "categories",
        title: "Categories",
        count: categoriesCount,
        activeCount: categoriesActive,
        icon: "bi-grid-3x3-gap-fill",
        accent: "navy",
      },
      {
        key: "subCategories",
        title: "Sub Categories",
        count: subCategoriesCount,
        activeCount: subCategoriesActive,
        icon: "bi-diagram-3-fill",
        accent: "gold",
      },
      {
        key: "subSubCategories",
        title: "Sub Sub Categories",
        count: subSubCategoriesCount,
        activeCount: subSubCategoriesActive,
        icon: "bi-diagram-2-fill",
        accent: "emerald",
      },
    ],
    [
      categoriesCount,
      categoriesActive,
      subCategoriesCount,
      subCategoriesActive,
      subSubCategoriesCount,
      subSubCategoriesActive,
    ]
  );

  return (
    <div className="st-grid mb-6 grid w-full grid-cols-1 gap-4 sm:mb-8 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
      {cards.map((card) => (
        <StatCard
          key={card.key}
          title={card.title}
          count={card.count}
          activeCount={card.activeCount}
          icon={card.icon}
          accent={card.accent}
        />
      ))}
    </div>
  );
});

export default StatsSection;