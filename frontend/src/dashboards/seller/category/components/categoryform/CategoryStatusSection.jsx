"use strict";

/* =========================================================================
   CategoryStatusSection — "Fact Panel" redesign
   -------------------------------------------------------------------------
   NEW
   • Rich status hero: big badge + live dot + supporting copy
   • 3 explanatory benefit chips telling the user what "Active" enables
   • Tone adapts automatically if the section is disabled
   • Speed: memoized, single injected <style>, CSS-only animations,
     no per-render inline keyframes, no unsupported breakpoints
   • a11y: role="status" + aria-live, all decoratives aria-hidden
   • Responsive: mobile stacked → tablet split, only sm:/lg: tokens
   ========================================================================= */

import React, { memo, useMemo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-status-section-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes cssEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes cssPop {
      from { opacity: 0; transform: scale(.85); }
      to   { opacity: 1; transform: scale(1); }
    }
    @keyframes cssDot {
      0%,100% { transform: scale(1);   opacity: .55; }
      50%     { transform: scale(1.9); opacity: 0;   }
    }
    @keyframes cssShine {
      0%   { transform: translateX(-160%) skewX(-14deg); opacity: 0; }
      18%  { opacity: .55; }
      46%  { transform: translateX(240%)  skewX(-14deg); opacity: 0; }
      100% { transform: translateX(240%)  skewX(-14deg); opacity: 0; }
    }

    .css-enter { animation: cssEnter .3s cubic-bezier(.22,1,.36,1) both; }
    .css-pop   { animation: cssPop .26s cubic-bezier(.34,1.56,.64,1) both; }
    .css-dot   { animation: cssDot 2s ease-in-out infinite; }
    .css-shine { animation: cssShine 6s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .css-enter, .css-pop, .css-dot, .css-shine { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   TONE MAP — pre-computed, module level
========================================================= */

const TONES = {
  active: {
    wrap: "border-seller-emerald-200 bg-gradient-to-br from-seller-emerald-50 via-white to-white",
    accent: "from-seller-emerald-400 via-seller-emerald-300 to-transparent",
    glow: "bg-seller-emerald-100/50",
    icon: "border-seller-emerald-200 bg-gradient-to-br from-white to-seller-emerald-100 text-seller-emerald-700",
    dot: "bg-seller-emerald-500",
    eyebrow: "text-seller-emerald-700",
    title: "text-seller-navy",
    body: "text-seller-emerald-800/80",
    chip: "border-seller-emerald-200 bg-seller-emerald-50/70 text-seller-emerald-800",
    chipIcon: "text-seller-emerald-600",
    badge:
      "border-seller-emerald-200 bg-gradient-to-r from-seller-emerald-50 to-seller-emerald-100/70 text-seller-emerald-700",
    badgeDot: "bg-seller-emerald-500",
    badgeRing: "shadow-[0_0_0_2px_rgba(32,173,121,0.18)]",
  },
  muted: {
    wrap: "border-seller-border bg-gradient-to-br from-seller-surface-soft via-white to-white",
    accent: "from-seller-muted via-seller-border to-transparent",
    glow: "bg-seller-surface-muted/60",
    icon: "border-seller-border bg-gradient-to-br from-white to-seller-surface-soft text-seller-muted",
    dot: "bg-seller-muted",
    eyebrow: "text-seller-muted",
    title: "text-seller-navy",
    body: "text-seller-muted",
    chip: "border-seller-border-light bg-seller-surface-soft text-seller-muted",
    chipIcon: "text-seller-muted",
    badge:
      "border-seller-border bg-gradient-to-r from-seller-surface-soft to-seller-surface text-seller-muted",
    badgeDot: "bg-seller-muted",
    badgeRing: "",
  },
};

/* =========================================================
   FACTS — pre-computed benefit chips
========================================================= */

const FACTS = [
  { key: "visible", icon: "bi-eye-fill", label: "Visible to buyers" },
  { key: "editable", icon: "bi-pencil-square", label: "Editable anytime" },
  { key: "searchable", icon: "bi-search", label: "Searchable in store" },
];

/* =========================================================
   COMPONENT
========================================================= */

const CategoryStatusSection = memo(function CategoryStatusSection({
  disabled = false,
  title = "Category Status",
  description = "New categories are created as active and visible to your store.",
}) {
  ensureStyles();

  const tone = useMemo(() => (disabled ? TONES.muted : TONES.active), [
    disabled,
  ]);

  return (
    <section
      aria-label="Category status"
      className={[
        "css-enter group/status relative isolate overflow-hidden rounded-2xl border shadow-seller-xs",
        "transition-shadow duration-200 ease-out hover:shadow-seller-sm",
        "motion-reduce:animate-none sm:rounded-3xl",
        tone.wrap,
      ].join(" ")}
    >
      {/* Top accent with shimmer */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] overflow-hidden"
      >
        <span
          className={`absolute inset-0 bg-gradient-to-r opacity-85 ${tone.accent}`}
        />
        {!disabled ? (
          <span className="css-shine absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-white/70 to-transparent" />
        ) : null}
      </span>

      {/* Ambient glow */}
      <span
        aria-hidden="true"
        className={[
          "pointer-events-none absolute -right-24 -top-24 h-48 w-48 rounded-full blur-3xl sm:h-60 sm:w-60",
          tone.glow,
        ].join(" ")}
      />

      <div className="relative p-4 sm:p-5 lg:p-6">
        {/* =============================================
            HERO ROW — icon + title + status badge
        ============================================= */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-5">
          {/* Left: icon + copy */}
          <div className="flex min-w-0 items-start gap-3 sm:gap-4">
            <span
              aria-hidden="true"
              className={[
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border shadow-seller-xs",
                "transition-transform duration-200 ease-out group-hover/status:scale-[1.04]",
                "motion-reduce:transform-none sm:h-12 sm:w-12",
                tone.icon,
              ].join(" ")}
            >
              <i className="bi bi-check-circle-fill text-lg sm:text-xl" />
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="relative flex h-1.5 w-1.5 shrink-0">
                  <span
                    className={`css-dot absolute inset-0 rounded-full ${tone.dot}`}
                  />
                  <span
                    className={`relative h-1.5 w-1.5 rounded-full ${tone.dot}`}
                  />
                </span>
                <span
                  className={`text-[10px] font-extrabold uppercase tracking-[0.16em] sm:text-[11px] ${tone.eyebrow}`}
                >
                  Status
                </span>
              </div>

              <h2
                className={`mt-1 text-sm font-extrabold tracking-[-0.01em] sm:text-[15px] lg:text-base ${tone.title}`}
              >
                {title}
              </h2>

              <p
                className={`mt-1 max-w-lg text-[12px] leading-5 sm:text-[13px] sm:leading-6 ${tone.body}`}
              >
                {description}
              </p>
            </div>
          </div>

          {/* Right: big status badge */}
          <div
            role="status"
            aria-live="polite"
            aria-disabled={disabled || undefined}
            className={[
              "css-pop inline-flex shrink-0 items-center gap-2.5 self-start rounded-full border px-3.5 py-2 shadow-seller-xs",
              "transition-all duration-200 ease-out",
              "motion-reduce:transform-none",
              tone.badge,
            ].join(" ")}
          >
            <span className="relative flex h-2 w-2 shrink-0">
              {!disabled ? (
                <span
                  className={`css-dot absolute inset-0 rounded-full ${tone.badgeDot}`}
                />
              ) : null}
              <span
                className={[
                  "relative h-2 w-2 rounded-full",
                  tone.badgeDot,
                  tone.badgeRing,
                ].join(" ")}
              />
            </span>
            <span className="text-sm font-extrabold tracking-[-0.01em] sm:text-[15px]">
              {disabled ? "Inactive" : "Active"}
            </span>
            <i
              aria-hidden="true"
              className="bi bi-check2-circle text-base transition-transform duration-200 ease-out group-hover/status:scale-110 motion-reduce:transform-none"
            />
          </div>
        </div>

        {/* =============================================
            BENEFIT CHIPS — what this state enables
        ============================================= */}
        <ul className="mt-4 grid grid-cols-1 gap-2 sm:mt-5 sm:grid-cols-3 sm:gap-2.5">
          {FACTS.map((fact) => (
            <li
              key={fact.key}
              className={[
                "flex items-center gap-2.5 rounded-xl border px-3 py-2.5",
                "transition-colors duration-200 ease-out",
                tone.chip,
              ].join(" ")}
            >
              <span
                aria-hidden="true"
                className={[
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/70",
                  tone.chipIcon,
                ].join(" ")}
              >
                <i className={`bi ${fact.icon} text-xs`} />
              </span>
              <span className="min-w-0 truncate text-[12px] font-bold leading-5 sm:text-[13px]">
                {fact.label}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
});

export default CategoryStatusSection;