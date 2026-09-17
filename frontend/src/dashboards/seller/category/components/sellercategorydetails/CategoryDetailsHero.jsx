"use strict";

import React, {
useMemo,
} from "react";

import CategoryDetailsImage
from "./CategoryDetailsImage";

import CategoryDetailsStatusBadge
from "./CategoryDetailsStatusBadge";

import {
getProductCount,
} from "../../components/categoryHelpers";

const CategoryDetailsHero = ({
item,
name,
typeLabel,
status,
image,
onEdit,
canEdit,
}) => {
const productCount =
getProductCount(item);

const safeName =
String(name || "Category Details").trim();

const safeTypeLabel =
String(typeLabel || "Category").trim();

const safeStatus =
String(status || "active")
.trim()
.toLowerCase();

const description =
String(
item?.description ||
"No description available."
).trim();

const normalizedProductCount =
Number.isFinite(Number(productCount))
? Math.max(0, Number(productCount))
: 0;

const isActive =
safeStatus === "active";

const formattedProductCount =
useMemo(
() =>
normalizedProductCount.toLocaleString(
"en-IN"
),
[normalizedProductCount]
);

const handleEdit = () => {
if (typeof onEdit === "function") {
onEdit();
}
};

return ( <section
   aria-labelledby="category-details-hero-title"
   className="
     group/hero
     relative
     isolate
     w-full
     max-w-[2560px]
     overflow-hidden
     rounded-[24px]
     border
     border-[#e6e2d6]
     bg-white
     shadow-[0_16px_45px_rgba(7,21,47,0.10)]
     animate-seller-fade-up
     motion-reduce:animate-none
     sm:rounded-[28px]
     lg:rounded-[32px]
   "
 >


  {/* =====================================================
      DECORATIVE BACKGROUND
  ====================================================== */}

  <div
    aria-hidden="true"
    className="
      pointer-events-none
      absolute
      inset-0
      -z-10
      overflow-hidden
    "
  >
    <div
      className="
        absolute
        -right-24
        -top-24
        h-64
        w-64
        rounded-full
        bg-[#d4af37]/10
        blur-3xl
        animate-seller-bg-pulse
        motion-reduce:animate-none
      "
    />

    <div
      className="
        absolute
        -bottom-28
        -left-20
        h-64
        w-64
        rounded-full
        bg-[#071d49]/5
        blur-3xl
        animate-seller-float
        motion-reduce:animate-none
      "
    />

    <div
      className="
        absolute
        left-0
        right-0
        top-0
        h-1
        bg-gradient-to-r
        from-[#8c6818]
        via-[#d4af37]
        to-[#8c6818]
      "
    />
  </div>


  {/* =====================================================
      MAIN HERO GRID
  ====================================================== */}

  <div
    className="
      grid
      min-w-0
      grid-cols-1
      lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]
      xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]
    "
  >

    {/* ===================================================
        IMAGE AREA
    ==================================================== */}

    <div
      className="
        relative
        min-w-0
        overflow-hidden
        bg-[#f8f6ef]
        min-h-[250px]
        xs:min-h-[270px]
        min-[375px]:min-h-[290px]
        min-[480px]:min-h-[330px]
        sm:min-h-[370px]
        md:min-h-[410px]
        lg:min-h-[520px]
        xl:min-h-[570px]
        2xl:min-h-[620px]
        min-[2560px]:min-h-[680px]
      "
    >

      <CategoryDetailsImage
        src={image}
        alt={safeName}
      />


      {/* Image gradient */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          inset-0
          bg-gradient-to-t
          from-[#07152f]/35
          via-transparent
          to-transparent
          opacity-80
        "
      />


      {/* Gold image shine */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          inset-y-0
          -left-1/2
          w-1/3
          skew-x-[-20deg]
          bg-gradient-to-r
          from-transparent
          via-white/20
          to-transparent
          opacity-0
          transition-all
          duration-1000
          group-hover/hero:left-[120%]
          group-hover/hero:opacity-100
          motion-reduce:hidden
        "
      />


      {/* Status */}

      <div
        className="
          absolute
          left-3
          top-3
          z-10
          sm:left-5
          sm:top-5
          lg:left-6
          lg:top-6
        "
      >
        <CategoryDetailsStatusBadge
          status={safeStatus}
        />
      </div>


      {/* Image label */}

      <div
        className="
          absolute
          bottom-3
          left-3
          right-3
          z-10
          flex
          items-end
          justify-between
          gap-3
          sm:bottom-5
          sm:left-5
          sm:right-5
          lg:bottom-6
          lg:left-6
          lg:right-6
        "
      >

        <div
          className="
            inline-flex
            min-w-0
            max-w-[75%]
            items-center
            gap-2
            rounded-full
            border
            border-white/20
            bg-[#07152f]/70
            px-3
            py-1.5
            text-[10px]
            font-extrabold
            uppercase
            tracking-[0.14em]
            text-white
            shadow-lg
            backdrop-blur-md
            sm:px-4
            sm:py-2
            sm:text-xs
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
              shadow-[0_0_10px_rgba(212,175,55,0.9)]
              animate-seller-pulse-soft
              motion-reduce:animate-none
            "
          />

          <span className="truncate">
            {safeTypeLabel}
          </span>
        </div>

      </div>

    </div>


    {/* ===================================================
        INFORMATION AREA
    ==================================================== */}

    <div
      className="
        relative
        flex
        min-w-0
        flex-col
        justify-center
        p-5
        sm:p-7
        md:p-8
        lg:p-10
        xl:p-12
        2xl:p-14
        min-[2560px]:p-16
      "
    >

      {/* Small royal line */}

      <div
        aria-hidden="true"
        className="
          mb-5
          h-1
          w-16
          rounded-full
          bg-gradient-to-r
          from-[#8c6818]
          via-[#d4af37]
          to-transparent
          sm:mb-6
          sm:w-20
        "
      />


      {/* Eyebrow */}

      <div
        className="
          mb-3
          flex
          min-w-0
          items-center
          gap-2
          text-[10px]
          font-black
          uppercase
          tracking-[0.18em]
          text-[#8c6818]
          sm:text-xs
          sm:tracking-[0.2em]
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
            shadow-[0_0_8px_rgba(212,175,55,0.7)]
          "
        />

        <span className="truncate">
          {safeTypeLabel}
        </span>

        <span
          aria-hidden="true"
          className="text-[#d4af37]"
        >
          /
        </span>

        <span className="text-[#666666]">
          Details
        </span>
      </div>


      {/* Title */}

      <h2
        id="category-details-hero-title"
        className="
          max-w-4xl
          break-words
          text-[clamp(1.75rem,5vw,3.75rem)]
          font-black
          leading-[1.08]
          tracking-[-0.035em]
          text-[#071d49]
          animate-seller-fade-up
          motion-reduce:animate-none
          sm:leading-[1.06]
        "
      >
        {safeName}
      </h2>


      {/* Description */}

      <p
        className="
          mt-4
          max-w-3xl
          break-words
          whitespace-pre-line
          text-[13px]
          font-medium
          leading-6
          text-[#666666]
          sm:mt-5
          sm:text-sm
          sm:leading-7
          lg:text-base
          lg:leading-8
        "
      >
        {description}
      </p>


      {/* =================================================
          STATS
      ================================================== */}

      <div
        className="
          mt-6
          grid
          min-w-0
          grid-cols-2
          gap-2.5
          sm:mt-8
          sm:grid-cols-3
          sm:gap-3
          lg:max-w-3xl
        "
      >

        {/* Products */}

        <div
          className="
            group/stat
            relative
            min-w-0
            overflow-hidden
            rounded-2xl
            border
            border-[#e6e2d6]
            bg-[#f8f6ef]
            p-3.5
            shadow-sm
            transition-[transform,box-shadow,border-color]
            duration-300
            hover:-translate-y-1
            hover:border-[#d4af37]/50
            hover:shadow-[0_12px_28px_rgba(7,21,47,0.08)]
            sm:p-4
            lg:p-5
            motion-reduce:transform-none
          "
        >

          <div
            aria-hidden="true"
            className="
              absolute
              right-0
              top-0
              h-12
              w-12
              rounded-full
              bg-[#d4af37]/10
              blur-xl
              transition-transform
              duration-500
              group-hover/stat:scale-150
              motion-reduce:transition-none
            "
          />

          <div
            className="
              relative
              mb-1
              flex
              items-center
              gap-2
              text-[9px]
              font-black
              uppercase
              tracking-[0.14em]
              text-[#666666]
              sm:text-[10px]
              sm:tracking-[0.16em]
            "
          >
            <i
              aria-hidden="true"
              className="bi bi-box-seam text-[#8c6818]"
            />

            Products
          </div>

          <div
            className="
              relative
              truncate
              text-xl
              font-black
              tabular-nums
              text-[#071d49]
              sm:text-2xl
              lg:text-3xl
            "
          >
            {formattedProductCount}
          </div>

        </div>


        {/* Status */}

        <div
          className="
            group/stat
            relative
            min-w-0
            overflow-hidden
            rounded-2xl
            border
            border-[#e6e2d6]
            bg-[#f8f6ef]
            p-3.5
            shadow-sm
            transition-[transform,box-shadow,border-color]
            duration-300
            hover:-translate-y-1
            hover:border-[#d4af37]/50
            hover:shadow-[0_12px_28px_rgba(7,21,47,0.08)]
            sm:p-4
            lg:p-5
            motion-reduce:transform-none
          "
        >

          <div
            className="
              mb-1
              flex
              items-center
              gap-2
              text-[9px]
              font-black
              uppercase
              tracking-[0.14em]
              text-[#666666]
              sm:text-[10px]
              sm:tracking-[0.16em]
            "
          >
            <i
              aria-hidden="true"
              className="
                bi
                bi-activity
                text-[#8c6818]
              "
            />

            Status
          </div>

          <div
            className="
              flex
              min-w-0
              items-center
              gap-2
              text-base
              font-black
              capitalize
              text-[#071d49]
              sm:text-lg
              lg:text-xl
            "
          >
            <span
              aria-hidden="true"
              className={`
                h-2
                w-2
                shrink-0
                rounded-full
                ${
                  isActive
                    ? "bg-emerald-500 animate-seller-pulse-soft motion-reduce:animate-none"
                    : "bg-slate-400"
                }
              `}
            />

            <span className="truncate">
              {safeStatus}
            </span>
          </div>

        </div>


        {/* Level */}

        <div
          className="
            group/stat
            col-span-2
            min-w-0
            rounded-2xl
            border
            border-[#e6e2d6]
            bg-[#f8f6ef]
            p-3.5
            shadow-sm
            transition-[transform,box-shadow,border-color]
            duration-300
            hover:-translate-y-1
            hover:border-[#d4af37]/50
            hover:shadow-[0_12px_28px_rgba(7,21,47,0.08)]
            sm:col-span-1
            sm:p-4
            lg:p-5
            motion-reduce:transform-none
          "
        >

          <div
            className="
              mb-1
              flex
              items-center
              gap-2
              text-[9px]
              font-black
              uppercase
              tracking-[0.14em]
              text-[#666666]
              sm:text-[10px]
              sm:tracking-[0.16em]
            "
          >
            <i
              aria-hidden="true"
              className="
                bi
                bi-diagram-3
                text-[#8c6818]
              "
            />

            Level
          </div>

          <div
            className="
              truncate
              text-base
              font-black
              text-[#071d49]
              sm:text-lg
              lg:text-xl
            "
            title={safeTypeLabel}
          >
            {safeTypeLabel}
          </div>

        </div>

      </div>


      {/* =================================================
          EDIT ACTION
      ================================================== */}

      {canEdit && (
        <div
          className="
            mt-6
            sm:mt-8
          "
        >

          <button
            type="button"
            onClick={handleEdit}
            aria-label={`Edit ${safeName} category`}
            className="
              group/button
              relative
              inline-flex
              min-h-12
              w-full
              items-center
              justify-center
              gap-2.5
              overflow-hidden
              rounded-2xl
              border
              border-[#071d49]
              bg-[#071d49]
              px-5
              py-3.5
              text-sm
              font-black
              text-white
              shadow-[0_10px_24px_rgba(7,29,73,0.18)]
              transition-[transform,box-shadow,background-color]
              duration-300
              hover:-translate-y-0.5
              hover:bg-[#0d3477]
              hover:shadow-[0_16px_30px_rgba(7,29,73,0.24)]
              focus:outline-none
              focus-visible:ring-2
              focus-visible:ring-[#d4af37]
              focus-visible:ring-offset-2
              sm:w-auto
              sm:min-w-[190px]
              sm:px-6
              motion-reduce:transform-none
            "
          >

            {/* Button shine */}

            <span
              aria-hidden="true"
              className="
                pointer-events-none
                absolute
                inset-y-0
                -left-1/2
                w-1/3
                skew-x-[-20deg]
                bg-gradient-to-r
                from-transparent
                via-white/20
                to-transparent
                transition-all
                duration-700
                group-hover/button:left-[120%]
                motion-reduce:hidden
              "
            />

            <i
              aria-hidden="true"
              className="
                bi
                bi-pencil-square
                relative
                text-base
                text-[#d4af37]
                transition-transform
                duration-300
                group-hover/button:rotate-[-8deg]
                group-hover/button:scale-110
                motion-reduce:transform-none
              "
            />

            <span className="relative">
              Edit Category
            </span>

            <i
              aria-hidden="true"
              className="
                bi
                bi-arrow-up-right
                relative
                text-xs
                text-[#d4af37]
                opacity-70
                transition-all
                duration-300
                group-hover/button:translate-x-0.5
                group-hover/button:-translate-y-0.5
                group-hover/button:opacity-100
                motion-reduce:transform-none
              "
            />

          </button>

        </div>
      )}

    </div>

  </div>


  {/* =====================================================
      BOTTOM GOLD ACCENT
  ====================================================== */}

  <div
    aria-hidden="true"
    className="
      h-1
      w-full
      bg-gradient-to-r
      from-[#071d49]
      via-[#d4af37]
      to-[#071d49]
    "
  />

</section>


);
};

export default CategoryDetailsHero;
