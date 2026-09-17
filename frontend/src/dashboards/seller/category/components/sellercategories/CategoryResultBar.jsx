"use strict";

import React, { memo, useCallback } from "react";

/* =========================================================
   SJR CROWNIA — CATEGORY RESULT BAR
   ---------------------------------------------------------
   PERFORMANCE-FIRST "ROYAL LEDGER STRIP"
   ---------------------------------------------------------
   PERFORMANCE
   • No blur filters
   • No backdrop-blur
   • No infinite animations
   • No rotating ornaments
   • No animated shimmer
   • No blinking cursor
   • No key-based remount animation
   • No transition-all
   • Minimal decorative DOM
   • React.memo
   • Stable callback
   • GPU-friendly transform/opacity only

   RESPONSIVE
   320px  → compact stacked layout
   375px  → comfortable mobile
   420px  → improved ratio layout
   640px  → horizontal split
   1024px → spacious
   1536px → hero spacing
   1920px+ → capped width
   2560px+ → large-screen spacing
========================================================= */

const CategoryResultBar = ({
  filteredCount = 0,
  currentCount = 0,
  levelConfig = {},
  search = "",
  clearSearch,
}) => {
  /* =========================================================
     SAFE VALUES
  ========================================================= */

  const label =
    typeof levelConfig?.label === "string" &&
    levelConfig.label.trim()
      ? levelConfig.label.trim()
      : "Categories";

  const normalizedSearch =
    typeof search === "string" ? search.trim() : "";

  const safeFilteredCount = Number.isFinite(Number(filteredCount))
    ? Math.max(0, Number(filteredCount))
    : 0;

  const safeCurrentCount = Number.isFinite(Number(currentCount))
    ? Math.max(0, Number(currentCount))
    : 0;

  /* =========================================================
     DISPLAY VALUES
  ========================================================= */

  const filteredText = safeFilteredCount.toLocaleString();
  const currentText = safeCurrentCount.toLocaleString();

  const hasSearch = normalizedSearch.length > 0;
  const isFiltered = safeFilteredCount !== safeCurrentCount;

  const lowerLabel = label.toLowerCase();

  /* =========================================================
     RATIO
  ========================================================= */

  let ratioPercent = 0;

  if (safeCurrentCount > 0) {
    ratioPercent = Math.min(
      100,
      Math.max(
        0,
        (safeFilteredCount / safeCurrentCount) * 100
      )
    );
  }

  const ratioLabel = `${Math.round(ratioPercent)}%`;

  /* =========================================================
     CALLBACK
  ========================================================= */

  const handleClearSearch = useCallback(() => {
    if (typeof clearSearch === "function") {
      clearSearch();
    }
  }, [clearSearch]);

  return (
    <section
      aria-label="Category results summary"
      className="
        relative
        isolate
        w-full
        overflow-hidden

        border-b
        border-[#e6e2d6]

        bg-gradient-to-br
        from-white
        via-[#fdfbf6]
        to-white

        animate-seller-fade-in
        motion-reduce:animate-none
      "
    >
      {/* =====================================================
          TOP GOLD HAIRLINE
      ====================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          inset-x-0
          top-0
          z-20
          h-px

          bg-gradient-to-r
          from-transparent
          via-[#d4af37]/60
          to-transparent
        "
      />

      {/* =====================================================
          LIGHTWEIGHT RIGHT DECORATION
          No blur / no animation
      ====================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          -right-8
          top-1/2
          -z-10

          h-20
          w-20

          -translate-y-1/2
          rounded-full

          border
          border-[#d4af37]/10

          sm:-right-10
          sm:h-28
          sm:w-28

          lg:h-36
          lg:w-36
        "
      />

      {/* =====================================================
          CORNER TICKS
      ====================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          left-2
          top-2

          h-3
          w-3

          rounded-tl-md
          border-l-2
          border-t-2
          border-[#d4af37]/50

          sm:left-3
          sm:top-3
        "
      />

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          bottom-2
          right-2

          h-3
          w-3

          rounded-br-md
          border-b-2
          border-r-2
          border-[#d4af37]/50

          sm:right-3
          sm:bottom-3
        "
      />

      {/* =====================================================
          MAIN CONTENT
      ====================================================== */}

      <div
        className="
          relative
          z-10

          mx-auto
          flex
          w-full
          min-w-0
          max-w-[2560px]

          flex-col
          gap-3

          px-3
          py-3

          min-[360px]:px-3.5
          min-[375px]:py-3.5

          min-[420px]:gap-4

          sm:flex-row
          sm:items-center
          sm:justify-between
          sm:gap-5

          sm:px-5
          sm:py-4

          md:px-6

          lg:gap-6
          lg:px-7
          lg:py-5

          xl:px-8

          2xl:px-10

          min-[2560px]:px-12
          min-[2560px]:py-6
        "
      >
        {/* ===================================================
            LEFT — LEDGER
        ==================================================== */}

        <div
          className="
            flex
            min-w-0
            flex-1
            items-center
            gap-3

            min-[375px]:gap-3.5

            sm:gap-4
          "
        >
          {/* =================================================
              CREST
          ================================================== */}

          <div
            className="
              relative
              flex
              h-11
              w-11
              shrink-0
              items-center
              justify-center

              min-[375px]:h-12
              min-[375px]:w-12

              sm:h-14
              sm:w-14
            "
          >
            <div
              className="
                group/crest

                relative
                flex
                h-full
                w-full
                items-center
                justify-center

                overflow-hidden
                rounded-xl

                bg-gradient-to-br
                from-[#071d49]
                via-[#0b2c68]
                to-[#071d49]

                text-[#d4af37]

                shadow-[0_5px_14px_rgba(7,29,73,0.18)]

                ring-1
                ring-inset
                ring-[#d4af37]/35

                animate-seller-pop-in
                motion-reduce:animate-none

                transition-transform
                duration-200

                hover:scale-[1.03]

                motion-reduce:transform-none
                motion-reduce:transition-none

                sm:rounded-2xl
              "
            >
              {/* STATIC INNER HIGHLIGHT */}

              <span
                aria-hidden="true"
                className="
                  pointer-events-none
                  absolute
                  inset-0

                  bg-gradient-to-br
                  from-white/10
                  via-transparent
                  to-transparent
                "
              />

              {/* SIMPLE INNER BORDER */}

              <span
                aria-hidden="true"
                className="
                  pointer-events-none
                  absolute
                  inset-1.5

                  rounded-lg

                  border
                  border-[#d4af37]/20

                  sm:rounded-xl
                "
              />

              {/* ICON */}

              <i
                className="
                  bi
                  bi-journal-bookmark-fill

                  relative
                  z-10

                  text-base

                  transition-transform
                  duration-200

                  group-hover/crest:scale-105

                  motion-reduce:transform-none
                  motion-reduce:transition-none

                  sm:text-lg
                "
                aria-hidden="true"
              />
            </div>
          </div>

          {/* =================================================
              COUNTER + RATIO
          ================================================== */}

          <div
            className="
              flex
              min-w-0
              flex-1
              flex-col
            "
          >
            {/* EYEBROW */}

            <div
              className="
                flex
                min-w-0
                items-center
                gap-1.5
              "
            >
              <span
                className="
                  shrink-0

                  text-[8px]
                  font-black
                  uppercase
                  tracking-[0.14em]

                  text-[#8c6818]

                  min-[375px]:text-[9px]

                  sm:text-[10px]
                  sm:tracking-[0.16em]
                "
              >
                Ledger
              </span>

              <span
                aria-hidden="true"
                className="
                  h-1
                  w-1
                  shrink-0
                  rounded-full
                  bg-[#d4af37]
                "
              />

              <span
                className={`
                  truncate
                  text-[8px]
                  font-extrabold
                  uppercase
                  tracking-wide

                  sm:text-[9px]

                  ${
                    isFiltered
                      ? "text-[#071d49]"
                      : "text-[#666666]"
                  }
                `}
              >
                {isFiltered ? "Filtered" : "Complete"}
              </span>
            </div>

            {/* =================================================
                COUNTER
            ================================================== */}

            <div
              className="
                mt-0.5

                flex
                min-w-0
                items-baseline
                gap-1.5
              "
            >
              <strong
                aria-live="polite"
                className="
                  shrink-0

                  text-lg
                  font-black
                  leading-none
                  tabular-nums

                  text-[#071d49]

                  min-[375px]:text-xl

                  sm:text-2xl

                  lg:text-[1.75rem]
                "
              >
                {filteredText}
              </strong>

              <span
                className="
                  min-w-0
                  truncate

                  text-[10px]
                  font-medium

                  text-[#666666]

                  sm:text-xs
                "
              >
                of{" "}
                <strong
                  className="
                    font-black
                    tabular-nums
                    text-[#071d49]
                  "
                >
                  {currentText}
                </strong>{" "}
                {lowerLabel}
              </span>
            </div>

            {/* =================================================
                RATIO BAR
            ================================================== */}

            <div
              aria-hidden="true"
              className="
                mt-1.5

                flex
                min-w-0
                items-center
                gap-2

                sm:mt-2
              "
            >
              {/* TRACK */}

              <span
                className="
                  relative
                  h-1.5
                  min-w-0
                  flex-1

                  overflow-hidden
                  rounded-full

                  bg-[#f0ecdf]

                  ring-1
                  ring-inset
                  ring-[#e6e2d6]
                "
              >
                {/* FILL */}

                <span
                  className="
                    absolute
                    inset-y-0
                    left-0

                    rounded-full

                    bg-gradient-to-r
                    from-[#8c6818]
                    via-[#d4af37]
                    to-[#e6c85c]

                    transition-[width]
                    duration-500
                    ease-out

                    motion-reduce:transition-none
                  "
                  style={{
                    width: `${ratioPercent}%`,
                  }}
                />
              </span>

              {/* PERCENTAGE */}

              <span
                className="
                  shrink-0

                  text-[9px]
                  font-black
                  tabular-nums

                  text-[#8c6818]

                  sm:text-[10px]
                "
              >
                {ratioLabel}
              </span>
            </div>
          </div>
        </div>

        {/* ===================================================
            RIGHT — SEARCH / STATUS
        ==================================================== */}

        <div
          className="
            flex
            min-w-0
            w-full
            items-center
            justify-start

            sm:w-auto
            sm:max-w-[54%]
            sm:justify-end

            lg:max-w-[48%]

            xl:max-w-[42%]

            min-[1536px]:max-w-[38%]
          "
        >
          {/* =================================================
              SEARCH TAG
          ================================================== */}

          {hasSearch && (
            <div
              className="
                min-w-0
                w-full
                max-w-full

                animate-seller-pop-in
                motion-reduce:animate-none

                sm:w-auto
              "
            >
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label={`Clear search for ${normalizedSearch}`}
                title="Clear search"
                className="
                  group/tag

                  flex
                  min-h-11
                  w-full
                  min-w-0
                  max-w-full

                  items-center
                  gap-2

                  overflow-hidden
                  rounded-xl

                  border
                  border-[#d4af37]/30

                  bg-gradient-to-br
                  from-[#fbf4d8]
                  via-[#f8f6ef]
                  to-[#fbf4d8]

                  px-2
                  py-1.5

                  text-left

                  shadow-[0_3px_10px_rgba(212,175,55,0.10)]

                  transition-[transform,border-color,box-shadow]
                  duration-200
                  ease-out

                  hover:-translate-y-0.5
                  hover:border-[#d4af37]/55
                  hover:shadow-[0_5px_14px_rgba(212,175,55,0.16)]

                  active:translate-y-0
                  active:scale-[0.99]

                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-[#d4af37]
                  focus-visible:ring-offset-2
                  focus-visible:ring-offset-white

                  motion-reduce:transition-none
                  motion-reduce:transform-none

                  min-[375px]:px-2.5

                  sm:min-h-12
                  sm:w-auto
                  sm:gap-2.5
                  sm:px-3
                "
              >
                {/* SEARCH ICON */}

                <span
                  aria-hidden="true"
                  className="
                    flex
                    h-6
                    w-6
                    shrink-0
                    items-center
                    justify-center

                    rounded-md

                    bg-[#071d49]
                    text-[#d4af37]

                    transition-transform
                    duration-200

                    group-hover/tag:scale-105

                    motion-reduce:transform-none
                    motion-reduce:transition-none

                    sm:h-7
                    sm:w-7
                    sm:rounded-lg
                  "
                >
                  <i
                    className="
                      bi
                      bi-search
                      text-[10px]

                      sm:text-xs
                    "
                    aria-hidden="true"
                  />
                </span>

                {/* =================================================
                    LABEL + VALUE
                ================================================== */}

                <span
                  className="
                    flex
                    min-w-0
                    flex-1
                    items-center
                    gap-1.5
                  "
                >
                  <span
                    className="
                      hidden
                      shrink-0

                      text-[9px]
                      font-black
                      uppercase
                      tracking-[0.14em]

                      text-[#8c6818]

                      min-[420px]:inline

                      sm:text-[10px]
                    "
                  >
                    Query
                  </span>

                  <span
                    className="
                      min-w-0
                      flex-1

                      truncate

                      text-[10px]
                      font-black

                      text-[#071d49]

                      min-[375px]:max-w-[210px]

                      sm:max-w-[260px]
                      sm:text-xs

                      md:max-w-[320px]

                      lg:max-w-[380px]

                      xl:max-w-[460px]
                    "
                    title={normalizedSearch}
                  >
                    “{normalizedSearch}”
                  </span>
                </span>

                {/* =================================================
                    CLEAR ICON
                ================================================== */}

                <span
                  aria-hidden="true"
                  className="
                    flex
                    h-6
                    w-6
                    shrink-0
                    items-center
                    justify-center

                    rounded-md

                    text-[#8c6818]

                    transition-[transform,background-color,color]
                    duration-200

                    group-hover/tag:rotate-90
                    group-hover/tag:bg-[#071d49]
                    group-hover/tag:text-[#d4af37]

                    motion-reduce:transition-none
                    motion-reduce:transform-none

                    sm:h-7
                    sm:w-7
                  "
                >
                  <i
                    className="
                      bi
                      bi-x-lg
                      text-[10px]

                      sm:text-xs
                    "
                    aria-hidden="true"
                  />
                </span>
              </button>
            </div>
          )}

          {/* =================================================
              STATUS PILL
          ================================================== */}

          {!hasSearch && (
            <div
              className="
                hidden

                items-center
                gap-2

                rounded-full

                border
                border-[#e6e2d6]

                bg-[#f8f6ef]

                px-3
                py-1.5

                text-[9px]
                font-bold

                text-[#666666]

                animate-seller-fade-in
                motion-reduce:animate-none

                sm:flex
                sm:px-3.5
                sm:py-2
              "
            >
              {/* STATIC STATUS DOT */}

              <span
                aria-hidden="true"
                className="
                  h-1.5
                  w-1.5
                  shrink-0

                  rounded-full

                  bg-[#d4af37]
                "
              />

              <span className="truncate">
                All {lowerLabel} live
              </span>
            </div>
          )}
        </div>
      </div>

      {/* =====================================================
          BOTTOM GOLD ACCENT
      ====================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          bottom-0
          left-1/2

          h-px
          w-12

          -translate-x-1/2

          bg-gradient-to-r
          from-transparent
          via-[#d4af37]/60
          to-transparent

          min-[375px]:w-16

          sm:w-20

          lg:w-28

          xl:w-36
        "
      />
    </section>
  );
};

/* =========================================================
   MEMO
========================================================= */

export default memo(CategoryResultBar);