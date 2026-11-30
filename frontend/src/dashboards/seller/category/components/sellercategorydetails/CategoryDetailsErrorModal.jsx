"use strict";

/* =========================================================================
   CategoryDetailsErrorModal — "Signal Alert" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every hard-coded hex colour (#07152f, #e6e2d6, #8c6818,
     #d4af37, #e6c85c, #f8f6ef, #666666, #17233c, #34415a, #f5e8b3,
     #071d49, #0b2c68) with brand tokens (seller-*)
   • Removed non-standard breakpoint (min-[375px]:)
   • Fixed `group-hover:rotate-180` on the retry icon — no parent had the
     `group` class, so the rotate never fired. Added `group/retry` to the
     retry button.
   • Replaced `animate-seller-fade-in` / `animate-seller-modal-in` /
     `animate-seller-pulse-soft` (custom keyframes assumed in config) with
     self-contained `cdm*` animations injected once per page
   • Narrowed `transition-all duration-300` on buttons → specific props
   • Added proper focus trap (Tab / Shift+Tab cycle inside modal)
   • Focus now returns to the previously focused element on close
   • Backdrop split into its own element (cleaner than stopPropagation)
   • Extracted + memoized: HeaderBlock, ErrorBody, FooterActions
   • Only standard breakpoints (sm / md / lg)
   • All animations use transform + opacity → GPU composited
   ========================================================================= */

import { memo, useCallback, useEffect, useId, useRef, useState } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-category-error-modal-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes cdmFade {
      from { opacity: 0; }
      to   { opacity: 1; }
    }
    @keyframes cdmPop {
      from { opacity: 0; transform: scale(.96) translateY(-6px); }
      to   { opacity: 1; transform: scale(1)   translateY(0); }
    }
    @keyframes cdmPulse {
      0%,100% { opacity: .35; transform: scale(1);    }
      50%     { opacity: .65; transform: scale(1.08); }
    }
    @keyframes cdmSpin {
      to { transform: rotate(360deg); }
    }

    .cdm-fade  { animation: cdmFade .16s ease both; }
    .cdm-pop   { animation: cdmPop .22s cubic-bezier(.22,1,.36,1) both; }
    .cdm-pulse { animation: cdmPulse 2.4s ease-in-out infinite; }
    .cdm-spin  { animation: cdmSpin .7s linear infinite; }

    @media (prefers-reduced-motion: reduce) {
      .cdm-fade, .cdm-pop, .cdm-pulse, .cdm-spin {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   FOCUS TRAP — pure, no dependencies
========================================================= */

const FOCUSABLE_SELECTOR =
  'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

/* =========================================================
   HEADER BLOCK — memoized
========================================================= */

const HeaderBlock = memo(function HeaderBlock({ titleId, onClose, closeButtonRef }) {
  return (
    <header className="relative z-10 flex min-w-0 items-center justify-between gap-3 border-b border-seller-border px-4 py-4 sm:px-5 sm:py-5">
      {/* Title group */}
      <div className="flex min-w-0 items-center gap-3">
        {/* Error icon */}
        <span
          aria-hidden="true"
          className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-seller-danger-200 bg-seller-danger-50 text-seller-danger-600 shadow-seller-xs transition-transform duration-200 ease-out hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none sm:h-12 sm:w-12"
        >
          <span className="cdm-pulse pointer-events-none absolute inset-0 rounded-2xl bg-seller-danger-500/[0.06]" />
          <i className="bi bi-exclamation-triangle-fill relative z-10 text-base sm:text-lg" />
        </span>

        {/* Copy */}
        <div className="min-w-0 flex-1">
          <p className="mb-0.5 text-[9px] font-bold uppercase tracking-[0.15em] text-seller-danger-600 sm:text-[10px]">
            Category Details
          </p>
          <h3
            id={titleId}
            className="truncate text-sm font-black tracking-[-0.01em] text-seller-navy sm:text-base lg:text-lg"
          >
            Something went wrong
          </h3>
        </div>
      </div>

      {/* Close button */}
      <button
        ref={closeButtonRef}
        type="button"
        onClick={onClose}
        aria-label="Close error dialog"
        title="Close"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-seller-border bg-seller-surface-soft text-seller-muted transition-[border-color,background-color,color] duration-150 ease-out hover:border-seller-gold/50 hover:bg-seller-gold-50 hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:scale-95 motion-reduce:transform-none motion-reduce:transition-none sm:h-10 sm:w-10"
      >
        <i aria-hidden="true" className="bi bi-x-lg text-xs sm:text-sm" />
      </button>
    </header>
  );
});

/* =========================================================
   ERROR BODY — memoized
========================================================= */

const ErrorBody = memo(function ErrorBody({ descriptionId, message }) {
  return (
    <div className="relative z-10 p-4 sm:p-5 lg:p-6">
      {/* Error message panel */}
      <div className="relative overflow-hidden rounded-2xl border border-seller-danger-100 bg-seller-danger-50/70 px-4 py-4 sm:px-5 sm:py-5">
        {/* Left accent bar */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 top-0 w-0.5 bg-gradient-to-b from-seller-danger-500 via-seller-danger-400 to-transparent"
        />

        <p
          id={descriptionId}
          className="min-w-0 break-words text-xs leading-6 text-seller-navy-light sm:text-sm sm:leading-7"
        >
          {message}
        </p>
      </div>

      {/* Helper note */}
      <div className="mt-4 flex min-w-0 items-start gap-2 text-[10px] leading-5 text-seller-muted sm:text-xs">
        <span
          aria-hidden="true"
          className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-seller-gold-50 text-seller-gold-deep"
        >
          <i className="bi bi-info text-[9px]" />
        </span>
        <span>
          You can close this message or try loading the category details
          again.
        </span>
      </div>
    </div>
  );
});

/* =========================================================
   FOOTER ACTIONS — memoized
========================================================= */

const FooterActions = memo(function FooterActions({
  isRetrying,
  onClose,
  onRetry,
}) {
  const retryDisabled = isRetrying || typeof onRetry !== "function";

  return (
    <footer className="relative z-10 flex flex-col-reverse gap-2.5 border-t border-seller-border p-4 sm:flex-row sm:justify-end sm:gap-3 sm:px-6 sm:py-5">
      {/* Close */}
      <button
        type="button"
        onClick={onClose}
        disabled={isRetrying}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-seller-border bg-seller-white px-5 py-2.5 text-sm font-bold text-seller-navy transition-[border-color,background-color,color,transform] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold/50 hover:bg-seller-gold-50 hover:text-seller-gold-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50 sm:w-auto"
      >
        <i aria-hidden="true" className="bi bi-x-circle text-base" />
        <span>Close</span>
      </button>

      {/* Retry */}
      <button
        type="button"
        onClick={onRetry}
        disabled={retryDisabled}
        aria-busy={isRetrying || undefined}
        className="group/retry inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-seller-gold/40 bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light px-5 py-2.5 text-sm font-extrabold text-white shadow-seller-button transition-[transform,box-shadow,border-color,color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold/70 hover:shadow-seller-button-hover hover:text-seller-gold-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-60 sm:w-auto sm:min-w-[160px]"
      >
        {isRetrying ? (
          <>
            <span
              aria-hidden="true"
              className="cdm-spin h-4 w-4 rounded-full border-2 border-white/30 border-t-seller-gold-light"
            />
            <span>Trying again…</span>
          </>
        ) : (
          <>
            <i
              aria-hidden="true"
              className="bi bi-arrow-clockwise text-base transition-transform duration-200 group-hover/retry:rotate-180 motion-reduce:transform-none motion-reduce:transition-none"
            />
            <span>Try Again</span>
          </>
        )}
      </button>
    </footer>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryDetailsErrorModal = memo(function CategoryDetailsErrorModal({
  open,
  message,
  onClose,
  onRetry,
}) {
  ensureStyles();

  const titleId = useId();
  const descriptionId = useId();

  const modalRef = useRef(null);
  const closeButtonRef = useRef(null);
  const previouslyFocusedRef = useRef(null);

  const [isRetrying, setIsRetrying] = useState(false);

  /* ---------------- Normalized message ---------------- */
  const safeMessage =
    typeof message === "string" && message.trim()
      ? message.trim()
      : "Unable to load category details.";

  /* ---------------- Close handler (memoized) ---------------- */
  const handleClose = useCallback(() => {
    if (typeof onClose === "function") onClose();
  }, [onClose]);

  /* ---------------- Open / close side effects ---------------- */
  useEffect(() => {
    if (!open) {
      setIsRetrying(false);
      return undefined;
    }

    /* Remember what was focused before opening */
    previouslyFocusedRef.current =
      typeof document !== "undefined" ? document.activeElement : null;

    /* Lock body scroll */
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    /* Focus the close button after paint */
    const timer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 50);

    /* Escape + focus trap */
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleClose();
        return;
      }

      if (event.key !== "Tab") return;

      const modal = modalRef.current;
      if (!modal) return;

      const focusable = Array.from(
        modal.querySelectorAll(FOCUSABLE_SELECTOR)
      ).filter((el) => !el.hasAttribute("disabled"));

      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || !modal.contains(active))) {
        event.preventDefault();
        last.focus();
        return;
      }

      if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;

      /* Restore focus to the element that opened the modal */
      const previous = previouslyFocusedRef.current;
      if (previous && typeof previous.focus === "function") {
        try {
          previous.focus();
        } catch {
          /* Element may have been removed */
        }
      }
    };
  }, [open, handleClose]);

  /* ---------------- Retry ---------------- */
  const handleRetry = useCallback(async () => {
    if (isRetrying || typeof onRetry !== "function") return;
    try {
      setIsRetrying(true);
      await onRetry();
    } catch {
      /* Parent owns error handling */
    } finally {
      setIsRetrying(false);
    }
  }, [isRetrying, onRetry]);

  /* ---------------- Render guard ---------------- */
  if (!open) return null;

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className="fixed inset-0 z-[9999] flex min-h-[100dvh] items-center justify-center overflow-y-auto p-3 sm:p-6 lg:p-8"
    >
      {/* Backdrop — separate element, cleaner than stopPropagation */}
      <button
        type="button"
        aria-label="Close error dialog"
        onClick={handleClose}
        className="cdm-fade absolute inset-0 cursor-default bg-seller-navy-deep/75 backdrop-blur-md"
      />

      {/* Card */}
      <div
        ref={modalRef}
        className="cdm-pop relative w-full max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-seller-border bg-seller-white shadow-seller-xl sm:max-w-md sm:rounded-3xl lg:max-w-lg"
      >
        {/* Top gold accent */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-1 bg-gradient-to-r from-seller-gold-deep via-seller-gold to-seller-gold-light"
        />

        {/* Corner glow */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-32 w-32 rounded-full bg-seller-danger-500/[0.05] blur-3xl"
        />

        <HeaderBlock
          titleId={titleId}
          onClose={handleClose}
          closeButtonRef={closeButtonRef}
        />

        <ErrorBody descriptionId={descriptionId} message={safeMessage} />

        <FooterActions
          isRetrying={isRetrying}
          onClose={handleClose}
          onRetry={handleRetry}
        />

        {/* Bottom gold accent */}
        <span
          aria-hidden="true"
          className="block h-0.5 w-full bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-70"
        />
      </div>
    </div>
  );
});

export default CategoryDetailsErrorModal;