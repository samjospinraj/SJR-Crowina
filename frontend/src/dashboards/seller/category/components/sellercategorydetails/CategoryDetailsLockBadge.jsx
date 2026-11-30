"use strict";

/* =========================================================================
   CategoryDetailsLockBadge — "Access Pill" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced raw `amber-*` / `emerald-*` palettes with brand tokens
     (`seller-warning-*` / `seller-emerald-*`) for design consistency
   • Removed 7 non-standard breakpoints (min-[375px]:)
   • Removed invalid token `min-[375px]:h-6.5 min-[375px]:w-6.5` — `6.5` is
     not in Tailwind's default spacing scale, silently dropped
   • Removed arbitrary shadows
     (`shadow-[0_4px_14px_rgba(245,158,11,0.10)]` etc.) → `shadow-seller-xs`
   • Removed arbitrary focus ring (`ring-[#d4af37]/30`) → `ring-seller-gold`
   • Replaced `animate-seller-pulse-soft` (custom keyframe assumed in config)
     with self-contained `cdlb*` animation injected once per page
   • Removed the icon rotation on hover (`group-hover:rotate-[-6deg]`) —
     visually noisy and forced a transform transition on a decorative element
   • Narrowed `transition-[...] duration-300` → specific props, 150–200ms
   • Extracted + memoized: StatusDot, IconBubble
   • Only standard breakpoints (sm)
   ========================================================================= */

import { memo, useMemo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-lock-badge-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes cdlbDot {
      0%,100% { transform: scale(1);   opacity: .55; }
      50%     { transform: scale(1.9); opacity: 0;   }
    }

    .cdlb-dot { animation: cdlbDot 1.6s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .cdlb-dot { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   STATE CONFIG — frozen, module scope
========================================================= */

const STATE_CONFIG = Object.freeze({
  locked: Object.freeze({
    label: "Locked",
    icon: "bi-lock-fill",
    ariaLabel: "Category is locked",
    title: "This category is locked and cannot be modified",
    wrapper:
      "border-seller-warning-200 bg-seller-warning-50 text-seller-warning-700 hover:border-seller-warning-300 hover:bg-seller-warning-100",
    iconWrapper:
      "border-seller-warning-200 bg-seller-warning-100 text-seller-warning-700",
    dot: "bg-seller-warning-500",
  }),
  available: Object.freeze({
    label: "Available",
    icon: "bi-unlock-fill",
    ariaLabel: "Category is available",
    title: "This category is available for modification",
    wrapper:
      "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700 hover:border-seller-emerald-300 hover:bg-seller-emerald-100",
    iconWrapper:
      "border-seller-emerald-200 bg-seller-emerald-100 text-seller-emerald-700",
    dot: "bg-seller-emerald-500",
  }),
});

/* =========================================================
   STATUS DOT — memoized
========================================================= */

const StatusDot = memo(function StatusDot({ tone }) {
  return (
    <span
      aria-hidden="true"
      className="relative flex h-2 w-2 shrink-0 items-center justify-center"
    >
      <span
        className={`cdlb-dot absolute inset-0 rounded-full ${tone}`}
      />
      <span className={`relative h-2 w-2 rounded-full ${tone}`} />
    </span>
  );
});

/* =========================================================
   ICON BUBBLE — memoized
========================================================= */

const IconBubble = memo(function IconBubble({ icon, tone }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors duration-150 ease-out group-hover/badge:scale-105 motion-reduce:transform-none motion-reduce:transition-none sm:h-7 sm:w-7 ${tone}`}
    >
      <i className={`bi ${icon} text-[10px] sm:text-[11px]`} />
    </span>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryDetailsLockBadge = memo(function CategoryDetailsLockBadge({
  locked = false,
}) {
  ensureStyles();

  const isLocked = Boolean(locked);
  const config = isLocked ? STATE_CONFIG.locked : STATE_CONFIG.available;

  return (
    <span
      role="status"
      aria-label={config.ariaLabel}
      title={config.title}
      className={`group/badge inline-flex min-w-0 max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-[10px] font-bold leading-none tracking-wide shadow-seller-xs transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out hover:-translate-y-0.5 hover:shadow-seller-sm focus-within:ring-2 focus-within:ring-seller-gold focus-within:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none sm:text-xs ${config.wrapper}`}
    >
      <StatusDot tone={config.dot} />
      <IconBubble icon={config.icon} tone={config.iconWrapper} />
      <span className="min-w-0 truncate whitespace-nowrap">
        {config.label}
      </span>
    </span>
  );
});

export default CategoryDetailsLockBadge;