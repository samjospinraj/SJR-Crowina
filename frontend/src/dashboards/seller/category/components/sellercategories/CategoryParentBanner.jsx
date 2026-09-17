"use strict";

import React, { memo, useMemo } from "react";

/* =========================================================
   SJR CROWNIA — CATEGORY PARENT BANNER
   ---------------------------------------------------------
   PERFORMANCE OPTIMIZED
   ---------------------------------------------------------
   • No blur filters
   • No backdrop blur
   • No orbiting animation
   • No infinite underline animation
   • No continuous title shimmer
   • No animated pulse rings
   • No shine sweep layers
   • Specific CSS transitions only
   • Memoized subcomponents
   • Minimal DOM
   • Responsive 320px → 4K+
========================================================= */

const LEVEL_CONFIG = {
  subcategories: {
    label: "Subcategories of",
    icon: "bi-grid-3x3-gap-fill",
    level: "Level 2",
    step: 1,
  },

  subsubcategories: {
    label: "Sub-subcategories of",
    icon: "bi-diagram-2-fill",
    level: "Level 3",
    step: 2,
  },
};

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryParentBanner = ({
  activeLevel,
  currentParentName = "",
}) => {
  /* =======================================================
     ROOT LEVEL
  ======================================================= */

  if (activeLevel === "categories") {
    return null;
  }

  /* =======================================================
     LEVEL CONFIG
  ======================================================= */

  const config =
    LEVEL_CONFIG[activeLevel] || LEVEL_CONFIG.subcategories;

  const parentName =
    typeof currentParentName === "string" &&
    currentParentName.trim()
      ? currentParentName.trim()
      : "Selected parent";

  const currentStep = config.step;

  return (
    <section
      aria-label={`Current parent: ${parentName}`}
      className="
        relative
        isolate
        w-full
        overflow-hidden

        border-y
        border-[#e6e2d6]

        bg-gradient-to-br
        from-[#fdfbf6]
        via-[#f8f6ef]
        to-[#fbf4d8]

        animate-seller-fade-in
        motion-reduce:animate-none
      "
    >
      {/* =====================================================
          TOP GOLD ACCENT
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
          LIGHTWEIGHT DECORATIVE ACCENT

          No blur.
          No animation.
      ====================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          -right-16
          top-1/2
          -z-10

          h-28
          w-28

          -translate-y-1/2

          rounded-full
          bg-[#d4af37]/[0.08]

          sm:-right-20
          sm:h-40
          sm:w-40

          lg:h-48
          lg:w-48
        "
      />

      {/* =====================================================
          ROYAL LEFT BORDER
      ====================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          inset-y-0
          left-0
          z-20

          w-[2px]

          bg-gradient-to-b
          from-[#8c6818]
          via-[#d4af37]
          to-[#e6c85c]
        "
      />

      {/* =====================================================
          COMPASS POINTER
      ====================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          left-4
          top-0
          z-30

          flex
          h-6
          w-6
          -translate-y-1/2

          items-center
          justify-center

          rounded-full

          border
          border-[#d4af37]/40

          bg-white

          text-[#8c6818]

          shadow-[0_3px_10px_rgba(212,175,55,0.18)]

          sm:left-5
        "
      >
        <i
          className="
            bi
            bi-compass
            text-[10px]

            sm:text-[11px]
          "
        />
      </span>

      {/* =====================================================
          CORNER TICKS
      ====================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          right-3
          top-3
          h-3
          w-3

          rounded-tr-md

          border-r
          border-t
          border-[#d4af37]/45
        "
      />

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          bottom-3
          right-3
          h-3
          w-3

          rounded-br-md

          border-r
          border-b
          border-[#d4af37]/45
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
          items-center
          gap-3

          px-4
          py-3.5

          min-[375px]:gap-3.5
          min-[375px]:py-4

          sm:gap-4
          sm:px-5
          sm:py-[1.125rem]

          md:px-6

          lg:gap-5
          lg:px-7
          lg:py-5

          xl:px-8

          2xl:px-10

          min-[2560px]:px-12
          min-[2560px]:py-6
        "
      >
        {/* ===================================================
            CREST
        ==================================================== */}

        <ParentCrest icon={config.icon} />

        {/* ===================================================
            TRAIL + HERO
        ==================================================== */}

        <div className="min-w-0 flex-1">
          {/* TRAIL LABEL */}

          <div
            className="
              flex
              min-w-0
              items-center
              gap-1.5

              sm:gap-2
            "
          >
            <span
              className="
                truncate
                text-[8px]
                font-black
                uppercase
                tracking-[0.16em]
                text-[#8c6818]

                min-[375px]:text-[9px]

                sm:text-[10px]
                sm:tracking-[0.18em]
              "
            >
              {config.label}
            </span>

            {/* DESKTOP TRAIL */}

            <HierarchyTrail currentStep={currentStep} />
          </div>

          {/* =================================================
              PARENT NAME
          ================================================== */}

          <div
            className="
              mt-0.5
              flex
              min-w-0
              items-center
              gap-2
            "
          >
            <strong
              className="
                block
                min-w-0
                max-w-[calc(100vw-140px)]
                truncate

                text-sm
                font-black
                leading-5
                text-[#071d49]

                min-[375px]:max-w-[calc(100vw-160px)]
                min-[375px]:text-[15px]

                sm:max-w-[520px]
                sm:leading-6

                md:max-w-[620px]

                lg:max-w-[760px]
                lg:text-base

                xl:max-w-[900px]

                2xl:max-w-[1100px]
              "
              title={parentName}
            >
              {parentName}
            </strong>

            {/* STATUS DOT */}

            <span
              aria-hidden="true"
              className="
                hidden
                h-1.5
                w-1.5
                shrink-0
                rounded-full
                bg-[#d4af37]

                min-[640px]:block
              "
            />
          </div>

          {/* =================================================
              GOLD UNDERLINE
          ================================================== */}

          <span
            aria-hidden="true"
            className="
              mt-1
              block
              h-[2px]
              w-12
              origin-left
              rounded-full

              bg-gradient-to-r
              from-[#8c6818]
              via-[#d4af37]
              to-transparent

              sm:w-16
              lg:w-20
            "
          />
        </div>

        {/* ===================================================
            DESKTOP LEVEL PILL
        ==================================================== */}

        <LevelPill
          level={config.level}
          currentStep={currentStep}
        />

        {/* ===================================================
            MOBILE LEVEL
        ==================================================== */}

        <MobileLevelPill step={currentStep} />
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
   PARENT CREST
========================================================= */

const ParentCrest = memo(function ParentCrest({ icon }) {
  return (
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

        lg:h-16
        lg:w-16
      "
    >
      {/* SMALL STATIC RING */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          -inset-1
          rounded-2xl
          border
          border-[#d4af37]/20

          sm:-inset-1.5
          sm:rounded-3xl
        "
      />

      {/* CREST */}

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

          shadow-[0_7px_18px_rgba(7,29,73,0.22)]

          ring-1
          ring-inset
          ring-[#d4af37]/30

          transition-transform
          duration-200

          hover:scale-[1.03]

          motion-reduce:transition-none
          motion-reduce:transform-none

          sm:rounded-2xl
        "
      >
        {/* STATIC INNER LIGHT */}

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

        <i
          className={`
            bi
            ${icon}

            relative
            z-10

            text-base

            transition-transform
            duration-150

            group-hover/crest:scale-105

            motion-reduce:transition-none
            motion-reduce:transform-none

            sm:text-lg

            lg:text-xl
          `}
          aria-hidden="true"
        />
      </div>
    </div>
  );
});

/* =========================================================
   HIERARCHY TRAIL
========================================================= */

const HierarchyTrail = memo(function HierarchyTrail({
  currentStep,
}) {
  return (
    <div
      className="
        hidden
        items-center
        gap-1

        min-[640px]:flex
      "
      aria-hidden="true"
    >
      <TrailDot completed />

      <TrailLine completed />

      <TrailDot
        completed={currentStep > 1}
        active={currentStep === 1}
      />

      <TrailLine completed={currentStep > 1} />

      <TrailDot active={currentStep === 2} />
    </div>
  );
});

/* =========================================================
   TRAIL DOT
========================================================= */

const TrailDot = memo(function TrailDot({
  completed = false,
  active = false,
}) {
  if (active) {
    return (
      <span
        className="
          flex
          h-4
          w-4
          shrink-0
          items-center
          justify-center

          rounded-full

          bg-[#d4af37]

          text-[#071d49]

          shadow-[0_0_6px_rgba(212,175,55,0.55)]
        "
      >
        <span
          aria-hidden="true"
          className="
            h-1.5
            w-1.5
            rounded-full
            bg-[#071d49]
          "
        />
      </span>
    );
  }

  if (completed) {
    return (
      <span
        className="
          flex
          h-4
          w-4
          shrink-0
          items-center
          justify-center

          rounded-full

          border
          border-[#d4af37]/45

          bg-[#fbf4d8]

          text-[#8c6818]
        "
      >
        <i
          className="
            bi
            bi-check2
            text-[8px]
          "
        />
      </span>
    );
  }

  return (
    <span
      className="
        h-4
        w-4
        shrink-0
        rounded-full
        border
        border-[#e6e2d6]
        bg-white
      "
    />
  );
});

/* =========================================================
   TRAIL LINE
========================================================= */

const TrailLine = memo(function TrailLine({
  completed = false,
}) {
  return (
    <span
      aria-hidden="true"
      className="
        h-[2px]
        w-6
        shrink-0
        overflow-hidden
        rounded-full
        bg-[#e6e2d6]

        sm:w-8
        lg:w-10
      "
    >
      <span
        className={`
          block
          h-full
          origin-left
          rounded-full

          bg-gradient-to-r
          from-[#8c6818]
          via-[#d4af37]
          to-[#e6c85c]

          transition-transform
          duration-300
          ease-out

          motion-reduce:transition-none

          ${completed ? "scale-x-100" : "scale-x-0"}
        `}
      />
    </span>
  );
});

/* =========================================================
   DESKTOP LEVEL PILL
========================================================= */

const LevelPill = memo(function LevelPill({
  level,
  currentStep,
}) {
  const steps = useMemo(
    () => [0, 1, 2],
    []
  );

  return (
    <span
      aria-label={`Hierarchy ${level}`}
      className="
        hidden
        shrink-0
        items-center
        gap-1.5

        rounded-full

        border
        border-[#d4af37]/35

        bg-white

        px-2.5
        py-1.5

        text-[9px]
        font-black
        uppercase
        tracking-[0.14em]
        text-[#8c6818]

        shadow-[0_3px_10px_rgba(212,175,55,0.14)]

        min-[640px]:inline-flex

        sm:px-3
        sm:py-2

        lg:text-[10px]
      "
    >
      {/* NUMBER */}

      <span
        aria-hidden="true"
        className="
          flex
          h-4
          w-4
          shrink-0
          items-center
          justify-center

          rounded-full

          bg-gradient-to-br
          from-[#d4af37]
          via-[#e6c85c]
          to-[#8c6818]

          text-[7px]
          font-black
          text-[#071d49]

          sm:h-5
          sm:w-5
        "
      >
        {currentStep + 1}
      </span>

      <span className="whitespace-nowrap">
        {level}
      </span>

      {/* STEPS */}

      <span
        aria-hidden="true"
        className="
          ml-1
          hidden
          items-center
          gap-0.5

          lg:flex
        "
      >
        {steps.map((step) => {
          const isCurrent = step === currentStep;
          const isCompleted = step < currentStep;

          return (
            <span
              key={step}
              className={`
                h-1.5
                rounded-full

                ${
                  isCurrent
                    ? "w-4 bg-[#d4af37]"
                    : isCompleted
                    ? "w-2 bg-[#8c6818]/60"
                    : "w-1 bg-[#e6e2d6]"
                }
              `}
            />
          );
        })}
      </span>
    </span>
  );
});

/* =========================================================
   MOBILE LEVEL PILL
========================================================= */

const MobileLevelPill = memo(function MobileLevelPill({
  step,
}) {
  return (
    <span
      aria-label={`Hierarchy Level ${step + 1}`}
      className="
        flex
        h-7
        w-7
        shrink-0
        items-center
        justify-center

        rounded-full

        border
        border-[#d4af37]/35

        bg-white

        text-[9px]
        font-black
        text-[#8c6818]

        shadow-[0_3px_8px_rgba(212,175,55,0.12)]

        transition-transform
        duration-150

        hover:scale-105

        motion-reduce:transition-none
        motion-reduce:transform-none

        min-[375px]:h-8
        min-[375px]:w-8
        min-[375px]:text-[10px]

        sm:h-9
        sm:w-9

        min-[640px]:hidden
      "
    >
      {step + 1}
    </span>
  );
});

/* =========================================================
   EXPORT
========================================================= */

export default memo(CategoryParentBanner);