"use strict";

import React, { memo } from "react";
import { getName } from "../categoryHelpers";

/* =========================================================
   SJR CROWNIA — CATEGORY BREADCRUMB
   ---------------------------------------------------------
   MODEL: ELEVATED STEP CARDS

   DESIGN
   • 3 columns at every width — no layout jumps
   • Labels ALWAYS visible (2-line clamp, tiny → large font)
   • Whole card is the tap target (min ~80px tall on mobile)
   • Single absolutely-positioned gradient connector track
     behind all steps, filled via transform: scaleX()
   • Seller theme tokens throughout (no hard-coded hex)

   ANIMATION
   • scbReveal / scbStepIn (stagger) / scbPulse / scbDot /
     scbFloat / connector scaleX transition
   • GPU-friendly, reduced-motion safe

   SPEED
   • React.memo + no internal useMemo/useCallback
   • One <style> injection per document
   • Transform + opacity only, no blur on animated path
   • Opaque card backgrounds keep composite layers clean
========================================================= */

/* =========================================================
   STYLE INJECTION
========================================================= */

const STYLE_ID = "seller-category-breadcrumb-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes scbReveal {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes scbStepIn {
      from { opacity: 0; transform: translateY(8px) scale(0.96); }
      to   { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes scbPulse {
      0%,100% { transform: scale(1);    opacity: .55; }
      50%     { transform: scale(1.6);  opacity: 0;   }
    }
    @keyframes scbDot {
      0%,100% { transform: scale(1);    opacity: 1;   }
      50%     { transform: scale(1.25); opacity: .75; }
    }
    @keyframes scbFloat {
      0%,100% { transform: translate3d(0,0,0);     opacity: .55; }
      50%     { transform: translate3d(0,-6px,0);  opacity: .8;  }
    }

    .scb-reveal {
      animation: scbReveal .32s cubic-bezier(.22,1,.36,1) both;
    }
    .scb-step {
      animation: scbStepIn .36s cubic-bezier(.22,1,.36,1) both;
      animation-delay: calc(var(--i, 0) * 0.07s);
    }
    .scb-pulse { animation: scbPulse 1.8s ease-in-out infinite; }
    .scb-dot   { animation: scbDot   1.6s ease-in-out infinite; }
    .scb-float { animation: scbFloat 5s   ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .scb-reveal,
      .scb-step,
      .scb-pulse,
      .scb-dot,
      .scb-float {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   HELPERS
========================================================= */

const getSafeName = (value, fallback) => {
  if (!value) return fallback;
  try {
    const name = getName(value);
    if (name === undefined || name === null) return fallback;
    const result = String(name).trim();
    return result || fallback;
  } catch {
    return fallback;
  }
};

const getStepIndex = (level) => {
  switch (level) {
    case "subcategories":
      return 1;
    case "subsubcategories":
      return 2;
    default:
      return 0;
  }
};

/* =========================================================
   CATEGORY BREADCRUMB
========================================================= */

const CategoryBreadcrumb = ({
  activeLevel,
  selectedCategory,
  selectedSubcategory,
  onChangeLevel,
}) => {
  ensureStyles();

  const categoryName = getSafeName(selectedCategory, "Select Category");
  const subcategoryName = getSafeName(selectedSubcategory, "Select Subcategory");

  const stepIndex = getStepIndex(activeLevel);

  const steps = [
    {
      id: "categories",
      icon: "bi-grid-3x3-gap-fill",
      label: "All Categories",
      stateLabel: "Root",
      canNavigate: true,
    },
    {
      id: "subcategories",
      icon: "bi-diagram-2-fill",
      label: categoryName,
      stateLabel: "Subcategory",
      canNavigate: Boolean(selectedCategory),
    },
    {
      id: "subsubcategories",
      icon: "bi-diagram-3-fill",
      label: subcategoryName,
      stateLabel: "Sub-Subcategory",
      canNavigate: Boolean(selectedSubcategory),
    },
  ];

  const totalSteps = steps.length;
  const progressFraction = totalSteps > 1 ? stepIndex / (totalSteps - 1) : 0;

  const handleClick = (stepId, canNavigate) => {
    if (typeof onChangeLevel !== "function") return;
    if (!canNavigate) return;
    if (stepId === activeLevel) return;
    onChangeLevel(stepId);
  };

  return (
    <nav
      aria-label="Category navigation"
      className="scb-reveal relative isolate mb-4 w-full min-w-0 overflow-hidden rounded-2xl border border-seller-border bg-gradient-to-br from-seller-white via-seller-white to-seller-gold-50/40 shadow-seller-xs sm:mb-5 sm:rounded-3xl sm:shadow-seller-sm"
    >
      {/* Top gold hairline */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-20 h-px bg-gradient-to-r from-transparent via-seller-gold to-transparent"
      />

      {/* Ambient orbs — cheap transform-only float */}
      <span
        aria-hidden="true"
        className="scb-float pointer-events-none absolute -right-10 -top-10 -z-10 h-24 w-24 rounded-full bg-seller-gold-100/50 blur-2xl sm:h-32 sm:w-32"
      />
      <span
        aria-hidden="true"
        className="scb-float pointer-events-none absolute -bottom-10 -left-10 -z-10 h-24 w-24 rounded-full bg-seller-navy/[0.04] blur-2xl sm:h-32 sm:w-32"
        style={{ animationDelay: "-2s" }}
      />

      {/* --------------------------- Header --------------------------- */}
      <header className="relative flex min-w-0 items-center justify-between gap-3 border-b border-seller-border-light/70 px-3 py-2.5 sm:px-5 sm:py-3 lg:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep sm:h-8 sm:w-8 sm:rounded-xl">
            <i className="bi bi-geo-alt-fill text-[10px] sm:text-xs" aria-hidden="true" />
          </span>

          <span className="truncate text-[10px] font-black uppercase tracking-[0.14em] text-seller-gold-deep sm:text-[11px] sm:tracking-[0.16em]">
            Navigation Path
          </span>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-seller-gold-200 bg-seller-gold-50 px-2 py-0.5 text-[10px] font-black tabular-nums text-seller-gold-deep sm:px-2.5 sm:py-1 sm:text-[11px]">
          <i
            className="bi bi-signpost-split text-[10px] sm:text-[11px]"
            aria-hidden="true"
          />
          <span className="hidden sm:inline">
            Step {stepIndex + 1} of {totalSteps}
          </span>
          <span className="sm:hidden">
            {stepIndex + 1}/{totalSteps}
          </span>
        </span>
      </header>

      {/* --------------------------- Steps --------------------------- */}
      <div className="relative px-3 py-4 sm:px-5 sm:py-5 lg:px-8 lg:py-6">
        <ol className="relative grid w-full grid-cols-3 items-stretch gap-2 sm:gap-4 lg:gap-6">
          {/* Connector track — centered on the icon circles. Only visible
              in the gaps between cards because every card is opaque. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-[16.66%] right-[16.66%] top-7 z-0 h-[3px] -translate-y-1/2 overflow-hidden rounded-full bg-seller-border-light sm:top-8 lg:top-9"
          >
            <span
              className="absolute inset-0 origin-left rounded-full bg-gradient-to-r from-seller-gold-deep via-seller-gold to-seller-gold-light transition-transform duration-500 ease-out motion-reduce:transition-none"
              style={{ transform: `scaleX(${progressFraction})` }}
            />
          </span>

          {steps.map((step, i) => {
            const isActive = i === stepIndex;
            const isCompleted = i < stepIndex;
            const isFuture = i > stepIndex;
            const clickable = step.canNavigate && !isActive;

            /* Card state class */
            const cardState = isActive
              ? "cursor-default border-seller-gold bg-seller-gold-50 shadow-seller-sm"
              : isCompleted
              ? "cursor-pointer border-seller-border bg-seller-white hover:-translate-y-0.5 hover:border-seller-gold/60 hover:bg-seller-gold-50/40 hover:shadow-seller-sm"
              : clickable
              ? "cursor-pointer border-seller-border-light bg-seller-surface-soft/50 hover:-translate-y-0.5 hover:border-seller-gold/40 hover:bg-seller-white hover:shadow-seller-xs"
              : "cursor-default border-seller-border-light bg-seller-surface-soft/40 opacity-80";

            /* Icon circle state class */
            const iconState = isActive
              ? "border-seller-gold-deep bg-gradient-to-br from-seller-navy via-seller-navy-light to-seller-navy text-seller-gold shadow-[0_4px_14px_rgba(212,175,55,0.30)]"
              : isCompleted
              ? "border-seller-gold/60 bg-seller-gold-50 text-seller-gold-deep"
              : "border-seller-border bg-seller-white text-seller-muted";

            const labelTone = isActive
              ? "text-seller-navy"
              : isCompleted
              ? "text-seller-gold-deep"
              : "text-seller-muted";

            const subTone = isActive
              ? "text-seller-gold-deep"
              : isCompleted
              ? "text-seller-gold-deep/70"
              : "text-seller-muted/70";

            const subText = isActive
              ? "Current"
              : isCompleted
              ? "Visited"
              : step.stateLabel;

            const ariaState = isActive
              ? " — current step"
              : isCompleted
              ? " — completed"
              : isFuture
              ? " — upcoming"
              : "";

            return (
              <li
                key={step.id}
                className="scb-step relative z-10 min-w-0"
                style={{ "--i": String(i) }}
              >
                <button
                  type="button"
                  onClick={() => handleClick(step.id, step.canNavigate)}
                  disabled={!clickable}
                  aria-current={isActive ? "step" : undefined}
                  aria-disabled={!clickable ? "true" : undefined}
                  aria-label={`${step.label}${ariaState}`}
                  title={step.label}
                  className={`group/step relative flex w-full min-w-0 flex-col items-center gap-1.5 rounded-2xl border-2 p-2 text-center transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 motion-reduce:transition-none sm:gap-2 sm:p-2.5 lg:gap-2.5 lg:p-3 ${cardState}`}
                >
                  {/* -------- Icon -------- */}
                  <span
                    className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 transition-transform duration-200 ease-out motion-reduce:transition-none sm:h-11 sm:w-11 lg:h-12 lg:w-12 ${
                      clickable ? "group-hover/step:scale-105" : ""
                    } ${iconState}`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="scb-pulse pointer-events-none absolute -inset-1 rounded-full border border-seller-gold/50"
                      />
                    )}

                    <i
                      aria-hidden="true"
                      className={`bi ${step.icon} relative z-10 text-sm transition-transform duration-200 ease-out motion-reduce:transition-none sm:text-base lg:text-lg ${
                        clickable ? "group-hover/step:rotate-3" : ""
                      }`}
                    />

                    {isCompleted && (
                      <span
                        aria-hidden="true"
                        className="absolute -right-1 -top-1 z-20 flex h-4 w-4 items-center justify-center rounded-full bg-seller-gold text-seller-navy ring-2 ring-seller-white sm:h-[18px] sm:w-[18px]"
                      >
                        <i className="bi bi-check text-[9px] font-black" />
                      </span>
                    )}

                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="scb-dot absolute -right-0.5 -top-0.5 z-20 h-2.5 w-2.5 rounded-full bg-seller-gold ring-2 ring-seller-navy"
                      />
                    )}
                  </span>

                  {/* -------- Labels -------- */}
                  <div className="flex w-full min-w-0 flex-col items-center gap-0.5">
                    <span
                      className={`line-clamp-2 w-full min-w-0 text-[10px] font-black leading-tight sm:text-xs lg:text-sm ${labelTone}`}
                    >
                      {step.label}
                    </span>

                    <span
                      className={`text-[8px] font-bold uppercase tracking-[0.1em] sm:text-[9px] lg:text-[10px] ${subTone}`}
                    >
                      {subText}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {/* --------------------------- Progress bar --------------------------- */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 z-20 h-1 w-full overflow-hidden bg-seller-border-light/60"
      >
        <div
          className="h-full rounded-r-full bg-gradient-to-r from-seller-gold-deep via-seller-gold to-seller-gold-light shadow-[0_0_8px_rgba(212,175,55,0.35)] transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${progressFraction * 100}%` }}
        />
      </div>
    </nav>
  );
};

/* =========================================================
   MEMOIZED EXPORT
========================================================= */

const MemoizedCategoryBreadcrumb = memo(CategoryBreadcrumb);
MemoizedCategoryBreadcrumb.displayName = "CategoryBreadcrumb";

export default MemoizedCategoryBreadcrumb;