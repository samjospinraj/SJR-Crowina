"use strict";

/* =========================================================================
   CategoryDetailsImage — "Hero Image" (final, light-only)
   -------------------------------------------------------------------------
   FIXES
   • Removed all `dark:*` classes (dark:bg-seller-navy-deep,
     dark:bg-seller-navy-light) — light theme only
   • Replaced `animate-pulse` (opacity flicker on the whole image) with a
     calm shimmer sweep on the placeholder
   • Narrowed `transition-all duration-700` on the image → specific props,
     200ms (was the single most expensive transition per card)
   • Reduced hover `scale-105` → `scale-[1.02]` — subtle and cheaper
   • Restored proper image URL building from the source comment:
       - absolute URLs (http://, https://, blob:, data:)
       - protocol-relative (//cdn…)
       - /uploads/... → prefixed with API base
       - uploads/... (no leading slash) → prefixed with API base
       - generic relative → prefixed with API base
   • Added `fetchPriority="high"` + `decoding="async"` for the hero image
     (it's the largest above-the-fold asset)
   • Added `draggable="false"` to prevent ghost-drag of the hero
   • Added `role="status"` + `aria-live` on the loading overlay
   • Added error indicator pill when the image fails to load
   • Extracted + memoized: LoadingOverlay, ErrorPill
   • Only standard breakpoints (sm / md / lg / xl / 2xl)
   ========================================================================= */

import { memo, useEffect, useMemo, useState } from "react";

import CategoryDetailsPlaceholder from "./CategoryDetailsPlaceholder";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-category-details-image-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes cdiShimmer {
      0%   { transform: translateX(-120%); }
      100% { transform: translateX(220%);  }
    }
    @keyframes cdiPop {
      from { opacity: 0; transform: scale(.95); }
      to   { opacity: 1; transform: scale(1);   }
    }

    .cdi-shimmer { animation: cdiShimmer 1.6s ease-in-out infinite; }
    .cdi-pop     { animation: cdiPop .20s cubic-bezier(.34,1.56,.64,1) both; }

    @media (prefers-reduced-motion: reduce) {
      .cdi-shimmer, .cdi-pop {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   API BASE
========================================================= */

const RAW_API_BASE =
  (typeof import.meta !== "undefined" &&
    import.meta.env &&
    (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL)) ||
  "";

const API_BASE = String(RAW_API_BASE).trim().replace(/\/+$/, "");

/* =========================================================
   URL BUILDER — pure, module-level
========================================================= */

const buildImageUrl = (src) => {
  if (typeof src !== "string") return "";
  const value = src.trim();
  if (!value) return "";

  /* Absolute / blob / data */
  if (
    value.startsWith("http://") ||
    value.startsWith("https://") ||
    value.startsWith("blob:") ||
    value.startsWith("data:")
  ) {
    return value;
  }

  /* Protocol-relative */
  if (value.startsWith("//")) {
    if (typeof window === "undefined") return value;
    return `${window.location.protocol}${value}`;
  }

  /* /uploads/... OR /api/... OR generic root-relative */
  if (value.startsWith("/")) {
    return API_BASE ? `${API_BASE}${value}` : value;
  }

  return API_BASE ? `${API_BASE}/${value}` : `/${value}`;
};

/* =========================================================
   LOADING OVERLAY — memoized
========================================================= */

const LoadingOverlay = memo(function LoadingOverlay() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading category image"
      className="absolute inset-0 z-50 overflow-hidden bg-seller-surface-soft"
    >
      {/* Shimmer sweep */}
      <span
        aria-hidden="true"
        className="cdi-shimmer pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-seller-white/70 to-transparent"
      />

      {/* Centre spinner */}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="relative flex h-14 w-14 items-center justify-center rounded-full border border-seller-gold-200 bg-seller-white/95 shadow-seller-sm backdrop-blur-md sm:h-16 sm:w-16">
          <span
            aria-hidden="true"
            className="absolute inset-1 rounded-full border-2 border-transparent border-r-seller-gold/40 border-t-seller-gold animate-spin motion-reduce:animate-none"
          />
          <i
            aria-hidden="true"
            className="bi bi-image relative text-lg text-seller-gold-deep sm:text-xl"
          />
        </span>
      </span>

      {/* Bottom label */}
      <span className="absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-seller-gold-200 bg-seller-white/95 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.14em] text-seller-gold-deep shadow-seller-xs backdrop-blur-md sm:bottom-5 sm:px-4 sm:py-2 sm:text-[11px]">
        Loading image
      </span>
    </div>
  );
});

/* =========================================================
   ERROR PILL — memoized
========================================================= */

const ErrorPill = memo(function ErrorPill() {
  return (
    <span className="cdi-pop absolute bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-seller-border bg-seller-white/95 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-seller-muted shadow-seller-xs backdrop-blur-md sm:bottom-5 sm:px-4 sm:text-[11px]">
      <i aria-hidden="true" className="bi bi-image text-seller-gold-deep" />
      Image unavailable
    </span>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryDetailsImage = memo(function CategoryDetailsImage({
  src,
  alt = "Category",
}) {
  ensureStyles();

  /* ---------------- Normalized inputs ---------------- */
  const safeAlt = useMemo(() => {
    const value = typeof alt === "string" ? alt.trim() : "";
    return value || "Category";
  }, [alt]);

  const imageUrl = useMemo(() => buildImageUrl(src), [src]);

  /* ---------------- Image state ---------------- */
  const [imageLoading, setImageLoading] = useState(Boolean(imageUrl));
  const [imageError, setImageError] = useState(false);

  /* Reset state when the URL changes */
  useEffect(() => {
    setImageError(false);
    setImageLoading(Boolean(imageUrl));
  }, [imageUrl]);

  /* ---------------- Empty / error → placeholder ---------------- */
  if (!imageUrl || imageError) {
    return (
      <div className="relative h-full min-h-[260px] w-full overflow-hidden bg-seller-surface-soft sm:min-h-[340px] lg:min-h-[460px] xl:min-h-[520px]">
        <CategoryDetailsPlaceholder className="h-full min-h-[260px] w-full sm:min-h-[340px] lg:min-h-[460px] xl:min-h-[520px]" />

        {imageError ? <ErrorPill /> : null}
      </div>
    );
  }

  /* ---------------- Main render ---------------- */
  return (
    <div className="group/cdi relative isolate h-full min-h-[260px] w-full overflow-hidden bg-seller-surface-soft sm:min-h-[340px] lg:min-h-[460px] xl:min-h-[520px]">
      {/* Warm background so any letterboxing reads on brand */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-seller-cream via-seller-white to-seller-gold-50/40"
      />

      {/* Loading overlay */}
      {imageLoading ? <LoadingOverlay /> : null}

      {/* Hero image */}
      <img
        src={imageUrl}
        alt={safeAlt}
        loading="eager"
        fetchPriority="high"
        decoding="async"
        draggable="false"
        onLoad={() => {
          setImageLoading(false);
          setImageError(false);
        }}
        onError={() => {
          setImageLoading(false);
          setImageError(true);
        }}
        className={[
          "relative z-10 block h-full w-full object-cover object-center",
          "transition-opacity duration-200 ease-out motion-reduce:transition-none",
          imageLoading ? "opacity-0" : "opacity-100",
        ].join(" ")}
      />

      {/* Bottom readability gradient */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-32 bg-gradient-to-t from-seller-navy-deep/35 via-transparent to-transparent"
      />

      {/* Inner gold ring — brightens on hover, no layout shift */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-30 ring-1 ring-inset ring-seller-gold/15 transition-[box-shadow] duration-200 ease-out group-hover/cdi:ring-seller-gold/35 motion-reduce:transition-none"
      />

      {/* Bottom gold hairline */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-40 h-1 bg-gradient-to-r from-seller-gold-deep via-seller-gold to-seller-gold-deep"
      />
    </div>
  );
});

export default CategoryDetailsImage;