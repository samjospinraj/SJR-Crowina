"use strict";

import React, { memo } from "react";

/* =========================================================
   SJR CROWNIA — CATEGORY STATS
   ---------------------------------------------------------
   PERFORMANCE-FIRST "ROYAL OBSERVATORY"
   ---------------------------------------------------------
   PERFORMANCE
   • No blur filters
   • No backdrop blur
   • No infinite animations
   • No spinning ornaments
   • No shimmer loops
   • No floating elements
   • No key-based counter remount
   • No transition-all
   • Reduced DOM
   • React.memo
   • GPU-friendly transform/opacity
   • Only meaningful interaction animation

   RESPONSIVE
   320px  → 1 column
   480px  → 2 columns
   1024px → 4 columns
   1280px+ → larger spacing
   1920px+ → capped
   2560px+ → large-screen spacing
========================================================= */

const CategoryStats = memo(({ statistics = {} }) => {
  /* =========================================================
     SAFE NUMBER HELPER
  ========================================================= */

  const toNumber = (value) => {
    const number = Number(value);

    return Number.isFinite(number)
      ? Math.max(0, number)
      : 0;
  };

  /* =========================================================
     NORMALIZED STATISTICS
  ========================================================= */

  const categories = toNumber(statistics?.categories);

  const activeCategories = toNumber(
    statistics?.activeCategories
  );

  const subcategories = toNumber(
    statistics?.subcategories
  );

  const activeSubcategories = toNumber(
    statistics?.activeSubcategories
  );

  const subSubcategories = toNumber(
    statistics?.subSubcategories
  );

  const activeSubSubcategories = toNumber(
    statistics?.activeSubSubcategories
  );

  /* =========================================================
     ACTIVE PERCENTAGE
  ========================================================= */

  const activePercentage =
    categories > 0
      ? Math.min(
          100,
          Math.round(
            (activeCategories / categories) * 100
          )
        )
      : 0;

  /* =========================================================
     TILE DATA
  ========================================================= */

  const tiles = [
    {
      id: "categories",
      tier: "I",
      icon: "bi-grid-3x3-gap-fill",
      label: "Categories",
      value: categories,
      active: activeCategories,
      total: categories,
      subtitle: `${activeCategories.toLocaleString()} active`,
      hero: false,
    },

    {
      id: "subcategories",
      tier: "II",
      icon: "bi-diagram-2-fill",
      label: "Sub Categories",
      value: subcategories,
      active: activeSubcategories,
      total: subcategories,
      subtitle: `${activeSubcategories.toLocaleString()} active`,
      hero: false,
    },

    {
      id: "subsubcategories",
      tier: "III",
      icon: "bi-diagram-3-fill",
      label: "Sub Sub Categories",
      value: subSubcategories,
      active: activeSubSubcategories,
      total: subSubcategories,
      subtitle: `${activeSubSubcategories.toLocaleString()} active`,
      hero: false,
    },

    {
      id: "active",
      tier: "★",
      icon: "bi-check-circle-fill",
      label: "Active Categories",
      value: activeCategories,
      active: activeCategories,
      total: categories,
      subtitle: `${activePercentage}% of total`,
      hero: true,
    },
  ];

  return (
    <section
      aria-label="Category statistics"
      className="
        relative
        isolate

        mb-5
        w-full
        min-w-0
        overflow-hidden

        sm:mb-6

        lg:mb-7

        animate-seller-fade-in
        motion-reduce:animate-none
      "
    >
      {/* =====================================================
          LIGHTWEIGHT TOP ACCENT
      ====================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          left-0
          top-0

          h-px
          w-16

          bg-gradient-to-r
          from-[#d4af37]
          to-transparent

          sm:w-20

          lg:w-28
        "
      />

      {/* =====================================================
          HEADER
      ====================================================== */}

      <header
        className="
          relative
          z-10

          mb-3

          flex
          min-w-0
          flex-wrap
          items-center
          justify-between
          gap-3

          sm:mb-4
        "
      >
        {/* ===================================================
            LEFT — CREST + TITLE
        ==================================================== */}

        <div
          className="
            flex
            min-w-0
            items-center
            gap-2.5

            sm:gap-3
          "
        >
          {/* COMPASS CREST */}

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
              via-[#0b2c68]
              to-[#071d49]

              text-[#d4af37]

              shadow-[0_4px_12px_rgba(7,29,73,0.16)]

              ring-1
              ring-inset
              ring-[#d4af37]/30

              sm:h-10
              sm:w-10
              sm:rounded-2xl
            "
          >
            {/* STATIC INNER BORDER */}

            <span
              aria-hidden="true"
              className="
                pointer-events-none
                absolute
                inset-1.5

                rounded-lg

                border
                border-[#d4af37]/20

                sm:inset-2
                sm:rounded-xl
              "
            />

            <i
              className="
                bi
                bi-compass-fill

                relative
                z-10

                text-sm

                sm:text-base
              "
              aria-hidden="true"
            />
          </span>

          {/* TITLE */}

          <div className="min-w-0">
            <h2
              className="
                truncate

                text-xs
                font-black
                uppercase
                tracking-[0.10em]

                text-[#071d49]

                sm:text-sm
                sm:tracking-[0.12em]
              "
            >
              Category Observatory
            </h2>

            <p
              className="
                mt-0.5

                block
                min-w-0
                truncate

                text-[9px]
                font-medium

                text-[#666666]

                sm:text-[10px]
              "
            >
              Live overview of your hierarchy
            </p>
          </div>
        </div>

        {/* ===================================================
            LIVE PILL
        ==================================================== */}

        <span
          aria-label={`${activePercentage}% of categories are active`}
          className="
            inline-flex
            shrink-0
            items-center
            gap-1.5

            rounded-full

            border
            border-emerald-200

            bg-emerald-50

            px-2.5
            py-1

            text-[9px]
            font-black
            uppercase
            tracking-[0.14em]

            text-emerald-700

            sm:gap-2
            sm:px-3
            sm:py-1.5
            sm:text-[10px]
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

              bg-emerald-500
            "
          />

          <span className="tabular-nums">
            {activePercentage}% live
          </span>
        </span>
      </header>

      {/* =====================================================
          TILES GRID
      ====================================================== */}

      <div
        className="
          relative
          z-10

          grid
          w-full
          min-w-0

          grid-cols-1
          gap-3

          min-[480px]:grid-cols-2
          min-[480px]:gap-3.5

          md:gap-4

          lg:grid-cols-4
          lg:gap-4

          xl:gap-5

          2xl:gap-6

          min-[2560px]:gap-7
        "
      >
        {tiles.map((tile, index) => (
          <StatTile
            key={tile.id}
            tier={tile.tier}
            icon={tile.icon}
            label={tile.label}
            value={tile.value}
            active={tile.active}
            total={tile.total}
            subtitle={tile.subtitle}
            hero={tile.hero}
            delay={Math.min(index * 70, 210)}
          />
        ))}
      </div>

      {/* =====================================================
          BOTTOM ROYAL ACCENT
      ====================================================== */}

      <span
        aria-hidden="true"
        className="
          relative
          z-10

          mx-auto
          mt-3
          block

          h-px
          w-14

          bg-gradient-to-r
          from-transparent
          via-[#d4af37]/45
          to-transparent

          min-[375px]:w-16

          sm:mt-4
          sm:w-20

          lg:w-28

          xl:w-32
        "
      />
    </section>
  );
});

/* =========================================================
   STAT TILE
========================================================= */

const StatTile = memo(
  ({
    tier,
    icon,
    label,
    value,
    active,
    total,
    subtitle,
    hero = false,
    delay = 0,
  }) => {
    /* =======================================================
       SAFE VALUES
    ======================================================= */

    const safeValue = Number.isFinite(Number(value))
      ? Math.max(0, Number(value))
      : 0;

    const safeActive = Number.isFinite(Number(active))
      ? Math.max(0, Number(active))
      : 0;

    const safeTotal = Number.isFinite(Number(total))
      ? Math.max(0, Number(total))
      : 0;

    /* =======================================================
       DISPLAY
    ======================================================= */

    const valueText = safeValue.toLocaleString();

    /* =======================================================
       ACTIVE RATIO
    ======================================================= */

    const percent =
      safeTotal > 0
        ? Math.min(
            100,
            Math.max(
              0,
              (safeActive / safeTotal) * 100
            )
          )
        : 0;

    const percentLabel = `${Math.round(percent)}%`;

    return (
      <article
        aria-label={`${label}: ${valueText}, ${subtitle}`}
        style={{
          animationDelay: `${delay}ms`,
        }}
        className={`
          group/tile
          relative

          flex
          min-w-0
          min-h-[150px]

          flex-col

          overflow-hidden
          rounded-2xl

          p-3

          animate-seller-pop-in
          motion-reduce:animate-none

          transition-[transform,border-color,box-shadow]
          duration-200
          ease-out

          hover:-translate-y-1

          motion-reduce:transform-none
          motion-reduce:transition-none

          sm:min-h-[160px]
          sm:p-3.5

          lg:min-h-[168px]

          ${
            hero
              ? `
                border
                border-[#d4af37]/50

                bg-gradient-to-br
                from-[#fbf4d8]
                via-white
                to-[#f8f6ef]

                shadow-[0_7px_20px_rgba(212,175,55,0.14)]

                hover:border-[#d4af37]
                hover:shadow-[0_10px_24px_rgba(212,175,55,0.20)]
              `
              : `
                border
                border-[#e6e2d6]

                bg-white

                shadow-[0_5px_16px_rgba(7,21,47,0.045)]

                hover:border-[#d4af37]/50
                hover:shadow-[0_9px_22px_rgba(7,21,47,0.08)]
              `
          }
        `}
      >
        {/* ===================================================
            TOP GOLD LINE
        ==================================================== */}

        <span
          aria-hidden="true"
          className={`
            pointer-events-none

            absolute
            inset-x-0
            top-0

            h-[2px]

            ${
              hero
                ? `
                  bg-gradient-to-r
                  from-transparent
                  via-[#d4af37]
                  to-transparent
                `
                : `
                  origin-left
                  scale-x-0

                  bg-gradient-to-r
                  from-transparent
                  via-[#d4af37]
                  to-transparent

                  transition-transform
                  duration-300
                  ease-out

                  group-hover/tile:scale-x-100

                  motion-reduce:transition-none
                `
            }
          `}
        />

        {/* ===================================================
            HERO CROWN
            Static — no infinite animation
        ==================================================== */}

        {hero && (
          <span
            aria-hidden="true"
            className="
              pointer-events-none

              absolute
              left-1/2
              top-1

              z-20

              -translate-x-1/2

              text-[#8c6818]
            "
          >
            <i className="bi bi-crown-fill text-sm sm:text-base" />
          </span>
        )}

        {/* ===================================================
            TOP ROW
        ==================================================== */}

        <div
          className={`
            flex
            items-start
            justify-between
            gap-2

            ${hero ? "pt-1.5 sm:pt-2" : ""}
          `}
        >
          {/* =================================================
              ICON CREST
          ================================================== */}

          <span
            aria-hidden="true"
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

              transition-[transform]
              duration-200
              ease-out

              group-hover/tile:scale-105

              motion-reduce:transform-none
              motion-reduce:transition-none

              sm:h-10
              sm:w-10
              sm:rounded-2xl

              ${
                hero
                  ? `
                    bg-gradient-to-br
                    from-[#d4af37]
                    via-[#e6c85c]
                    to-[#8c6818]

                    text-[#071d49]

                    shadow-[0_5px_12px_rgba(212,175,55,0.28)]
                  `
                  : `
                    bg-gradient-to-br
                    from-[#071d49]
                    via-[#0b2c68]
                    to-[#071d49]

                    text-[#d4af37]

                    shadow-[0_5px_12px_rgba(7,29,73,0.16)]
                  `
              }
            `}
          >
            {/* SIMPLE INNER BORDER */}

            <span
              aria-hidden="true"
              className={`
                pointer-events-none

                absolute
                inset-1.5

                rounded-lg

                border

                sm:inset-2
                sm:rounded-xl

                ${
                  hero
                    ? "border-[#071d49]/20"
                    : "border-[#d4af37]/20"
                }
              `}
            />

            <i
              className={`
                bi
                ${icon}

                relative
                z-10

                text-sm

                transition-transform
                duration-200

                group-hover/tile:scale-110

                motion-reduce:transform-none
                motion-reduce:transition-none

                sm:text-base
              `}
              aria-hidden="true"
            />
          </span>

          {/* =================================================
              TIER BADGE
          ================================================== */}

          <span
            aria-hidden="true"
            className={`
              inline-flex

              h-6
              min-w-6

              shrink-0

              items-center
              justify-center

              rounded-full

              px-1.5

              text-[9px]
              font-black
              tracking-wider

              transition-transform
              duration-200

              group-hover/tile:scale-105

              motion-reduce:transform-none
              motion-reduce:transition-none

              sm:h-7
              sm:min-w-7
              sm:text-[10px]

              ${
                hero
                  ? `
                    bg-[#071d49]
                    text-[#d4af37]

                    shadow-[0_2px_8px_rgba(7,29,73,0.22)]
                  `
                  : `
                    bg-[#f8f6ef]
                    text-[#8c6818]

                    ring-1
                    ring-inset
                    ring-[#e6e2d6]
                  `
              }
            `}
          >
            {tier}
          </span>
        </div>

        {/* ===================================================
            COUNTER
        ==================================================== */}

        <div className="mt-3 flex min-w-0 items-baseline">
          <strong
            className={`
              text-2xl
              font-black
              leading-none
              tabular-nums

              sm:text-[1.75rem]

              xl:text-3xl

              ${
                hero
                  ? "text-[#8c6818]"
                  : "text-[#071d49]"
              }
            `}
          >
            {valueText}
          </strong>
        </div>

        {/* ===================================================
            LABEL
        ==================================================== */}

        <span
          className="
            mt-1

            block
            min-w-0
            truncate

            text-[10px]
            font-black
            uppercase
            tracking-[0.14em]

            text-[#666666]

            sm:text-[11px]
          "
        >
          {label}
        </span>

        {/* ===================================================
            SUBTITLE
        ==================================================== */}

        <span
          className={`
            mt-0.5

            block
            min-w-0
            truncate

            text-[10px]
            font-semibold
            tabular-nums

            sm:text-[11px]

            ${
              hero
                ? "text-[#8c6818]"
                : "text-[#666666]/80"
            }
          `}
        >
          {subtitle}
        </span>

        {/* ===================================================
            RATIO BAR
        ==================================================== */}

        <div
          className="
            mt-auto

            flex
            min-w-0
            items-center
            gap-2

            pt-3
          "
        >
          {/* TRACK */}

          <span
            aria-hidden="true"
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
              ring-[#e6e2d6]/70
            "
          >
            {/* FILL */}

            <span
              className={`
                absolute
                inset-y-0
                left-0

                rounded-full

                transition-[width]
                duration-500
                ease-out

                motion-reduce:transition-none

                ${
                  hero
                    ? `
                      bg-gradient-to-r
                      from-[#8c6818]
                      via-[#d4af37]
                      to-[#e6c85c]
                    `
                    : `
                      bg-gradient-to-r
                      from-[#071d49]
                      via-[#0b2c68]
                      to-[#d4af37]
                    `
                }
              `}
              style={{
                width: `${percent}%`,
              }}
            />
          </span>

          {/* PERCENTAGE */}

          <span
            aria-hidden="true"
            className={`
              shrink-0

              text-[9px]
              font-black
              tabular-nums

              sm:text-[10px]

              ${
                hero
                  ? "text-[#8c6818]"
                  : "text-[#071d49]"
              }
            `}
          >
            {percentLabel}
          </span>
        </div>

        {/* ===================================================
            CORNER TICKS
        ==================================================== */}

        <span
          aria-hidden="true"
          className={`
            pointer-events-none

            absolute
            left-2
            top-2

            h-2
            w-2

            rounded-tl-sm

            border-l-2
            border-t-2

            ${
              hero
                ? "border-[#8c6818]/50"
                : "border-[#d4af37]/40"
            }
          `}
        />

        <span
          aria-hidden="true"
          className={`
            pointer-events-none

            absolute
            bottom-2
            right-2

            h-2
            w-2

            rounded-br-sm

            border-b-2
            border-r-2

            ${
              hero
                ? "border-[#8c6818]/50"
                : "border-[#d4af37]/40"
            }
          `}
        />
      </article>
    );
  }
);

CategoryStats.displayName = "CategoryStats";
StatTile.displayName = "StatTile";

export default CategoryStats;