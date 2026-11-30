"use strict";

/* =========================================================================
   CategoryDetailsDescription — "Reader" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every hard-coded hex colour (#e6e2d6, #d4af37, #8c6818,
     #f5e8b3, #17233c, #666666, #34415a, #f8f6ef) with brand tokens
   • Removed non-standard breakpoint (min-[375px]:) and invalid token
     `sm:h-13 sm:w-13` (13 is not in Tailwind's spacing scale)
   • Replaced `animate-seller-fade-up` (custom keyframe assumed in config)
     with a self-contained `cdd*` animation injected once per page
   • Narrowed `duration-500` / `duration-700` transitions → 200/300ms
   • Removed the icon shine sweep (blurred translate 700ms on a 44px icon)
   • Replaced the width-animated bottom accent (`group-hover:w-36`) with a
     transform-based scale — no layout work
   • Removed the inner vertical gradient bar's `transition-all`
   • Extracted + memoized: HeaderBlock, EmptyState, DescriptionBlock
   • Only standard breakpoints (sm / md / lg / 2xl)
   ========================================================================= */

import { memo, useMemo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-category-description-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes cddEnter {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes cddFade {
      from { opacity: 0; }
      to   { opacity: 1; }
    }

    .cdd-enter { animation: cddEnter .20s cubic-bezier(.22,1,.36,1) both; }
    .cdd-fade  { animation: cddFade .18s ease both; }

    @media (prefers-reduced-motion: reduce) {
      .cdd-enter, .cdd-fade {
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
    <header className="relative z-10 mb-4 flex min-w-0 items-center gap-3 sm:mb-5 sm:gap-4 lg:mb-6">
      {/* Icon */}
      <span
        aria-hidden="true"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep shadow-seller-xs transition-[border-color,transform] duration-200 ease-out group-hover/desc:scale-[1.03] group-hover/desc:border-seller-gold/60 motion-reduce:transform-none motion-reduce:transition-none sm:h-12 sm:w-12"
      >
        <i className="bi bi-text-paragraph text-lg sm:text-xl" />
      </span>

      {/* Copy */}
      <div className="min-w-0 flex-1">
        <p className="mb-0.5 text-[9px] font-bold uppercase tracking-[0.16em] text-seller-gold-deep sm:text-[10px]">
          Category Information
        </p>
        <h3
          id="category-description-title"
          className="min-w-0 truncate text-base font-black tracking-[-0.01em] text-seller-navy sm:text-lg lg:text-xl"
        >
          Description
        </h3>
        <p className="mt-0.5 truncate text-xs leading-5 text-seller-muted sm:text-sm">
          Full category information
        </p>
      </div>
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
      className="flex min-h-[150px] flex-col items-center justify-center px-5 py-8 text-center sm:min-h-[180px] sm:px-8 sm:py-10 lg:min-h-[200px]"
    >
      {/* Icon */}
      <span
        aria-hidden="true"
        className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-white text-seller-gold-deep shadow-seller-xs transition-transform duration-200 ease-out hover:-rotate-2 hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none sm:h-14 sm:w-14"
      >
        <i className="bi bi-file-text text-xl sm:text-2xl" />
      </span>

      {/* Eyebrow */}
      <span className="mb-1 text-[9px] font-bold uppercase tracking-[0.15em] text-seller-gold-deep sm:text-[10px]">
        No Content
      </span>

      {/* Title */}
      <h4 className="text-sm font-extrabold tracking-[-0.01em] text-seller-navy sm:text-base">
        No description available
      </h4>

      {/* Helper */}
      <p className="mt-1 max-w-md text-xs leading-5 text-seller-muted sm:text-sm sm:leading-6">
        This category does not have a description yet.
      </p>
    </div>
  );
});

/* =========================================================
   DESCRIPTION BLOCK — memoized
========================================================= */

const DescriptionBlock = memo(function DescriptionBlock({ text }) {
  return (
    <div className="min-w-0 px-4 py-4 sm:px-6 sm:py-6 lg:px-7 lg:py-7">
      <p className="min-w-0 whitespace-pre-line break-words text-xs leading-6 text-seller-navy-light selection:bg-seller-gold/20 sm:text-sm sm:leading-7 lg:text-[15px] lg:leading-7">
        {text}
      </p>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryDetailsDescription = memo(function CategoryDetailsDescription({
  description,
}) {
  ensureStyles();

  /* ---------------- Normalize ---------------- */
  const normalizedDescription = useMemo(() => {
    if (typeof description === "string") return description.trim();
    if (description === null || description === undefined) return "";
    return String(description).trim();
  }, [description]);

  const hasDescription = normalizedDescription.length > 0;

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section
      aria-labelledby="category-description-title"
      className="cdd-enter group/desc relative w-full min-w-0 overflow-hidden rounded-2xl border border-seller-border bg-seller-white p-4 shadow-seller-sm transition-[border-color,box-shadow] duration-200 ease-out hover:border-seller-gold/40 hover:shadow-seller-md motion-reduce:transition-none sm:rounded-3xl sm:p-5 lg:p-6 xl:p-7"
    >
      {/* Top gold accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-70 transition-opacity duration-200 ease-out group-hover/desc:opacity-100 motion-reduce:transition-none"
      />

      {/* Corner glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-20 h-40 w-40 rounded-full bg-seller-gold/[0.06] blur-3xl transition-transform duration-300 ease-out group-hover/desc:scale-110 motion-reduce:transform-none motion-reduce:transition-none"
      />

      <HeaderBlock />

      {/* Content panel */}
      <div className="relative z-10 min-w-0 overflow-hidden rounded-2xl border border-seller-border bg-seller-surface-soft/60 transition-[border-color,background-color] duration-200 ease-out group-hover/desc:border-seller-gold/30 group-hover/desc:bg-seller-surface-soft motion-reduce:transition-none">
        {/* Inner gold bar */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 top-0 w-0.5 bg-gradient-to-b from-seller-gold-deep via-seller-gold to-transparent opacity-70"
        />

        {hasDescription ? (
          <DescriptionBlock text={normalizedDescription} />
        ) : (
          <EmptyState />
        )}
      </div>

      {/* Footer note */}
      {hasDescription ? (
        <div className="cdd-fade relative z-10 mt-4 flex min-w-0 items-center gap-2 text-[10px] font-medium text-seller-muted sm:text-xs">
          <span
            aria-hidden="true"
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-seller-gold-50 text-seller-gold-deep"
          >
            <i className="bi bi-info text-[9px]" />
          </span>
          <span className="min-w-0 truncate">Category description</span>
        </div>
      ) : null}

      {/* Bottom accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/2 h-0.5 w-24 -translate-x-1/2 origin-center scale-x-100 rounded-full bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-60 transition-[opacity,transform] duration-200 ease-out group-hover/desc:scale-x-125 group-hover/desc:opacity-100 motion-reduce:transform-none motion-reduce:transition-none"
      />
    </section>
  );
});

export default CategoryDetailsDescription;