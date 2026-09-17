
"use strict";

import React, {
  useMemo,
} from "react";

import CategoryDetailsChildCard
  from "./CategoryDetailsChildCard";


/* =========================================================
   SJR CROWNIA
   CATEGORY DETAILS — CHILDREN SECTION

   RESPONSIBILITY
   ---------------------------------------------------------
   • Display child category count
   • Display child category cards
   • Display empty state
   • Responsive child grid
   • Smooth staggered animation

   UI
   ---------------------------------------------------------
   • Light mode only
   • 320px → 4K responsive
   • Touch friendly
   • Long text safe
   • Thoughtful spacing
   • Premium navy / gold design
   • Subtle animation
   • No Short Description
   • Tailwind only
========================================================= */


const CategoryDetailsChildren = ({
  children = [],
  title = "Child Categories",
  subtitle = "Categories under this level",
  onView,
}) => {

  /* =======================================================
     SAFE CHILDREN
  ======================================================= */

  const safeChildren = useMemo(
    () =>
      Array.isArray(children)
        ? children
        : [],
    [children],
  );


  const childCount =
    safeChildren.length;


  /* =======================================================
     COUNT LABEL
  ======================================================= */

  const countLabel =
    childCount === 1
      ? "Item"
      : "Items";


  /* =======================================================
     SAFE DISPLAY TEXT
  ======================================================= */

  const safeTitle =
    String(title || "Child Categories").trim();

  const safeSubtitle =
    String(
      subtitle ||
      "Categories under this level"
    ).trim();


  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <section
      aria-labelledby="child-categories-title"
      className="
        group/section relative w-full min-w-0
        overflow-hidden rounded-3xl

        border border-[#e6e2d6]
        bg-white

        p-4
        sm:p-5
        lg:p-6
        xl:p-7
        2xl:p-8

        shadow-[0_12px_35px_rgba(7,21,47,0.08)]

        transition-all duration-500 ease-out

        hover:border-[#d4af37]/40
        hover:shadow-[0_20px_50px_rgba(7,21,47,0.11)]

        animate-seller-fade-up

        motion-reduce:transition-none
        motion-reduce:transform-none
      "
    >

      {/* =================================================
          DECORATIVE TOP GOLD LINE
      ================================================= */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute inset-x-0 top-0
          h-0.5

          bg-gradient-to-r
          from-transparent
          via-[#d4af37]
          to-transparent

          opacity-70

          transition-opacity duration-500

          group-hover/section:opacity-100

          motion-reduce:transition-none
        "
      />


      {/* =================================================
          SOFT BACKGROUND GLOW
      ================================================= */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute -right-20 -top-20
          h-40 w-40
          rounded-full

          bg-[#d4af37]/[0.07]
          blur-3xl

          transition-transform duration-700

          group-hover/section:scale-125

          motion-reduce:transition-none
        "
      />


      {/* =================================================
          SECTION HEADER
      ================================================= */}

      <header
        className="
          relative z-10
          mb-5
          flex min-w-0
          flex-col
          gap-4

          min-[480px]:mb-6

          sm:flex-row
          sm:items-center
          sm:justify-between
          sm:gap-5
        "
      >

        {/* ===============================================
            TITLE AREA
        ================================================ */}

        <div
          className="
            flex min-w-0
            items-center
            gap-3
          "
        >

          {/* Icon */}

          <div
            aria-hidden="true"
            className="
              relative flex
              h-11 w-11
              shrink-0
              items-center
              justify-center

              overflow-hidden
              rounded-2xl

              border border-[#d4af37]/30
              bg-[#f5e8b3]/45
              text-[#8c6818]

              shadow-[0_6px_18px_rgba(212,175,55,0.10)]

              transition-all duration-500 ease-out

              group-hover/section:scale-105
              group-hover/section:rotate-1
              group-hover/section:border-[#d4af37]/60

              min-[375px]:h-12
              min-[375px]:w-12

              motion-reduce:transition-none
              motion-reduce:transform-none
            "
          >

            {/* Icon shine */}

            <span
              aria-hidden="true"
              className="
                absolute -left-10 top-0
                h-full w-6
                rotate-12

                bg-white/50

                opacity-0

                transition-all duration-700

                group-hover/section:left-[130%]
                group-hover/section:opacity-100

                motion-reduce:hidden
              "
            />

            <i
              className="
                bi bi-collection-fill
                relative z-10
                text-base

                min-[375px]:text-lg
              "
            />

          </div>


          {/* Text */}

          <div
            className="
              min-w-0 flex-1
            "
          >

            <p
              className="
                mb-0.5
                text-[9px]
                font-bold
                uppercase
                tracking-[0.16em]
                text-[#8c6818]

                min-[375px]:text-[10px]
              "
            >
              Category Structure
            </p>

            <h3
              id="child-categories-title"
              className="
                min-w-0
                truncate

                text-base
                font-black
                tracking-tight
                text-[#17233c]

                min-[375px]:text-lg
                sm:text-xl
                2xl:text-2xl
              "
              title={safeTitle}
            >
              {safeTitle}
            </h3>

            <p
              className="
                mt-0.5
                min-w-0
                truncate

                text-xs
                leading-5
                text-[#666666]

                sm:text-sm
              "
              title={safeSubtitle}
            >
              {safeSubtitle}
            </p>

          </div>

        </div>


        {/* ===============================================
            COUNT BADGE
        ================================================ */}

        <div
          aria-label={`${childCount} ${countLabel.toLowerCase()}`}
          className="
            inline-flex
            w-fit
            shrink-0
            items-center
            gap-2

            self-start

            rounded-full

            border border-[#d4af37]/35
            bg-[#f8f6ef]

            px-3.5
            py-2

            text-xs
            font-bold
            text-[#17233c]

            shadow-sm

            transition-all duration-300

            hover:border-[#d4af37]/60
            hover:bg-[#f5e8b3]/40
            hover:-translate-y-0.5

            sm:self-auto
            sm:px-4

            motion-reduce:transition-none
            motion-reduce:transform-none
          "
        >

          <span
            aria-hidden="true"
            className="
              flex h-6 w-6
              items-center justify-center
              rounded-full

              bg-[#071d49]
              text-[#d4af37]

              text-[10px]
              shadow-sm
            "
          >
            <i className="bi bi-grid-3x3-gap-fill" />
          </span>

          <span className="tabular-nums text-[#8c6818]">
            {childCount}
          </span>

          <span>
            {countLabel}
          </span>

        </div>

      </header>


      {/* =================================================
          CONTENT
      ================================================= */}

      {childCount === 0 ? (

        /* =================================================
           EMPTY STATE
        ================================================= */

        <div
          role="status"
          aria-live="polite"
          className="
            relative
            flex min-h-[230px]
            w-full
            flex-col
            items-center
            justify-center

            overflow-hidden
            rounded-2xl

            border
            border-dashed
            border-[#e6e2d6]

            bg-[#f8f6ef]/55

            px-5
            py-9

            text-center

            transition-all duration-500

            hover:border-[#d4af37]/45
            hover:bg-[#f8f6ef]

            min-[375px]:min-h-[245px]
            min-[375px]:px-6

            sm:min-h-[260px]
            sm:px-8
            sm:py-10

            lg:min-h-[280px]

            motion-reduce:transition-none
          "
        >

          {/* Empty state glow */}

          <div
            aria-hidden="true"
            className="
              pointer-events-none
              absolute left-1/2 top-1/2
              h-40 w-40
              -translate-x-1/2
              -translate-y-1/2

              rounded-full
              bg-[#d4af37]/[0.06]
              blur-3xl

              animate-seller-pulse-soft

              motion-reduce:animate-none
            "
          />


          {/* Icon */}

          <div
            aria-hidden="true"
            className="
              relative z-10
              mb-4

              flex h-14 w-14
              items-center justify-center

              rounded-2xl

              border border-[#d4af37]/30
              bg-white

              text-[#8c6818]

              shadow-[0_8px_25px_rgba(7,21,47,0.08)]

              transition-all duration-500

              hover:scale-105
              hover:-rotate-2

              sm:h-16
              sm:w-16

              motion-reduce:transition-none
              motion-reduce:transform-none
            "
          >
            <i
              className="
                bi bi-inbox
                text-xl

                sm:text-2xl
              "
            />
          </div>


          {/* Eyebrow */}

          <span
            className="
              relative z-10
              mb-1

              text-[9px]
              font-bold
              uppercase
              tracking-[0.16em]
              text-[#8c6818]

              sm:text-[10px]
            "
          >
            Empty Collection
          </span>


          {/* Empty title */}

          <h4
            className="
              relative z-10
              mb-1.5

              text-sm
              font-extrabold
              tracking-tight
              text-[#17233c]

              sm:text-base
            "
          >
            No child categories
          </h4>


          {/* Empty description */}

          <p
            className="
              relative z-10
              max-w-md

              text-xs
              leading-5
              text-[#666666]

              sm:text-sm
              sm:leading-6
            "
          >
            There are currently no child categories
            connected to this category.
          </p>


          {/* Bottom accent */}

          <div
            aria-hidden="true"
            className="
              absolute bottom-0 left-1/2
              h-0.5
              w-24
              -translate-x-1/2

              bg-gradient-to-r
              from-transparent
              via-[#d4af37]
              to-transparent

              opacity-60
            "
          />

        </div>

      ) : (

        /* =================================================
           CHILD CARD GRID
        ================================================= */

        <div
          className="
            relative z-10
            grid min-w-0

            grid-cols-1

            gap-4

            min-[480px]:gap-5

            min-[640px]:grid-cols-2

            lg:gap-5

            min-[1024px]:grid-cols-2

            min-[1280px]:grid-cols-3

            2xl:gap-6

            min-[1920px]:gap-7

            min-[2560px]:gap-8
          "
        >

          {safeChildren.map(
            (child, index) => {

              /* =========================================
                 SAFE CHILD ID
              ========================================= */

              const childId =
                child?.id ??
                child?._id ??
                child?.categoryId ??
                child?.subcategoryId ??
                child?.subCategoryId ??
                child?.subSubcategoryId ??
                child?.subsubcategoryId;


              return (
                <div
                  key={
                    childId ??
                    `child-${index}`
                  }
                  className="
                    min-w-0
                    h-full

                    animate-seller-fade-up

                    motion-reduce:animate-none
                  "
                  style={{
                    animationDelay:
                      `${Math.min(index * 70, 560)}ms`,
                  }}
                >

                  <CategoryDetailsChildCard
                    child={child}
                    onView={onView}
                  />

                </div>
              );
            },
          )}

        </div>

      )}


      {/* =================================================
          BOTTOM GOLD ACCENT
      ================================================= */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute inset-x-8 bottom-0
          h-px

          bg-gradient-to-r
          from-transparent
          via-[#d4af37]/45
          to-transparent
        "
      />

    </section>
  );
};


export default CategoryDetailsChildren;