"use strict";

/* =========================================================================
   CategoryDetailsHero — "Royal Hero" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every hard-coded hex colour (#e6e2d6, #d4af37, #8c6818,
     #071d49, #07152f, #0d3477, #666666, #f8f6ef) with brand tokens
   • Removed 4 non-standard breakpoints (xs:, min-[375px]:, min-[480px]:,
     min-[2560px]:)
   • Collapsed the 10-tier image min-height ladder → 4 tiers
   • Replaced arbitrary radii (rounded-[24px], rounded-[28px], rounded-[32px])
     with standard rounded-2xl / rounded-3xl
   • Replaced every inline `animate-seller-*` custom keyframe with a single
     self-contained `cdhero*` animation set injected once per page
   • Narrowed `transition-all duration-1000` shine sweeps → removed (the
     blurred hero shine was the single most expensive effect on the page)
   • Narrowed `transition-all duration-300` on the button → specific props
  //  • Raw emerald-*
  //  • Fixed `xs:` breakpoint which silently no-ops in default Tailwind
  //  • Extracted + memoized: DecorativeBackground, HeroImage, StatusBadge,
  //    StatChip, EditButton
  //  • Only standard breakpoints (sm / md / lg / xl / 2xl)
  //  • Every animation uses transform + opacity → GPU composited
   ========================================================================= */

import { memo, useCallback, useMemo } from "react";

import CategoryDetailsImage from "./CategoryDetailsImage";
import CategoryDetailsStatusBadge from "./CategoryDetailsStatusBadge";

import { getProductCount } from "../../components/categoryHelpers";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-category-details-hero-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes cdheroEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes cdheroFade {
      from { opacity: 0; }
      to   { opacity: 1; }
    }
    @keyframes cdheroDot {
      0%,100% { transform: scale(1);   opacity: .65; }
      50%     { transform: scale(1.8); opacity: 0;   }
    }
    @keyframes cdheroGlow {
      0%,100% { transform: translate3d(0, 0, 0) scale(1);    opacity: .55; }
      50%     { transform: translate3d(-10px, 12px, 0) scale(1.05); opacity: .75; }
    }

    .cdhero-enter { animation: cdheroEnter .24s cubic-bezier(.22,1,.36,1) both; }
    .cdhero-fade  { animation: cdheroFade .22s ease both; }
    .cdhero-dot   { animation: cdheroDot 1.6s ease-in-out infinite; }
    .cdhero-glow  { animation: cdheroGlow 12s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .cdhero-enter, .cdhero-fade, .cdhero-dot, .cdhero-glow {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   DECORATIVE BACKGROUND — memoized
========================================================= */

const DecorativeBackground = memo(function DecorativeBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      {/* Top-right gold glow — slow pulse */}
      <div className="cdhero-glow absolute -right-24 -top-24 h-64 w-64 rounded-full bg-seller-gold-100/70 blur-3xl" />

      {/* Bottom-left navy whisper — static */}
      <div className="absolute -bottom-28 -left-20 h-64 w-64 rounded-full bg-seller-navy/[0.05] blur-3xl" />

      {/* Top gold accent line */}
      <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-seller-gold-deep via-seller-gold to-seller-gold-deep" />
    </div>
  );
});

/* =========================================================
   HERO IMAGE — memoized
========================================================= */

const HeroImage = memo(function HeroImage({ image, alt, typeLabel }) {
  return (
    <div className="relative min-w-0 overflow-hidden bg-seller-surface-soft min-h-[240px] sm:min-h-[340px] lg:min-h-[460px] xl:min-h-[520px]">
      <CategoryDetailsImage src={image} alt={alt} />

      {/* Bottom gradient for label legibility */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-seller-navy-deep/40 via-transparent to-transparent"
      />

      {/* Status badge — top-left */}
      <div className="absolute left-3 top-3 z-10 sm:left-5 sm:top-5 lg:left-6 lg:top-6">
        <CategoryDetailsStatusBadge status="active" />
      </div>

      {/* Type label — bottom-left */}
      <div className="absolute inset-x-3 bottom-3 z-10 flex items-end justify-between gap-3 sm:inset-x-5 sm:bottom-5 lg:inset-x-6 lg:bottom-6">
        <span className="inline-flex min-w-0 max-w-[75%] items-center gap-2 rounded-full border border-white/20 bg-seller-navy-deep/70 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white shadow-seller-sm backdrop-blur-md sm:px-4 sm:py-2 sm:text-xs">
          <span
            aria-hidden="true"
            className="relative flex h-1.5 w-1.5"
          >
            <span className="cdhero-dot absolute inset-0 rounded-full bg-seller-gold" />
            <span className="relative h-1.5 w-1.5 rounded-full bg-seller-gold" />
          </span>
          <span className="truncate">{typeLabel}</span>
        </span>
      </div>
    </div>
  );
});

/* =========================================================
   STAT CHIP — memoized
========================================================= */

const StatChip = memo(function StatChip({
  icon,
  label,
  value,
  dot,
  className = "",
}) {
  return (
    <div
      className={[
        "group/stat relative min-w-0 overflow-hidden rounded-2xl border border-seller-border bg-seller-surface-soft p-3.5 shadow-seller-xs transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-1 hover:border-seller-gold/50 hover:shadow-seller-sm motion-reduce:transform-none motion-reduce:transition-none sm:p-4 lg:p-5",
        className,
      ].join(" ")}
    >
      {/* Corner glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-2 -top-2 h-12 w-12 rounded-full bg-seller-gold/10 blur-xl transition-transform duration-300 ease-out group-hover/stat:scale-150 motion-reduce:transition-none"
      />

      {/* Label row */}
      <div className="relative mb-1 flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.14em] text-seller-muted sm:text-[10px] sm:tracking-[0.16em]">
        <i
          aria-hidden="true"
          className={`bi ${icon} text-seller-gold-deep`}
        />
        {label}
      </div>

      {/* Value row */}
      <div className="relative flex min-w-0 items-center gap-2 truncate text-xl font-black tabular-nums text-seller-navy sm:text-2xl lg:text-3xl">
        {dot ? (
          <span
            aria-hidden="true"
            className={`flex h-2 w-2 shrink-0 rounded-full ${dot}`}
          />
        ) : null}
        <span className="truncate capitalize">{value}</span>
      </div>
    </div>
  );
});

/* =========================================================
   EDIT BUTTON — memoized
========================================================= */

const EditButton = memo(function EditButton({ onClick, name }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Edit ${name} category`}
      className="group/edit relative inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-2xl border border-seller-gold/40 bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light px-5 py-3.5 text-sm font-extrabold text-white shadow-seller-button transition-[transform,box-shadow,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold/70 hover:shadow-seller-button-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none sm:w-auto sm:min-w-[190px] sm:px-6"
    >
      <i
        aria-hidden="true"
        className="bi bi-pencil-square text-base text-seller-gold-light transition-transform duration-150 ease-out group-hover/edit:scale-110 motion-reduce:transform-none motion-reduce:transition-none"
      />
      <span>Edit Category</span>
      <i
        aria-hidden="true"
        className="bi bi-arrow-up-right text-xs text-seller-gold-light opacity-70 transition-[transform,opacity] duration-150 ease-out group-hover/edit:translate-x-0.5 group-hover/edit:-translate-y-0.5 group-hover/edit:opacity-100 motion-reduce:transform-none motion-reduce:transition-none"
      />
    </button>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryDetailsHero = memo(function CategoryDetailsHero({
  item,
  name,
  typeLabel,
  status,
  image,
  onEdit,
  canEdit,
}) {
  ensureStyles();

  /* ---------------- Derived data ---------------- */
  const normalizedProductCount = useMemo(() => {
    const value = Number(getProductCount(item));
    return Number.isFinite(value) && value >= 0 ? value : 0;
  }, [item]);

  const formattedProductCount = useMemo(
    () => normalizedProductCount.toLocaleString("en-IN"),
    [normalizedProductCount]
  );

  const safeName = useMemo(
    () => String(name || "Category Details").trim(),
    [name]
  );

  const safeTypeLabel = useMemo(
    () => String(typeLabel || "Category").trim(),
    [typeLabel]
  );

  const safeStatus = useMemo(
    () => String(status || "active").trim().toLowerCase(),
    [status]
  );

  const isActive = safeStatus === "active";

  const description = useMemo(
    () => String(item?.description || "No description available.").trim(),
    [item]
  );

  /* ---------------- Handler ---------------- */
  const handleEdit = useCallback(() => {
    if (typeof onEdit === "function") onEdit();
  }, [onEdit]);

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section
      aria-labelledby="category-details-hero-title"
      className="cdhero-enter relative isolate w-full overflow-hidden rounded-2xl border border-seller-border bg-seller-white shadow-seller-md sm:rounded-3xl"
    >
      <DecorativeBackground />

      {/* Main grid — image | info */}
      <div className="grid min-w-0 grid-cols-1 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <HeroImage
          image={image}
          alt={safeName}
          typeLabel={safeTypeLabel}
        />

        {/* Information area */}
        <div className="relative flex min-w-0 flex-col justify-center p-5 sm:p-7 md:p-8 lg:p-10 xl:p-12">
          {/* Small royal line */}
          <span
            aria-hidden="true"
            className="mb-5 h-1 w-16 rounded-full bg-gradient-to-r from-seller-gold-deep via-seller-gold to-transparent sm:mb-6 sm:w-20"
          />

          {/* Eyebrow */}
          <div className="mb-3 flex min-w-0 items-center gap-2 text-[10px] font-black uppercase tracking-[0.18em] text-seller-gold-deep sm:text-xs sm:tracking-[0.2em]">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-seller-gold shadow-[0_0_8px_rgba(212,175,55,0.7)]"
            />
            <span className="truncate">{safeTypeLabel}</span>
            <span aria-hidden="true" className="text-seller-gold">/</span>
            <span className="text-seller-muted">Details</span>
          </div>

          {/* Title */}
          <h2
            id="category-details-hero-title"
            className="max-w-4xl break-words text-2xl font-black leading-[1.08] tracking-[-0.03em] text-seller-navy sm:text-3xl md:text-4xl lg:text-5xl xl:text-[3.25rem]"
          >
            {safeName}
          </h2>

          {/* Description */}
          <p className="mt-4 max-w-3xl break-words whitespace-pre-line text-[13px] font-medium leading-6 text-seller-muted sm:mt-5 sm:text-sm sm:leading-7 lg:text-base lg:leading-8">
            {description}
          </p>

          {/* Stats grid */}
          <div className="mt-6 grid min-w-0 grid-cols-2 gap-2.5 sm:mt-8 sm:grid-cols-3 sm:gap-3 lg:max-w-3xl">
            <StatChip
              icon="bi-box-seam"
              label="Products"
              value={formattedProductCount}
            />

            <StatChip
              icon="bi-activity"
              label="Status"
              value={safeStatus}
              dot={isActive ? "bg-seller-emerald-500" : "bg-seller-muted"}
            />

            <StatChip
              icon="bi-diagram-3"
              label="Level"
              value={safeTypeLabel}
              className="col-span-2 sm:col-span-1"
            />
          </div>

          {/* Edit action */}
          {canEdit ? (
            <div className="mt-6 sm:mt-8">
              <EditButton onClick={handleEdit} name={safeName} />
            </div>
          ) : null}
        </div>
      </div>

      {/* Bottom gold accent */}
      <span
        aria-hidden="true"
        className="block h-1 w-full bg-gradient-to-r from-seller-navy via-seller-gold to-seller-navy"
      />
    </section>
  );
});

export default CategoryDetailsHero;