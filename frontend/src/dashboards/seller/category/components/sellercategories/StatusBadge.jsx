"use strict";

import React, { memo } from "react";

/* =========================================================
   SJR CROWNIA — STATUS BADGE
   ---------------------------------------------------------
   SPEED-FIRST "ROYAL BEACON"
   ---------------------------------------------------------
   PERFORMANCE
   • React.memo
   • No infinite ripple animations
   • No pulse animation
   • No blur filters
   • No local keyframes
   • No diagonal shine sweep
   • No animated bottom rail
   • No transition-all
   • Minimal DOM
   • Short hover transitions
   • Theme configuration outside component
   • Motion-reduce supported

   RESPONSIVE
   320px  → compact
   480px  → caption visible
   640px  → comfortable
   1024px → roomy
   1536px → large displays
========================================================= */


/* =========================================================
   STATIC THEMES
   ---------------------------------------------------------
   Defined outside component so the object is not recreated
   every render.
========================================================= */

const THEMES = {
  active: {
    panel: `
      border-emerald-200/80
      bg-emerald-50
      text-emerald-800
      hover:border-emerald-300
    `,

    beacon:
      "bg-emerald-500 text-white",

    beaconRing:
      "border-emerald-400/50",

    caption:
      "text-emerald-700/70",

    bar:
      "bg-emerald-500",

    barDim:
      "bg-emerald-500/25",

    rail:
      "bg-emerald-500",

    corner:
      "border-emerald-400/50",

    shadow:
      "shadow-[0_4px_12px_rgba(16,185,129,0.08)]",

    hoverShadow:
      "hover:shadow-[0_8px_18px_rgba(16,185,129,0.12)]",
  },

  inactive: {
    panel: `
      border-[#e6e2d6]
      bg-[#fdfbf6]
      text-[#071d49]
      hover:border-[#d4af37]/50
    `,

    beacon:
      "bg-[#8c877b] text-white",

    beaconRing:
      "border-[#8c8c8c]/40",

    caption:
      "text-[#8c6818]/70",

    bar:
      "bg-[#d4af37]",

    barDim:
      "bg-[#d4af37]/25",

    rail:
      "bg-[#d4af37]",

    corner:
      "border-[#d4af37]/55",

    shadow:
      "shadow-[0_4px_12px_rgba(7,21,47,0.05)]",

    hoverShadow:
      "hover:shadow-[0_8px_18px_rgba(212,175,55,0.10)]",
  },
};


/* =========================================================
   STATUS BADGE
========================================================= */

const StatusBadge = memo(({ status = "inactive" }) => {
  /* =======================================================
     NORMALIZE STATUS
  ======================================================= */

  const normalizedStatus =
    typeof status === "string"
      ? status.trim().toLowerCase()
      : "inactive";

  const active = normalizedStatus === "active";


  /* =======================================================
     TEXT
  ======================================================= */

  const label = active
    ? "Active"
    : "Inactive";

  const caption = active
    ? "Broadcasting"
    : "Silent";

  const title = active
    ? "Category is active and available"
    : "Category is inactive";

  const ariaLabel =
    `Category status: ${label}`;


  /* =======================================================
     THEME
  ======================================================= */

  const theme = active
    ? THEMES.active
    : THEMES.inactive;


  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <span
      title={title}
      aria-label={ariaLabel}
      role="img"
      className={`
        group/beacon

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

        pl-2.5
        pr-2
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

        transition-[transform,border-color,box-shadow]
        duration-100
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
        sm:pl-3
        sm:pr-2.5
        sm:text-[10px]

        ${theme.panel}
        ${theme.shadow}
        ${theme.hoverShadow}
      `}
    >
      {/* ===================================================
          CORNER ACCENTS
      =================================================== */}

      <span
        aria-hidden="true"
        className={`
          pointer-events-none

          absolute
          left-1.5
          top-1

          h-1.5
          w-1.5

          rounded-tl-sm

          border-l
          border-t

          ${theme.corner}

          transition-transform
          duration-100

          group-hover/beacon:-translate-x-0.5
          group-hover/beacon:-translate-y-0.5

          motion-reduce:transform-none
          motion-reduce:transition-none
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

          ${theme.corner}

          transition-transform
          duration-100

          group-hover/beacon:translate-x-0.5
          group-hover/beacon:translate-y-0.5

          motion-reduce:transform-none
          motion-reduce:transition-none
        `}
      />


      {/* ===================================================
          BEACON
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

            ${theme.beaconRing}
          `}
        />

        {/* BEACON CORE */}

        <span
          className={`
            relative
            z-10

            flex
            h-2.5
            w-2.5
            items-center
            justify-center

            rounded-full

            ${theme.beacon}

            transition-transform
            duration-100
            ease-out

            group-hover/beacon:scale-125

            motion-reduce:transform-none
            motion-reduce:transition-none

            sm:h-3
            sm:w-3
          `}
        >
          {/* SPECULAR DOT */}

          <span
            aria-hidden="true"
            className="
              pointer-events-none

              absolute
              left-[2px]
              top-[2px]

              h-1
              w-1

              rounded-full

              bg-white/70
            "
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
        {/* MAIN LABEL */}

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

            ${theme.caption}
          `}
        >
          {caption}
        </span>
      </span>


      {/* ===================================================
          SIGNAL METER
      =================================================== */}

      <span
        aria-hidden="true"
        className="
          relative
          z-10

          flex
          shrink-0
          items-end

          gap-[2px]
          pl-0.5

          sm:gap-[3px]
        "
      >
        {/* BAR 1 */}

        <span
          className={`
            h-1
            w-[2px]

            rounded-sm

            ${theme.bar}

            transition-transform
            duration-100

            group-hover/beacon:-translate-y-px

            motion-reduce:transform-none

            sm:h-1.5
            sm:w-[2.5px]
          `}
        />

        {/* BAR 2 */}

        <span
          className={`
            w-[2px]

            rounded-sm

            transition-transform
            duration-100

            motion-reduce:transform-none

            sm:w-[2.5px]

            ${
              active
                ? `
                  h-2
                  ${theme.bar}

                  group-hover/beacon:-translate-y-px

                  sm:h-2.5
                `
                : `
                  h-1
                  ${theme.barDim}
                `
            }
          `}
        />

        {/* BAR 3 */}

        <span
          className={`
            w-[2px]

            rounded-sm

            transition-transform
            duration-100

            motion-reduce:transform-none

            sm:w-[2.5px]

            ${
              active
                ? `
                  h-3
                  ${theme.bar}

                  group-hover/beacon:-translate-y-0.5

                  sm:h-3.5
                `
                : `
                  h-1
                  ${theme.barDim}
                `
            }
          `}
        />
      </span>


      {/* ===================================================
          BOTTOM RAIL
      =================================================== */}

      <span
        aria-hidden="true"
        className={`
          pointer-events-none

          absolute
          bottom-0
          left-1/2

          h-[2px]
          w-0

          -translate-x-1/2

          rounded-full

          ${theme.rail}

          transition-[width]
          duration-150
          ease-out

          group-hover/beacon:w-2/3

          motion-reduce:transition-none
        `}
      />
    </span>
  );
});


/* =========================================================
   DISPLAY NAME
========================================================= */

StatusBadge.displayName = "StatusBadge";


export default StatusBadge;