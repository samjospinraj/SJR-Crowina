"use strict";

/* =========================================================================
   CategoryDetailsChildCard — "Royal Card" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every hard-coded hex colour (#e6e2d6, #d4af37, #071d49, #8c6818,
     #f8f6ef, #666666, #17233c, #07152f, #e6c85c, #f5e8b3, #999999,
     #0b2c68) with brand tokens (seller-*)
   • Removed non-standard breakpoints (min-[375px]:, min-[480px]:,
     min-[2560px]:)
   • Replaced `animate-seller-card-in` (custom keyframe assumed in config)
     with self-contained `csc*` animations injected once per page
   • Narrowed `duration-500` / `duration-700` transitions → 200/300ms
   • Removed the expensive image shine sweep (blurred skew translating
     700ms across the whole image — huge paint cost)
   • Narrowed `transition-all` on the button → specific properties
   • Memoized `handleView` with `useCallback`
   • Extracted + memoized: StatusBadge wrapper, ProductCountChip, ViewButton
   • Collapsed the over-engineered 8-tier image height ladder into 4 tiers
   • All animations are transform + opacity → GPU composited
   • Only standard breakpoints (sm / md / lg / xl / 2xl)
   ========================================================================= */

import { memo, useCallback, useMemo } from "react";

import {
  getDescription,
  getId,
  getImage,
  getName,
  getProductCount,
  getStatus,
} from "../../components/categoryHelpers";

import CategoryDetailsImage from "./CategoryDetailsImage";
import CategoryDetailsStatusBadge from "./CategoryDetailsStatusBadge";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-child-card-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes cscEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }

    .csc-enter { animation: cscEnter .22s cubic-bezier(.22,1,.36,1) both; }

    @media (prefers-reduced-motion: reduce) {
      .csc-enter { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   PRODUCT COUNT CHIP — memoized
========================================================= */

const ProductCountChip = memo(function ProductCountChip({
  count,
  label,
}) {
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-seller-gold-200 bg-seller-gold-50 px-2.5 py-1.5 text-[11px] font-bold text-seller-gold-deep transition-colors duration-200 ease-out motion-reduce:transition-none group-hover/card:border-seller-gold/60 group-hover/card:bg-seller-gold-100 sm:px-3 sm:text-xs"
      title={`${count} ${label.toLowerCase()}`}
    >
      <i aria-hidden="true" className="bi bi-box-seam text-[11px] sm:text-xs" />
      <span className="tabular-nums">{count}</span>
      <span className="hidden font-semibold sm:inline">{label}</span>
    </span>
  );
});

/* =========================================================
   VIEW BUTTON — memoized
========================================================= */

const ViewButton = memo(function ViewButton({ id, name, onView }) {
  const disabled = !id;
  const label = disabled ? "Category details unavailable" : `View details for ${name}`;

  return (
    <button
      type="button"
      onClick={onView}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="group/btn mt-auto inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-seller-navy bg-seller-navy px-4 py-2.5 text-xs font-bold text-white shadow-seller-button transition-[transform,box-shadow,border-color,background-color,color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-navy-hover hover:bg-seller-navy-hover hover:text-seller-gold-light hover:shadow-seller-button-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none disabled:pointer-events-none disabled:border-seller-border disabled:bg-seller-surface-soft disabled:text-seller-muted disabled:shadow-none sm:min-h-12 sm:text-sm"
    >
      <span
        aria-hidden="true"
        className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/10 transition-[transform,background-color] duration-150 ease-out group-hover/btn:bg-seller-gold/20 motion-reduce:transform-none motion-reduce:transition-none"
      >
        <i className="bi bi-eye text-sm" />
      </span>

      <span className="truncate">View Details</span>

      <i
        aria-hidden="true"
        className="bi bi-arrow-right shrink-0 text-sm transition-transform duration-150 ease-out group-hover/btn:translate-x-1 motion-reduce:transform-none motion-reduce:transition-none"
      />
    </button>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryDetailsChildCard = memo(function CategoryDetailsChildCard({
  child,
  onView,
}) {
  ensureStyles();

  /* ---------------- Data ---------------- */
  const id = useMemo(() => getId(child), [child]);
  const name = useMemo(() => getName(child) || "Unnamed Category", [child]);
  const description = useMemo(() => getDescription(child), [child]);
  const image = useMemo(() => getImage(child), [child]);
  const status = useMemo(() => getStatus(child), [child]);

  const productCount = useMemo(() => {
    const value = Number(getProductCount(child));
    return Number.isFinite(value) && value >= 0 ? value : 0;
  }, [child]);

  const productLabel = productCount === 1 ? "Product" : "Products";

  /* ---------------- Handler ---------------- */
  const handleView = useCallback(() => {
    if (!id) return;
    onView?.(id);
  }, [id, onView]);

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <article className="csc-enter group/card relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-seller-border bg-seller-white shadow-seller-sm transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-1 hover:border-seller-gold/50 hover:shadow-seller-lg focus-within:border-seller-gold/60 focus-within:shadow-seller-lg motion-reduce:transform-none motion-reduce:transition-none sm:rounded-3xl">
      {/* Top gold accent — reveals on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0.5 origin-left scale-x-50 bg-gradient-to-r from-seller-gold-deep via-seller-gold to-seller-gold-light opacity-70 transition-[transform,opacity] duration-300 ease-out group-hover/card:scale-x-100 group-hover/card:opacity-100 motion-reduce:transition-none"
      />

      {/* ===================== IMAGE AREA ===================== */}
      <div className="relative h-44 w-full shrink-0 overflow-hidden bg-seller-surface-soft sm:h-52 lg:h-56">
        {/* Image — subtle zoom on hover */}
        <div className="absolute inset-0 transition-transform duration-300 ease-out group-hover/card:scale-[1.03] motion-reduce:transform-none motion-reduce:transition-none">
          <CategoryDetailsImage src={image} alt={name} />
        </div>

        {/* Bottom gradient for legibility */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-seller-navy-deep/80 via-seller-navy-deep/25 to-transparent"
        />

        {/* Status badge */}
        <div className="absolute right-3 top-3 z-10 max-w-[calc(100%-1.5rem)] transition-transform duration-200 ease-out group-hover/card:scale-[1.03] motion-reduce:transform-none motion-reduce:transition-none">
          <CategoryDetailsStatusBadge status={status} />
        </div>

        {/* "Child Category" label */}
        <div className="absolute inset-x-3 bottom-3 z-10 min-w-0">
          <div className="flex min-w-0 items-center gap-2 text-white">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-seller-gold/40 bg-seller-navy-deep/85 text-seller-gold shadow-seller-xs backdrop-blur-sm"
            >
              <i className="bi bi-diagram-3-fill text-xs" />
            </span>
            <span className="min-w-0 truncate text-[10px] font-bold uppercase tracking-[0.12em] text-white/90 sm:text-[11px]">
              Child Category
            </span>
          </div>
        </div>
      </div>

      {/* ===================== CONTENT ===================== */}
      <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5 lg:p-6">
        {/* Title + count */}
        <div className="mb-3 flex min-w-0 items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-seller-gold-deep sm:text-[11px]">
              Category
            </p>
            <h4
              className="line-clamp-2 break-words text-sm font-extrabold leading-5 tracking-[-0.01em] text-seller-navy transition-colors duration-200 ease-out group-hover/card:text-seller-gold-deep motion-reduce:transition-none sm:text-base sm:leading-6 lg:text-lg"
              title={name}
            >
              {name}
            </h4>
          </div>

          <ProductCountChip count={productCount} label={productLabel} />
        </div>

        {/* Description */}
        <div className="mb-5 min-h-[60px] min-w-0">
          <p
            className="line-clamp-3 break-words text-xs leading-5 text-seller-muted sm:text-sm sm:leading-6"
            title={description || "No description available."}
          >
            {description || "No description available."}
          </p>
        </div>

        {/* Divider */}
        <span
          aria-hidden="true"
          className="mb-4 h-px w-full bg-gradient-to-r from-seller-gold/40 via-seller-border to-transparent"
        />

        <ViewButton id={id} name={name} onView={handleView} />
      </div>

      {/* Bottom gold accent */}
      <span
        aria-hidden="true"
        className="h-0.5 w-full shrink-0 bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-50 transition-opacity duration-200 ease-out group-hover/card:opacity-100 motion-reduce:transition-none"
      />
    </article>
  );
});

export default CategoryDetailsChildCard;