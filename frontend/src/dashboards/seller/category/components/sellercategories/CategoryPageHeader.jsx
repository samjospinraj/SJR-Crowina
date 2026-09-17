"use strict";

import React, { memo, useCallback } from "react";

/* =========================================================
   SJR CROWNIA — CATEGORY PAGE HEADER
   ---------------------------------------------------------
   PERFORMANCE VERSION
   ---------------------------------------------------------
   • GPU-light animations
   • No blur filters
   • No backdrop blur
   • No infinite background animation
   • No shine-sweep DOM layers
   • No moving connector animation
   • Specific transitions instead of transition-all
   • Stable callbacks
   • Memoized child components
   • Responsive 320px → 4K+
========================================================= */

/* =========================================================
   STATIC HELPERS
========================================================= */

const getAddLabel = (levelConfig) => {
  const value = levelConfig?.addLabel;

  return typeof value === "string" && value.trim()
    ? value.trim()
    : "Add Category";
};

/* =========================================================
   MAIN HEADER
========================================================= */

const CategoryPageHeader = ({
  levelConfig = {},
  onManagement,
  onAdd,
}) => {
  const addLabel = getAddLabel(levelConfig);

  const handleManagement = useCallback(() => {
    if (typeof onManagement === "function") {
      onManagement();
    }
  }, [onManagement]);

  const handleAdd = useCallback(() => {
    if (typeof onAdd === "function") {
      onAdd();
    }
  }, [onAdd]);

  return (
    <header
      className="
        relative
        isolate
        mb-5
        w-full
        overflow-hidden
        rounded-2xl
        border
        border-[#0b2c68]/60
        bg-gradient-to-br
        from-[#071d49]
        via-[#071d49]
        to-[#07152f]
        shadow-[0_12px_30px_rgba(7,21,47,0.18)]
        animate-seller-fade-up
        motion-reduce:animate-none

        sm:mb-6
        sm:rounded-3xl

        [content-visibility:auto]
      "
    >
      {/* =====================================================
          TOP GOLD LINE
      ====================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          inset-x-0
          top-0
          z-20
          h-[2px]
          bg-gradient-to-r
          from-transparent
          via-[#d4af37]
          to-transparent
        "
      />

      {/* =====================================================
          LIGHTWEIGHT AMBIENT ACCENTS
          No blur / no animation
      ====================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          -right-20
          -top-20
          -z-10
          h-48
          w-48
          rounded-full
          bg-[#d4af37]/[0.07]

          sm:h-64
          sm:w-64

          lg:h-80
          lg:w-80
        "
      />

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          -bottom-20
          -left-16
          -z-10
          h-44
          w-44
          rounded-full
          bg-white/[0.035]

          sm:h-60
          sm:w-60

          lg:h-72
          lg:w-72
        "
      />

      {/* =====================================================
          CORNER ORNAMENTS
      ====================================================== */}

      <CornerOrnament position="tl" delay="60ms" />
      <CornerOrnament position="tr" delay="120ms" />
      <CornerOrnament position="bl" delay="180ms" />
      <CornerOrnament position="br" delay="240ms" />

      {/* =====================================================
          CONTENT
      ====================================================== */}

      <div
        className="
          relative
          z-10
          mx-auto
          flex
          w-full
          max-w-[2560px]
          flex-col
          gap-4
          p-3.5

          min-[360px]:gap-4
          min-[360px]:p-4

          min-[375px]:gap-5
          min-[375px]:p-5

          sm:gap-6
          sm:p-6

          lg:flex-row
          lg:items-stretch
          lg:justify-between
          lg:gap-8
          lg:p-7

          xl:p-8

          2xl:px-10

          min-[2560px]:px-12
          min-[2560px]:py-9
        "
      >
        {/* ===================================================
            LEFT — TITLE BLOCK
        ==================================================== */}

        <div
          className="
            flex
            min-w-0
            flex-1
            flex-col

            lg:max-w-[calc(100%-380px)]
          "
        >
          {/* TOP ROW */}

          <div
            className="
              flex
              min-w-0
              items-center
              gap-2.5

              sm:gap-3
            "
          >
            {/* CROWN */}

            <span
              aria-hidden="true"
              className="
                relative
                flex
                h-10
                w-10
                shrink-0
                items-center
                justify-center
                overflow-hidden
                rounded-xl

                bg-gradient-to-br
                from-[#d4af37]
                via-[#e6c85c]
                to-[#8c6818]

                text-[#071d49]

                shadow-[0_6px_16px_rgba(212,175,55,0.24)]

                ring-1
                ring-inset
                ring-white/25

                sm:h-11
                sm:w-11
                sm:rounded-2xl

                lg:h-12
                lg:w-12
              "
            >
              <i
                className="
                  bi
                  bi-crown-fill
                  text-sm
                  sm:text-base
                  lg:text-lg
                "
              />
            </span>

            {/* EYEBROW */}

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
                  text-[9px]
                  font-black
                  uppercase
                  tracking-[0.18em]
                  text-[#d4af37]

                  sm:text-[10px]
                  sm:tracking-[0.20em]
                "
              >
                Category Management
              </span>

              <span
                aria-hidden="true"
                className="
                  hidden
                  h-1
                  w-1
                  shrink-0
                  rounded-full
                  bg-[#d4af37]/60

                  min-[480px]:block
                "
              />

              {/* SYSTEM STATUS */}

              <span
                className="
                  hidden
                  shrink-0
                  items-center
                  gap-1.5
                  rounded-full
                  border
                  border-white/10
                  bg-white/[0.05]
                  px-2
                  py-0.5
                  text-[8px]
                  font-black
                  uppercase
                  tracking-[0.14em]
                  text-white/70

                  min-[480px]:inline-flex

                  lg:text-[9px]
                "
              >
                <span
                  aria-hidden="true"
                  className="
                    h-1.5
                    w-1.5
                    rounded-full
                    bg-emerald-400
                    shadow-[0_0_6px_rgba(52,211,153,0.65)]
                  "
                />

                <span className="truncate">
                  System Online
                </span>
              </span>
            </div>
          </div>

          {/* TITLE */}

          <h1
            className="
              mt-2.5
              text-2xl
              font-black
              leading-[1.05]
              tracking-tight

              min-[375px]:text-3xl

              sm:mt-3
              sm:text-4xl

              lg:text-[2.4rem]

              xl:text-[2.75rem]
            "
          >
            <span
              className="
                bg-gradient-to-r
                from-white
                via-[#f5e8b3]
                to-[#d4af37]
                bg-clip-text
                text-transparent

                bg-[length:160%_100%]

                motion-safe:animate-[cmd-shimmer_7s_ease-in-out_infinite]
                motion-reduce:animate-none
              "
            >
              Category Empire
            </span>
          </h1>

          {/* DESCRIPTION */}

          <p
            className="
              mt-2
              max-w-xl
              text-[11px]
              font-medium
              leading-5
              text-white/65

              min-[375px]:text-xs

              sm:mt-3
              sm:text-sm
              sm:leading-6

              lg:max-w-2xl
            "
          >
            Command your full product hierarchy — from top-level
            categories down to sub-subcategories — all in one place.
          </p>

          {/* =================================================
              HIERARCHY FLOW
          ================================================== */}

          <div
            aria-label="
              Category hierarchy:
              Categories → Subcategories → Sub-subcategories
            "
            className="
              mt-4
              flex
              min-w-0
              flex-wrap
              items-center
              gap-1.5

              sm:mt-5
              sm:gap-2
            "
          >
            <FlowNode
              icon="bi-grid-3x3-gap-fill"
              label="Category"
              delay="0ms"
            />

            <FlowConnector />

            <FlowNode
              icon="bi-diagram-2-fill"
              label="Subcategory"
              delay="80ms"
            />

            <FlowConnector />

            <FlowNode
              icon="bi-diagram-3-fill"
              label="Sub-subcategory"
              delay="160ms"
            />
          </div>
        </div>

        {/* ===================================================
            RIGHT — ACTIONS + STATS
        ==================================================== */}

        <div
          className="
            flex
            w-full
            min-w-0
            flex-col
            gap-3

            lg:w-auto
            lg:shrink-0
            lg:justify-between
            lg:gap-4
            lg:min-w-[320px]
          "
        >
          {/* ACTION BUTTONS */}

          <div
            className="
              grid
              grid-cols-1
              gap-2

              min-[420px]:grid-cols-2

              sm:gap-2.5
            "
          >
            {/* MANAGEMENT */}

            <button
              type="button"
              onClick={handleManagement}
              aria-label="Open category management"
              className="
                group/mgmt
                inline-flex
                min-h-12
                w-full
                items-center
                justify-center
                gap-2
                rounded-xl
                border
                border-white/15
                bg-white/[0.07]
                px-3.5
                py-2.5
                text-[10px]
                font-bold
                text-white

                transition-[transform,background-color,border-color,box-shadow]
                duration-200
                ease-out

                hover:-translate-y-0.5
                hover:border-[#d4af37]/50
                hover:bg-white/[0.11]
                hover:shadow-[0_8px_20px_rgba(0,0,0,0.14)]

                active:translate-y-0
                active:scale-[0.985]

                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-[#d4af37]
                focus-visible:ring-offset-2
                focus-visible:ring-offset-[#071d49]

                motion-reduce:transition-none
                motion-reduce:transform-none

                min-[375px]:px-4

                sm:min-h-[52px]
                sm:px-5
                sm:text-xs
              "
            >
              <span
                className="
                  flex
                  h-7
                  w-7
                  shrink-0
                  items-center
                  justify-center
                  rounded-lg
                  bg-white/[0.08]

                  transition-transform
                  duration-200

                  group-hover/mgmt:scale-105

                  motion-reduce:transition-none
                  motion-reduce:transform-none
                "
              >
                <i
                  className="
                    bi
                    bi-sliders
                    text-sm
                    text-[#d4af37]
                  "
                  aria-hidden="true"
                />
              </span>

              <span className="min-w-0 truncate">
                Management
              </span>

              <i
                className="
                  bi
                  bi-arrow-up-right
                  ml-auto
                  shrink-0
                  text-[10px]
                  text-white/40

                  transition-[transform,color]
                  duration-200

                  group-hover/mgmt:translate-x-0.5
                  group-hover/mgmt:-translate-y-0.5
                  group-hover/mgmt:text-[#d4af37]

                  motion-reduce:transition-none
                  motion-reduce:transform-none
                "
                aria-hidden="true"
              />
            </button>

            {/* ADD */}

            <button
              type="button"
              onClick={handleAdd}
              aria-label={addLabel}
              className="
                group/add
                inline-flex
                min-h-12
                w-full
                items-center
                justify-center
                gap-2
                rounded-xl

                bg-gradient-to-br
                from-[#d4af37]
                via-[#e6c85c]
                to-[#8c6818]

                px-3.5
                py-2.5

                text-[10px]
                font-black
                text-[#071d49]

                ring-1
                ring-inset
                ring-white/30

                shadow-[0_8px_20px_rgba(212,175,55,0.25)]

                transition-[transform,box-shadow]
                duration-200
                ease-out

                hover:-translate-y-0.5
                hover:shadow-[0_10px_26px_rgba(212,175,55,0.34)]

                active:translate-y-0
                active:scale-[0.985]

                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-white
                focus-visible:ring-offset-2
                focus-visible:ring-offset-[#071d49]

                motion-reduce:transition-none
                motion-reduce:transform-none

                min-[375px]:px-4

                sm:min-h-[52px]
                sm:px-5
                sm:text-xs
              "
            >
              <span
                className="
                  flex
                  h-7
                  w-7
                  shrink-0
                  items-center
                  justify-center
                  rounded-lg
                  bg-[#071d49]/15

                  transition-transform
                  duration-200

                  group-hover/add:rotate-90
                  group-hover/add:scale-105

                  motion-reduce:transition-none
                  motion-reduce:transform-none
                "
              >
                <i
                  className="bi bi-plus-lg text-sm"
                  aria-hidden="true"
                />
              </span>

              <span className="min-w-0 truncate">
                {addLabel}
              </span>
            </button>
          </div>

          {/* =================================================
              STAT PILLARS
          ================================================== */}

          <div
            className="
              hidden
              grid-cols-3
              gap-2

              sm:grid
              sm:gap-2.5

              lg:gap-3
            "
          >
            <StatPillar
              icon="bi-grid-3x3-gap-fill"
              label="Categories"
              hint="Tier 1"
              delay="80ms"
            />

            <StatPillar
              icon="bi-diagram-2-fill"
              label="Subcategories"
              hint="Tier 2"
              delay="120ms"
            />

            <StatPillar
              icon="bi-diagram-3-fill"
              label="Sub-sub"
              hint="Tier 3"
              delay="160ms"
            />
          </div>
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
          w-16
          -translate-x-1/2
          bg-gradient-to-r
          from-transparent
          via-[#d4af37]/70
          to-transparent

          min-[375px]:w-20
          sm:w-28
          lg:w-40
          xl:w-52
        "
      />
    </header>
  );
};

/* =========================================================
   CORNER ORNAMENT
========================================================= */

const CornerOrnament = memo(function CornerOrnament({
  position,
  delay = "0ms",
}) {
  const positions = {
    tl: `
      left-3
      top-3
      border-l-2
      border-t-2
      rounded-tl-lg

      sm:left-4
      sm:top-4
      sm:h-6
      sm:w-6
    `,

    tr: `
      right-3
      top-3
      border-r-2
      border-t-2
      rounded-tr-lg

      sm:right-4
      sm:top-4
      sm:h-6
      sm:w-6
    `,

    bl: `
      bottom-3
      left-3
      border-l-2
      border-b-2
      rounded-bl-lg

      sm:bottom-4
      sm:left-4
      sm:h-6
      sm:w-6
    `,

    br: `
      bottom-3
      right-3
      border-r-2
      border-b-2
      rounded-br-lg

      sm:bottom-4
      sm:right-4
      sm:h-6
      sm:w-6
    `,
  };

  return (
    <span
      aria-hidden="true"
      style={{ animationDelay: delay }}
      className={`
        pointer-events-none
        absolute
        z-20
        h-5
        w-5
        border-[#d4af37]/55

        animate-seller-fade-in
        motion-reduce:animate-none

        ${positions[position] || ""}
      `}
    />
  );
});

/* =========================================================
   FLOW NODE
========================================================= */

const FlowNode = memo(function FlowNode({
  icon,
  label,
  delay = "0ms",
}) {
  return (
    <span
      style={{ animationDelay: delay }}
      className="
        inline-flex
        min-w-0
        items-center
        gap-1.5
        rounded-full
        border
        border-white/12
        bg-white/[0.06]
        px-2
        py-1
        text-[8px]
        font-black
        text-white

        transition-[transform,background-color,border-color]
        duration-150
        ease-out

        hover:-translate-y-0.5
        hover:border-[#d4af37]/40
        hover:bg-[#d4af37]/[0.08]

        motion-safe:animate-[seller-pop-in_0.35s_ease-out_both]
        motion-reduce:animate-none
        motion-reduce:transform-none

        sm:px-2.5
        sm:py-1.5
        sm:text-[10px]
      "
    >
      <i
        className={`
          bi
          ${icon}
          shrink-0
          text-[10px]
          text-[#d4af37]

          sm:text-[11px]
        `}
        aria-hidden="true"
      />

      <span className="truncate">
        {label}
      </span>
    </span>
  );
});

/* =========================================================
   FLOW CONNECTOR
========================================================= */

const FlowConnector = memo(function FlowConnector() {
  return (
    <span
      aria-hidden="true"
      className="
        inline-flex
        h-5
        w-3
        shrink-0
        items-center
        justify-center
        text-[#d4af37]/55

        sm:h-6
        sm:w-4
      "
    >
      <i
        className="
          bi
          bi-chevron-right
          text-[7px]

          sm:text-[8px]
        "
      />
    </span>
  );
});

/* =========================================================
   STAT PILLAR
========================================================= */

const StatPillar = memo(function StatPillar({
  icon,
  label,
  hint,
  delay = "0ms",
}) {
  return (
    <div
      style={{ animationDelay: delay }}
      className="
        group/stat
        relative
        flex
        flex-col
        items-center
        gap-1
        overflow-hidden
        rounded-xl
        border
        border-white/10
        bg-white/[0.04]
        px-2
        py-2

        transition-[transform,background-color,border-color]
        duration-200
        ease-out

        hover:-translate-y-0.5
        hover:border-[#d4af37]/35
        hover:bg-white/[0.07]

        motion-safe:animate-[seller-fade-up_0.4s_ease-out_both]
        motion-reduce:animate-none
        motion-reduce:transform-none

        sm:px-2.5
        sm:py-2.5

        lg:px-3
        lg:py-3
      "
    >
      {/* TOP GOLD LINE */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          inset-x-2
          top-0
          h-px
          bg-gradient-to-r
          from-transparent
          via-[#d4af37]/50
          to-transparent
        "
      />

      {/* ICON */}

      <span
        className="
          flex
          h-6
          w-6
          shrink-0
          items-center
          justify-center
          rounded-md
          bg-[#d4af37]/15
          text-[#d4af37]

          transition-transform
          duration-150

          group-hover/stat:scale-105

          motion-reduce:transition-none
          motion-reduce:transform-none

          sm:h-7
          sm:w-7
          sm:rounded-lg
        "
      >
        <i
          className={`
            bi
            ${icon}
            text-[10px]

            sm:text-xs
          `}
          aria-hidden="true"
        />
      </span>

      {/* LABEL */}

      <span
        className="
          max-w-full
          truncate
          text-[8px]
          font-black
          uppercase
          tracking-[0.12em]
          text-white/85

          sm:text-[9px]
          sm:tracking-[0.14em]
        "
      >
        {label}
      </span>

      {/* HINT */}

      <span
        className="
          inline-flex
          max-w-full
          items-center
          gap-1
          rounded-full
          bg-[#d4af37]/10
          px-1.5
          py-0.5
          text-[7px]
          font-bold
          uppercase
          tracking-wider
          text-[#d4af37]

          sm:text-[8px]
        "
      >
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

        <span className="truncate">
          {hint}
        </span>
      </span>
    </div>
  );
});

/* =========================================================
   EXPORT
========================================================= */

export default memo(CategoryPageHeader);