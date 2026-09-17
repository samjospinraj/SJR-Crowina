"use strict";

import React, { memo, useCallback, useMemo } from "react";

import { LEVELS } from "../categoryHelpers";

/* =========================================================
   SJR CROWNIA
   CATEGORY LEVEL NAVIGATION
   ---------------------------------------------------------
   PERFORMANCE-FIRST VERSION
   ---------------------------------------------------------
   • Lightweight royal UI
   • Minimal DOM layers
   • No blur filters
   • No continuous infinite animations
   • No shine sweep
   • No pulse ring
   • Specific CSS transitions only
   • Memoized component
   • Responsive: 320px → 4K+
========================================================= */

/* =========================================================
   ICON MAP
========================================================= */

const KEY_ICON_MAP = {
  categories: "bi-grid-3x3-gap-fill",
  category: "bi-grid-3x3-gap-fill",

  subcategories: "bi-diagram-2-fill",
  subcategory: "bi-diagram-2-fill",

  subsubcategories: "bi-diagram-3-fill",
  subsubcategory: "bi-diagram-3-fill",
  sub_sub_categories: "bi-diagram-3-fill",
  sub_sub_category: "bi-diagram-3-fill",
  subsub: "bi-diagram-3-fill",
  sub_sub: "bi-diagram-3-fill",
};

/* =========================================================
   NORMALIZE
========================================================= */

const normalize = (value) =>
  typeof value === "string"
    ? value.toLowerCase().replace(/[^a-z0-9]/g, "")
    : "";

/* =========================================================
   NORMALIZED ICON MAP
========================================================= */

const NORMALIZED_KEY_MAP = Object.keys(KEY_ICON_MAP).reduce(
  (accumulator, key) => {
    accumulator[normalize(key)] = KEY_ICON_MAP[key];
    return accumulator;
  },
  {}
);

/* =========================================================
   FALLBACK ICONS
========================================================= */

const INDEX_ICON_FALLBACKS = [
  "bi-grid-3x3-gap-fill",
  "bi-diagram-2-fill",
  "bi-diagram-3-fill",
  "bi-folder-fill",
];

/* =========================================================
   TITLE HINTS
========================================================= */

const TITLE_HINTS = [
  {
    match: /sub\s*sub/i,
    icon: "bi-diagram-3-fill",
  },
  {
    match: /sub\s*categor/i,
    icon: "bi-diagram-2-fill",
  },
  {
    match: /categor/i,
    icon: "bi-grid-3x3-gap-fill",
  },
];

/* =========================================================
   ICON RESOLVER
========================================================= */

const resolveLevelIcon = (level, index) => {
  /* 1. Explicit icon */
  if (
    typeof level?.icon === "string" &&
    level.icon.trim()
  ) {
    return level.icon.trim();
  }

  /* 2. Key lookup */
  const normalizedKey = normalize(level?.key);

  if (normalizedKey) {
    const mappedIcon = NORMALIZED_KEY_MAP[normalizedKey];

    if (mappedIcon) {
      return mappedIcon;
    }
  }

  /* 3. Title lookup */
  const titleSource =
    typeof level?.title === "string"
      ? level.title
      : typeof level?.name === "string"
      ? level.name
      : "";

  if (titleSource) {
    for (const hint of TITLE_HINTS) {
      if (hint.match.test(titleSource)) {
        return hint.icon;
      }
    }
  }

  /* 4. Index fallback */
  if (
    Number.isInteger(index) &&
    INDEX_ICON_FALLBACKS[index]
  ) {
    return INDEX_ICON_FALLBACKS[index];
  }

  /* 5. Final fallback */
  return "bi-folder-fill";
};

/* =========================================================
   SAFE COUNT
========================================================= */

const toSafeCount = (value) => {
  const number = Number(value);

  return Number.isFinite(number) && number >= 0
    ? number
    : 0;
};

/* =========================================================
   GET COUNT
========================================================= */

const getLevelCount = (statistics, levelKey) => {
  switch (levelKey) {
    case "categories":
      return toSafeCount(statistics?.categories);

    case "subcategories":
      return toSafeCount(statistics?.subcategories);

    case "subSubcategories":
    case "subsubcategories":
    case "sub_sub_categories":
      return toSafeCount(statistics?.subSubcategories);

    default:
      return 0;
  }
};

/* =========================================================
   ROMAN NUMBERS
========================================================= */

const ROMAN_NUMBERS = ["I", "II", "III", "IV", "V"];

/* =========================================================
   FRAME CORNERS
========================================================= */

const FRAME_CORNERS = {
  topLeft:
    "left-1.5 top-1.5 border-l-2 border-t-2 rounded-tl-md",

  topRight:
    "right-1.5 top-1.5 border-r-2 border-t-2 rounded-tr-md",

  bottomLeft:
    "bottom-1.5 left-1.5 border-l-2 border-b-2 rounded-bl-md",

  bottomRight:
    "bottom-1.5 right-1.5 border-r-2 border-b-2 rounded-br-md",
};

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryLevelNavigation = ({
  activeLevel = "categories",
  statistics = {},
  onChangeLevel,
}) => {
  /* =======================================================
     LEVELS
  ======================================================= */

  const levels = useMemo(
    () => (Array.isArray(LEVELS) ? LEVELS : []),
    []
  );

  /* =======================================================
     ACTIVE INDEX
  ======================================================= */

  const activeIndex = useMemo(() => {
    const index = levels.findIndex(
      (level) => level?.key === activeLevel
    );

    return index >= 0 ? index : 0;
  }, [levels, activeLevel]);

  /* =======================================================
     PROGRESS
  ======================================================= */

  const progressPercent =
    levels.length > 0
      ? ((activeIndex + 1) / levels.length) * 100
      : 0;

  /* =======================================================
     HANDLER
  ======================================================= */

  const handleLevelChange = useCallback(
    (levelKey) => {
      if (
        typeof onChangeLevel !== "function" ||
        !levelKey ||
        levelKey === activeLevel
      ) {
        return;
      }

      onChangeLevel(levelKey);
    },
    [onChangeLevel, activeLevel]
  );

  /* =======================================================
     EMPTY LEVEL SAFETY
  ======================================================= */

  if (!levels.length) {
    return null;
  }

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <section
      aria-label="Category level navigation"
      className="
        relative
        isolate
        mb-5
        w-full
        min-w-0
        overflow-hidden
        rounded-2xl
        border
        border-[#e6e2d6]
        bg-white
        shadow-[0_6px_20px_rgba(7,21,47,0.05)]

        animate-seller-fade-up
        motion-reduce:animate-none

        sm:mb-6
        sm:rounded-3xl

        lg:mb-7

        xl:shadow-[0_8px_26px_rgba(7,21,47,0.06)]

        [content-visibility:auto]
      "
    >
      {/* ===================================================
          TOP GOLD LINE
      =================================================== */}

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
          via-[#d4af37]
          to-transparent
        "
      />

      {/* ===================================================
          HEADER
      =================================================== */}

      <header
        className="
          flex
          min-w-0
          items-center
          justify-between
          gap-2.5
          border-b
          border-[#e6e2d6]/70
          px-3
          py-2.5

          sm:gap-3
          sm:px-5
          sm:py-3.5

          lg:px-6
        "
      >
        {/* =================================================
            LEFT
        ================================================= */}

        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          {/* EMBLEM */}

          <span
            aria-hidden="true"
            className="
              relative
              flex
              h-9
              w-9
              shrink-0
              items-center
              justify-center
              overflow-hidden
              rounded-xl

              bg-gradient-to-br
              from-[#071d49]
              to-[#0b2c68]

              text-[#d4af37]

              ring-1
              ring-inset
              ring-[#d4af37]/30

              shadow-[0_4px_12px_rgba(7,29,73,0.18)]

              sm:h-10
              sm:w-10
            "
          >
            <i
              className="
                bi
                bi-diagram-3-fill
                text-sm
                sm:text-base
              "
              aria-hidden="true"
            />

            <span
              aria-hidden="true"
              className="
                pointer-events-none
                absolute
                inset-0
                bg-gradient-to-br
                from-white/[0.08]
                to-transparent
              "
            />
          </span>

          {/* TITLES */}

          <div className="min-w-0">
            <h2
              className="
                truncate
                text-xs
                font-black
                tracking-tight
                text-[#071d49]

                sm:text-sm
              "
            >
              Category Levels
            </h2>

            <p
              className="
                mt-0.5
                hidden
                truncate
                text-[10px]
                font-medium
                text-[#666666]

                min-[480px]:block
                sm:text-[11px]
              "
            >
              Climb through your hierarchy
            </p>
          </div>
        </div>

        {/* =================================================
            TIER BADGE
        ================================================= */}

        <span
          className="
            inline-flex
            shrink-0
            items-center
            gap-1.5
            rounded-full
            border
            border-[#d4af37]/30
            bg-[#f8f6ef]
            px-2.5
            py-1
            text-[9px]
            font-black
            uppercase
            tracking-[0.12em]
            text-[#8c6818]

            sm:px-3
            sm:py-1.5
            sm:text-[10px]
          "
        >
          <i
            className="bi bi-stack text-[10px]"
            aria-hidden="true"
          />

          {levels.length} Tiers
        </span>
      </header>

      {/* ===================================================
          BODY
      =================================================== */}

      <div
        className="
          relative
          px-3
          pb-3
          pt-4

          sm:px-5
          sm:pb-4
          sm:pt-5

          lg:px-6
        "
      >
        {/* =================================================
            PROGRESS TRACK
        ================================================= */}

        <span
          aria-hidden="true"
          className="
            pointer-events-none
            absolute
            left-[14%]
            right-[14%]
            top-[42px]
            hidden
            h-px
            overflow-hidden
            rounded-full
            bg-[#e6e2d6]

            min-[480px]:block

            md:top-[46px]

            lg:top-[52px]
          "
        >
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
              duration-300
              ease-out

              motion-reduce:transition-none
            "
            style={{
              width: `${progressPercent}%`,
            }}
          />
        </span>

        {/* =================================================
            LEVEL LIST
        ================================================= */}

        <ul
          className="
            relative
            grid
            grid-cols-1
            gap-2.5

            min-[480px]:grid-cols-3
            min-[480px]:gap-2.5

            sm:gap-3

            lg:gap-4
          "
        >
          {levels.map((level, index) => {
            const levelKey = level?.key || `level-${index}`;

            const active =
              activeLevel === level?.key;

            const completed =
              index < activeIndex;

            const count = getLevelCount(
              statistics,
              level?.key
            );

            const itemLabel =
              count === 1 ? "item" : "items";

            const levelIcon = resolveLevelIcon(
              level,
              index
            );

            const roman =
              ROMAN_NUMBERS[index] ||
              String(index + 1);

            return (
              <li
                key={levelKey}
                className="
                  relative
                  min-w-0

                  animate-seller-fade-up
                  motion-reduce:animate-none
                "
                style={{
                  animationDelay: `${index * 50}ms`,
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    handleLevelChange(level?.key)
                  }
                  aria-current={
                    active ? "page" : undefined
                  }
                  aria-label={`${level?.title || "Category level"}, ${count} total ${itemLabel}${
                    active
                      ? ", currently selected"
                      : ""
                  }`}
                  className={`
                    group/pillar
                    relative
                    isolate
                    flex
                    min-h-[128px]
                    w-full
                    min-w-0
                    flex-col
                    items-center
                    gap-1.5
                    overflow-hidden
                    rounded-2xl
                    border
                    px-2.5
                    pb-2.5
                    pt-3.5
                    text-center

                    transition-[transform,border-color,background-color,box-shadow]
                    duration-200
                    ease-out

                    focus-visible:outline-none
                    focus-visible:ring-2
                    focus-visible:ring-[#d4af37]
                    focus-visible:ring-offset-2

                    active:scale-[0.99]

                    sm:min-h-[142px]
                    sm:gap-2
                    sm:px-3
                    sm:pb-3
                    sm:pt-4

                    lg:min-h-[156px]
                    lg:rounded-3xl
                    lg:px-4
                    lg:pb-3.5
                    lg:pt-5

                    ${
                      active
                        ? `
                          border-[#071d49]
                          bg-gradient-to-br
                          from-[#071d49]
                          to-[#0b2c68]
                          text-white

                          shadow-[0_10px_24px_rgba(7,29,73,0.18)]

                          lg:-translate-y-1
                        `
                        : completed
                        ? `
                          border-[#d4af37]/40
                          bg-[#f8f6ef]
                          text-[#8c6818]

                          hover:-translate-y-0.5
                          hover:border-[#d4af37]
                          hover:shadow-[0_7px_18px_rgba(212,175,55,0.12)]
                        `
                        : `
                          border-[#e6e2d6]
                          bg-white
                          text-[#071d49]

                          hover:-translate-y-0.5
                          hover:border-[#d4af37]/60
                          hover:shadow-[0_7px_18px_rgba(7,21,47,0.07)]
                        `
                    }

                    motion-reduce:transform-none
                    motion-reduce:transition-none
                  `}
                >
                  {/* =======================================
                      TOP GOLD LINE
                  ======================================= */}

                  <span
                    aria-hidden="true"
                    className={`
                      pointer-events-none
                      absolute
                      inset-x-0
                      top-0
                      h-[2px]
                      origin-center

                      ${
                        active
                          ? "bg-[#d4af37]"
                          : completed
                          ? "bg-[#d4af37]/70"
                          : `
                            bg-[#d4af37]
                            scale-x-0
                            transition-transform
                            duration-200
                            group-hover/pillar:scale-x-100
                          `
                      }
                    `}
                  />

                  {/* =======================================
                      ACTIVE CROWN
                  ======================================= */}

                  {active && (
                    <span
                      aria-hidden="true"
                      className="
                        pointer-events-none
                        absolute
                        -top-0.5
                        left-1/2
                        -translate-x-1/2
                        text-[#d4af37]
                      "
                    >
                      <i className="bi bi-crown-fill text-sm sm:text-base" />
                    </span>
                  )}

                  {/* =======================================
                      MEDALLION
                  ======================================= */}

                  <span
                    aria-hidden="true"
                    className={`
                      relative
                      flex
                      h-8
                      w-8
                      shrink-0
                      items-center
                      justify-center
                      rounded-full

                      text-[9px]
                      font-black
                      tracking-wider

                      sm:h-9
                      sm:w-9
                      sm:text-[10px]

                      lg:h-10
                      lg:w-10

                      ${
                        active
                          ? `
                            bg-[#d4af37]
                            text-[#071d49]
                            shadow-[0_3px_10px_rgba(212,175,55,0.35)]
                            ring-1
                            ring-[#d4af37]/40
                          `
                          : completed
                          ? `
                            bg-[#d4af37]/15
                            text-[#8c6818]
                            ring-1
                            ring-[#d4af37]/35
                          `
                          : `
                            bg-[#f8f6ef]
                            text-[#666666]
                            ring-1
                            ring-[#e6e2d6]
                          `
                      }
                    `}
                  >
                    {completed ? (
                      <i
                        className="bi bi-check2 text-xs"
                        aria-hidden="true"
                      />
                    ) : (
                      roman
                    )}
                  </span>

                  {/* =======================================
                      ICON CREST
                  ======================================= */}

                  <span
                    className={`
                      relative
                      flex
                      h-9
                      w-9
                      shrink-0
                      items-center
                      justify-center
                      overflow-hidden
                      rounded-xl

                      transition-[transform,background-color,color]
                      duration-200
                      ease-out

                      group-hover/pillar:scale-105

                      motion-reduce:transform-none
                      motion-reduce:transition-none

                      sm:h-10
                      sm:w-10

                      lg:h-11
                      lg:w-11

                      ${
                        active
                          ? `
                            bg-white/10
                            text-[#d4af37]
                            ring-1
                            ring-inset
                            ring-[#d4af37]/30
                          `
                          : completed
                          ? `
                            bg-white
                            text-[#8c6818]
                            ring-1
                            ring-inset
                            ring-[#d4af37]/30
                          `
                          : `
                            bg-[#f8f6ef]
                            text-[#071d49]
                            ring-1
                            ring-inset
                            ring-[#e6e2d6]

                            group-hover/pillar:bg-[#071d49]
                            group-hover/pillar:text-[#d4af37]
                          `
                      }
                    `}
                  >
                    <i
                      className={`
                        bi
                        ${levelIcon}
                        relative
                        z-10
                        text-sm

                        transition-transform
                        duration-200

                        group-hover/pillar:scale-105

                        motion-reduce:transform-none
                        motion-reduce:transition-none

                        sm:text-base

                        lg:text-lg
                      `}
                      aria-hidden="true"
                    />
                  </span>

                  {/* =======================================
                      TITLE + COUNT
                  ======================================= */}

                  <div className="w-full min-w-0">
                    <strong
                      className={`
                        block
                        truncate
                        text-[10px]
                        font-black
                        leading-5

                        sm:text-[11px]

                        lg:text-xs

                        ${
                          active
                            ? "text-white"
                            : "text-inherit"
                        }
                      `}
                    >
                      {level?.title || "Category"}
                    </strong>

                    <span
                      className={`
                        mt-0.5
                        block
                        truncate
                        text-[8px]
                        font-semibold
                        tabular-nums

                        sm:text-[9px]

                        ${
                          active
                            ? "text-white/70"
                            : completed
                            ? "text-[#8c6818]/75"
                            : "text-[#666666]"
                        }
                      `}
                    >
                      {count.toLocaleString()}{" "}
                      {itemLabel}
                    </span>
                  </div>

                  {/* =======================================
                      STATE
                  ======================================= */}

                  <span
                    className={`
                      mt-auto
                      inline-flex
                      items-center
                      gap-1
                      rounded-full
                      px-2
                      py-0.5
                      text-[6px]
                      font-black
                      uppercase
                      tracking-[0.12em]

                      sm:text-[7px]

                      ${
                        active
                          ? `
                            bg-[#d4af37]/15
                            text-[#d4af37]
                            ring-1
                            ring-[#d4af37]/25
                          `
                          : completed
                          ? `
                            bg-[#d4af37]/10
                            text-[#8c6818]
                            ring-1
                            ring-[#d4af37]/20
                          `
                          : `
                            bg-[#f8f6ef]
                            text-[#666666]
                            ring-1
                            ring-[#e6e2d6]
                          `
                      }
                    `}
                  >
                    <span
                      aria-hidden="true"
                      className={`
                        h-1
                        w-1
                        shrink-0
                        rounded-full

                        ${
                          active
                            ? "bg-[#d4af37]"
                            : completed
                            ? "bg-[#8c6818]"
                            : "bg-[#999999]"
                        }
                      `}
                    />

                    {active
                      ? "You are here"
                      : completed
                      ? "Visited"
                      : "Explore"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* ===================================================
          FOOTER
      =================================================== */}

      <footer
        className="
          flex
          min-w-0
          items-center
          justify-center
          gap-1.5

          border-t
          border-[#e6e2d6]/70

          bg-[#f8f6ef]/30

          px-3
          py-2.5

          sm:gap-2
          sm:px-5
          sm:py-3
        "
      >
        {levels.map((level, index) => {
          const active = index === activeIndex;
          const completed = index < activeIndex;

          return (
            <span
              key={level?.key || `dot-${index}`}
              aria-hidden="true"
              className={`
                h-1.5
                rounded-full

                transition-[width,background-color]
                duration-200
                ease-out

                motion-reduce:transition-none

                ${
                  active
                    ? "w-7 bg-[#d4af37]"
                    : completed
                    ? "w-3.5 bg-[#8c6818]/55"
                    : "w-2 bg-[#e6e2d6]"
                }
              `}
            />
          );
        })}

        <span
          className="
            ml-1
            text-[8px]
            font-black
            uppercase
            tracking-[0.12em]
            text-[#8c6818]
            tabular-nums

            sm:text-[9px]
          "
        >
          {activeIndex + 1}

          <span className="mx-1 text-[#8c6818]/45">
            /
          </span>

          {levels.length}
        </span>
      </footer>
    </section>
  );
};

export default memo(CategoryLevelNavigation);