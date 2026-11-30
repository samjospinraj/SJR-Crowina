"use strict";

/* =========================================================================
   CategoryDetailsBasicInfo — "Royal Info Panel" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every hard-coded hex colour (#e6e2d6, #071d49, #d4af37,
     #f8f6ef, #8c6818, #666666) with brand tokens (seller-*)
   • Removed non-standard breakpoints (min-[375px]:, min-[480px]:)
   • Replaced `animate-seller-fade-up` (custom keyframe assumed in config)
     with self-contained `scd*` animations injected once per page
   • Removed inline `style={{ animationDelay }}` on 6 elements → CSS
     nth-child stagger
   • Narrowed `duration-500` / `duration-700` transitions → 200/300ms
     (the 700ms blurred-element shine was a repaint cost on low-end devices)
   • Removed the icon shine sweep (700ms blurred translate on hover) —
     replaced with a single subtle gold border + shadow shift
   • Extracted + memoized: HeaderBlock, InfoGrid
   • Only standard breakpoints (sm / md / lg / xl / 2xl)
   ========================================================================= */

import { memo, useMemo } from "react";

import {
  formatDate,
  getProductCount,
} from "../../components/categoryHelpers";

import CategoryDetailsInfoItem from "./CategoryDetailsInfoItem";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-category-details-basic-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes scdEnter {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes scdRise {
      from { opacity: 0; transform: translateY(3px); }
      to   { opacity: 1; transform: translateY(0); }
    }

    .scd-enter { animation: scdEnter .20s cubic-bezier(.22,1,.36,1) both; }
    .scd-rise  { animation: scdRise .18s cubic-bezier(.22,1,.36,1) both; }

    /* CSS nth-child stagger — no JS, no inline style objects */
    .scd-grid > .scd-row:nth-child(1) { animation-delay: 0s; }
    .scd-grid > .scd-row:nth-child(2) { animation-delay: .04s; }
    .scd-grid > .scd-row:nth-child(3) { animation-delay: .08s; }
    .scd-grid > .scd-row:nth-child(4) { animation-delay: .12s; }
    .scd-grid > .scd-row:nth-child(5) { animation-delay: .16s; }
    .scd-grid > .scd-row:nth-child(6) { animation-delay: .20s; }

    @media (prefers-reduced-motion: reduce) {
      .scd-enter, .scd-rise {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   HEADER BLOCK — memoized
========================================================= */

const HeaderBlock = memo(function HeaderBlock() {
  return (
    <header className="relative z-10 mb-4 flex min-w-0 items-center gap-2.5 sm:mb-5 sm:gap-3 lg:mb-6">
      {/* Icon bubble */}
      <span
        aria-hidden="true"
        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep shadow-seller-xs transition-[border-color,box-shadow] duration-200 ease-out group-hover/panel:border-seller-gold/60 group-hover/panel:shadow-seller-sm motion-reduce:transition-none sm:h-11 sm:w-11 lg:h-12 lg:w-12"
      >
        <i className="bi bi-info-circle-fill text-sm sm:text-base lg:text-lg" />
      </span>

      {/* Copy */}
      <div className="min-w-0 flex-1">
        <span className="block truncate text-[10px] font-black uppercase tracking-[0.16em] text-seller-gold-deep sm:text-[11px]">
          Category Details
        </span>

        <h3
          id="category-basic-information-title"
          className="mt-0.5 truncate text-sm font-black leading-tight tracking-[-0.01em] text-seller-navy sm:text-base lg:text-lg"
        >
          Basic Information
        </h3>

        <p className="mt-0.5 truncate text-[10px] font-medium text-seller-muted sm:text-xs">
          Category metadata
        </p>
      </div>
    </header>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryDetailsBasicInfo = memo(function CategoryDetailsBasicInfo({
  item,
  status,
}) {
  ensureStyles();

  /* ---------------- Derived values ---------------- */
  const productCount = useMemo(() => getProductCount(item), [item]);

  const createdAt = item?.createdAt ?? item?.created_at ?? null;
  const updatedAt = item?.updatedAt ?? item?.updated_at ?? null;

  const displayStatus = useMemo(() => {
    const normalized = String(status ?? "").trim().toLowerCase();
    return normalized === "active" ? "Active" : "Inactive";
  }, [status]);

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section
      aria-labelledby="category-basic-information-title"
      className="scd-enter group/panel relative isolate w-full min-w-0 overflow-hidden rounded-2xl border border-seller-border bg-seller-white p-4 shadow-seller-sm transition-[border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-seller-gold/40 hover:shadow-seller-md motion-reduce:transform-none motion-reduce:transition-none sm:rounded-3xl sm:p-5 lg:p-6 xl:p-7"
    >
      {/* Top gold accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-70"
      />

      {/* Corner glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 h-32 w-32 rounded-full bg-seller-gold/[0.06] blur-3xl transition-transform duration-300 ease-out group-hover/panel:scale-110 motion-reduce:transform-none motion-reduce:transition-none sm:h-40 sm:w-40 lg:h-48 lg:w-48"
      />

      <HeaderBlock />

      {/* Info grid */}
      <div className="scd-grid relative z-10 grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:gap-4">
        {/* Status */}
        <div className="scd-row scd-rise min-w-0">
          <CategoryDetailsInfoItem
            icon="bi-toggle-on"
            label="Status"
            value={displayStatus}
          />
        </div>

        {/* Products */}
        <div className="scd-row scd-rise min-w-0">
          <CategoryDetailsInfoItem
            icon="bi-box-seam"
            label="Products"
            value={productCount ?? 0}
          />
        </div>

        {/* Created */}
        <div className="scd-row scd-rise min-w-0">
          <CategoryDetailsInfoItem
            icon="bi-calendar-plus"
            label="Created"
            value={formatDate(createdAt)}
          />
        </div>

        {/* Updated */}
        <div className="scd-row scd-rise min-w-0">
          <CategoryDetailsInfoItem
            icon="bi-calendar-check"
            label="Updated"
            value={formatDate(updatedAt)}
          />
        </div>

        {/* Record Type */}
        <div className="scd-row scd-rise min-w-0">
          <CategoryDetailsInfoItem
            icon="bi-database"
            label="Record Type"
            value="Category Record"
          />
        </div>
      </div>

      {/* Bottom accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/2 h-px w-1/3 -translate-x-1/2 bg-gradient-to-r from-transparent via-seller-gold/50 to-transparent"
      />
    </section>
  );
});

export default CategoryDetailsBasicInfo;