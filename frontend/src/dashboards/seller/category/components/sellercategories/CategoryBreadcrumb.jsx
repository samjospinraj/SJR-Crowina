"use strict";

import React from "react";

import { getName } from "../categoryHelpers";

/* =========================================================
   SJR CROWNIA — CATEGORY BREADCRUMB
   ---------------------------------------------------------
   MODEL: ROYAL STEPPER

   PERFORMANCE MODEL
   ---------------------------------------------------------
   • No useMemo
   • No horizontal scrolling
   • No large blur animations
   • No unnecessary DOM layers
   • React.memo prevents unnecessary rerenders
   • Transform + opacity animations only
   • Future steps remain visible
   • Responsive 3-column track
   • 320px  → icon only
   • 375px  → short labels
   • 480px  → larger short labels
   • 640px  → full labels
   • 1024px → comfortable spacing
   • 1536px+ → centered / spacious
========================================================= */

const STEP_IDS = [
  "categories",
  "subcategories",
  "subsubcategories",
];

/* =========================================================
   SAFE NAME
========================================================= */

const getSafeName = (value, fallback) => {
  if (!value) return fallback;

  try {
    const name = getName(value);

    if (name === undefined || name === null) {
      return fallback;
    }

    const result = String(name).trim();

    return result || fallback;
  } catch {
    return fallback;
  }
};

/* =========================================================
   LEVEL → INDEX
========================================================= */

const getStepIndex = (level) => {
  switch (level) {
    case "subcategories":
      return 1;

    case "subsubcategories":
      return 2;

    default:
      return 0;
  }
};

/* =========================================================
   CATEGORY BREADCRUMB
========================================================= */

const CategoryBreadcrumb = ({
  activeLevel,
  selectedCategory,
  selectedSubcategory,
  onChangeLevel,
}) => {
  /* =======================================================
     SAFE DATA
  ======================================================= */

  const categoryName = getSafeName(
    selectedCategory,
    "Sub Categories"
  );

  const subcategoryName = getSafeName(
    selectedSubcategory,
    "Sub Sub Categories"
  );

  /* =======================================================
     CURRENT STEP
  ======================================================= */

  const stepIndex = getStepIndex(activeLevel);

  /* =======================================================
     STEP MODEL

     IMPORTANT:
     All 3 steps are ALWAYS rendered.

     This gives:
       current   → active
       previous → completed
       future    → muted
  ======================================================= */

  const steps = [
    {
      id: "categories",
      icon: "bi-grid-3x3-gap-fill",
      label: "Categories",
      shortLabel: "All",
    },
    {
      id: "subcategories",
      icon: "bi-diagram-2-fill",
      label: categoryName,
      shortLabel: categoryName,
    },
    {
      id: "subsubcategories",
      icon: "bi-diagram-3-fill",
      label: subcategoryName,
      shortLabel: subcategoryName,
    },
  ];

  /* =======================================================
     PROGRESS

     0%   → Categories
     50%  → Subcategories
     100% → Sub-subcategories
  ======================================================= */

  const progressPercent =
    (stepIndex / (steps.length - 1)) * 100;

  /* =======================================================
     NAVIGATION

     • Categories → always available
     • Subcategories → only when category exists
     • Sub-subcategories → only when subcategory exists
     • Current → disabled
  ======================================================= */

  const canNavigate = (id) => {
    if (id === "categories") {
      return true;
    }

    if (id === "subcategories") {
      return Boolean(selectedCategory);
    }

    if (id === "subsubcategories") {
      return Boolean(selectedSubcategory);
    }

    return false;
  };

  const handleChangeLevel = (level) => {
    if (typeof onChangeLevel !== "function") {
      return;
    }

    if (!canNavigate(level)) {
      return;
    }

    if (level === activeLevel) {
      return;
    }

    onChangeLevel(level);
  };

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <nav
      aria-label="Category navigation"
      className="
        relative
        isolate
        mb-4
        w-full
        min-w-0
        overflow-hidden

        rounded-2xl
        border
        border-[#e6e2d6]

        bg-gradient-to-br
        from-white
        via-white
        to-[#fdfbf6]

        shadow-[0_6px_20px_rgba(7,21,47,0.055)]

        animate-seller-content-reveal
        motion-reduce:animate-none

        sm:mb-5
        sm:rounded-3xl
        sm:shadow-[0_8px_24px_rgba(7,21,47,0.06)]

        lg:shadow-[0_10px_30px_rgba(7,21,47,0.07)]

        2xl:mx-auto
        2xl:max-w-[2560px]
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

          opacity-80
        "
      />

      {/* ===================================================
          VERY LIGHT AMBIENT DECORATION

          No blur animation.
          Much cheaper than continuously animated blur.
      =================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          -right-10
          -top-10
          -z-10

          h-24
          w-24

          rounded-full

          bg-[#d4af37]/[0.055]

          sm:h-32
          sm:w-32

          lg:h-40
          lg:w-40
        "
      />

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          -bottom-12
          -left-10
          -z-10

          h-24
          w-24

          rounded-full

          bg-[#071d49]/[0.035]

          sm:h-32
          sm:w-32

          lg:h-40
          lg:w-40
        "
      />

      {/* ===================================================
          HEADER
      =================================================== */}

      <div
        className="
          flex
          min-w-0
          items-center
          justify-between
          gap-2

          border-b
          border-[#e6e2d6]/70

          px-2.5
          py-2

          min-[375px]:px-3
          min-[375px]:py-2.5

          sm:px-4
          sm:py-3

          lg:px-5
        "
      >
        {/* LEFT */}
        <div
          className="
            flex
            min-w-0
            items-center
            gap-1.5
          "
        >
          <span
            aria-hidden="true"
            className="
              flex
              h-5
              w-5
              shrink-0
              items-center
              justify-center

              rounded-md

              bg-[#d4af37]/15

              text-[#8c6818]

              sm:h-6
              sm:w-6
              sm:rounded-lg
            "
          >
            <i
              className="
                bi
                bi-geo-alt-fill
                text-[8px]

                sm:text-[10px]
              "
            />
          </span>

          <span
            className="
              min-w-0
              truncate

              text-[8px]
              font-black
              uppercase
              tracking-[0.15em]

              text-[#8c6818]

              min-[375px]:text-[9px]

              sm:text-[10px]
              sm:tracking-[0.18em]
            "
          >
            <span className="min-[375px]:hidden">
              Path
            </span>

            <span className="hidden min-[375px]:inline">
              Navigation Path
            </span>
          </span>
        </div>

        {/* RIGHT */}
        <span
          className="
            inline-flex
            shrink-0
            items-center
            gap-1

            rounded-full

            border
            border-[#d4af37]/30

            bg-[#f8f6ef]

            px-1.5
            py-0.5

            text-[8px]
            font-black
            tabular-nums

            text-[#8c6818]

            sm:gap-1.5
            sm:px-2.5
            sm:py-1
            sm:text-[10px]
          "
        >
          <i
            className="
              bi
              bi-signpost-split
              text-[8px]

              sm:text-[9px]
            "
            aria-hidden="true"
          />

          <span>
            <span className="sm:hidden">
              {stepIndex + 1}/3
            </span>

            <span className="hidden sm:inline">
              Step {stepIndex + 1}
              <span className="mx-0.5 text-[#8c6818]/50">
                /
              </span>
              3
            </span>
          </span>
        </span>
      </div>

      {/* ===================================================
          STEPPER TRACK

          GRID = no horizontal scrolling.

          This is the key responsive improvement.
      =================================================== */}

      <div
        className="
          relative
          w-full
          min-w-0

          px-2.5
          py-4

          min-[375px]:px-3

          sm:px-5
          sm:py-5

          lg:px-8
          lg:py-6

          xl:px-12

          2xl:px-20
        "
      >
        <ol
          className="
            grid
            w-full
            grid-cols-3
            items-start

            overflow-visible
          "
        >
          {steps.map((step, index) => {
            const isActive = index === stepIndex;
            const isCompleted = index < stepIndex;
            const isFuture = index > stepIndex;

            return (
              <StepItem
                key={step.id}
                index={index}
                icon={step.icon}
                label={step.label}
                shortLabel={step.shortLabel}
                active={isActive}
                completed={isCompleted}
                future={isFuture}
                canNavigate={canNavigate(step.id)}
                onClick={() =>
                  handleChangeLevel(step.id)
                }
                isLast={index === steps.length - 1}
              />
            );
          })}
        </ol>
      </div>

      {/* ===================================================
          BOTTOM PROGRESS
      =================================================== */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          bottom-0
          left-0
          z-20

          h-0.5
          w-full

          overflow-hidden

          bg-[#e6e2d6]/60

          sm:h-[3px]
        "
      >
        <div
          className="
            h-full
            rounded-r-full

            bg-gradient-to-r
            from-[#8c6818]
            via-[#d4af37]
            to-[#e6c85c]

            shadow-[0_0_8px_rgba(212,175,55,0.35)]

            transition-[width]
            duration-500
            ease-out

            motion-reduce:transition-none
          "
          style={{
            width: `${progressPercent}%`,
          }}
        />
      </div>
    </nav>
  );
};

/* =========================================================
   STEP ITEM
========================================================= */

const StepItem = ({
  index,
  icon,
  label,
  shortLabel,
  active,
  completed,
  future,
  canNavigate,
  onClick,
  isLast,
}) => {
  const clickable = canNavigate && !active;

  return (
    <li
      className="
        relative
        min-w-0
      "
    >
      {/* ===================================================
          CONNECTOR

          Drawn behind nodes.

          Base:
            320px → very compact

          Larger:
            more breathing room
      =================================================== */}

      {!isLast && (
        <span
          aria-hidden="true"
          className="
            pointer-events-none
            absolute
            left-[calc(50%+15px)]
            right-[calc(-50%+15px)]
            top-[15px]
            z-0

            h-[2px]

            overflow-hidden
            rounded-full

            bg-[#e6e2d6]

            min-[375px]:left-[calc(50%+16px)]
            min-[375px]:right-[calc(-50%+16px)]

            sm:left-[calc(50%+19px)]
            sm:right-[calc(-50%+19px)]
            sm:top-[19px]
            sm:h-[3px]

            lg:left-[calc(50%+22px)]
            lg:right-[calc(-50%+22px)]
            lg:top-[22px]
          "
        >
          <span
            className={`
              absolute
              inset-0
              origin-left

              rounded-full

              bg-gradient-to-r
              from-[#8c6818]
              via-[#d4af37]
              to-[#e6c85c]

              transition-transform
              duration-500
              ease-out

              motion-reduce:transition-none

              ${
                completed
                  ? "scale-x-100"
                  : "scale-x-0"
              }
            `}
          />
        </span>
      )}

      {/* ===================================================
          NODE AREA
      =================================================== */}

      <div
        className="
          relative
          z-10

          flex
          min-w-0
          flex-col
          items-center
        "
      >
        <button
          type="button"
          onClick={onClick}
          disabled={!clickable}
          aria-current={
            active ? "step" : undefined
          }
          aria-disabled={
            !clickable ? "true" : undefined
          }
          aria-label={`${label}${
            active
              ? " — current step"
              : completed
              ? " — completed"
              : future
              ? " — upcoming"
              : ""
          }`}
          title={label}
          className={`
            group/step
            relative
            flex
            shrink-0
            items-center
            justify-center

            rounded-full
            border

            transition-[transform,background-color,border-color,box-shadow]
            duration-200
            ease-out

            focus-visible:outline-none
            focus-visible:ring-2
            focus-visible:ring-[#d4af37]
            focus-visible:ring-offset-2

            motion-reduce:transition-none

            ${
              active
                ? `
                  h-8
                  w-8

                  border-[#071d49]

                  bg-gradient-to-br
                  from-[#071d49]
                  via-[#0b2c68]
                  to-[#071d49]

                  text-[#d4af37]

                  shadow-[0_5px_16px_rgba(7,29,73,0.24),
                           0_0_0_3px_rgba(212,175,55,0.14)]

                  min-[375px]:h-9
                  min-[375px]:w-9

                  sm:h-10
                  sm:w-10

                  lg:h-11
                  lg:w-11

                  motion-safe:hover:scale-[1.03]
                `
                : completed
                ? `
                  h-8
                  w-8

                  border-[#d4af37]/45

                  bg-[#fbf4d8]

                  text-[#8c6818]

                  shadow-[0_3px_10px_rgba(212,175,55,0.14)]

                  min-[375px]:h-9
                  min-[375px]:w-9

                  sm:h-10
                  sm:w-10

                  lg:h-11
                  lg:w-11

                  ${
                    clickable
                      ? `
                        motion-safe:hover:-translate-y-0.5
                        motion-safe:hover:border-[#d4af37]
                        motion-safe:hover:shadow-[0_5px_14px_rgba(212,175,55,0.20)]
                      `
                      : ""
                  }
                `
                : `
                  h-8
                  w-8

                  border-[#e6e2d6]

                  bg-white

                  text-[#999999]

                  shadow-[0_2px_6px_rgba(7,21,47,0.035)]

                  min-[375px]:h-9
                  min-[375px]:w-9

                  sm:h-10
                  sm:w-10

                  lg:h-11
                  lg:w-11

                  ${
                    clickable
                      ? `
                        motion-safe:hover:-translate-y-0.5
                        motion-safe:hover:border-[#d4af37]/50
                        motion-safe:hover:bg-[#f8f6ef]
                        motion-safe:hover:text-[#8c6818]
                        motion-safe:hover:shadow-[0_5px_12px_rgba(7,21,47,0.07)]
                      `
                      : `
                        opacity-75
                      `
                  }
                `
            }
          `}
        >
          {/* =================================================
              ACTIVE OUTER RING

              Small and cheap.
              No blur.
          ================================================= */}

          {active && (
            <span
              aria-hidden="true"
              className="
                pointer-events-none
                absolute
                -inset-1

                rounded-full

                border
                border-[#d4af37]/35

                motion-safe:animate-seller-alert-pulse
                motion-reduce:animate-none
              "
            />
          )}

          {/* =================================================
              ICON
          ================================================= */}

          <i
            className={`
              bi
              ${icon}

              relative
              z-10

              text-[11px]

              min-[375px]:text-[12px]

              sm:text-[13px]

              lg:text-[14px]

              transition-transform
              duration-200
              ease-out

              motion-safe:group-hover/step:scale-110
              motion-safe:group-hover/step:rotate-3

              motion-reduce:transition-none
            `}
            aria-hidden="true"
          />

          {/* =================================================
              COMPLETED CHECK
          ================================================= */}

          {completed && (
            <span
              aria-hidden="true"
              className="
                absolute
                -right-0.5
                -top-0.5
                z-20

                flex
                h-3
                w-3
                items-center
                justify-center

                rounded-full

                bg-[#d4af37]

                text-[#071d49]

                ring-2
                ring-white

                sm:h-3.5
                sm:w-3.5

                lg:h-4
                lg:w-4
              "
            >
              <i
                className="
                  bi
                  bi-check
                  text-[7px]

                  sm:text-[8px]

                  lg:text-[9px]
                "
              />
            </span>
          )}

          {/* =================================================
              ACTIVE STATUS DOT

              Only a tiny dot.
              Does NOT cover the icon.
          ================================================= */}

          {active && (
            <span
              aria-hidden="true"
              className="
                absolute
                -right-0.5
                -top-0.5
                z-20

                h-2
                w-2

                rounded-full

                bg-[#e6c85c]

                ring-2
                ring-[#071d49]

                motion-safe:animate-seller-status-pulse
                motion-reduce:animate-none

                sm:h-2.5
                sm:w-2.5
              "
            />
          )}
        </button>

        {/* ===================================================
            LABEL AREA

            320px:
              hidden

            375px:
              short label

            640px:
              full label
        =================================================== */}

        <div
          className="
            mt-1.5
            flex
            min-w-0
            max-w-full
            flex-col
            items-center

            sm:mt-2

            lg:mt-2.5
          "
        >
          {/* SHORT LABEL — 375 → 639 */}
          <span
            className={`
              hidden
              min-w-0
              max-w-[72px]
              truncate

              text-center

              text-[8px]
              font-black
              leading-3

              min-[375px]:block
              min-[480px]:max-w-[100px]
              min-[480px]:text-[9px]

              sm:hidden

              ${
                active
                  ? "text-[#071d49]"
                  : completed
                  ? "text-[#8c6818]"
                  : "text-[#888888]"
              }
            `}
          >
            {shortLabel}
          </span>

          {/* FULL LABEL — 640+ */}
          <span
            className={`
              hidden
              min-w-0
              max-w-[150px]
              truncate

              text-center

              text-[10px]
              font-black
              leading-4

              sm:block

              md:max-w-[190px]
              md:text-[11px]

              lg:max-w-[260px]
              lg:text-xs

              xl:max-w-[340px]

              2xl:max-w-[420px]

              ${
                active
                  ? "text-[#071d49]"
                  : completed
                  ? "text-[#8c6818]"
                  : "text-[#777777]"
              }
            `}
          >
            {label}
          </span>

          {/* STATUS — 640+ */}
          <span
            className={`
              mt-0.5
              hidden

              text-[8px]
              font-semibold
              uppercase
              tracking-[0.12em]

              sm:block
              sm:text-[8px]

              lg:text-[9px]

              ${
                active
                  ? "text-[#8c6818]"
                  : completed
                  ? "text-[#8c6818]/70"
                  : "text-[#999999]/70"
              }
            `}
          >
            {active
              ? "Current"
              : completed
              ? "Visited"
              : "Upcoming"}
          </span>
        </div>
      </div>
    </li>
  );
};

/* =========================================================
   MEMOIZED EXPORT

   Prevents this component from rendering again when
   parent rerenders but breadcrumb props remain unchanged.
========================================================= */

const MemoizedCategoryBreadcrumb = React.memo(
  CategoryBreadcrumb
);

MemoizedCategoryBreadcrumb.displayName =
  "CategoryBreadcrumb";

export default MemoizedCategoryBreadcrumb;