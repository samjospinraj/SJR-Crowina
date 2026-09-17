"use strict";

import React, { memo } from "react";

/* =========================================================
   SJR CROWNIA — LOCK BADGE
   ---------------------------------------------------------
   SPEED-FIRST VERSION
   ---------------------------------------------------------
   Performance improvements:
   • React.memo
   • Removed rotating ring animation
   • Removed pulse animation
   • Removed blur halo
   • Removed shine sweep
   • Removed bottom scan animation
   • Removed unnecessary transition-all
   • Reduced shadow complexity
   • Short hover transitions
   • Minimal DOM layers
   • Motion-reduce supported
   • Responsive 320px → 4K+
========================================================= */

const LockBadge = memo(({ locked = false }) => {
  const isLocked = Boolean(locked);

  const label = isLocked ? "Locked" : "Open";
  const caption = isLocked ? "Sealed" : "Ready";

  const title = isLocked
    ? "Locked because a product uses this category"
    : "Available for seller management";

  const ariaLabel = isLocked
    ? "Category locked because a product uses this category"
    : "Category available for seller management";

  return (
    <span
      title={title}
      aria-label={ariaLabel}
      role="img"
      className={`
        group/seal
        relative
        inline-flex
        min-h-[30px]
        min-w-0
        max-w-full
        shrink-0
        items-center
        gap-2
        overflow-hidden
        rounded-lg
        border
        pl-3
        pr-2.5
        py-1.5
        text-[9px]
        font-black
        uppercase
        leading-none
        tracking-[0.10em]
        whitespace-nowrap
        select-none

        animate-seller-badge-pop
        motion-reduce:animate-none

        transition-[transform,border-color,background-color]
        duration-150
        ease-out

        hover:-translate-y-px

        focus-visible:outline-none
        focus-visible:ring-2
        focus-visible:ring-[#d4af37]
        focus-visible:ring-offset-2

        motion-reduce:transform-none
        motion-reduce:transition-none

        sm:min-h-8
        sm:gap-2.5
        sm:pl-3.5
        sm:pr-3
        sm:text-[10px]

        ${
          isLocked
            ? `
              border-amber-200/80
              bg-amber-50
              text-amber-800

              hover:border-amber-300
            `
            : `
              border-[#e6e2d6]
              bg-[#fdfbf6]
              text-[#071d49]

              hover:border-[#d4af37]/60
            `
        }
      `}
    >
      {/* ===================================================
          LEFT ACCENT BAR
      =================================================== */}

      <span
        aria-hidden="true"
        className={`
          pointer-events-none
          absolute
          inset-y-0
          left-0
          w-[3px]

          ${
            isLocked
              ? "bg-amber-500"
              : "bg-[#d4af37]"
          }
        `}
      />

      {/* ===================================================
          CORNER TICKS
      =================================================== */}

      <span
        aria-hidden="true"
        className={`
          pointer-events-none
          absolute
          left-2
          top-1
          h-1.5
          w-1.5
          rounded-tl-sm
          border-l
          border-t

          ${
            isLocked
              ? "border-amber-400/60"
              : "border-[#d4af37]/60"
          }
        `}
      />

      <span
        aria-hidden="true"
        className={`
          pointer-events-none
          absolute
          bottom-1
          right-1
          h-1.5
          w-1.5
          rounded-br-sm
          border-r
          border-b

          ${
            isLocked
              ? "border-amber-400/60"
              : "border-[#d4af37]/60"
          }
        `}
      />

      {/* ===================================================
          ICON MEDALLION
      =================================================== */}

      <span
        aria-hidden="true"
        className="
          relative
          z-10
          flex
          h-[22px]
          w-[22px]
          shrink-0
          items-center
          justify-center

          sm:h-6
          sm:w-6
        "
      >
        {/* STATIC OUTER RING */}

        <span
          aria-hidden="true"
          className={`
            pointer-events-none
            absolute
            inset-0
            rounded-full
            border

            ${
              isLocked
                ? "border-amber-400/50"
                : "border-[#d4af37]/45"
            }
          `}
        />

        {/* MEDALLION */}

        <span
          className={`
            relative
            z-10
            flex
            h-full
            w-full
            items-center
            justify-center
            overflow-hidden
            rounded-full

            transition-[transform,background-color,color]
            duration-100
            ease-out

            group-hover/seal:scale-105

            motion-reduce:transform-none
            motion-reduce:transition-none

            ${
              isLocked
                ? `
                  bg-amber-100
                  text-amber-700
                `
                : `
                  bg-emerald-50
                  text-emerald-600
                `
            }
          `}
        >
          {/* SMALL INNER HIGHLIGHT */}

          <span
            aria-hidden="true"
            className="
              pointer-events-none
              absolute
              inset-0
              bg-gradient-to-br
              from-white/35
              via-transparent
              to-transparent
            "
          />

          {/* ICON */}

          <i
            className={`
              bi
              ${isLocked ? "bi-lock-fill" : "bi-unlock-fill"}

              relative
              z-10
              text-[10px]

              transition-transform
              duration-100
              ease-out

              group-hover/seal:-rotate-6
              group-hover/seal:scale-110

              motion-reduce:transform-none
              motion-reduce:transition-none

              sm:text-[11px]
            `}
          />
        </span>
      </span>

      {/* ===================================================
          LABEL + CAPTION
      =================================================== */}

      <span
        className="
          relative
          z-10
          flex
          min-w-0
          flex-col
          items-start
          leading-none
        "
      >
        {/* LABEL */}

        <span className="truncate whitespace-nowrap">
          {label}
        </span>

        {/* CAPTION */}

        <span
          aria-hidden="true"
          className={`
            mt-0.5
            hidden
            truncate
            whitespace-nowrap

            text-[7px]
            font-bold
            uppercase
            tracking-[0.14em]

            min-[480px]:inline
            sm:text-[8px]

            ${
              isLocked
                ? "text-amber-700/70"
                : "text-[#8c6818]/70"
            }
          `}
        >
          {caption}
        </span>
      </span>

      {/* ===================================================
          STATUS DOT
      =================================================== */}

      <span
        aria-hidden="true"
        className={`
          relative
          z-10
          h-1.5
          w-1.5
          shrink-0
          rounded-full

          transition-transform
          duration-100

          group-hover/seal:scale-125

          motion-reduce:transform-none
          motion-reduce:transition-none

          ${
            isLocked
              ? "bg-amber-500"
              : "bg-emerald-500"
          }
        `}
      />
    </span>
  );
});

LockBadge.displayName = "LockBadge";

export default LockBadge;