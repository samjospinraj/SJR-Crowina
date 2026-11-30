"use strict";

/* =========================================================================
   CategoryDetailsChildren — "Royal Grid" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every hard-coded hex colour (#e6e2d6, #d4af37, #071d49,
     #8c6818, #f8f6ef, #666666, #17233c, #f5e8b3) with brand tokens
   • Removed 7 non-standard breakpoints (min-[375px]:, min-[480px]:,
     min-[640px]:, min-[1024px]:, min-[1280px]:, min-[1920px]:,
     min-[2560px]:)
   • Replaced `animate-seller-fade-up` and `animate-seller-pulse-soft`
     with self-contained `cdc*` animations injected once per page
   • Removed inline `style={{ animationDelay }}` → CSS nth-child stagger
     for the first 8 children, additional children render instantly
   • Narrowed `duration-500` / `duration-700` transitions → 200/300ms
   • Removed the expensive icon shine sweep (blurred translate 700ms on a
     40px element) — replaced with a subtle tone shift on hover
   • Extracted + memoized: SectionHeader, CountBadge, EmptyState,
     ChildCardWrapper
   • Only standard breakpoints (sm / md / lg / xl / 2xl)
   ========================================================================= */

import { memo, useMemo } from "react";

import CategoryDetailsChildCard from "./CategoryDetailsChildCard";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-category-children-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes cdcEnter {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes cdcRise {
      from { opacity: 0; transform: translateY(3px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes cdcGlow {
      0%,100% { transform: translate(-50%, -50%) scale(1);    opacity: .55; }
      50%     { transform: translate(-50%, -50%) scale(1.08); opacity: .8;  }
    }

    .cdc-enter { animation: cdcEnter .20s cubic-bezier(.22,1,.36,1) both; }
    .cdc-rise  { animation: cdcRise .18s cubic-bezier(.22,1,.36,1) both; }
    .cdc-glow  { animation: cdcGlow 5s ease-in-out infinite; }

    /* Stagger first 8 children only — later children render instantly */
    .cdc-grid > .cdc-item:nth-child(1) { animation-delay: 0s; }
    .cdc-grid > .cdc-item:nth-child(2) { animation-delay: .05s; }
    .cdc-grid > .cdc-item:nth-child(3) { animation-delay: .10s; }
    .cdc-grid > .cdc-item:nth-child(4) { animation-delay: .15s; }
    .cdc-grid > .cdc-item:nth-child(5) { animation-delay: .20s; }
    .cdc-grid > .cdc-item:nth-child(6) { animation-delay: .25s; }
    .cdc-grid > .cdc-item:nth-child(7) { animation-delay: .30s; }
    .cdc-grid > .cdc-item:nth-child(8) { animation-delay: .35s; }

    @media (prefers-reduced-motion: reduce) {
      .cdc-enter, .cdc-rise, .cdc-glow {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   COUNT BADGE — memoized
========================================================= */

const CountBadge = memo(function CountBadge({ count, label }) {
  return (
    <span
      aria-label={`${count} ${label.toLowerCase()}`}
      className="inline-flex w-fit shrink-0 items-center gap-2 self-start rounded-full border border-seller-gold-200 bg-seller-surface-soft px-3 py-1.5 text-xs font-bold text-seller-navy shadow-seller-xs transition-[border-color,background-color,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-seller-gold/60 hover:bg-seller-gold-50 motion-reduce:transform-none motion-reduce:transition-none sm:self-auto sm:px-3.5 sm:py-2"
    >
      <span
        aria-hidden="true"
        className="flex h-6 w-6 items-center justify-center rounded-full bg-seller-navy text-seller-gold shadow-seller-xs"
      >
        <i className="bi bi-grid-3x3-gap-fill text-[10px]" />
      </span>
      <span className="tabular-nums text-seller-gold-deep">{count}</span>
      <span>{label}</span>
    </span>
  );
});

/* =========================================================
   SECTION HEADER — memoized
========================================================= */

const SectionHeader = memo(function SectionHeader({
  title,
  subtitle,
  count,
  countLabel,
}) {
  return (
    <header className="relative z-10 mb-5 flex min-w-0 flex-col gap-4 sm:mb-6 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
      {/* Title block */}
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep shadow-seller-xs transition-[border-color,transform] duration-200 ease-out group-hover/section:scale-[1.03] group-hover/section:border-seller-gold/60 motion-reduce:transform-none motion-reduce:transition-none sm:h-12 sm:w-12"
        >
          <i className="bi bi-collection-fill relative z-10 text-base sm:text-lg" />
        </span>

        <div className="min-w-0 flex-1">
          <p className="mb-0.5 text-[9px] font-bold uppercase tracking-[0.16em] text-seller-gold-deep sm:text-[10px]">
            Category Structure
          </p>

          <h3
            id="child-categories-title"
            className="min-w-0 truncate text-base font-black tracking-[-0.01em] text-seller-navy sm:text-lg lg:text-xl"
            title={title}
          >
            {title}
          </h3>

          <p
            className="mt-0.5 min-w-0 truncate text-xs leading-5 text-seller-muted sm:text-sm"
            title={subtitle}
          >
            {subtitle}
          </p>
        </div>
      </div>

      {/* Count badge */}
      <CountBadge count={count} label={countLabel} />
    </header>
  );
});

/* =========================================================
   EMPTY STATE — memoized
========================================================= */

const EmptyState = memo(function EmptyState() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="cdc-rise relative flex min-h-[240px] w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-seller-border bg-seller-surface-soft/60 px-5 py-9 text-center transition-[border-color,background-color] duration-200 ease-out hover:border-seller-gold/45 hover:bg-seller-surface-soft motion-reduce:transition-none sm:min-h-[260px] sm:rounded-3xl sm:px-8 sm:py-10 lg:min-h-[280px]"
    >
      {/* Centre glow */}
      <span
        aria-hidden="true"
        className="cdc-glow pointer-events-none absolute left-1/2 top-1/2 h-40 w-40 rounded-full bg-seller-gold/[0.06] blur-3xl"
      />

      {/* Icon */}
      <span
        aria-hidden="true"
        className="relative z-10 mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-white text-seller-gold-deep shadow-seller-sm transition-transform duration-200 ease-out hover:-rotate-2 hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none sm:h-16 sm:w-16"
      >
        <i className="bi bi-inbox text-xl sm:text-2xl" />
      </span>

      {/* Eyebrow */}
      <span className="relative z-10 mb-1 text-[9px] font-bold uppercase tracking-[0.16em] text-seller-gold-deep sm:text-[10px]">
        Empty Collection
      </span>

      {/* Title */}
      <h4 className="relative z-10 mb-1.5 text-sm font-extrabold tracking-[-0.01em] text-seller-navy sm:text-base">
        No child categories
      </h4>

      {/* Description */}
      <p className="relative z-10 max-w-md text-xs leading-5 text-seller-muted sm:text-sm sm:leading-6">
        There are currently no child categories connected to this category.
      </p>

      {/* Bottom accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/2 h-0.5 w-24 -translate-x-1/2 bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-60"
      />
    </div>
  );
});

/* =========================================================
   CHILD CARD WRAPPER — memoized
========================================================= */

const ChildCardWrapper = memo(function ChildCardWrapper({ child, onView }) {
  return (
    <div className="cdc-item cdc-rise h-full min-w-0">
      <CategoryDetailsChildCard child={child} onView={onView} />
    </div>
  );
});

/* =========================================================
   CHILD ID RESOLVER
========================================================= */

const getChildKey = (child, index) => {
  if (!child || typeof child !== "object") return `child-${index}`;
  return (
    child.id ??
    child._id ??
    child.categoryId ??
    child.subcategoryId ??
    child.subCategoryId ??
    child.subSubcategoryId ??
    child.subsubcategoryId ??
    `child-${index}`
  );
};

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryDetailsChildren = memo(function CategoryDetailsChildren({
  children = [],
  title = "Child Categories",
  subtitle = "Categories under this level",
  onView,
}) {
  ensureStyles();

  /* ---------------- Safe children ---------------- */
  const safeChildren = useMemo(
    () => (Array.isArray(children) ? children : []),
    [children]
  );

  const childCount = safeChildren.length;
  const countLabel = childCount === 1 ? "Item" : "Items";

  const safeTitle = useMemo(
    () => String(title || "Child Categories").trim(),
    [title]
  );

  const safeSubtitle = useMemo(
    () =>
      String(subtitle || "Categories under this level").trim(),
    [subtitle]
  );

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section
      aria-labelledby="child-categories-title"
      className="cdc-enter group/section relative w-full min-w-0 overflow-hidden rounded-2xl border border-seller-border bg-seller-white p-4 shadow-seller-sm transition-[border-color,box-shadow] duration-200 ease-out hover:border-seller-gold/40 hover:shadow-seller-md motion-reduce:transition-none sm:rounded-3xl sm:p-5 lg:p-6 xl:p-7"
    >
      {/* Top gold accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-70 transition-opacity duration-200 ease-out group-hover/section:opacity-100 motion-reduce:transition-none"
      />

      {/* Corner glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-20 h-40 w-40 rounded-full bg-seller-gold/[0.07] blur-3xl transition-transform duration-300 ease-out group-hover/section:scale-110 motion-reduce:transform-none motion-reduce:transition-none"
      />

      <SectionHeader
        title={safeTitle}
        subtitle={safeSubtitle}
        count={childCount}
        countLabel={countLabel}
      />

      {/* Content */}
      {childCount === 0 ? (
        <EmptyState />
      ) : (
        <div className="cdc-grid relative z-10 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:gap-5 lg:grid-cols-2 xl:grid-cols-3 2xl:gap-6">
          {safeChildren.map((child, index) => (
            <ChildCardWrapper
              key={getChildKey(child, index)}
              child={child}
              onView={onView}
            />
          ))}
        </div>
      )}

      {/* Bottom gold accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 bottom-0 h-px bg-gradient-to-r from-transparent via-seller-gold/45 to-transparent"
      />
    </section>
  );
});

export default CategoryDetailsChildren;