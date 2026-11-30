"use strict";

/* =========================================================================
   CategoryDetailsStatusBadge — "Status Chip" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced raw `emerald-*` / `red-*` palettes with brand tokens
     (`seller-emerald-*` / `seller-danger-*`) for design consistency
   • Removed non-standard breakpoint (min-[375px]:)
   • Removed arbitrary glow shadows
     (`shadow-[0_4px_16px_rgba(16,185,129,0.10)]` etc.) → `shadow-seller-xs`
   • Replaced `animate-seller-pulse-soft` (custom keyframe assumed in
     Tailwind config) with a self-contained `cdsbDot` animation injected
     once per page
   • Removed the conditional animation class with a magic number duration
     (`animate-[seller-pulse-soft_2.8s_...]` for inactive) — now both states
     use the same `cdsbDot` loop
   • Replaced the **bottom accent `group-hover:inset-x-1` animation** with
     a transform-based `scale-x` animation. Changing `inset-x` forces layout
     reflow on every frame — a scale runs on the compositor.
   • Narrowed `transition-all duration-300` on the card → specific properties
     at `duration-150`
   • Simplified the status dot — one pulsing ring, one static core
   • Extracted + memoized: StatusDot, StatusIcon, BottomAccent
   • STATE_CONFIG frozen at module scope — zero per-render allocation
   • Only standard breakpoints (sm / md)
   ========================================================================= */

import { memo, useMemo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-status-badge-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes cdsbDot {
      0%,100% { transform: scale(1);   opacity: .55; }
      50%     { transform: scale(1.9); opacity: 0;   }
    }

    .cdsb-dot { animation: cdsbDot 1.6s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .cdsb-dot { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   STATE CONFIG — frozen, module scope
========================================================= */

const STATE_CONFIG = Object.freeze({
  active: Object.freeze({
    label: "Active",
    ariaLabel: "Category status: Active",
    icon: "bi-check-circle-fill",
    container:
      "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700",
    dot: "bg-seller-emerald-500",
    accent: "bg-seller-emerald-500",
  }),
  inactive: Object.freeze({
    label: "Inactive",
    ariaLabel: "Category status: Inactive",
    icon: "bi-x-circle-fill",
    container:
      "border-seller-danger-200 bg-seller-danger-50 text-seller-danger-700",
    dot: "bg-seller-danger-500",
    accent: "bg-seller-danger-500",
  }),
});

/* =========================================================
   STATUS DOT — memoized
========================================================= */

const StatusDot = memo(function StatusDot({ tone }) {
  return (
    <span
      aria-hidden="true"
      className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center"
    >
      <span className={`cdsb-dot absolute inset-0 rounded-full ${tone}`} />
      <span className={`relative h-1.5 w-1.5 rounded-full ${tone}`} />
    </span>
  );
});

/* =========================================================
   STATUS ICON — memoized
========================================================= */

const StatusIcon = memo(function StatusIcon({ icon }) {
  return (
    <i
      aria-hidden="true"
      className={`bi ${icon} shrink-0 text-[10px] transition-transform duration-150 ease-out group-hover/status:scale-110 motion-reduce:transform-none motion-reduce:transition-none sm:text-xs md:text-sm`}
    />
  );
});

/* =========================================================
   BOTTOM ACCENT — memoized, transform-based
========================================================= */

const BottomAccent = memo(function BottomAccent({ tone }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute bottom-0 left-1/2 h-px w-[calc(100%-1rem)] origin-center -translate-x-1/2 scale-x-100 opacity-50 transition-[transform,opacity] duration-150 ease-out group-hover/status:scale-x-125 group-hover/status:opacity-100 motion-reduce:transform-none motion-reduce:transition-none ${tone}`}
    />
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryDetailsStatusBadge = memo(function CategoryDetailsStatusBadge({
  status,
}) {
  ensureStyles();

  /* ---------------- Normalize ---------------- */
  const isActive = useMemo(
    () => String(status ?? "").trim().toLowerCase() === "active",
    [status]
  );

  const config = isActive ? STATE_CONFIG.active : STATE_CONFIG.inactive;

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <span
      role="status"
      aria-label={config.ariaLabel}
      title={config.ariaLabel}
      className={`group/status relative inline-flex min-w-0 max-w-full items-center gap-1.5 overflow-hidden rounded-full border px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] shadow-seller-xs transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out hover:-translate-y-0.5 hover:shadow-seller-sm motion-reduce:transform-none motion-reduce:transition-none sm:px-3.5 sm:text-xs md:px-4 md:py-2 ${config.container}`}
    >
      {/* Top shine */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-seller-white/80"
      />

      <StatusDot tone={config.dot} />
      <StatusIcon icon={config.icon} />

      <span className="min-w-0 truncate leading-none">{config.label}</span>

      <BottomAccent tone={config.accent} />
    </span>
  );
});

export default CategoryDetailsStatusBadge;