"use strict";

import React, {
  useMemo,
} from "react";

import {
  formatDate,
  getId,
  getProductCount,
} from "../../components/categoryHelpers";

import CategoryDetailsInfoItem
  from "./CategoryDetailsInfoItem";


/* =========================================================
   SJR CROWNIA
   CATEGORY DETAILS
   BASIC INFORMATION

   RESPONSIVE
   ---------------------------------------------------------
   320px  → 1 column
   480px  → 1 column
   640px  → 2 columns
   1024px → 2 columns
   1280px → 2 columns
   1920px → 2 columns
   4K+    → 2 columns

   DESIGN
   ---------------------------------------------------------
   • Light seller interface
   • Royal navy / gold
   • Tailwind only
   • No dark mode
   • Touch friendly
   • Accessible
   • Subtle animations
   • Reduced motion support

   CONTENT
   ---------------------------------------------------------
   • Category ID
   • Status
   • Products
   • Created
   • Updated
   • Record Type

   IMPORTANT
   ---------------------------------------------------------
   • Short Description is NOT displayed.
   • Status is READ-ONLY.
   • Category ID spans both columns.
========================================================= */


const CategoryDetailsBasicInfo = ({
  item,
  status,
}) => {


  /* =======================================================
     CATEGORY ID
  ======================================================= */

  const id = useMemo(
    () => getId(item),
    [item]
  );


  /* =======================================================
     PRODUCT COUNT
  ======================================================= */

  const productCount = useMemo(
    () => getProductCount(item),
    [item]
  );


  /* =======================================================
     DATES
  ======================================================= */

  const createdAt =
    item?.createdAt ??
    item?.created_at ??
    null;

  const updatedAt =
    item?.updatedAt ??
    item?.updated_at ??
    null;


  /* =======================================================
     NORMALIZED STATUS
  ======================================================= */

  const normalizedStatus =
    String(status ?? "")
      .trim()
      .toLowerCase();


  const displayStatus =
    normalizedStatus === "active"
      ? "Active"
      : "Inactive";


  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <section
      aria-labelledby="category-basic-information-title"
      className="
        group
        relative
        w-full
        min-w-0
        overflow-hidden

        rounded-2xl
        border
        border-[#e6e2d6]

        bg-white

        p-3.5

        shadow-[0_10px_30px_rgba(7,21,47,0.07)]

        transition-[transform,box-shadow,border-color]
        duration-500
        ease-out

        hover:-translate-y-0.5
        hover:border-[#d4af37]/40
        hover:shadow-[0_16px_40px_rgba(7,21,47,0.09)]

        animate-seller-fade-up
        motion-reduce:animate-none
        motion-reduce:transform-none

        min-[375px]:rounded-3xl
        min-[375px]:p-4

        min-[480px]:p-5

        sm:p-6

        lg:p-7

        xl:p-8
      "
    >

      {/* ===================================================
          TOP GOLD ACCENT
      =================================================== */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          left-0
          right-0
          top-0

          h-[2px]

          bg-gradient-to-r
          from-transparent
          via-[#d4af37]
          to-transparent

          opacity-70
        "
      />


      {/* ===================================================
          SOFT BACKGROUND GLOW
      =================================================== */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none

          absolute
          -right-16
          -top-16

          h-32
          w-32

          rounded-full

          bg-[#d4af37]/[0.055]

          blur-3xl

          transition-transform
          duration-700

          group-hover:scale-125

          motion-reduce:transition-none
          motion-reduce:transform-none

          sm:h-40
          sm:w-40

          lg:h-48
          lg:w-48
        "
      />


      {/* ===================================================
          HEADER
      =================================================== */}

      <header
        className="
          relative
          z-10

          mb-4

          flex
          min-w-0
          items-center
          gap-2.5

          sm:mb-5
          sm:gap-3

          lg:mb-6
        "
      >

        {/* =================================================
            HEADER ICON
        ================================================= */}

        <div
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

            border
            border-[#d4af37]/30

            bg-[#f8f6ef]

            text-[#8c6818]

            shadow-[0_5px_14px_rgba(212,175,55,0.10)]

            transition-[transform,box-shadow,border-color]
            duration-500

            group-hover:scale-[1.04]
            group-hover:border-[#d4af37]/55
            group-hover:shadow-[0_8px_20px_rgba(212,175,55,0.16)]

            motion-reduce:transition-none
            motion-reduce:transform-none

            min-[375px]:h-11
            min-[375px]:w-11

            sm:h-12
            sm:w-12
          "
        >

          {/* Icon shine */}

          <span
            aria-hidden="true"
            className="
              pointer-events-none

              absolute
              -left-8
              top-0

              h-full
              w-5

              rotate-[20deg]

              bg-white/60

              blur-sm

              transition-transform
              duration-700

              group-hover:translate-x-20

              motion-reduce:hidden
            "
          />

          <i
            className="
              bi
              bi-info-circle-fill

              relative
              z-10

              text-sm

              min-[375px]:text-base

              sm:text-lg
            "
            aria-hidden="true"
          />

        </div>


        {/* =================================================
            HEADER TEXT
        ================================================= */}

        <div
          className="
            min-w-0
            flex-1
          "
        >

          <span
            className="
              block
              truncate

              text-[8px]
              font-black
              uppercase
              tracking-[0.18em]

              text-[#8c6818]

              min-[375px]:text-[9px]

              sm:text-[10px]
            "
          >
            Category Details
          </span>


          <h3
            id="category-basic-information-title"
            className="
              mt-0.5

              truncate

              text-sm
              font-black
              leading-tight
              tracking-tight

              text-[#071d49]

              min-[375px]:text-base

              sm:text-lg

              lg:text-xl
            "
          >
            Basic Information
          </h3>


          <p
            className="
              mt-0.5

              truncate

              text-[10px]
              font-medium

              text-[#666666]

              sm:text-xs
            "
          >
            Category metadata
          </p>

        </div>

      </header>


      {/* ===================================================
          INFORMATION GRID
      =================================================== */}

      <div
        className="
          relative
          z-10

          grid
          min-w-0

          grid-cols-1

          gap-2.5

          min-[375px]:gap-3

          sm:grid-cols-2
          sm:gap-3.5

          lg:gap-4
        "
      >

        {/* =================================================
            CATEGORY ID
            FULL WIDTH
        ================================================= */}

        <div
          className="
            min-w-0
            sm:col-span-2

            animate-seller-fade-up
            motion-reduce:animate-none
          "
        >
          <CategoryDetailsInfoItem
            icon="bi-hash"
            label="Category ID"
            value={
              id ??
              "—"
            }
            wide
            mono
          />
        </div>


        {/* =================================================
            STATUS
        ================================================= */}

        <div
          className="
            min-w-0

            animate-seller-fade-up
            motion-reduce:animate-none
          "
          style={{
            animationDelay: "60ms",
          }}
        >
          <CategoryDetailsInfoItem
            icon="bi-toggle-on"
            label="Status"
            value={
              displayStatus
            }
          />
        </div>


        {/* =================================================
            PRODUCTS
        ================================================= */}

        <div
          className="
            min-w-0

            animate-seller-fade-up
            motion-reduce:animate-none
          "
          style={{
            animationDelay: "100ms",
          }}
        >
          <CategoryDetailsInfoItem
            icon="bi-box-seam"
            label="Products"
            value={
              productCount ?? 0
            }
          />
        </div>


        {/* =================================================
            CREATED
        ================================================= */}

        <div
          className="
            min-w-0

            animate-seller-fade-up
            motion-reduce:animate-none
          "
          style={{
            animationDelay: "140ms",
          }}
        >
          <CategoryDetailsInfoItem
            icon="bi-calendar-plus"
            label="Created"
            value={
              formatDate(
                createdAt
              )
            }
          />
        </div>


        {/* =================================================
            UPDATED
        ================================================= */}

        <div
          className="
            min-w-0

            animate-seller-fade-up
            motion-reduce:animate-none
          "
          style={{
            animationDelay: "180ms",
          }}
        >
          <CategoryDetailsInfoItem
            icon="bi-calendar-check"
            label="Updated"
            value={
              formatDate(
                updatedAt
              )
            }
          />
        </div>


        {/* =================================================
            RECORD TYPE
        ================================================= */}

        <div
          className="
            min-w-0

            animate-seller-fade-up
            motion-reduce:animate-none
          "
          style={{
            animationDelay: "220ms",
          }}
        >
          <CategoryDetailsInfoItem
            icon="bi-database"
            label="Record Type"
            value="Category Record"
          />
        </div>

      </div>


      {/* ===================================================
          BOTTOM ACCENT
      =================================================== */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none

          absolute
          bottom-0
          left-1/2

          h-px
          w-1/3

          -translate-x-1/2

          bg-gradient-to-r
          from-transparent
          via-[#d4af37]/50
          to-transparent
        "
      />

    </section>
  );
};


export default CategoryDetailsBasicInfo;