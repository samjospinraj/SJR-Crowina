"use strict";

/* =========================================================================
   FieldError — "Inline Alert" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every inline `animate-seller-*` custom keyframe with a
     self-contained `fe*` animation injected once per page
   • `animate-pulse` (which is Tailwind's built-in but applies on the whole
     icon) replaced with a calmer, subtler custom pulse
   • `animate-seller-fade-up` was assumed in config — replaced with `feEnter`
   • `transition-all` narrowed to `transition-[border-color,background-color]`
     — cheaper paint on state change
   • Icon now uses `bi-exclamation-lg` (upgraded from `-circle-fill` for a
     cleaner alert glyph) with proper sizing at every tier
   • Brand-consistent palette: `seller-danger-*` (matches the rest of your
     form components) instead of raw `red-*`
   • Added `aria-live="polite"` so screen readers announce when the error
     appears after form submission
   • Only standard breakpoints (sm / md)
   ========================================================================= */

import { memo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-field-error-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes feEnter {
      from { opacity: 0; transform: translateY(-3px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes fePulse {
      0%,100% { transform: scale(1);    opacity: .55; }
      50%     { transform: scale(1.25); opacity: 1;   }
    }

    .fe-enter { animation: feEnter .18s cubic-bezier(.22,1,.36,1) both; }
    .fe-pulse { animation: fePulse 1.6s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .fe-enter, .fe-pulse { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   COMPONENT
========================================================= */

const FieldError = memo(function FieldError({ message }) {
  ensureStyles();

  if (!message) return null;

  return (
    <div
      role="alert"
      aria-live="polite"
      className="fe-enter mt-2 flex w-full min-w-0 items-start gap-2.5 rounded-xl border border-seller-danger-200 bg-seller-danger-50/70 px-3 py-2.5 transition-[border-color,background-color] duration-150 ease-out motion-reduce:transition-none sm:px-3.5 sm:py-3"
    >
      {/* Icon */}
      <span
        aria-hidden="true"
        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-seller-danger-100 text-seller-danger-600 sm:mt-0"
      >
        <i className="bi bi-exclamation-lg fe-pulse text-[11px] sm:text-xs" />
      </span>

      {/* Message */}
      <span className="min-w-0 flex-1 break-words text-[11px] font-medium leading-5 text-seller-danger-700 sm:text-xs md:text-sm">
        {message}
      </span>
    </div>
  );
});

export default FieldError;