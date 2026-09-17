"use strict";

import React, { memo } from "react";

/* =========================================================
   SJR CROWNIA — CATEGORY LOADING
   ---------------------------------------------------------
   PERFORMANCE-FIRST VERSION
   ---------------------------------------------------------
   • Lightweight royal loading state
   • Minimal DOM
   • One shimmer animation
   • One progress animation
   • No blur filters
   • No orbit animations
   • No infinite floating elements
   • No multiple pulse animations
   • Transform/opacity based motion
   • Responsive: 320px → 4K+
========================================================= */

/* =========================================================
   LOCAL ANIMATION STYLES
   ---------------------------------------------------------
   Kept small and GPU-friendly.
========================================================= */

const LOADING_STYLES = `
  @keyframes crownia-shimmer {
    0% {
      transform: translateX(-120%);
    }

    100% {
      transform: translateX(220%);
    }
  }

  @keyframes crownia-progress {
    0% {
      transform: scaleX(0.08);
    }

    45% {
      transform: scaleX(0.58);
    }

    75% {
      transform: scaleX(0.84);
    }

    100% {
      transform: scaleX(0.96);
    }
  }

  @keyframes crownia-dot {
    0%,
    100% {
      opacity: 0.25;
    }

    50% {
      opacity: 1;
    }
  }
`;

/* =========================================================
   SHIMMER
========================================================= */

const Shimmer = memo(function Shimmer({
  className = "",
  duration = "1.8s",
}) {
  return (
    <span
      aria-hidden="true"
      className={`
        pointer-events-none
        absolute
        inset-y-0
        -left-1/2
        w-1/2
        bg-gradient-to-r
        from-transparent
        via-white/65
        to-transparent
        motion-reduce:hidden
        ${className}
      `}
      style={{
        animation: `crownia-shimmer ${duration} ease-in-out infinite`,
      }}
    />
  );
});

/* =========================================================
   SATELLITE NODE
========================================================= */

const SatelliteNode = memo(function SatelliteNode({
  position,
  icon,
  label,
}) {
  const positionClass =
    position === "top"
      ? "left-1/2 top-0 -translate-x-1/2"
      : position === "bottom-left"
      ? "bottom-0 left-0"
      : "bottom-0 right-0";

  return (
    <span
      aria-hidden="true"
      title={label}
      className={`
        pointer-events-none
        absolute
        z-20
        flex
        h-8
        w-8
        items-center
        justify-center

        rounded-full

        border
        border-[#d4af37]/35

        bg-white

        text-[#8c6818]

        shadow-[0_4px_10px_rgba(7,21,47,0.07)]

        ${positionClass}

        min-[375px]:h-9
        min-[375px]:w-9

        sm:h-10
        sm:w-10
      `}
    >
      <i
        className={`
          bi
          ${icon}
          text-[10px]

          min-[375px]:text-[11px]

          sm:text-xs
        `}
      />
    </span>
  );
});

/* =========================================================
   SKELETON CARD
========================================================= */

const SkeletonCard = memo(function SkeletonCard() {
  return (
    <div
      aria-hidden="true"
      className="
        flex
        min-w-0
        items-center
        gap-2.5

        rounded-xl

        border
        border-[#e6e2d6]

        bg-white

        p-2.5

        sm:gap-3
        sm:rounded-2xl
        sm:p-3
      "
    >
      {/* ICON */}

      <span
        className="
          relative
          h-9
          w-9
          shrink-0

          overflow-hidden

          rounded-lg

          bg-[#f8f6ef]

          ring-1
          ring-inset
          ring-[#e6e2d6]/60

          sm:h-10
          sm:w-10

          lg:h-11
          lg:w-11
        "
      >
        <Shimmer duration="2.2s" />

        <span
          aria-hidden="true"
          className="
            absolute
            right-1
            top-1
            h-1
            w-1
            rounded-full
            bg-[#d4af37]/60
          "
        />
      </span>

      {/* TEXT */}

      <div className="min-w-0 flex-1 space-y-1.5">
        <span
          className="
            relative
            block
            h-2.5
            w-3/4
            overflow-hidden
            rounded-full
            bg-[#f0ecdf]
          "
        >
          <Shimmer duration="2.2s" />
        </span>

        <span
          className="
            relative
            block
            h-2
            w-1/2
            overflow-hidden
            rounded-full
            bg-[#f0ecdf]
          "
        >
          <Shimmer duration="2.2s" />
        </span>
      </div>

      {/* BADGE */}

      <span
        className="
          relative
          h-5
          w-10
          shrink-0
          overflow-hidden
          rounded-full
          bg-[#f0ecdf]

          sm:h-6
          sm:w-12
        "
      >
        <Shimmer duration="2.2s" />
      </span>
    </div>
  );
});

/* =========================================================
   CENTER EMBLEM
========================================================= */

const CenterEmblem = memo(function CenterEmblem() {
  return (
    <div
      className="
        relative
        z-10
        flex
        h-14
        w-14
        items-center
        justify-center
        overflow-hidden
        rounded-2xl

        bg-gradient-to-br
        from-[#071d49]
        to-[#0b2c68]

        text-[#d4af37]

        shadow-[0_8px_20px_rgba(7,29,73,0.20)]

        ring-1
        ring-inset
        ring-[#d4af37]/35

        min-[375px]:h-16
        min-[375px]:w-16

        sm:h-[4.5rem]
        sm:w-[4.5rem]
        sm:rounded-3xl

        lg:h-20
        lg:w-20
      "
    >
      {/* SIMPLE INNER BORDER */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          inset-2
          rotate-45
          rounded-md
          border
          border-[#d4af37]/25

          sm:inset-2.5
        "
      />

      {/* ICON */}

      <i
        className="
          bi
          bi-diagram-3-fill
          relative
          z-10
          text-xl

          min-[375px]:text-2xl

          sm:text-3xl

          lg:text-4xl
        "
        aria-hidden="true"
      />

      {/* SMALL CORNERS */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          left-1
          top-1
          h-1
          w-1
          rounded-full
          bg-[#d4af37]/75
        "
      />

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          right-1
          top-1
          h-1
          w-1
          rounded-full
          bg-[#d4af37]/75
        "
      />

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          bottom-1
          left-1
          h-1
          w-1
          rounded-full
          bg-[#d4af37]/75
        "
      />

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          bottom-1
          right-1
          h-1
          w-1
          rounded-full
          bg-[#d4af37]/75
        "
      />
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryLoading = () => {
  return (
    <section
      role="status"
      aria-live="polite"
      aria-label="Loading categories"
      className="
        relative
        isolate
        flex
        min-h-[320px]
        w-full
        items-center
        justify-center
        overflow-hidden

        rounded-2xl

        border
        border-[#e6e2d6]

        bg-white

        px-3
        py-8

        min-[375px]:min-h-[340px]
        min-[375px]:px-4
        min-[375px]:py-9

        sm:min-h-[370px]
        sm:rounded-3xl
        sm:px-6
        sm:py-10

        md:min-h-[390px]
        md:px-8

        lg:min-h-[420px]
        lg:px-10
        lg:py-12

        xl:min-h-[440px]

        min-[1536px]:min-h-[460px]

        animate-seller-fade-in
        motion-reduce:animate-none
      "
    >
      {/* ===================================================
          LOCAL KEYFRAMES
      ==================================================== */}

      <style>{LOADING_STYLES}</style>

      {/* ===================================================
          TOP GOLD LINE
      ==================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          inset-x-0
          top-0
          h-px
          bg-gradient-to-r
          from-transparent
          via-[#d4af37]
          to-transparent
        "
      />

      {/* ===================================================
          CONTENT
      ==================================================== */}

      <div
        className="
          relative
          z-10
          flex
          w-full
          max-w-md
          flex-col
          items-center
          text-center

          min-[1536px]:max-w-lg
        "
      >
        {/* =================================================
            CONSTELLATION
        ================================================= */}

        <div
          className="
            relative
            mb-4
            flex
            h-32
            w-32
            shrink-0
            items-center
            justify-center

            min-[375px]:h-36
            min-[375px]:w-36

            sm:mb-5
            sm:h-44
            sm:w-44

            lg:h-52
            lg:w-52
          "
        >
          {/* OUTER STATIC RING */}

          <span
            aria-hidden="true"
            className="
              pointer-events-none
              absolute
              inset-0
              rounded-full
              border
              border-dashed
              border-[#d4af37]/25
            "
          />

          {/* INNER STATIC RING */}

          <span
            aria-hidden="true"
            className="
              pointer-events-none
              absolute
              inset-4
              rounded-full
              border
              border-[#071d49]/10

              sm:inset-5
            "
          />

          {/* SIMPLE GOLD DOTS */}

          <span
            aria-hidden="true"
            className="
              pointer-events-none
              absolute
              left-1/2
              top-0
              h-1.5
              w-1.5
              -translate-x-1/2
              -translate-y-1/2
              rounded-full
              bg-[#d4af37]

              sm:h-2
              sm:w-2
            "
          />

          <span
            aria-hidden="true"
            className="
              pointer-events-none
              absolute
              bottom-0
              left-1/2
              h-1.5
              w-1.5
              -translate-x-1/2
              translate-y-1/2
              rounded-full
              bg-[#8c6818]
            "
          />

          {/* CENTER */}

          <CenterEmblem />

          {/* SATELLITES */}

          <SatelliteNode
            position="top"
            icon="bi-grid-3x3-gap-fill"
            label="Categories"
          />

          <SatelliteNode
            position="bottom-left"
            icon="bi-diagram-2-fill"
            label="Subcategories"
          />

          <SatelliteNode
            position="bottom-right"
            icon="bi-diagram-3-fill"
            label="Sub-subcategories"
          />
        </div>

        {/* =================================================
            STATUS
        ================================================= */}

        <span
          className="
            inline-flex
            max-w-full
            items-center
            gap-1.5

            rounded-full

            border
            border-[#d4af37]/25

            bg-[#f8f6ef]

            px-2.5
            py-1.5

            text-[8px]
            font-black
            uppercase
            tracking-[0.13em]

            text-[#8c6818]

            sm:px-3
            sm:text-[9px]

            lg:text-[10px]
          "
        >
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
            Preparing catalog
          </span>
        </span>

        {/* =================================================
            TITLE
        ================================================= */}

        <h3
          className="
            mt-3
            flex
            items-baseline
            justify-center
            gap-0.5

            max-w-full
            px-2

            text-lg
            font-black
            leading-tight
            tracking-tight

            text-[#071d49]

            min-[375px]:text-xl

            sm:mt-3.5
            sm:text-2xl

            lg:text-[1.6rem]
          "
        >
          <span>Loading categories</span>

          <span
            aria-hidden="true"
            className="
              inline-flex
              gap-0.5
            "
          >
            {[0, 1, 2].map((index) => (
              <span
                key={index}
                className="
                  inline-block
                  motion-reduce:opacity-100
                "
                style={{
                  animation: `crownia-dot 1.4s ease-in-out ${
                    index * 180
                  }ms infinite`,
                }}
              >
                .
              </span>
            ))}
          </span>
        </h3>

        {/* =================================================
            DESCRIPTION
        ================================================= */}

        <p
          className="
            mt-1
            max-w-[290px]
            px-2

            text-[10px]
            font-medium
            leading-5

            text-[#666666]

            min-[375px]:max-w-sm
            min-[375px]:text-[11px]

            sm:mt-1.5
            sm:text-xs

            lg:text-sm
          "
        >
          Please wait while your category hierarchy is
          being loaded.
        </p>

        {/* =================================================
            PROGRESS
        ================================================= */}

        <div
          className="
            mt-4
            w-full
            max-w-[240px]

            min-[375px]:max-w-[270px]

            sm:mt-5
            sm:max-w-[320px]

            lg:max-w-[360px]
          "
        >
          {/* TRACK */}

          <div
            className="
              relative
              h-1
              w-full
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
              aria-hidden="true"
              className="
                absolute
                inset-y-0
                left-0
                w-full
                origin-left
                rounded-full

                bg-gradient-to-r
                from-[#8c6818]
                via-[#d4af37]
                to-[#e6c85c]

                motion-reduce:transform-none
              "
              style={{
                animation:
                  "crownia-progress 2.8s ease-in-out infinite",
              }}
            />
          </div>

          {/* LABEL */}

          <div
            className="
              mt-1.5
              flex
              items-center
              justify-between
              gap-2

              text-[8px]
              font-black
              uppercase
              tracking-[0.12em]

              text-[#8c6818]

              sm:text-[9px]
            "
          >
            <span className="inline-flex min-w-0 items-center gap-1">
              <i
                className="bi bi-hourglass-split text-[9px]"
                aria-hidden="true"
              />

              <span className="truncate">
                Fetching data
              </span>
            </span>

            <span className="inline-flex shrink-0 items-center gap-1">
              <i
                className="bi bi-lightning-charge-fill text-[9px]"
                aria-hidden="true"
              />

              Live
            </span>
          </div>
        </div>

        {/* =================================================
            SKELETON PREVIEW
        ================================================= */}

        <div
          aria-hidden="true"
          className="
            mt-4
            w-full
            max-w-[300px]
            space-y-2

            min-[375px]:max-w-[320px]

            sm:mt-5
            sm:max-w-[340px]
            sm:space-y-2.5
          "
        >
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>

        {/* =================================================
            SECURITY
        ================================================= */}

        <div
          className="
            mt-4
            flex
            max-w-full
            items-center
            justify-center
            gap-1.5
            px-2

            text-[8px]
            font-semibold

            text-[#666666]

            min-[375px]:text-[9px]

            sm:mt-5
            sm:text-[10px]
          "
        >
          <i
            className="
              bi
              bi-shield-check
              shrink-0
              text-[#8c6818]
            "
            aria-hidden="true"
          />

          <span className="truncate">
            Securely fetching category data
          </span>
        </div>
      </div>

      {/* ===================================================
          BOTTOM GOLD ACCENT
      ==================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          bottom-0
          left-1/2
          h-px
          w-14
          -translate-x-1/2

          bg-gradient-to-r
          from-transparent
          via-[#d4af37]/60
          to-transparent

          min-[375px]:w-16

          sm:w-24

          lg:w-32

          xl:w-40
        "
      />
    </section>
  );
};

export default memo(CategoryLoading);