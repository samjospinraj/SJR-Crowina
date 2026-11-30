"use strict";

/* =========================================================================
   StatusField — "Status Card" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced `animate-seller-fade-up` / `animate-seller-float` (custom
     keyframes assumed in config) with self-contained `sf*` animations
     injected once per page
   • Replaced Tailwind `animate-pulse` on the dot with a calmer `sfDot`
   • Raw `emerald-*` / `slate-*` palettes → `seller-emerald-*` and
     `seller-navy`/`seller-muted` tokens for brand consistency
   • Narrowed `transition-all` → border/background/shadow only
   • Added `prefers-reduced-motion` handling
   • Extracted + memoized: StatusIcon, StatusBadge
   • Only standard breakpoints (sm / md / lg)
   • All animations are transform + opacity → GPU composited
   ========================================================================= */

import { memo, useMemo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-status-field-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes sfEnter {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sfFloat {
      0%,100% { transform: translateY(0); }
      50%     { transform: translateY(-3px); }
    }
    @keyframes sfDot {
      0%,100% { transform: scale(1);   opacity: .65; }
      50%     { transform: scale(1.9); opacity: 0;   }
    }

    .sf-enter { animation: sfEnter .18s cubic-bezier(.22,1,.36,1) both; }
    .sf-float { animation: sfFloat 3s ease-in-out infinite; }
    .sf-dot   { animation: sfDot 1.6s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .sf-enter, .sf-float, .sf-dot {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   STATUS ICON — memoized
========================================================= */

const StatusIcon = memo(function StatusIcon({ isActive }) {
  const toneClass = isActive
    ? "border-seller-gold-200 bg-gradient-to-br from-seller-gold-50 to-seller-gold-100 text-seller-gold-deep"
    : "border-seller-border bg-seller-surface-soft text-seller-muted";

  const glyph = isActive
    ? "bi-check-circle-fill"
    : "bi-pause-circle-fill";

  return (
    <span
      aria-hidden="true"
      className={[
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border shadow-seller-xs transition-colors duration-200 motion-reduce:transition-none sm:h-12 sm:w-12",
        isActive ? "sf-float" : "",
        toneClass,
      ].join(" ")}
    >
      <i className={`bi ${glyph} text-lg sm:text-xl`} />
    </span>
  );
});

/* =========================================================
   STATUS BADGE — memoized
========================================================= */

const StatusBadge = memo(function StatusBadge({ isActive }) {
  const toneClass = isActive
    ? "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700"
    : "border-seller-border bg-seller-surface-soft text-seller-muted";

  const dot = isActive ? "bg-seller-emerald-500" : "bg-seller-muted";

  return (
    <span
      className={[
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] sm:px-3 sm:py-1.5 sm:text-[11px]",
        toneClass,
      ].join(" ")}
    >
      <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
        {isActive ? (
          <span className={`sf-dot absolute inset-0 rounded-full ${dot}`} />
        ) : null}
        <span className={`relative h-1.5 w-1.5 rounded-full ${dot}`} />
      </span>
      {isActive ? "Active" : "Inactive"}
    </span>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const StatusField = memo(function StatusField({ active, label }) {
  ensureStyles();

  const isActive = Boolean(active);

  const description = useMemo(
    () =>
      isActive
        ? "This item is active and available for products."
        : "This item is currently hidden from product selection.",
    [isActive]
  );

  const resolvedLabel = label || "Status";

  return (
    <section
      aria-label={resolvedLabel}
      className="sf-enter flex flex-col gap-4 rounded-2xl border border-seller-border bg-seller-cream/60 p-4 transition-[border-color,box-shadow,background-color] duration-200 ease-out hover:border-seller-gold/40 hover:shadow-seller-sm motion-reduce:transition-none sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:p-5"
    >
      {/* Icon + copy */}
      <div className="flex min-w-0 items-start gap-3.5 sm:gap-4">
        <StatusIcon isActive={isActive} />

        <div className="min-w-0 flex-1">
          <strong className="block text-sm font-extrabold tracking-[-0.01em] text-seller-navy sm:text-[15px]">
            {resolvedLabel}
          </strong>
          <p className="mt-1 text-[12px] leading-5 text-seller-muted sm:text-[13px] sm:leading-6">
            {description}
          </p>
        </div>
      </div>

      {/* Badge */}
      <div className="self-start sm:self-center">
        <StatusBadge isActive={isActive} />
      </div>
    </section>
  );
});

export default StatusField;