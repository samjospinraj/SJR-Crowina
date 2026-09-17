"use strict";

/* =========================================================================
   SubcategoryLockInfo — "Access Banner" (final)
   -------------------------------------------------------------------------
   FIXES
   • Removed non-standard breakpoint (min-[375px]:)
   • Replaced every inline animate-[…] custom keyframe with self-contained
     sli* animations injected once per page
   • Extracted + memoized: StatusBadge, IconBadge, PermissionNote
   • STATE_CONFIG frozen at module scope — no per-render object allocation
   • Reduced DOM: single icon badge (desktop icon removed — was duplicated)
   • All content derived in one frozen map, no inline ternaries in render
   • Only standard breakpoints (sm / md / lg / xl / 2xl)
   ========================================================================= */

import { memo, useMemo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-subcategory-lock-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes sliEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sliPulse {
      0%,100% { transform: scale(1);   opacity: .65; }
      50%     { transform: scale(2);   opacity: 0;   }
    }
    @keyframes sliGlow {
      0%,100% { transform: scale(1);    opacity: .55; }
      50%     { transform: scale(1.08); opacity: .8;  }
    }

    .sli-enter { animation: sliEnter .20s cubic-bezier(.22,1,.36,1) both; }
    .sli-pulse { animation: sliPulse 1.6s ease-in-out infinite; }
    .sli-glow  { animation: sliGlow 8s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .sli-enter, .sli-pulse, .sli-glow {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   STATE CONFIG — frozen, module level
========================================================= */

const STATE_CONFIG = Object.freeze({
  locked: Object.freeze({
    container:
      "border-seller-danger-200 bg-gradient-to-br from-seller-danger-50 via-white to-seller-ivory",
    accent: "from-seller-danger-500 via-seller-danger-300 to-transparent",
    iconWrap:
      "border-seller-danger-200 bg-seller-danger-100 text-seller-danger-600",
    iconRing: "border-seller-danger-300/70",
    dot: "bg-seller-danger-500",
    title: "text-seller-danger-700",
    body: "text-seller-danger-600/90",
    chip: "border-seller-danger-200 bg-seller-danger-100 text-seller-danger-700",
    infoWrap: "border-seller-danger-100 bg-seller-danger-50/70",
    infoIcon: "text-seller-danger-500",
    glow: "bg-seller-danger-300/15",

    icon: "bi-lock-fill",
    eyebrowIcon: "bi-shield-lock-fill",
    infoIconClass: "bi-info-circle-fill",
    eyebrow: "Category Status",
    badge: "Admin Only",
    titleText: "Subcategory Locked",
    description:
      "This subcategory is currently being used by a product. Only an administrator can modify locked category information.",
    permissionText:
      "Editing is restricted because product data depends on this category.",
    ariaRole: "alert",
    ariaLive: "assertive",
    ariaLabel: "Subcategory locked information",
  }),
  unlocked: Object.freeze({
    container:
      "border-seller-gold-200 bg-gradient-to-br from-seller-gold-50 via-white to-seller-ivory",
    accent: "from-seller-gold-deep via-seller-gold to-transparent",
    iconWrap:
      "border-seller-gold-200 bg-seller-gold-100 text-seller-gold-deep",
    iconRing: "border-seller-gold-300/60",
    dot: "bg-seller-gold-600",
    title: "text-seller-navy",
    body: "text-seller-muted",
    chip: "border-seller-gold-200 bg-seller-gold-100 text-seller-gold-700",
    infoWrap: "border-seller-gold-100 bg-seller-gold-50/60",
    infoIcon: "text-seller-gold-700",
    glow: "bg-seller-gold-200/20",

    icon: "bi-unlock-fill",
    eyebrowIcon: "bi-check-circle-fill",
    infoIconClass: "bi-person-check-fill",
    eyebrow: "Category Status",
    badge: "Editable",
    titleText: "Subcategory Unused",
    description:
      "This subcategory is not currently linked to a product. Only its creator can modify it.",
    permissionText:
      "You can continue editing because no product currently depends on this subcategory.",
    ariaRole: "status",
    ariaLive: "polite",
    ariaLabel: "Subcategory editable information",
  }),
});

/* =========================================================
   ICON BADGE — memoized
========================================================= */

const IconBadge = memo(function IconBadge({ config, isLocked }) {
  return (
    <div
      className={[
        "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border shadow-seller-xs",
        "transition-transform duration-200 ease-out group-hover/banner:scale-105",
        "motion-reduce:transition-none motion-reduce:transform-none",
        "sm:h-11 sm:w-11 sm:rounded-2xl lg:h-12 lg:w-12",
        config.iconWrap,
      ].join(" ")}
    >
      {isLocked ? (
        <span
          aria-hidden="true"
          className={[
            "sli-pulse pointer-events-none absolute inset-0 rounded-xl border sm:rounded-2xl",
            config.iconRing,
          ].join(" ")}
        />
      ) : null}

      <i
        aria-hidden="true"
        className={`bi ${config.icon} relative z-10 text-base sm:text-lg`}
      />
    </div>
  );
});

/* =========================================================
   STATUS BADGE — memoized
========================================================= */

const StatusBadge = memo(function StatusBadge({ config }) {
  return (
    <span
      className={[
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5",
        "text-[8px] font-bold uppercase tracking-[0.1em]",
        "sm:px-2.5 sm:py-1 sm:text-[9px]",
        config.chip,
      ].join(" ")}
    >
      <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
        <span
          className={`sli-pulse absolute inset-0 rounded-full ${config.dot}`}
        />
        <span className={`relative h-1.5 w-1.5 rounded-full ${config.dot}`} />
      </span>
      {config.badge}
    </span>
  );
});

/* =========================================================
   PERMISSION NOTE — memoized
========================================================= */

const PermissionNote = memo(function PermissionNote({ config }) {
  return (
    <div
      className={[
        "mt-3 flex min-w-0 items-start gap-2.5 rounded-xl border px-2.5 py-2",
        "sm:px-3.5 sm:py-2.5",
        config.infoWrap,
      ].join(" ")}
    >
      <i
        aria-hidden="true"
        className={`bi ${config.infoIconClass} mt-0.5 shrink-0 text-[11px] sm:text-xs ${config.infoIcon}`}
      />
      <span
        className={[
          "min-w-0 text-[10px] font-semibold leading-4 sm:text-[11px] sm:leading-5 md:text-xs",
          config.body,
        ].join(" ")}
      >
        {config.permissionText}
      </span>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SubcategoryLockInfo = memo(function SubcategoryLockInfo({
  isEditMode = false,
  locked = false,
}) {
  ensureStyles();

  const isLocked = Boolean(locked);

  const config = useMemo(
    () => (isLocked ? STATE_CONFIG.locked : STATE_CONFIG.unlocked),
    [isLocked]
  );

  /* Hidden entirely in create mode */
  if (!isEditMode) return null;

  return (
    <section
      role={config.ariaRole}
      aria-live={config.ariaLive}
      aria-label={config.ariaLabel}
      className={[
        "sli-enter group/banner relative isolate mb-4 w-full min-w-0 overflow-hidden rounded-2xl border shadow-seller-xs",
        "transition-[transform,box-shadow,border-color] duration-150 ease-out",
        "hover:-translate-y-0.5 hover:shadow-seller-sm active:translate-y-0",
        "motion-reduce:transform-none motion-reduce:transition-none",
        "sm:mb-5 sm:rounded-3xl",
        config.container,
      ].join(" ")}
    >
      {/* Top accent */}
      <span
        aria-hidden="true"
        className={[
          "pointer-events-none absolute left-0 top-0 h-[2px] w-16 bg-gradient-to-r",
          "sm:w-24 lg:w-32",
          config.accent,
        ].join(" ")}
      />

      {/* Corner glow — animated in tone-aware colour */}
      <span
        aria-hidden="true"
        className={[
          "sli-glow pointer-events-none absolute -right-16 -top-20 h-40 w-40 rounded-full blur-3xl sm:-right-12 sm:-top-24 sm:h-48 sm:w-48 lg:h-56 lg:w-56",
          config.glow,
        ].join(" ")}
      />

      <div className="relative z-10 flex min-w-0 flex-col gap-3.5 p-4 sm:flex-row sm:items-start sm:gap-4 sm:p-5 md:gap-5 md:p-6 lg:items-center">
        <IconBadge config={config} isLocked={isLocked} />

        <div className="min-w-0 flex-1">
          {/* Eyebrow + status chip */}
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
            <span
              className={[
                "inline-flex min-w-0 items-center gap-1.5",
                "text-[9px] font-extrabold uppercase tracking-[0.14em]",
                "sm:text-[10px] sm:tracking-[0.16em]",
                config.title,
              ].join(" ")}
            >
              <i
                aria-hidden="true"
                className={`bi ${config.eyebrowIcon} shrink-0`}
              />
              <span className="truncate">{config.eyebrow}</span>
            </span>

            <StatusBadge config={config} />
          </div>

          {/* Title */}
          <h3
            className={[
              "mt-1.5 text-sm font-extrabold leading-5 tracking-[-0.01em] sm:mt-2 sm:text-base sm:leading-6 lg:text-lg",
              config.title,
            ].join(" ")}
          >
            {config.titleText}
          </h3>

          {/* Description */}
          <p
            className={[
              "mt-1 max-w-3xl text-[11px] font-medium leading-5",
              "sm:text-xs sm:leading-5 md:text-sm md:leading-6",
              config.body,
            ].join(" ")}
          >
            {config.description}
          </p>

          <PermissionNote config={config} />
        </div>
      </div>
    </section>
  );
});

export default SubcategoryLockInfo;