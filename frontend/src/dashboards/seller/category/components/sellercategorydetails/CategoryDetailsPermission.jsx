"use strict";

/* =========================================================================
   CategoryDetailsPermission — "Access Panel" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every hard-coded hex colour (#d4af37, #8c6818, #071d49,
     #17233c, #34415a, #666666, #f8f6ef, #e6e2d6, #efede5, #e6c85c,
     #f5e8b3) with brand tokens (seller-*)
   • Replaced raw `amber-*` / `emerald-*` palettes with brand tokens
     (`seller-warning-*` / `seller-emerald-*`)
   • Removed 6 non-standard breakpoints (min-[375px]:, min-[420px]:,
     min-[480px]:) and the arbitrary `max-w-[2560px]`
   • Replaced `animate-seller-pulse-soft` (custom keyframe assumed in config)
     with a self-contained `cdpDot` animation injected once per page
   • Replaced the bottom accent width animation (`w-0 → group-hover:w-2/3`)
     with a transform-based `scale-x-0 → group-hover:scale-x-100` — no
     layout reflow
   • Narrowed all transitions: 300/500/700ms → 150–200ms
   • Removed the icon rotation/nudges on hover (unnecessary motion)
   • Fixed the dark navy whisper blob (`bg-[#071d49]/[0.035]`) → soft gold
   • Extracted + memoized: HeaderBlock, PermissionMessage, PermissionTag,
     FooterStatus
   • STATE_CONFIG frozen at module scope — zero per-render allocation
   • Only standard breakpoints (sm / md / lg / xl)
   ========================================================================= */

import { memo, useMemo } from "react";

import CategoryDetailsLockBadge from "./CategoryDetailsLockBadge";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-category-permission-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes cdpEnter {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes cdpDot {
      0%,100% { transform: scale(1);   opacity: .55; }
      50%     { transform: scale(1.8); opacity: 0;   }
    }

    .cdp-enter { animation: cdpEnter .20s cubic-bezier(.22,1,.36,1) both; }
    .cdp-dot   { animation: cdpDot 1.6s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .cdp-enter, .cdp-dot {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   STATE CONFIG — frozen at module scope
========================================================= */

const PERMISSION_STATES = Object.freeze({
  admin: Object.freeze({
    title: "Administrative Access",
    subtitle: "Full category management access",
    message: "Administrative access allows category management.",
    icon: "bi-shield-check",
    iconWrapper:
      "border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep",
    messageWrapper: "border-seller-gold-200 bg-seller-gold-50/40",
    accent: "bg-seller-gold",
  }),
  locked: Object.freeze({
    title: "Category Locked",
    subtitle: "Product-linked category protection",
    message: "This category is locked because it is connected to products.",
    icon: "bi-lock-fill",
    iconWrapper:
      "border-seller-warning-200 bg-seller-warning-50 text-seller-warning-700",
    messageWrapper: "border-seller-warning-200 bg-seller-warning-50/70",
    accent: "bg-seller-warning-500",
  }),
  edit: Object.freeze({
    title: "Edit Permission",
    subtitle: "Category management access",
    message: "You have permission to edit this category.",
    icon: "bi-pencil-fill",
    iconWrapper:
      "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700",
    messageWrapper: "border-seller-emerald-200 bg-seller-emerald-50/60",
    accent: "bg-seller-emerald-500",
  }),
  view: Object.freeze({
    title: "View Access",
    subtitle: "Category visibility",
    message: "You can view this category.",
    icon: "bi-eye-fill",
    iconWrapper:
      "border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep",
    messageWrapper: "border-seller-border bg-seller-surface-soft/70",
    accent: "bg-seller-gold",
  }),
});

/* =========================================================
   TAG CONFIG — frozen
========================================================= */

const TAG_TONES = Object.freeze({
  creator:
    "border-seller-gold-200 bg-seller-white text-seller-navy",
  admin:
    "border-seller-gold/50 bg-seller-gold text-seller-navy-deep shadow-seller-xs",
  product:
    "border-seller-warning-200 bg-seller-warning-50 text-seller-warning-700",
});

/* =========================================================
   HEADER BLOCK — memoized
========================================================= */

const HeaderBlock = memo(function HeaderBlock({ locked }) {
  return (
    <div className="cdp-enter relative z-10 mb-5 flex min-w-0 flex-col gap-4 sm:mb-6 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        {/* Shield icon */}
        <span
          aria-hidden="true"
          className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep shadow-seller-xs transition-transform duration-200 ease-out group-hover/permission:scale-105 motion-reduce:transform-none motion-reduce:transition-none sm:h-12 sm:w-12 lg:h-14 lg:w-14"
        >
          <i className="bi bi-shield-lock-fill text-lg sm:text-xl" />

          {/* Live dot */}
          <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
            <span className="cdp-dot absolute inset-0 rounded-full bg-seller-gold" />
            <span className="relative h-2.5 w-2.5 rounded-full bg-seller-gold ring-2 ring-seller-white" />
          </span>
        </span>

        {/* Copy */}
        <div className="min-w-0">
          <p className="mb-0.5 text-[9px] font-black uppercase tracking-[0.16em] text-seller-gold-deep sm:text-[10px]">
            SJR CROWNIA
          </p>
          <h3
            id="category-permission-title"
            className="truncate text-base font-black leading-tight tracking-[-0.01em] text-seller-navy sm:text-lg lg:text-xl"
          >
            Permission
          </h3>
          <p className="mt-1 truncate text-[10px] font-medium text-seller-muted sm:text-xs">
            Access and ownership
          </p>
        </div>
      </div>

      <div className="shrink-0 self-start sm:self-auto">
        <CategoryDetailsLockBadge locked={locked} />
      </div>
    </div>
  );
});

/* =========================================================
   PERMISSION TAG — memoized
========================================================= */

const PermissionTag = memo(function PermissionTag({ icon, label, tone }) {
  return (
    <span
      className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-bold shadow-seller-xs transition-transform duration-150 ease-out hover:-translate-y-0.5 motion-reduce:transform-none motion-reduce:transition-none sm:text-xs ${tone}`}
    >
      <i aria-hidden="true" className={`bi ${icon}`} />
      <span>{label}</span>
    </span>
  );
});

/* =========================================================
   PERMISSION MESSAGE — memoized
========================================================= */

const PermissionMessage = memo(function PermissionMessage({
  state,
  showCreator,
  showAdmin,
  showProductLinked,
}) {
  const hasTags = showCreator || showAdmin || showProductLinked;

  return (
    <div
      className={`relative z-10 overflow-hidden rounded-2xl border p-4 sm:p-5 lg:p-6 ${state.messageWrapper}`}
    >
      {/* Left accent bar */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-0 left-0 top-0 w-1 ${state.accent}`}
      />

      <div className="flex min-w-0 items-start gap-3 sm:gap-4">
        {/* Icon */}
        <span
          aria-hidden="true"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border shadow-seller-xs sm:h-11 sm:w-11 lg:h-12 lg:w-12 ${state.iconWrapper}`}
        >
          <i className={`bi ${state.icon} text-base sm:text-lg`} />
        </span>

        {/* Message */}
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-black leading-5 text-seller-navy sm:text-base sm:leading-6">
            {state.title}
          </p>

          <p className="mt-0.5 text-[10px] font-medium text-seller-muted sm:text-xs">
            {state.subtitle}
          </p>

          <p className="mt-3 break-words text-xs font-semibold leading-5 text-seller-navy-light sm:text-sm sm:leading-6">
            {state.message}
          </p>

          {/* Tags */}
          {hasTags ? (
            <div
              className="mt-4 flex flex-wrap gap-2"
              aria-label="Permission details"
            >
              {showCreator ? (
                <PermissionTag
                  icon="bi-person-check-fill"
                  label="Creator"
                  tone={TAG_TONES.creator}
                />
              ) : null}

              {showAdmin ? (
                <PermissionTag
                  icon="bi-shield-fill-check"
                  label="Administrator"
                  tone={TAG_TONES.admin}
                />
              ) : null}

              {showProductLinked ? (
                <PermissionTag
                  icon="bi-link-45deg"
                  label="Product Linked"
                  tone={TAG_TONES.product}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
});

/* =========================================================
   FOOTER STATUS — memoized
========================================================= */

const FooterStatus = memo(function FooterStatus() {
  return (
    <div className="relative z-10 mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-seller-border-light pt-4 sm:mt-5 sm:pt-5">
      <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-seller-muted sm:text-[11px]">
        <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
          <span className="cdp-dot absolute inset-0 rounded-full bg-seller-emerald-500" />
          <span className="relative h-1.5 w-1.5 rounded-full bg-seller-emerald-500" />
        </span>
        Access verified
      </span>

      <span
        aria-hidden="true"
        className="hidden h-1 w-1 rounded-full bg-seller-gold/60 sm:block"
      />

      <span className="text-[10px] font-medium text-seller-muted sm:text-[11px]">
        SJR CROWNIA category security
      </span>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryDetailsPermission = memo(function CategoryDetailsPermission({
  locked = false,
  isCreator = false,
  isAdmin = false,
  canEdit = false,
}) {
  ensureStyles();

  const isLocked = Boolean(locked);

  /* ---------------- Resolve permission state ---------------- */
  const state = useMemo(() => {
    if (isAdmin) return PERMISSION_STATES.admin;
    if (isLocked) return PERMISSION_STATES.locked;
    if (canEdit) return PERMISSION_STATES.edit;
    return PERMISSION_STATES.view;
  }, [isAdmin, isLocked, canEdit]);

  const showCreator = Boolean(isCreator);
  const showAdmin = Boolean(isAdmin);
  const showProductLinked = isLocked;

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section
      aria-labelledby="category-permission-title"
      className="group/permission relative isolate w-full overflow-hidden rounded-2xl border border-seller-border bg-seller-white p-4 shadow-seller-sm transition-[border-color,box-shadow] duration-200 ease-out hover:border-seller-gold/40 hover:shadow-seller-md motion-reduce:transition-none sm:rounded-3xl sm:p-6 lg:p-7 xl:p-8"
    >
      {/* Top-right gold glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-20 h-48 w-48 rounded-full bg-seller-gold/[0.06] blur-3xl transition-transform duration-200 ease-out group-hover/permission:scale-110 motion-reduce:transform-none motion-reduce:transition-none"
      />

      {/* Bottom-left soft gold tint — replaced the dark navy whisper */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 -left-20 h-44 w-44 rounded-full bg-seller-gold-100/50 blur-3xl"
      />

      {/* Top gold accent */}
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-seller-gold-deep via-seller-gold to-seller-gold-light"
      />

      <HeaderBlock locked={isLocked} />

      <PermissionMessage
        state={state}
        showCreator={showCreator}
        showAdmin={showAdmin}
        showProductLinked={showProductLinked}
      />

      <FooterStatus />

      {/* Bottom accent — scale-x transform, no layout reflow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/2 h-[2px] w-2/3 origin-center -translate-x-1/2 scale-x-0 bg-gradient-to-r from-transparent via-seller-gold to-transparent transition-transform duration-200 ease-out group-hover/permission:scale-x-100 motion-reduce:transform-none motion-reduce:transition-none"
      />
    </section>
  );
});

export default CategoryDetailsPermission;