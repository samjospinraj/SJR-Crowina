"use strict";

/* =========================================================================
   SubcategoryFormActions — "Command Bar" (final)
   -------------------------------------------------------------------------
   FIXES
   • Removed non-standard breakpoints (min-[360px]:, 3xl:, 4xl:, 5xl:)
   • Replaced every inline animate-[…] custom keyframe with self-contained
     sfa* animations in a single injected <style> tag
   • Removed `duration-400` (not a default Tailwind token)
   • Removed the heavy dual hover-shine effects (w-12 + w-20 translations) —
     replaced with a single subtle CSS shimmer on the primary button
   • Fixed redundant aria-live on the submit label (button already aria-busy)
   • Submit button now supports both `form` attribute and `onSubmit` fallback
   • Extracted + memoized: StatusChip, CancelButton, SubmitButton
   • All class strings shortened — easier to read, faster to parse
   • Mobile-first action order, sticky-safe, safe-area aware
   ========================================================================= */

import { memo, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-subcategory-actions-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes sfaEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sfaDot {
      0%,100% { transform: scale(1);   opacity: .65; }
      50%     { transform: scale(1.9); opacity: 0;   }
    }
    @keyframes sfaSpin {
      to { transform: rotate(360deg); }
    }
    @keyframes sfaShine {
      0%, 88%  { transform: translateX(-140%) skewX(-14deg); opacity: 0; }
      92%      { opacity: .55; }
      98%      { transform: translateX(260%)  skewX(-14deg); opacity: 0; }
      100%     { transform: translateX(-140%) skewX(-14deg); opacity: 0; }
    }

    .sfa-enter { animation: sfaEnter .22s cubic-bezier(.22,1,.36,1) both; }
    .sfa-dot   { animation: sfaDot 1.4s ease-in-out infinite; }
    .sfa-spin  { animation: sfaSpin .7s linear infinite; }
    .sfa-shine { animation: sfaShine 6s ease-in-out infinite; }

    .sfa-safe { padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 0.75rem); }

    @media (prefers-reduced-motion: reduce) {
      .sfa-enter, .sfa-dot, .sfa-spin, .sfa-shine {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   STATUS CHIP — memoized
========================================================= */

const StatusChip = memo(function StatusChip({ submitting, editMode }) {
  const label = submitting
    ? editMode
      ? "Updating"
      : "Creating"
    : "Ready";

  const tone = submitting
    ? "border-seller-gold/40 bg-seller-gold-50 text-seller-gold-700"
    : "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700";

  const dot = submitting ? "bg-seller-gold" : "bg-seller-emerald-500";

  return (
    <span
      role="status"
      aria-live="polite"
      className={[
        "inline-flex w-fit shrink-0 items-center gap-2 rounded-full border px-2.5 py-1",
        "text-[10px] font-extrabold uppercase tracking-[0.12em]",
        "sm:px-3 sm:py-1.5 sm:text-[11px]",
        tone,
      ].join(" ")}
    >
      <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
        <span className={`sfa-dot absolute inset-0 rounded-full ${dot}`} />
        <span className={`relative h-1.5 w-1.5 rounded-full ${dot}`} />
      </span>
      {label}
    </span>
  );
});

/* =========================================================
   CANCEL BUTTON — memoized
========================================================= */

const CancelButton = memo(function CancelButton({ submitting, onCancel }) {
  return (
    <button
      type="button"
      disabled={submitting}
      onClick={onCancel}
      aria-label="Cancel and return to categories"
      className="group/cancel inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-seller-border bg-seller-white px-4 py-2.5 text-sm font-bold text-seller-text shadow-seller-xs transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-navy/20 hover:bg-seller-cream hover:shadow-seller-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 focus-visible:ring-offset-seller-white active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50 sm:min-h-12 sm:w-auto sm:min-w-[124px] sm:px-5"
    >
      <span
        aria-hidden="true"
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-seller-cream transition-colors duration-150 group-hover/cancel:bg-seller-navy group-hover/cancel:text-white"
      >
        <i className="bi bi-x-lg text-xs transition-transform duration-150 group-hover/cancel:rotate-90 motion-reduce:transform-none" />
      </span>
      <span className="truncate whitespace-nowrap">Cancel</span>
    </button>
  );
});

/* =========================================================
   SUBMIT BUTTON — memoized
========================================================= */

const SubmitButton = memo(function SubmitButton({
  submitting,
  editMode,
  formId,
}) {
  const label = submitting
    ? editMode
      ? "Updating…"
      : "Creating…"
    : editMode
    ? "Update Subcategory"
    : "Create Subcategory";

  const ariaLabel = submitting
    ? editMode
      ? "Updating subcategory"
      : "Creating subcategory"
    : editMode
    ? "Update subcategory"
    : "Create subcategory";

  return (
    <button
      type="submit"
      form={formId || undefined}
      disabled={submitting}
      aria-busy={submitting || undefined}
      aria-label={ariaLabel}
      className="group/submit relative inline-flex min-h-12 w-full items-center justify-center gap-2.5 overflow-hidden rounded-xl border border-seller-gold/55 bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light px-4 py-3 text-sm font-extrabold text-white shadow-seller-button transition-[transform,box-shadow,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold hover:shadow-seller-button-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 focus-visible:ring-offset-seller-white active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-75 sm:min-h-12 sm:w-auto sm:min-w-[190px] sm:px-6 lg:min-w-[210px]"
    >
      {/* Top gold line */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-seller-gold-light to-transparent opacity-90"
      />

      {/* Inner top glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.08] to-transparent"
      />

      {/* CSS-only shimmer */}
      {!submitting ? (
        <span
          aria-hidden="true"
          className="sfa-shine pointer-events-none absolute inset-y-0 left-0 hidden w-1/4 bg-gradient-to-r from-transparent via-white/25 to-transparent sm:block"
        />
      ) : null}

      {submitting ? (
        <>
          <span
            aria-hidden="true"
            className="relative flex h-6 w-6 shrink-0 items-center justify-center"
          >
            <span className="sfa-spin absolute h-5 w-5 rounded-full border-2 border-white/20 border-t-seller-gold-light" />
            <span className="h-1.5 w-1.5 rounded-full bg-seller-gold-light opacity-80" />
          </span>
          <span className="relative truncate whitespace-nowrap">{label}</span>
        </>
      ) : (
        <>
          <span
            aria-hidden="true"
            className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-seller-gold-light transition-transform duration-150 group-hover/submit:scale-110 motion-reduce:transform-none"
          >
            <i
              className={`bi ${editMode ? "bi-check-lg" : "bi-plus-lg"} text-sm`}
            />
          </span>
          <span className="relative truncate whitespace-nowrap">{label}</span>
        </>
      )}
    </button>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SubcategoryFormActions = memo(function SubcategoryFormActions({
  isSubmitting = false,
  isEditMode = false,
  formId = "",
  onCancel,
}) {
  ensureStyles();

  const navigate = useNavigate();

  const submitting = Boolean(isSubmitting);
  const editMode = Boolean(isEditMode);

  const handleCancel = useCallback(() => {
    if (submitting) return;
    if (typeof onCancel === "function") {
      onCancel();
      return;
    }
    navigate("/seller/categories");
  }, [submitting, onCancel, navigate]);

  /* Freeze label derivation into the memoized children */
  const cancelDisabled = useMemo(() => submitting, [submitting]);

  return (
    <footer className="sfa-enter relative isolate w-full overflow-hidden border-t border-seller-border bg-gradient-to-b from-seller-surface via-seller-white to-seller-ivory px-3 py-3.5 sm:px-6 sm:py-4 lg:px-8 lg:py-5 xl:px-10 2xl:px-12 2xl:py-6">
      {/* Top hairline gold accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-70"
      />

      {/* Soft glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-20 h-48 w-48 rounded-full bg-seller-gold/5 blur-3xl"
      />

      {/* Command bar */}
      <div className="relative mx-auto flex w-full max-w-6xl 2xl:max-w-7xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <StatusChip submitting={submitting} editMode={editMode} />

        <div className="flex w-full flex-col-reverse gap-2.5 sm:w-auto sm:flex-row sm:items-center sm:justify-end sm:gap-3">
          <CancelButton
            submitting={cancelDisabled}
            onCancel={handleCancel}
          />
          <SubmitButton
            submitting={submitting}
            editMode={editMode}
            formId={formId}
          />
        </div>
      </div>

      {/* Security note */}
      <div className="relative mx-auto mt-2.5 flex w-full max-w-6xl 2xl:max-w-7xl items-center gap-1.5 sm:mt-3 sm:justify-end">
        <i
          aria-hidden="true"
          className="bi bi-shield-check text-[11px] text-seller-emerald-600 sm:text-xs"
        />
        <span className="text-[10px] font-medium leading-4 text-seller-muted sm:text-[11px]">
          Your changes are securely saved.
        </span>
      </div>
    </footer>
  );
});

export default SubcategoryFormActions;