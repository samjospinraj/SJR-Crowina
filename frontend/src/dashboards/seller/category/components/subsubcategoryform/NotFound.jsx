"use strict";

/* =========================================================================
   NotFound — "Signal Lost" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every inline `animate-seller-*` custom keyframe with a single
     self-contained `nf*` animation set injected once per page
   • Removed Tailwind `animate-ping` on the ring (scale bounce that pulls
     attention too strongly) → replaced with `nfRing` opacity + scale pulse
   • Narrowed `transition-all` on the button → transform, background, shadow
   • Image: `aria-hidden` on decorative icon already present — kept
   • Extracted + memoized: AmbientBackground, NotFoundCard, BackButton
   • Only standard breakpoints (sm / md / lg)
   • prefers-reduced-motion disables every animation
   ========================================================================= */

import { memo, useCallback } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-not-found-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes nfEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes nfPop {
      from { opacity: 0; transform: scale(.9); }
      to   { opacity: 1; transform: scale(1); }
    }
    @keyframes nfFloat {
      0%,100% { transform: translateY(0); }
      50%     { transform: translateY(-4px); }
    }
    @keyframes nfRing {
      0%,100% { opacity: .35; transform: scale(1);    }
      50%     { opacity: .7;  transform: scale(1.08); }
    }
    @keyframes nfOrbA {
      0%,100% { transform: translate3d(0, 0, 0) scale(1); }
      50%     { transform: translate3d(-10px, 14px, 0) scale(1.06); }
    }
    @keyframes nfOrbB {
      0%,100% { transform: translate3d(0, 0, 0) scale(1); }
      50%     { transform: translate3d(14px, -10px, 0) scale(1.05); }
    }

    .nf-enter { animation: nfEnter .24s cubic-bezier(.22,1,.36,1) both; }
    .nf-pop   { animation: nfPop .30s cubic-bezier(.34,1.56,.64,1) both; }
    .nf-float { animation: nfFloat 3s ease-in-out infinite; }
    .nf-ring  { animation: nfRing 2s ease-in-out infinite; }
    .nf-orb-a { animation: nfOrbA 14s ease-in-out infinite; }
    .nf-orb-b { animation: nfOrbB 16s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .nf-enter, .nf-pop, .nf-float, .nf-ring,
      .nf-orb-a, .nf-orb-b {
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
      <div className="nf-orb-a absolute -left-24 top-1/4 h-64 w-64 rounded-full bg-seller-gold-200/25 blur-3xl sm:h-80 sm:w-80 lg:h-96 lg:w-96" />
      <div className="nf-orb-b absolute -right-24 bottom-1/4 h-64 w-64 rounded-full bg-seller-navy-soft/40 blur-3xl sm:h-80 sm:w-80 lg:h-96 lg:w-96" />

      {/* Very subtle grid */}
      <div className="absolute inset-0 opacity-[0.02] [background-image:linear-gradient(to_right,#071d49_1px,transparent_1px),linear-gradient(to_bottom,#071d49_1px,transparent_1px)] [background-size:44px_44px] sm:[background-size:56px_56px]" />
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

const NotFound = memo(function NotFound({ onBack }) {
  ensureStyles();

  const handleBack = useCallback(() => {
    if (typeof onBack === "function") onBack();
  }, [onBack]);

  return (
    <section className="relative flex min-h-screen min-h-dvh w-full items-center justify-center overflow-hidden bg-gradient-to-br from-seller-cream via-seller-surface-soft to-seller-ivory px-3 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-16">
      <AmbientBackground />

      {/* Card */}
      <div className="nf-enter relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-seller-border bg-seller-white p-6 text-center shadow-seller-xl sm:max-w-lg sm:rounded-3xl sm:p-9 lg:p-10">
        {/* Top danger accent */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-transparent via-seller-danger-400 to-transparent"
        />

        {/* Corner glow */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-40 w-40 rounded-full bg-seller-danger-100/50 blur-3xl"
        />

        <div className="relative">
          {/* Icon */}
          <div className="nf-pop mx-auto flex h-20 w-20 items-center justify-center rounded-2xl border border-seller-danger-200 bg-gradient-to-br from-seller-danger-50 to-seller-danger-100 text-seller-danger-700 shadow-seller-xs sm:h-24 sm:w-24 sm:rounded-3xl">
            <span
              aria-hidden="true"
              className="nf-ring pointer-events-none absolute inset-0 rounded-2xl border-2 border-seller-danger-200 sm:rounded-3xl"
            />
            <i
              aria-hidden="true"
              className="bi bi-folder-x relative text-3xl sm:text-4xl"
            />
          </div>

          {/* Title */}
          <h2 className="mt-5 text-lg font-extrabold tracking-[-0.01em] text-seller-navy sm:text-xl lg:text-2xl">
            Sub-Subcategory Not Found
          </h2>

          {/* Description */}
          <p className="mx-auto mt-2.5 max-w-md text-sm leading-6 text-seller-muted sm:text-base sm:leading-7">
            The requested sub-subcategory does not exist in the current
            hierarchy. It may have been moved, deleted, or you might not have
            permission to view it.
          </p>

          {/* Action */}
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

export default NotFound;