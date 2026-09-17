
"use strict";

import React, {
  useMemo,
} from "react";

import {
  getDescription,
  getId,
  getImage,
  getName,
  getProductCount,
  getStatus,
} from "../../components/categoryHelpers";

import CategoryDetailsImage
  from "./CategoryDetailsImage";

import CategoryDetailsStatusBadge
  from "./CategoryDetailsStatusBadge";


/* =========================================================
   SJR CROWNIA
   CATEGORY DETAILS — CHILD CARD

   RESPONSIBILITY
   ---------------------------------------------------------
   • Display child category image
   • Display child category name
   • Display full description
   • Display product count
   • Display active/inactive status
   • Navigate to child details

   UI
   ---------------------------------------------------------
   • Light mode only
   • 320px → 4K responsive
   • Touch friendly
   • Long text safe
   • Thoughtful spacing
   • Subtle premium animation
   • No Short Description
   • Tailwind only
========================================================= */


const CategoryDetailsChildCard = ({
  child,
  onView,
}) => {

  /* =======================================================
     DATA
  ======================================================= */

  const id = useMemo(
    () => getId(child),
    [child],
  );

  const name = useMemo(
    () => getName(child) || "Unnamed Category",
    [child],
  );

  const description = useMemo(
    () => getDescription(child),
    [child],
  );

  const image = useMemo(
    () => getImage(child),
    [child],
  );

  const productCount = useMemo(
    () => {
      const value = Number(
        getProductCount(child),
      );

      return Number.isFinite(value) && value >= 0
        ? value
        : 0;
    },
    [child],
  );

  const status = useMemo(
    () => getStatus(child),
    [child],
  );


  /* =======================================================
     PRODUCT LABEL
  ======================================================= */

  const productLabel =
    productCount === 1
      ? "Product"
      : "Products";


  /* =======================================================
     SAFE VIEW HANDLER
  ======================================================= */

  const handleView = () => {
    if (!id) return;

    onView?.(id);
  };


  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <article
      className="
        group relative flex h-full min-w-0 flex-col
        overflow-hidden rounded-3xl
        border border-[#e6e2d6]
        bg-white
        shadow-[0_10px_30px_rgba(7,21,47,0.08)]

        transition-all duration-500 ease-out

        hover:-translate-y-1
        hover:border-[#d4af37]/50
        hover:shadow-[0_20px_50px_rgba(7,21,47,0.14)]

        focus-within:border-[#d4af37]/60
        focus-within:shadow-[0_20px_50px_rgba(7,21,47,0.14)]

        animate-seller-card-in

        motion-reduce:transform-none
        motion-reduce:transition-none
      "
    >

      {/* =================================================
          TOP GOLD ACCENT
      ================================================= */}

      <div
        aria-hidden="true"
        className="
          absolute inset-x-0 top-0 z-20 h-0.5
          origin-left
          scale-x-60
          bg-gradient-to-r
          from-[#8c6818]
          via-[#d4af37]
          to-[#e6c85c]
          opacity-70

          transition-transform duration-500 ease-out

          group-hover:scale-x-100
          group-hover:opacity-100

          motion-reduce:transition-none
        "
      />


      {/* =================================================
          IMAGE AREA
      ================================================= */}

      <div
        className="
          relative w-full shrink-0 overflow-hidden
          bg-[#f8f6ef]

          h-40
          min-[375px]:h-44
          min-[480px]:h-48
          sm:h-52
          md:h-56
          lg:h-52
          xl:h-56
          2xl:h-60
          min-[2560px]:h-64
        "
      >

        {/* Image */}

        <div
          className="
            absolute inset-0
            transition-transform duration-700 ease-out
            group-hover:scale-[1.045]

            motion-reduce:transition-none
            motion-reduce:transform-none
          "
        >
          <CategoryDetailsImage
            src={image}
            alt={name}
          />
        </div>


        {/* Image bottom gradient */}

        <div
          aria-hidden="true"
          className="
            pointer-events-none absolute inset-x-0 bottom-0
            h-28

            bg-gradient-to-t
            from-[#07152f]/80
            via-[#07152f]/25
            to-transparent

            opacity-90
          "
        />


        {/* Soft image shine */}

        <div
          aria-hidden="true"
          className="
            pointer-events-none absolute inset-y-0 -left-1/2
            w-1/3
            skew-x-[-18deg]

            bg-gradient-to-r
            from-transparent
            via-white/25
            to-transparent

            opacity-0

            transition-all duration-700 ease-out

            group-hover:left-[120%]
            group-hover:opacity-100

            motion-reduce:hidden
          "
        />


        {/* =================================================
            STATUS
        ================================================= */}

        <div
          className="
            absolute right-3 top-3 z-10

            max-w-[calc(100%-1.5rem)]

            transition-transform duration-300 ease-out

            group-hover:scale-[1.03]

            motion-reduce:transition-none
            motion-reduce:transform-none
          "
        >
          <CategoryDetailsStatusBadge
            status={status}
          />
        </div>


        {/* =================================================
            IMAGE BOTTOM LABEL
        ================================================= */}

        <div
          className="
            absolute bottom-3 left-3 right-3 z-10
            min-w-0
          "
        >
          <div
            className="
              flex min-w-0 items-center gap-2
              text-white
            "
          >

            <span
              aria-hidden="true"
              className="
                flex h-7 w-7 shrink-0
                items-center justify-center
                rounded-lg
                border border-[#d4af37]/40
                bg-[#071d49]/85
                text-[#d4af37]
                shadow-sm
                backdrop-blur-sm
              "
            >
              <i
                className="
                  bi bi-diagram-3-fill
                  text-xs
                "
              />
            </span>

            <span
              className="
                min-w-0 truncate
                text-[10px]
                font-bold
                uppercase
                tracking-[0.12em]
                text-white/90

                min-[375px]:text-[11px]
              "
            >
              Child Category
            </span>

          </div>
        </div>

      </div>


      {/* =================================================
          CONTENT
      ================================================= */}

      <div
        className="
          flex min-w-0 flex-1 flex-col
          p-4

          min-[375px]:p-5
          sm:p-5
          lg:p-6
          2xl:p-7
        "
      >

        {/* =================================================
            TITLE + PRODUCT COUNT
        ================================================= */}

        <div
          className="
            mb-3 flex min-w-0
            items-start
            gap-3
          "
        >

          {/* Name */}

          <div
            className="
              min-w-0 flex-1
            "
          >
            <p
              className="
                mb-1
                text-[9px]
                font-bold
                uppercase
                tracking-[0.14em]
                text-[#8c6818]

                min-[375px]:text-[10px]
              "
            >
              Category
            </p>

            <h4
              className="
                min-w-0

                line-clamp-2
                break-words

                text-sm
                font-extrabold
                leading-5
                tracking-tight
                text-[#17233c]

                transition-colors duration-300

                group-hover:text-[#8c6818]

                min-[375px]:text-base
                sm:text-lg
                sm:leading-6

                2xl:text-xl
                2xl:leading-7
              "
              title={name}
            >
              {name}
            </h4>
          </div>


          {/* =================================================
              PRODUCT COUNT
          ================================================= */}

          <div
            className="
              flex shrink-0 items-center
              gap-1.5

              rounded-xl
              border border-[#d4af37]/30
              bg-[#f5e8b3]/35

              px-2
              py-1.5

              text-[10px]
              font-bold
              text-[#8c6818]

              transition-all duration-300

              group-hover:border-[#d4af37]/60
              group-hover:bg-[#f5e8b3]/60

              min-[375px]:px-2.5
              min-[375px]:text-xs

              sm:px-3
            "
            title={`${productCount} ${productLabel.toLowerCase()}`}
          >

            <i
              aria-hidden="true"
              className="
                bi bi-box-seam
                text-[10px]

                min-[375px]:text-xs
              "
            />

            <span className="tabular-nums">
              {productCount}
            </span>

            <span
              className="
                hidden
                min-[480px]:inline
              "
            >
              {productLabel}
            </span>

          </div>

        </div>


        {/* =================================================
            DESCRIPTION
        ================================================= */}

        <div
          className="
            mb-5
            min-h-[60px]
            min-w-0
          "
        >

          <p
            className="
              line-clamp-3
              break-words

              text-xs
              leading-5
              text-[#666666]

              sm:text-sm
              sm:leading-6

              2xl:text-[15px]
              2xl:leading-6
            "
            title={
              description ||
              "No description available."
            }
          >
            {description ||
              "No description available."}
          </p>

        </div>


        {/* =================================================
            META DIVIDER
        ================================================= */}

        <div
          aria-hidden="true"
          className="
            mb-4
            h-px
            w-full
            bg-gradient-to-r
            from-[#d4af37]/40
            via-[#e6e2d6]
            to-transparent
          "
        />


        {/* =================================================
            VIEW BUTTON
        ================================================= */}

        <button
          type="button"
          onClick={handleView}
          disabled={!id}
          aria-label={
            id
              ? `View details for ${name}`
              : "Category details unavailable"
          }
          title={
            id
              ? `View details for ${name}`
              : "Category details unavailable"
          }
          className="
            mt-auto
            flex min-h-11 w-full
            items-center justify-center
            gap-2

            rounded-xl
            border border-[#071d49]

            bg-[#071d49]
            px-4 py-3

            text-xs
            font-bold
            text-white

            shadow-[0_6px_18px_rgba(7,29,73,0.14)]

            transition-all duration-300 ease-out

            hover:border-[#0b2c68]
            hover:bg-[#0b2c68]
            hover:text-[#d4af37]
            hover:shadow-[0_10px_24px_rgba(7,29,73,0.20)]

            active:scale-[0.98]

            disabled:cursor-not-allowed
            disabled:border-[#e6e2d6]
            disabled:bg-[#f8f6ef]
            disabled:text-[#999999]
            disabled:shadow-none

            focus:outline-none
            focus-visible:ring-2
            focus-visible:ring-[#d4af37]
            focus-visible:ring-offset-2
            focus-visible:ring-offset-white

            sm:min-h-12
            sm:text-sm

            motion-reduce:transition-none
            motion-reduce:transform-none
          "
        >

          {/* Eye icon */}

          <span
            aria-hidden="true"
            className="
              flex h-6 w-6
              items-center justify-center
              rounded-lg
              bg-white/10
              transition-transform duration-300

              group-hover:scale-110
              group-hover:bg-[#d4af37]/15

              motion-reduce:transition-none
              motion-reduce:transform-none
            "
          >
            <i
              className="
                bi bi-eye
                text-sm
              "
            />
          </span>


          <span className="truncate">
            View Details
          </span>


          {/* Arrow */}

          <i
            aria-hidden="true"
            className="
              bi bi-arrow-right
              shrink-0
              text-sm

              transition-transform duration-300

              group-hover:translate-x-1

              motion-reduce:transition-none
              motion-reduce:transform-none
            "
          />

        </button>

      </div>


      {/* =================================================
          BOTTOM GOLD ACCENT
      ================================================= */}

      <div
        aria-hidden="true"
        className="
          h-0.5 w-full shrink-0
          bg-gradient-to-r
          from-transparent
          via-[#d4af37]
          to-transparent

          opacity-50
          transition-opacity duration-300

          group-hover:opacity-100

          motion-reduce:transition-none
        "
      />

    </article>
  );
};


export default CategoryDetailsChildCard;