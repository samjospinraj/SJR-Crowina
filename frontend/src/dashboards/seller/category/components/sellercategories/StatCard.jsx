"use strict";

import React, { memo } from "react";

/* =========================================================
   SJR CROWNIA — STAT CARD
   ---------------------------------------------------------
   SPEED-FIRST "ROYAL LEDGER TILE"
   ---------------------------------------------------------
   PERFORMANCE
   • React.memo
   • No infinite animations
   • No blur filters
   • No local keyframes
   • No shine sweep
   • No rotating ring
   • No pulse animation
   • No transition-all
   • Minimal DOM
   • Short hover transitions
   • Static meter segments
   • Theme configuration outside component

   RESPONSIVE
   320px  → compact
   375px  → comfortable
   640px  → spacious
   1024px → desktop
   1536px → premium
   2560px → QHD+
========================================================= */


/* =========================================================
   THEME CONFIG
   ---------------------------------------------------------
   Defined outside component so it is NOT recreated on every
   render.
========================================================= */

const THEMES = {
  gold: {
    crestBg: "from-[#071d49] via-[#0b2c68] to-[#071d49]",
    crestText: "text-[#d4af37]",

    ring: "border-[#d4af37]/40",

    eyebrow: "text-[#8c6818]",
    eyebrowLine: "from-transparent via-[#d4af37]/70 to-transparent",

    value: "text-[#071d49]",

    tickBase: "bg-[#e6e2d6]",
    tickFill: "bg-[#d4af37]",

    dot: "bg-[#d4af37]",

    corner: "border-[#d4af37]/55",

    border: "border-[#e6e2d6]",
    hoverBorder: "hover:border-[#d4af37]/55",

    crestShadow: "shadow-[0_5px_12px_rgba(7,29,73,0.18)]",
  },

  navy: {
    crestBg: "from-[#071d49] via-[#0b2c68] to-[#071d49]",
    crestText: "text-white",

    ring: "border-[#071d49]/30",

    eyebrow: "text-[#071d49]",
    eyebrowLine: "from-transparent via-[#071d49]/50 to-transparent",

    value: "text-[#071d49]",

    tickBase: "bg-[#e6e2d6]",
    tickFill: "bg-[#071d49]",

    dot: "bg-[#071d49]",

    corner: "border-[#071d49]/45",

    border: "border-[#e6e2d6]",
    hoverBorder: "hover:border-[#071d49]/40",

    crestShadow: "shadow-[0_5px_12px_rgba(7,29,73,0.20)]",
  },

  success: {
    crestBg: "from-emerald-500 via-emerald-600 to-emerald-700",
    crestText: "text-white",

    ring: "border-emerald-400/40",

    eyebrow: "text-emerald-700",
    eyebrowLine: "from-transparent via-emerald-500/60 to-transparent",

    value: "text-emerald-700",

    tickBase: "bg-[#e6e2d6]",
    tickFill: "bg-emerald-500",

    dot: "bg-emerald-500",

    corner: "border-emerald-500/45",

    border: "border-[#e6e2d6]",
    hoverBorder: "hover:border-emerald-500/40",

    crestShadow: "shadow-[0_5px_12px_rgba(16,185,129,0.18)]",
  },

  danger: {
    crestBg: "from-red-500 via-red-600 to-red-700",
    crestText: "text-white",

    ring: "border-red-400/40",

    eyebrow: "text-red-700",
    eyebrowLine: "from-transparent via-red-500/60 to-transparent",

    value: "text-red-700",

    tickBase: "bg-[#e6e2d6]",
    tickFill: "bg-red-500",

    dot: "bg-red-500",

    corner: "border-red-500/45",

    border: "border-[#e6e2d6]",
    hoverBorder: "hover:border-red-500/40",

    crestShadow: "shadow-[0_5px_12px_rgba(239,68,68,0.18)]",
  },
};


/* =========================================================
   STATIC METER
   ---------------------------------------------------------
   Created once instead of Array.from() on every render.
========================================================= */

const METER_TICKS = [
  0,
  1,
  2,
  3,
  4,
  5,
  6,
  7,
  8,
  9,
];


/* =========================================================
   STAT CARD
========================================================= */

const StatCard = memo(
  ({
    icon = "bi-bar-chart-fill",
    label = "Statistic",
    value = 0,
    subtitle = "",
    accent = "gold",
  }) => {
    /* =====================================================
       SAFE DATA
    ===================================================== */

    const safeLabel =
      typeof label === "string" && label.trim()
        ? label.trim()
        : "Statistic";

    const safeSubtitle =
      typeof subtitle === "string"
        ? subtitle.trim()
        : "";

    const safeValue =
      value === null ||
      value === undefined ||
      value === ""
        ? "0"
        : String(value);

    const safeIcon =
      typeof icon === "string" && icon.trim()
        ? icon.trim()
        : "bi-bar-chart-fill";


    /* =====================================================
       THEME
    ===================================================== */

    const theme =
      THEMES[accent] || THEMES.gold;


    /* =====================================================
       RENDER
    ===================================================== */

    return (
      <article
        aria-label={`${safeLabel}: ${safeValue}`}
        tabIndex={0}
        className={`
          group/tile
          relative
          flex
          min-w-0
          min-h-[128px]
          w-full
          flex-col

          overflow-hidden

          rounded-2xl
          border
          ${theme.border}

          bg-white

          p-3.5

          shadow-[0_5px_18px_rgba(7,21,47,0.05)]

          transition-[transform,border-color,box-shadow]
          duration-150
          ease-out

          hover:-translate-y-0.5
          hover:shadow-[0_10px_24px_rgba(7,21,47,0.09)]

          ${theme.hoverBorder}

          focus-visible:-translate-y-0.5
          focus-visible:shadow-[0_10px_24px_rgba(7,21,47,0.09)]

          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-[#d4af37]
          focus-visible:ring-offset-2

          motion-reduce:transform-none
          motion-reduce:transition-none

          sm:min-h-[140px]
          sm:p-4

          lg:min-h-[148px]
          lg:p-[1.125rem]

          2xl:min-h-[156px]
        `}
      >
        {/* =================================================
            TOP ROW
        ================================================= */}

        <div
          className="
            relative
            z-10
            flex
            items-start
            justify-between
            gap-2
          "
        >
          {/* ===============================================
              CREST
          =============================================== */}

          <div
            className="
              relative
              flex
              h-10
              w-10
              shrink-0
              items-center
              justify-center

              sm:h-11
              sm:w-11

              lg:h-12
              lg:w-12
            "
          >
            {/* STATIC RING */}

            <span
              aria-hidden="true"
              className={`
                pointer-events-none
                absolute
                inset-0

                rounded-full
                border
                border-dashed

                ${theme.ring}
              `}
            />

            {/* CREST BODY */}

            <span
              className={`
                relative
                z-10

                flex
                h-8
                w-8
                items-center
                justify-center

                overflow-hidden
                rounded-full

                bg-gradient-to-br
                ${theme.crestBg}
                ${theme.crestText}

                ${theme.crestShadow}

                ring-1
                ring-inset
                ring-white/15

                transition-transform
                duration-100
                ease-out

                group-hover/tile:scale-105
                group-hover/tile:-rotate-2

                group-focus-within/tile:scale-105
                group-focus-within/tile:-rotate-2

                motion-reduce:transform-none
                motion-reduce:transition-none

                sm:h-9
                sm:w-9

                lg:h-10
                lg:w-10
              `}
            >
              {/* SMALL HIGHLIGHT */}

              <span
                aria-hidden="true"
                className="
                  pointer-events-none
                  absolute
                  inset-0

                  bg-gradient-to-br
                  from-white/15
                  via-transparent
                  to-transparent
                "
              />

              {/* ICON */}

              <i
                aria-hidden="true"
                className={`
                  bi
                  ${safeIcon}

                  relative
                  z-10

                  text-sm

                  transition-transform
                  duration-100
                  ease-out

                  group-hover/tile:scale-110

                  motion-reduce:transform-none
                  motion-reduce:transition-none

                  sm:text-base
                `}
              />
            </span>
          </div>


          {/* ===============================================
              STATUS DOT
          =============================================== */}

          <span
            aria-hidden="true"
            className={`
              mt-1
              h-2
              w-2
              shrink-0
              rounded-full

              ${theme.dot}

              transition-transform
              duration-100

              group-hover/tile:scale-125

              motion-reduce:transform-none
              motion-reduce:transition-none

              sm:h-2.5
              sm:w-2.5
            `}
          />
        </div>


        {/* =================================================
            LABEL
        ================================================= */}

        <div
          className="
            relative
            z-10

            mt-3

            flex
            min-w-0
            items-center
            gap-1.5

            sm:mt-3.5
          "
        >
          {/* EYEBROW LINE */}

          <span
            aria-hidden="true"
            className={`
              h-px
              w-3
              shrink-0

              bg-gradient-to-r
              ${theme.eyebrowLine}
            `}
          />

          {/* LABEL */}

          <p
            title={safeLabel}
            className={`
              min-w-0
              truncate

              text-[9px]
              font-black
              uppercase
              tracking-[0.16em]

              ${theme.eyebrow}

              sm:text-[10px]
            `}
          >
            {safeLabel}
          </p>
        </div>


        {/* =================================================
            VALUE
        ================================================= */}

        <div
          className="
            relative
            z-10

            mt-1.5

            min-w-0
          "
        >
          <p
            title={safeValue}
            className={`
              truncate

              text-2xl
              font-black
              leading-none
              tracking-tight

              ${theme.value}

              transition-transform
              duration-100
              ease-out

              group-hover/tile:translate-x-0.5

              motion-reduce:transform-none
              motion-reduce:transition-none

              sm:text-[28px]

              lg:text-[32px]

              2xl:text-[34px]
            `}
          >
            {safeValue}
          </p>
        </div>


        {/* =================================================
            SUBTITLE
        ================================================= */}

        <div
          className="
            relative
            z-10

            mt-1

            min-h-[14px]
            min-w-0
          "
        >
          {safeSubtitle && (
            <p
              title={safeSubtitle}
              className="
                truncate

                text-[9px]
                font-semibold
                leading-tight

                text-[#666666]

                sm:text-[10px]
              "
            >
              {safeSubtitle}
            </p>
          )}
        </div>


        {/* =================================================
            SEGMENTED METER
        ================================================= */}

        <div
          aria-hidden="true"
          className="
            relative
            z-10

            mt-auto
            flex
            items-center

            gap-[3px]
            pt-3

            sm:gap-1
            sm:pt-3.5
          "
        >
          {METER_TICKS.map((tick) => {
            const isFillSegment = tick < 7;

            return (
              <span
                key={tick}
                className={`
                  h-[3px]
                  flex-1
                  rounded-full

                  ${theme.tickBase}

                  transition-[background-color]
                  duration-100

                  ${
                    isFillSegment
                      ? `
                        group-hover/tile:${theme.tickFill}
                        group-focus-within/tile:${theme.tickFill}
                      `
                      : ""
                  }

                  motion-reduce:transition-none
                `}
              />
            );
          })}
        </div>


        {/* =================================================
            SMALL CORNER ACCENTS
        ================================================= */}

        <span
          aria-hidden="true"
          className={`
            pointer-events-none
            absolute
            left-2
            top-2

            h-2.5
            w-2.5

            rounded-tl-sm

            border-l
            border-t
            border-2

            ${theme.corner}

            transition-transform
            duration-100

            group-hover/tile:-translate-x-0.5
            group-hover/tile:-translate-y-0.5

            motion-reduce:transform-none
            motion-reduce:transition-none
          `}
        />

        <span
          aria-hidden="true"
          className={`
            pointer-events-none
            absolute
            bottom-2
            right-2

            h-2.5
            w-2.5

            rounded-br-sm

            border-r
            border-b
            border-2

            ${theme.corner}

            transition-transform
            duration-100

            group-hover/tile:translate-x-0.5
            group-hover/tile:translate-y-0.5

            motion-reduce:transform-none
            motion-reduce:transition-none
          `}
        />
      </article>
    );
  }
);


/* =========================================================
   DISPLAY NAME
========================================================= */

StatCard.displayName = "StatCard";


export default StatCard;