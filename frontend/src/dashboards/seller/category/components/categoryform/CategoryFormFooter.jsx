"use strict";

/* =========================================================================
   CategoryFormFooter — "Command Bar" redesign
   -------------------------------------------------------------------------
   • Left:  status block (icon bubble + live dot + label + hint)
   • Right: Cancel / primary action
   • Full-stack on mobile, split layout on tablet+
   • Speed: zero JS timers. Shine + pulse are pure CSS with long durations.
   • New: "hint" line under the status label so users always know what to do
   • A11y: role="status" + aria-live + aria-busy on the submit button
   • Responsive: consistent tokens, no unsupported breakpoints
   ========================================================================= */

import React, { memo, useMemo } from "react";

/* =========================================================
   SHARED STYLE INJECTION (idempotent, one tag per page)
========================================================= */

const STYLE_ID = "seller-form-footer-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    /* Entrance */
    @keyframes sellerFmtEnter {
      from { opacity: 0; transform: translateY(8px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    /* Live dot pulse */
    @keyframes sellerFmtPulse {
      0%,100% { transform: scale(1);   opacity: .7; }
      50%     { transform: scale(1.6); opacity: 0;  }
    }
    /* Occasional shine sweep — 0% JS */
    @keyframes sellerFmtShine {
      0%, 92%  { transform: translateX(-160%) skewX(-12deg); opacity: 0; }
      94%      { opacity: .55; }
      99%      { transform: translateX(220%)  skewX(-12deg); opacity: 0; }
      100%     { transform: translateX(-160%) skewX(-12deg); opacity: 0; }
    }

    .seller-fmt-enter       { animation: sellerFmtEnter .32s cubic-bezier(.22,1,.36,1) both; }
    .seller-fmt-dot-live    { animation: sellerFmtPulse 2s ease-in-out infinite; }
    .seller-fmt-shine       { animation: sellerFmtShine 6.5s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .seller-fmt-enter,
      .seller-fmt-dot-live,
      .seller-fmt-shine { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   STATUS RESOLVER
========================================================= */

const resolveStatus = ({
  isEditMode,
  formLoading,
  categoryLocked,
  canEditCurrentCategory,
}) => {
  if (formLoading) {
    return {
      tone: "info",
      icon: "bi-arrow-repeat",
      spin: true,
      label: isEditMode ? "Updating category…" : "Creating category…",
      hint: "Please wait, this will only take a moment.",
    };
  }

  if (isEditMode && categoryLocked) {
    return {
      tone: "warning",
      icon: "bi-lock-fill",
      label: "Category is locked",
      hint: "Unlock it before making any changes.",
    };
  }

  if (isEditMode && !canEditCurrentCategory) {
    return {
      tone: "warning",
      icon: "bi-shield-lock-fill",
      label: "Read-only",
      hint: "You don't have permission to edit this category.",
    };
  }

  if (isEditMode) {
    return {
      tone: "success",
      icon: "bi-pencil-square",
      label: "Ready to update",
      hint: "Review your changes and save when ready.",
    };
  }

  return {
    tone: "gold",
    icon: "bi-stars",
    label: "Ready to create",
    hint: "Fill in the details, then create your category.",
  };
};

/* =========================================================
   TONE MAP — keeps classes within the seller theme only
========================================================= */

const TONES = {
  info: {
    wrap: "border-seller-navy/20 bg-seller-navy/[0.04] text-seller-navy",
    icon: "bg-seller-navy text-seller-gold-light",
    dot: "bg-seller-navy",
    hint: "text-seller-navy/70",
  },
  warning: {
    wrap: "border-seller-warning-200 bg-seller-warning-50 text-seller-warning-700",
    icon: "bg-seller-warning-500 text-white",
    dot: "bg-seller-warning-500",
    hint: "text-seller-warning-700/80",
  },
  success: {
    wrap: "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700",
    icon: "bg-seller-emerald-500 text-white",
    dot: "bg-seller-emerald-500",
    hint: "text-seller-emerald-700/80",
  },
  gold: {
    wrap: "border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep",
    icon: "bg-seller-gold text-seller-navy-deep",
    dot: "bg-seller-gold",
    hint: "text-seller-gold-deep/80",
  },
};

/* =========================================================
   COMPONENT
========================================================= */

const CategoryFormFooter = memo(function CategoryFormFooter({
  isEditMode = false,
  formLoading = false,
  categoryLocked = false,
  canEditCurrentCategory = true,
  onCancel,
}) {
  ensureStyles();

  /* ---------------- DERIVED ---------------- */
  const status = useMemo(
    () =>
      resolveStatus({
        isEditMode,
        formLoading,
        categoryLocked,
        canEditCurrentCategory,
      }),
    [isEditMode, formLoading, categoryLocked, canEditCurrentCategory]
  );

  const tone = TONES[status.tone] || TONES.gold;

  const submitDisabled =
    formLoading ||
    (isEditMode && (categoryLocked || !canEditCurrentCategory));

  const cancelDisabled = formLoading;

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <footer
      className="
        seller-fmt-enter sticky bottom-0 z-20 mt-3
        motion-reduce:animate-none
      "
    >
      <div
        className="
          relative overflow-hidden rounded-2xl border border-seller-border
          bg-seller-white/85 p-3 shadow-[0_-10px_30px_rgba(7,21,47,0.08)]
          backdrop-blur-xl backdrop-saturate-150
          transition-[border-color,box-shadow] duration-200 ease-out
          hover:border-seller-gold/40
          hover:shadow-[0_-12px_36px_rgba(7,21,47,0.12)]
          sm:rounded-3xl sm:p-4
        "
      >
        {/* Top accent */}
        <span
          aria-hidden="true"
          className="
            pointer-events-none absolute inset-x-0 top-0 h-[3px]
            bg-gradient-to-r from-transparent via-seller-gold to-transparent
            opacity-70
          "
        />

        {/* Ambient glow */}
        <span
          aria-hidden="true"
          className="
            pointer-events-none absolute -right-24 -top-24 h-56 w-56
            rounded-full bg-seller-gold/10 blur-3xl
          "
        />

        <div
          className="
            relative flex flex-col gap-3
            sm:flex-row sm:items-center sm:justify-between sm:gap-4
          "
        >
          {/* =========================================
              STATUS BLOCK
          ========================================= */}
          <div
            className={[
              "flex min-w-0 flex-1 items-center gap-3",
              "rounded-xl border px-3 py-2.5",
              "transition-colors duration-200",
              tone.wrap,
            ].join(" ")}
            role="status"
            aria-live="polite"
          >
            {/* Icon bubble with live pulse ring */}
            <span className="relative flex h-9 w-9 shrink-0 items-center justify-center">
              {!formLoading &&
                (status.tone === "gold" ||
                  status.tone === "success" ||
                  status.tone === "warning") && (
                  <span
                    aria-hidden="true"
                    className={[
                      "seller-fmt-dot-live absolute inset-0 rounded-xl opacity-40",
                      tone.dot,
                    ].join(" ")}
                  />
                )}

              <span
                className={[
                  "relative flex h-9 w-9 items-center justify-center rounded-xl shadow-sm",
                  tone.icon,
                ].join(" ")}
              >
                <i
                  className={[
                    "bi text-[15px]",
                    status.icon,
                    status.spin
                      ? "animate-spin motion-reduce:animate-none"
                      : "",
                  ].join(" ")}
                  aria-hidden="true"
                />
              </span>
            </span>

            {/* Copy */}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-bold leading-5 sm:text-sm">
                {status.label}
              </p>
              <p
                className={[
                  "mt-0.5 truncate text-[11px] leading-4",
                  tone.hint,
                ].join(" ")}
              >
                {status.hint}
              </p>
            </div>
          </div>

          {/* =========================================
              ACTIONS
          ========================================= */}
          <div
            className="
              flex flex-col-reverse gap-2
              sm:flex-row sm:items-center sm:gap-3
            "
          >
            {/* CANCEL */}
            <button
              type="button"
              onClick={onCancel}
              disabled={cancelDisabled}
              className="
                group inline-flex min-h-11 w-full items-center justify-center gap-2
                rounded-xl border border-seller-border bg-seller-cream px-5 py-2.5
                text-sm font-bold text-seller-text
                transition-all duration-200 ease-out
                hover:-translate-y-0.5 hover:border-seller-navy/20
                hover:bg-seller-surface hover:shadow-seller-sm
                focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold
                focus-visible:ring-offset-2
                active:translate-y-0
                disabled:cursor-not-allowed disabled:opacity-50
                disabled:hover:translate-y-0 disabled:hover:shadow-none
                sm:w-auto sm:min-w-28
                motion-reduce:transform-none
              "
            >
              <i
                className="
                  bi bi-x-lg text-[11px]
                  transition-transform duration-200
                  group-hover:rotate-90
                  motion-reduce:transform-none
                "
                aria-hidden="true"
              />
              <span>Cancel</span>
            </button>

            {/* SUBMIT */}
            <button
              type="submit"
              disabled={submitDisabled}
              aria-busy={formLoading}
              className="
                group relative inline-flex min-h-11 w-full items-center
                justify-center gap-2 overflow-hidden rounded-xl
                border border-seller-gold/40
                bg-gradient-to-br from-seller-navy to-seller-navy-light
                px-5 py-2.5 text-sm font-bold text-white
                shadow-seller-button
                transition-all duration-200 ease-out
                hover:-translate-y-0.5 hover:border-seller-gold/70
                hover:shadow-seller-button-hover
                focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold
                focus-visible:ring-offset-2
                active:translate-y-0
                disabled:cursor-not-allowed disabled:opacity-60
                disabled:hover:translate-y-0 disabled:hover:shadow-seller-button
                sm:w-auto sm:min-w-44
                motion-reduce:transform-none
              "
            >
              {/* Gold ring */}
              <span
                aria-hidden="true"
                className="
                  pointer-events-none absolute inset-0 rounded-xl
                  ring-1 ring-inset ring-seller-gold/25
                "
              />

              {/* Pure-CSS shine (no JS timers) */}
              {!submitDisabled && (
                <span
                  aria-hidden="true"
                  className="
                    seller-fmt-shine pointer-events-none absolute inset-y-0
                    left-0 w-1/3
                    bg-gradient-to-r from-transparent via-white/30 to-transparent
                    motion-reduce:animate-none
                  "
                />
              )}

              {formLoading ? (
                <>
                  <span
                    aria-hidden="true"
                    className="
                      h-4 w-4 animate-spin rounded-full
                      border-2 border-white/30 border-t-white
                      motion-reduce:animate-none
                    "
                  />
                  <span className="relative">
                    {isEditMode ? "Updating…" : "Creating…"}
                  </span>
                </>
              ) : (
                <>
                  <i
                    className={[
                      "relative text-base transition-transform duration-200",
                      "motion-reduce:transform-none",
                      isEditMode
                        ? "bi bi-check2-circle group-hover:scale-110"
                        : "bi bi-plus-circle-fill group-hover:rotate-90",
                    ].join(" ")}
                    aria-hidden="true"
                  />
                  <span className="relative">
                    {isEditMode ? "Update Category" : "Create Category"}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
});

export default CategoryFormFooter;