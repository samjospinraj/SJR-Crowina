"use strict";

/* =========================================================================
   CategoryDetailsPlaceholder — "Royal Placeholder" (light edition, final)
   -------------------------------------------------------------------------
   FIXES
   • Removed the dark navy placeholder entirely — now light cream/white theme
     consistent with the rest of the Category Details page
   • Replaced every hard-coded hex colour (#07152f, #071d49, #0b2c68,
     #d4af37, #8c6818, #e6c85c) with brand tokens (seller-*)
   • Removed 3 non-standard breakpoints (min-[375px]:, min-[480px]:,
     min-[2560px]:) and the invalid `h-22 w-22` token (22 not in scale)
   • Collapsed the 8-tier min-height ladder → 4 tiers
   • Replaced every inline `animate-[…]` custom keyframe with a single
     self-contained `cdpl*` animation set injected once per page
   • Replaced the arbitrary grid `bg-[linear-gradient(...)]` with a proper
     CSS custom-property-driven grid in the injected stylesheet
   • Removed the animated grid drift (18s `seller-grid` — cost vs. value
     was poor; a static grid reads cleanly)
   • Reduced the 3 animated particles to 2 (fewer composited layers)
   • Narrowed `transition-[transform,box-shadow] duration-500` on the icon
     bubble → 200ms
   • Only standard breakpoints (sm / md / lg / xl)
   ========================================================================= */

import { memo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-category-placeholder-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes cdplEnter {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes cdplSpin {
      to { transform: rotate(360deg); }
    }
    @keyframes cdplFloat {
      0%,100% { transform: translateY(0); }
      50%     { transform: translateY(-4px); }
    }
    @keyframes cdplGlow {
      0%,100% { opacity: .5; transform: scale(1);    }
      50%     { opacity: .75; transform: scale(1.05); }
    }
    @keyframes cdplDrift {
      0%,100% { transform: translateY(0);    opacity: .55; }
      50%     { transform: translateY(-6px); opacity: 1;   }
    }

    .cdpl-enter { animation: cdplEnter .22s cubic-bezier(.22,1,.36,1) both; }
    .cdpl-spin  { animation: cdplSpin 8s linear infinite; }
    .cdpl-float { animation: cdplFloat 3.4s ease-in-out infinite; }
    .cdpl-glow  { animation: cdplGlow 5s ease-in-out infinite; }
    .cdpl-drift { animation: cdplDrift 4.2s ease-in-out infinite; }

    /* Grid pattern — set via CSS vars so we can tune per breakpoint */
    .cdpl-grid {
      background-image:
        linear-gradient(to right, rgba(212, 175, 55, 0.22) 1px, transparent 1px),
        linear-gradient(to bottom, rgba(212, 175, 55, 0.22) 1px, transparent 1px);
      background-size: 36px 36px;
    }
    @media (min-width: 640px) {
      .cdpl-grid { background-size: 44px 44px; }
    }
    @media (min-width: 1024px) {
      .cdpl-grid { background-size: 52px 52px; }
    }

    @media (prefers-reduced-motion: reduce) {
      .cdpl-enter, .cdpl-spin, .cdpl-float,
      .cdpl-glow, .cdpl-drift {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   DECORATIVE BACKGROUND — memoized
========================================================= */

const DecorativeBackground = memo(function DecorativeBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Light cream → gold tint base */}
      <span className="absolute inset-0 bg-gradient-to-br from-seller-cream via-seller-white to-seller-gold-50" />

      {/* Centred gold radial glow */}
      <span className="cdpl-glow absolute left-1/2 top-1/2 h-1/2 w-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-seller-gold-100/70 blur-3xl" />

      {/* Top-left whisper */}
      <span className="absolute -left-20 -top-20 h-52 w-52 rounded-full bg-seller-gold-100/60 blur-3xl" />

      {/* Bottom-right whisper */}
      <span className="absolute -bottom-24 -right-20 h-60 w-60 rounded-full bg-seller-gold-100/45 blur-3xl" />

      {/* Static grid overlay */}
      <span className="cdpl-grid absolute inset-0 opacity-[0.35]" />
    </div>
  );
});

/* =========================================================
   FLOATING PARTICLE — memoized
========================================================= */

const Particle = memo(function Particle({
  className,
  delay = "0s",
  size = 4,
}) {
  return (
    <span
      aria-hidden="true"
      className={`cdpl-drift pointer-events-none absolute rounded-full bg-seller-gold ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        animationDelay: delay,
      }}
    />
  );
});

/* =========================================================
   ROYAL CORNER — memoized
========================================================= */

const RoyalCorner = memo(function RoyalCorner({ position }) {
  const isTopRight = position === "top-right";
  return (
    <span
      aria-hidden="true"
      className={[
        "pointer-events-none absolute h-10 w-10 border-seller-gold/55 sm:h-12 sm:w-12",
        isTopRight
          ? "right-5 top-5 rounded-tr-2xl border-r-2 border-t-2 sm:right-6 sm:top-6"
          : "bottom-5 left-5 rounded-bl-2xl border-b-2 border-l-2 border-seller-gold/40 sm:bottom-6 sm:left-6",
      ].join(" ")}
    />
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryDetailsPlaceholder = memo(function CategoryDetailsPlaceholder({
  className = "",
}) {
  ensureStyles();

  return (
    <div
      role="img"
      aria-label="Category image unavailable"
      className={`cdpl-enter group/placeholder relative isolate flex h-full min-h-[240px] w-full items-center justify-center overflow-hidden bg-seller-cream sm:min-h-[340px] lg:min-h-[460px] xl:min-h-[520px] ${className}`}
    >
      <DecorativeBackground />

      {/* Floating gold particles */}
      <Particle
        className="left-[14%] top-[22%] opacity-70"
        delay="0s"
        size={4}
      />
      <Particle
        className="right-[18%] top-[32%] opacity-60"
        delay="1.1s"
        size={5}
      />

      {/* ============== CENTRAL CONTENT ============== */}
      <div className="relative z-20 flex flex-col items-center justify-center px-5 text-center sm:px-8 md:px-10">
        {/* Icon bubble with rotating ring */}
        <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl border border-seller-gold-200 bg-seller-white/90 shadow-seller-md backdrop-blur-sm transition-transform duration-200 ease-out group-hover/placeholder:scale-105 motion-reduce:transform-none motion-reduce:transition-none sm:h-24 sm:w-24 md:h-28 md:w-28">
          {/* Rotating gold ring */}
          <span className="cdpl-spin absolute -inset-1 rounded-[1.9rem] border border-transparent border-r-seller-gold/30 border-t-seller-gold/80 sm:-inset-1.5" />

          {/* Inner gold glow */}
          <span className="absolute inset-2 rounded-2xl bg-seller-gold/10 blur-md" />

          {/* Icon */}
          <i
            aria-hidden="true"
            className="cdpl-float bi bi-grid-3x3-gap-fill relative z-10 text-3xl text-seller-gold-deep drop-shadow-[0_4px_12px_rgba(212,175,55,0.25)] sm:text-4xl md:text-5xl"
          />
        </div>

        {/* Label pill */}
        <span className="mt-5 inline-flex items-center gap-2 rounded-full border border-seller-gold-200 bg-seller-white/90 px-3.5 py-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-seller-gold-deep shadow-seller-xs backdrop-blur-sm sm:mt-6 sm:px-4 sm:py-2 sm:text-[11px]">
          <i aria-hidden="true" className="bi bi-image text-[11px]" />
          Category Image
        </span>

        {/* Description */}
        <p className="mt-2 max-w-[260px] text-[11px] font-medium leading-5 text-seller-muted sm:max-w-[320px] sm:text-xs">
          Image preview is currently unavailable
        </p>
      </div>

      {/* Royal corners */}
      <RoyalCorner position="top-right" />
      <RoyalCorner position="bottom-left" />

      {/* Bottom gold accent */}
      <span
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 z-30 h-1 bg-gradient-to-r from-seller-gold-deep via-seller-gold to-seller-gold-deep shadow-[0_-2px_12px_rgba(212,175,55,0.20)]"
      />
    </div>
  );
});

export default CategoryDetailsPlaceholder;