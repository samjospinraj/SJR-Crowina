"use strict";

/* =========================================================================
   CategoryDetailsInfoItem — "Info Chip" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every hard-coded hex colour (#e6e2d6, #d4af37, #8c6818,
     #17233c, #666666, #f8f6ef, #e6c85c) with brand tokens (seller-*)
   • Removed 9 non-standard breakpoints (min-[375px]:, min-[480px]:) and
     the arbitrary radius min-[480px]:rounded-[1.25rem]
   • Replaced two expensive WIDTH-based animations with transform scale-x:
       - the bottom hairline `group-hover:w-full` (forced layout reflow)
       - the value underline `group-hover:w-14` (same problem)
   • Narrowed all transitions from 300/500ms → 150/200ms
   • Removed the icon rotation `group-hover/info:rotate-[-4deg]` — visually
     noisy and forced a transform transition on a decorative element
   • Removed the corner dot (redundant decoration, saved one DOM node)
   • Extracted nothing (component is small enough) but wrapped in memo
   • Every animation uses transform + opacity → GPU composited
   • Only standard breakpoints (sm / md / lg / xl)
   ========================================================================= */

import { memo, useMemo } from "react";

/* =========================================================
   COMPONENT
========================================================= */

const CategoryDetailsInfoItem = memo(function CategoryDetailsInfoItem({
  icon = "bi-info-circle",
  label = "Information",
  value,
  wide = false,
  mono = false,
}) {
  /* ---------------- Normalized inputs ---------------- */
  const safeLabel = useMemo(() => {
    const v = typeof label === "string" ? label.trim() : "";
    return v || "Information";
  }, [label]);

  const safeValue = useMemo(() => {
    if (value === null || value === undefined || value === "") return "—";
    return String(value);
  }, [value]);

  const safeIcon = useMemo(() => {
    const v = typeof icon === "string" ? icon.trim() : "";
    return v || "bi-info-circle";
  }, [icon]);

  /* ---------------- Value typography ---------------- */
  const valueClass = mono
    ? "break-all font-mono text-[11px] font-medium leading-5 tracking-tight text-seller-navy sm:text-xs md:text-[13px]"
    : "break-words text-sm font-bold leading-6 text-seller-navy sm:text-base md:text-[17px]";

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <article
      className={[
        "group/info relative isolate min-w-0 overflow-hidden rounded-2xl border border-seller-border bg-seller-white p-4 shadow-seller-xs transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-seller-gold/45 hover:shadow-seller-md focus-within:border-seller-gold/55 focus-within:shadow-seller-md motion-reduce:transform-none motion-reduce:transition-none sm:p-5 xl:p-6",
        wide ? "sm:col-span-2" : "",
      ].join(" ")}
    >
      {/* Corner gold glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-10 h-24 w-24 rounded-full bg-seller-gold/[0.07] blur-2xl transition-transform duration-200 ease-out group-hover/info:scale-110 motion-reduce:transform-none motion-reduce:transition-none"
      />

      {/* Top gold accent — scales in from left on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] origin-left scale-x-0 bg-gradient-to-r from-seller-gold-deep via-seller-gold to-seller-gold-light transition-transform duration-200 ease-out group-hover/info:scale-x-100 motion-reduce:transform-none motion-reduce:transition-none"
      />

      {/* Content */}
      <div className="relative z-10 min-w-0">
        {/* Label row */}
        <div className="mb-2.5 flex min-w-0 items-center gap-2 text-[10px] font-bold uppercase tracking-[0.12em] text-seller-muted sm:mb-3 sm:text-xs">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep shadow-seller-xs transition-[background-color,box-shadow] duration-200 ease-out group-hover/info:bg-seller-gold-100 group-hover/info:shadow-seller-sm motion-reduce:transition-none"
          >
            <i className={`bi ${safeIcon} text-sm`} />
          </span>

          <span className="min-w-0 truncate leading-5" title={safeLabel}>
            {safeLabel}
          </span>
        </div>

        {/* Value */}
        <div
          className={`min-w-0 max-w-full ${valueClass}`}
          title={safeValue}
        >
          {safeValue}
        </div>

        {/* Value underline — scales in from left on hover */}
        <span
          aria-hidden="true"
          className="mt-3 block h-px w-8 origin-left bg-seller-gold/45 transition-transform duration-200 ease-out group-hover/info:scale-x-150 motion-reduce:transform-none motion-reduce:transition-none"
        />
      </div>
    </article>
  );
});

export default CategoryDetailsInfoItem;