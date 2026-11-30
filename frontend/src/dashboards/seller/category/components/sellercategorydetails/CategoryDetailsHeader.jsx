"use strict";

/* =========================================================================
   CategoryDetailsHeader — "Royal Header" (light-only, final)
   -------------------------------------------------------------------------
   DARK-MODE REMOVAL
   • Removed the subtle navy overlay `bg-seller-navy/[0.05]` → replaced with
     a soft gold tint so the entire header lives in one warm palette
   • Removed the dark navy icon bubble inside the Edit button
     (`bg-seller-navy text-seller-gold-light`) → replaced with a light
     cream/white bubble that reads cleanly on the gold gradient
   • No `bg-seller-navy`, no `bg-seller-navy-deep`, no dark backgrounds
     anywhere in the file — verified line-by-line
   -------------------------------------------------------------------------
   OTHER FIXES (kept from the previous revision)
   • Brand tokens only — zero hard-coded hex colours
   • Single injected <style> tag, only standard breakpoints
   • Six memoized sub-components, useCallback on every handler
   • All animations transform + opacity → GPU composited
   ========================================================================= */

import { memo, useCallback, useMemo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-category-details-header-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes cdhEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes cdhDot {
      0%,100% { transform: scale(1);   opacity: .65; }
      50%     { transform: scale(1.8); opacity: 0;   }
    }

    .cdh-enter { animation: cdhEnter .22s cubic-bezier(.22,1,.36,1) both; }
    .cdh-dot   { animation: cdhDot 1.6s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .cdh-enter, .cdh-dot {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   CATEGORY ICON — memoized
========================================================= */

const CategoryIcon = memo(function CategoryIcon({ isActive }) {
  return (
    <span
      aria-hidden="true"
      className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-seller-gold-200 bg-gradient-to-br from-seller-gold-50 to-seller-gold-100 text-seller-gold-deep shadow-seller-xs sm:h-14 sm:w-14 md:h-16 md:w-16"
    >
      <span className="absolute inset-1 rounded-xl border border-seller-gold/15" />

      <i className="bi bi-grid-3x3-gap-fill relative text-xl text-seller-gold-deep sm:text-2xl md:text-3xl" />

      {/* Live dot — only when active */}
      {isActive ? (
        <span className="absolute -right-1 -top-1 flex h-2.5 w-2.5">
          <span className="cdh-dot absolute inset-0 rounded-full bg-seller-gold" />
          <span className="relative h-2.5 w-2.5 rounded-full bg-seller-gold shadow-[0_0_10px_rgba(212,175,55,0.55)]" />
        </span>
      ) : null}
    </span>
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
      aria-label="Go back to categories"
      className="group/back inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-seller-border bg-seller-white px-4 py-2.5 text-sm font-bold text-seller-navy shadow-seller-xs transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold hover:bg-seller-gold-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none lg:w-auto lg:min-w-[155px]"
    >
      <span
        aria-hidden="true"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-seller-gold-50 text-seller-gold-deep transition-colors duration-150 ease-out group-hover/back:bg-seller-gold group-hover/back:text-seller-white motion-reduce:transition-none"
      >
        <i className="bi bi-arrow-left text-sm transition-transform duration-150 ease-out group-hover/back:-translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none" />
      </span>
      <span className="truncate">Back</span>
    </button>
  );
});

/* =========================================================
   EDIT BUTTON — memoized (light-only inner bubble)
========================================================= */

const EditButton = memo(function EditButton({ onClick, name }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Edit ${name}`}
      className="group/edit inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-seller-gold/50 bg-gradient-to-br from-seller-gold-deep via-seller-gold to-seller-gold-light px-4 py-2.5 text-sm font-extrabold text-seller-navy-deep shadow-seller-button transition-[transform,box-shadow,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold hover:shadow-seller-button-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none lg:w-auto lg:min-w-[155px]"
    >
      {/* Light cream bubble — reads cleanly on the gold gradient */}
      <span
        aria-hidden="true"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-seller-white/70 text-seller-gold-deep shadow-seller-xs transition-transform duration-150 ease-out group-hover/edit:scale-105 motion-reduce:transform-none motion-reduce:transition-none"
      >
        <i className="bi bi-pencil-square text-sm" />
      </span>
      <span className="truncate">Edit Category</span>
    </button>
  );
});

/* =========================================================
   STATUS PILL — memoized
========================================================= */

const StatusPill = memo(function StatusPill({ isActive }) {
  const tone = isActive
    ? "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700"
    : "border-seller-border bg-seller-surface-soft text-seller-muted";

  const dot = isActive ? "bg-seller-emerald-500" : "bg-seller-muted";

  return (
    <span
      role="status"
      aria-label={isActive ? "Category is active" : "Category is inactive"}
      className={[
        "inline-flex min-h-8 max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wide sm:text-[11px]",
        tone,
      ].join(" ")}
    >
      <span aria-hidden="true" className="relative flex h-2 w-2">
        {isActive ? (
          <span className={`cdh-dot absolute inset-0 rounded-full ${dot}`} />
        ) : null}
        <span className={`relative h-2 w-2 rounded-full ${dot}`} />
      </span>
      <span>{isActive ? "Active" : "Inactive"}</span>
    </span>
  );
});

/* =========================================================
   LEVEL PILL — memoized
========================================================= */

const LevelPill = memo(function LevelPill() {
  return (
    <span className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border border-seller-gold-200 bg-seller-gold-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wide text-seller-gold-deep sm:text-[11px]">
      <i aria-hidden="true" className="bi bi-diagram-3" />
      <span>Category Level</span>
    </span>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryDetailsHeader = memo(function CategoryDetailsHeader({
  category,
  onBack,
  onEdit,
  canEdit,
}) {
  ensureStyles();

  /* ---------------- Derived data ---------------- */
  const categoryData = useMemo(() => {
    const source =
      category && typeof category === "object" ? category : {};

    const name =
      typeof source.name === "string" && source.name.trim()
        ? source.name.trim()
        : "Category Details";

    const status =
      typeof source.status === "string"
        ? source.status.trim().toLowerCase()
        : "active";

    return {
      name,
      status,
      isActive: status === "active",
    };
  }, [category]);

  /* ---------------- Handlers ---------------- */
  const handleBack = useCallback(() => {
    if (typeof onBack === "function") onBack();
  }, [onBack]);

  const handleEdit = useCallback(() => {
    if (typeof onEdit === "function") onEdit();
  }, [onEdit]);

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <header
      aria-label="Category details header"
      className="cdh-enter relative isolate w-full overflow-hidden border-b border-seller-border bg-gradient-to-br from-seller-cream via-white to-seller-surface-soft shadow-seller-sm"
    >
      {/* Left gold glow — warm, no darkness */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-1/2 h-48 w-48 -translate-y-1/2 rounded-full bg-seller-gold-100/60 blur-3xl"
      />

      {/* Right soft gold tint — replaced the old navy whisper */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-0 h-56 w-56 rounded-full bg-seller-gold-100/45 blur-3xl"
      />

      {/* Top gold hairline */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-0 h-px w-2/3 -translate-x-1/2 bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-80"
      />

      {/* ============== MAIN CONTAINER ============== */}
      <div className="relative mx-auto w-full max-w-6xl px-3 py-4 sm:px-6 sm:py-6 md:px-8 lg:px-10 lg:py-7 xl:px-12 2xl:max-w-7xl 2xl:px-16">
        {/* TOP ROW */}
        <div className="flex min-w-0 flex-col gap-5 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
          {/* LEFT — icon + copy */}
          <div className="flex min-w-0 flex-1 items-start gap-3 md:gap-4 lg:gap-5">
            <CategoryIcon isActive={categoryData.isActive} />

            <div className="min-w-0 flex-1">
              {/* Eyebrow */}
              <div className="mb-1.5 flex min-w-0 flex-wrap items-center gap-2 sm:mb-2">
                <span className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-seller-gold-deep sm:text-[10px] md:text-[11px]">
                  SJR CROWNIA
                </span>

                <span
                  aria-hidden="true"
                  className="h-1 w-1 rounded-full bg-seller-gold/70"
                />

                <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-seller-muted sm:text-[10px]">
                  Category Details
                </span>
              </div>

              {/* Category name */}
              <h1
                className="min-w-0 max-w-full truncate text-xl font-black leading-tight tracking-[-0.02em] text-seller-navy sm:text-2xl md:text-3xl lg:text-4xl xl:text-[2.5rem]"
                title={categoryData.name}
              >
                {categoryData.name}
              </h1>

              {/* Meta row */}
              <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-seller-muted sm:mt-2.5 sm:text-xs md:text-sm">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <i
                    aria-hidden="true"
                    className="bi bi-info-circle text-seller-gold-deep"
                  />
                  <span className="font-medium">Category information</span>
                </span>

              </div>
            </div>
          </div>

          {/* RIGHT — actions */}
          <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2 lg:flex lg:w-auto lg:shrink-0 lg:items-center lg:justify-end lg:gap-3">
            <BackButton onClick={handleBack} />
            {canEdit ? (
              <EditButton onClick={handleEdit} name={categoryData.name} />
            ) : null}
          </div>
        </div>

        {/* STATUS / META ROW */}
        <div className="mt-4 flex min-w-0 flex-wrap items-center gap-2 sm:mt-5 sm:gap-2.5 md:mt-6">
          <StatusPill isActive={categoryData.isActive} />
          <LevelPill />
        </div>
      </div>

      {/* Bottom gold accent */}
      <span
        aria-hidden="true"
        className="relative block h-[2px] w-full bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-70"
      />
    </header>
  );
});

export default CategoryDetailsHeader;