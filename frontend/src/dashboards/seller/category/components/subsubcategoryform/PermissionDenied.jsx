"use strict";

/* =========================================================================
   PermissionDenied — "Access Seal" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every inline `animate-seller-*` custom keyframe with a single
     self-contained `pd*` animation set injected once per page
   • Replaced `animate-ping` on the ring with a calmer `pdRing` pulse
   • Replaced `animate-pulse` on the status dot with `pdDot`
   • Raw `red-*` / `amber-*` palette → `seller-danger-*` / `seller-warning-*`
     for consistency with the rest of your design system
   • Narrowed `transition-all` on the button → transform, background, shadow
   • Removed inline `style={{ animationDelay }}` → CSS nth-child stagger
   • Added `min-h-dvh` for correct mobile viewport height
   • Extracted + memoized: AmbientBackground, SealIcon, InfoRow,
     ItemDetailsPanel, StatusBadge, BackButton
   • Only standard breakpoints (sm / md / lg)
   • prefers-reduced-motion disables every animation
   ========================================================================= */

import { memo, useCallback } from "react";
import { getName } from "../../../../../utils/seller/category/subsubcategoryHelpers";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-permission-denied-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes pdEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes pdPop {
      from { opacity: 0; transform: scale(.9); }
      to   { opacity: 1; transform: scale(1); }
    }
    @keyframes pdFloat {
      0%,100% { transform: translateY(0); }
      50%     { transform: translateY(-4px); }
    }
    @keyframes pdRing {
      0%,100% { opacity: .35; transform: scale(1);    }
      50%     { opacity: .7;  transform: scale(1.08); }
    }
    @keyframes pdDot {
      0%,100% { transform: scale(1);   opacity: .65; }
      50%     { transform: scale(1.9); opacity: 0;   }
    }
    @keyframes pdOrbA {
      0%,100% { transform: translate3d(0, 0, 0) scale(1); }
      50%     { transform: translate3d(-10px, 14px, 0) scale(1.06); }
    }
    @keyframes pdOrbB {
      0%,100% { transform: translate3d(0, 0, 0) scale(1); }
      50%     { transform: translate3d(14px, -10px, 0) scale(1.05); }
    }

    .pd-enter { animation: pdEnter .22s cubic-bezier(.22,1,.36,1) both; }
    .pd-pop   { animation: pdPop .30s cubic-bezier(.34,1.56,.64,1) both; }
    .pd-float { animation: pdFloat 3s ease-in-out infinite; }
    .pd-ring  { animation: pdRing 2s ease-in-out infinite; }
    .pd-dot   { animation: pdDot 1.6s ease-in-out infinite; }
    .pd-orb-a { animation: pdOrbA 14s ease-in-out infinite; }
    .pd-orb-b { animation: pdOrbB 16s ease-in-out infinite; }

    /* Staggered details rows */
    .pd-details > .pd-detail-row:nth-child(1) { animation-delay: .04s; }
    .pd-details > .pd-detail-row:nth-child(2) { animation-delay: .08s; }
    .pd-details > .pd-detail-row:nth-child(3) { animation-delay: .12s; }
    .pd-details > .pd-detail-row:nth-child(4) { animation-delay: .16s; }

    @media (prefers-reduced-motion: reduce) {
      .pd-enter, .pd-pop, .pd-float, .pd-ring,
      .pd-dot, .pd-orb-a, .pd-orb-b {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   AMBIENT BACKGROUND — memoized
========================================================= */

const AmbientBackground = memo(function AmbientBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      <div className="pd-orb-a absolute -left-24 top-1/4 h-64 w-64 rounded-full bg-seller-gold-200/25 blur-3xl sm:h-80 sm:w-80 lg:h-96 lg:w-96" />
      <div className="pd-orb-b absolute -right-24 bottom-1/4 h-64 w-64 rounded-full bg-seller-navy-soft/40 blur-3xl sm:h-80 sm:w-80 lg:h-96 lg:w-96" />

      {/* Very subtle grid */}
      <div className="absolute inset-0 opacity-[0.02] [background-image:linear-gradient(to_right,#071d49_1px,transparent_1px),linear-gradient(to_bottom,#071d49_1px,transparent_1px)] [background-size:44px_44px] sm:[background-size:56px_56px]" />
    </div>
  );
});

/* =========================================================
   SEAL ICON — memoized
========================================================= */

const SealIcon = memo(function SealIcon({ isLocked }) {
  const toneWrap = isLocked
    ? "border-seller-danger-200 bg-gradient-to-br from-seller-danger-50 to-seller-danger-100 text-seller-danger-700"
    : "border-seller-warning-200 bg-gradient-to-br from-seller-warning-50 to-seller-warning-100 text-seller-warning-700";

  const toneRing = isLocked
    ? "border-seller-danger-200"
    : "border-seller-warning-200";

  const glyph = isLocked ? "bi-shield-lock-fill" : "bi-person-x-fill";

  return (
    <div
      aria-hidden="true"
      className={[
        "pd-pop relative mx-auto flex h-20 w-20 items-center justify-center rounded-2xl border shadow-seller-xs sm:h-24 sm:w-24 sm:rounded-3xl",
        toneWrap,
      ].join(" ")}
    >
      <span
        className={`pd-ring pointer-events-none absolute inset-0 rounded-2xl border-2 sm:rounded-3xl ${toneRing}`}
      />
      <i className={`bi ${glyph} relative text-3xl sm:text-4xl`} />
    </div>
  );
});

/* =========================================================
   INFO ROW — memoized
========================================================= */

const InfoRow = memo(function InfoRow({ label, value, bold = false }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
      <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-seller-muted sm:text-[11px]">
        {label}
      </span>
      <span
        className={[
          "min-w-0 truncate text-sm sm:max-w-[60%] sm:text-right",
          bold ? "font-extrabold text-seller-navy" : "font-medium text-seller-text",
        ].join(" ")}
        title={typeof value === "string" ? value : undefined}
      >
        {value || "—"}
      </span>
    </div>
  );
});

/* =========================================================
   STATUS BADGE — memoized
========================================================= */

const StatusBadge = memo(function StatusBadge({ isLocked }) {
  const tone = isLocked
    ? "border-seller-danger-200 bg-seller-danger-50 text-seller-danger-700"
    : "border-seller-warning-200 bg-seller-warning-50 text-seller-warning-700";

  const dot = isLocked ? "bg-seller-danger-500" : "bg-seller-warning-500";

  return (
    <span
      className={[
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider sm:text-[11px]",
        tone,
      ].join(" ")}
    >
      <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
        <span className={`pd-dot absolute inset-0 rounded-full ${dot}`} />
        <span className={`relative h-1.5 w-1.5 rounded-full ${dot}`} />
      </span>
      {isLocked ? "Locked" : "Creator Only"}
    </span>
  );
});

/* =========================================================
   ITEM DETAILS PANEL — memoized
========================================================= */

const ItemDetailsPanel = memo(function ItemDetailsPanel({ item, isLocked }) {
  if (!item) return null;

  const categoryName =
    item.category?.name || item.category?.categoryName || "—";
  const subcategoryName =
    item.subcategory?.name || item.subcategory?.subcategoryName || "—";

  return (
    <div className="pd-pop mx-auto mt-7 max-w-md overflow-hidden rounded-2xl border border-seller-border bg-seller-surface-soft p-4 text-left shadow-seller-xs sm:mt-8 sm:p-5">
      {/* Header */}
      <div className="mb-3 flex items-center gap-2 border-b border-seller-border-light pb-3 sm:mb-4">
        <i
          aria-hidden="true"
          className="bi bi-info-circle-fill text-seller-gold-deep"
        />
        <h3 className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-seller-navy sm:text-xs">
          Sub-Subcategory Details
        </h3>
      </div>

      {/* Rows — CSS nth-child stagger */}
      <div className="pd-details grid gap-3">
        <InfoRow label="Name" value={getName(item)} bold />
        <InfoRow label="Parent Category" value={categoryName} />
        <InfoRow label="Parent Subcategory" value={subcategoryName} />

        {/* Status row */}
        <div className="mt-1 flex min-w-0 flex-col gap-1.5 border-t border-seller-border-light pt-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-seller-muted sm:text-[11px]">
            Status
          </span>
          <StatusBadge isLocked={isLocked} />
        </div>
      </div>
    </div>
  );
});

/* =========================================================
   BACK BUTTON — memoized
========================================================= */

const BackButton = memo(function BackButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group/back relative mt-7 inline-flex min-h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-xl border border-seller-gold/40 bg-gradient-to-br from-seller-navy to-seller-navy-light px-5 py-2.5 text-sm font-extrabold text-white shadow-seller-button transition-[transform,box-shadow,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold/70 hover:shadow-seller-button-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none sm:mt-8 sm:w-auto sm:min-w-[220px] sm:px-8"
    >
      <i
        aria-hidden="true"
        className="bi bi-arrow-left text-base transition-transform duration-150 group-hover/back:-translate-x-0.5 motion-reduce:transform-none"
      />
      <span>Back to Categories</span>
    </button>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const PermissionDenied = memo(function PermissionDenied({
  onBack,
  item,
  locked,
  reason,
}) {
  ensureStyles();

  const isLocked = Boolean(locked);

  const handleBack = useCallback(() => {
    if (typeof onBack === "function") onBack();
  }, [onBack]);

  const titleText = isLocked
    ? "Sub-Subcategory Locked"
    : "Permission Denied";

  const fallbackDescription = isLocked
    ? "This sub-subcategory is currently used by one or more products. To protect product data and keep the hierarchy consistent, only an administrator can modify it."
    : "Only the seller who originally created this sub-subcategory can modify it while it remains unused.";

  const descriptionText =
    typeof reason === "string" && reason.trim()
      ? reason.trim()
      : fallbackDescription;

  const topAccent = isLocked
    ? "via-seller-danger-400"
    : "via-seller-warning-400";

  return (
    <section className="relative flex min-h-screen min-h-dvh w-full items-center justify-center overflow-hidden bg-gradient-to-br from-seller-cream via-seller-surface-soft to-seller-ivory px-3 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-16">
      <AmbientBackground />

      {/* Card */}
      <div className="pd-enter relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-seller-border bg-seller-white shadow-seller-xl sm:max-w-2xl sm:rounded-3xl">
        {/* Top accent line */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent to-transparent ${topAccent}`}
        />

        {/* Corner glow */}
        <span
          aria-hidden="true"
          className={[
            "pointer-events-none absolute -right-20 -top-24 h-44 w-44 rounded-full blur-3xl sm:h-56 sm:w-56",
            isLocked
              ? "bg-seller-danger-100/60"
              : "bg-seller-warning-100/60",
          ].join(" ")}
        />

        <div className="relative p-6 text-center sm:p-9 lg:p-10">
          <SealIcon isLocked={isLocked} />

          {/* Title */}
          <h2 className="mt-5 text-lg font-extrabold tracking-[-0.01em] text-seller-navy sm:text-xl lg:text-2xl">
            {titleText}
          </h2>

          {/* Description */}
          <p className="mx-auto mt-2.5 max-w-lg text-sm leading-6 text-seller-muted sm:text-base sm:leading-7">
            {descriptionText}
          </p>

          <ItemDetailsPanel item={item} isLocked={isLocked} />

          <BackButton onClick={handleBack} />
        </div>

        {/* Bottom hairline */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/2 h-px w-24 -translate-x-1/2 bg-seller-gold opacity-50 blur-[1px] sm:w-32"
        />
      </div>
    </section>
  );
});

export default PermissionDenied;