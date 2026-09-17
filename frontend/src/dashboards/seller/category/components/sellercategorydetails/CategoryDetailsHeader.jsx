"use strict";

import React, { useMemo } from "react";

const CategoryDetailsHeader = ({
category,
onBack,
onEdit,
canEdit,
}) => {
const categoryData = useMemo(() => {
const source =
category && typeof category === "object"
? category
: {};


const name =
  typeof source.name === "string" && source.name.trim()
    ? source.name.trim()
    : "Category Details";

const id =
  source.id ??
  source.categoryId ??
  source._id ??
  "";

const status =
  typeof source.status === "string"
    ? source.status.trim().toLowerCase()
    : "active";

return {
  name,
  id: id ? String(id) : "",
  status,
  isActive: status === "active",
};


}, [category]);

const handleBack = () => {
if (typeof onBack === "function") {
onBack();
}
};

const handleEdit = () => {
if (typeof onEdit === "function") {
onEdit();
}
};

return ( <header
   className="
     relative
     isolate
     w-full
     overflow-hidden
     border-b
     border-[#0b2c68]
     bg-gradient-to-br
     from-[#071d49]
     via-[#071d49]
     to-[#07152f]
     text-white
     shadow-[0_10px_35px_rgba(7,21,47,0.14)]
     animate-seller-fade-up
     motion-reduce:animate-none
   "
   aria-label="Category details header"
 >
{/* =========================================================
DECORATIVE BACKGROUND
========================================================= */}


  <div
    aria-hidden="true"
    className="
      pointer-events-none
      absolute
      -left-24
      top-1/2
      h-48
      w-48
      -translate-y-1/2
      rounded-full
      bg-[#d4af37]/[0.08]
      blur-3xl
    "
  />

  <div
    aria-hidden="true"
    className="
      pointer-events-none
      absolute
      -right-24
      top-0
      h-56
      w-56
      rounded-full
      bg-[#0b2c68]/50
      blur-3xl
    "
  />

  <div
    aria-hidden="true"
    className="
      pointer-events-none
      absolute
      left-1/2
      top-0
      h-px
      w-2/3
      -translate-x-1/2
      bg-gradient-to-r
      from-transparent
      via-[#d4af37]
      to-transparent
      opacity-80
    "
  />

  {/* =========================================================
      MAIN CONTAINER
  ========================================================= */}

  <div
    className="
      relative
      mx-auto
      w-full
      max-w-[2560px]
      px-3
      py-4
      min-[360px]:px-4
      min-[360px]:py-5
      min-[480px]:px-5
      sm:px-6
      sm:py-6
      md:px-8
      lg:px-10
      lg:py-7
      xl:px-12
      2xl:px-16
      min-[1920px]:px-20
      min-[2560px]:px-24
    "
  >
    {/* =======================================================
        TOP ROW
    ======================================================= */}

    <div
      className="
        flex
        min-w-0
        flex-col
        gap-5
        lg:flex-row
        lg:items-center
        lg:justify-between
        lg:gap-8
      "
    >
      {/* =====================================================
          LEFT CONTENT
      ===================================================== */}

      <div
        className="
          flex
          min-w-0
          flex-1
          items-start
          gap-3
          min-[480px]:gap-4
          md:gap-5
        "
      >
        {/* Category icon */}

        <div
          className="
            relative
            flex
            h-12
            w-12
            shrink-0
            items-center
            justify-center
            rounded-2xl
            border
            border-[#d4af37]/35
            bg-white/[0.07]
            text-[#d4af37]
            shadow-[0_8px_25px_rgba(0,0,0,0.16)]
            transition-transform
            duration-500
            hover:scale-105
            sm:h-14
            sm:w-14
            md:h-16
            md:w-16
            motion-reduce:transform-none
          "
          aria-hidden="true"
        >
          <span
            className="
              absolute
              inset-1
              rounded-xl
              border
              border-[#d4af37]/10
            "
          />

          <i
            className="
              bi
              bi-grid-3x3-gap-fill
              relative
              text-xl
              sm:text-2xl
              md:text-3xl
            "
          />

          <span
            className="
              absolute
              -right-1
              -top-1
              h-2.5
              w-2.5
              rounded-full
              bg-[#d4af37]
              shadow-[0_0_12px_rgba(212,175,55,0.75)]
              animate-seller-pulse-soft
              motion-reduce:animate-none
            "
          />
        </div>

        {/* Text */}

        <div className="min-w-0 flex-1">
          {/* Eyebrow */}

          <div
            className="
              mb-1.5
              flex
              min-w-0
              flex-wrap
              items-center
              gap-2
              sm:mb-2
            "
          >
            <span
              className="
                text-[9px]
                font-extrabold
                uppercase
                tracking-[0.18em]
                text-[#d4af37]
                sm:text-[10px]
                md:text-[11px]
              "
            >
              SJR CROWNIA
            </span>

            <span
              aria-hidden="true"
              className="
                hidden
                h-1
                w-1
                rounded-full
                bg-[#d4af37]/70
                min-[480px]:block
              "
            />

            <span
              className="
                text-[9px]
                font-semibold
                uppercase
                tracking-[0.12em]
                text-white/55
                sm:text-[10px]
              "
            >
              Category Details
            </span>
          </div>

          {/* Category name */}

          <h1
            className="
              min-w-0
              max-w-full
              truncate
              text-xl
              font-black
              leading-tight
              tracking-tight
              text-white
              sm:text-2xl
              md:text-3xl
              lg:text-4xl
              xl:text-[2.5rem]
              min-[1920px]:text-[2.75rem]
            "
            title={categoryData.name}
          >
            {categoryData.name}
          </h1>

          {/* ID / description */}

          <div
            className="
              mt-2
              flex
              min-w-0
              flex-wrap
              items-center
              gap-x-3
              gap-y-1.5
              text-[11px]
              text-white/60
              sm:mt-2.5
              sm:text-xs
              md:text-sm
            "
          >
            <span
              className="
                inline-flex
                min-w-0
                items-center
                gap-1.5
              "
            >
              <i
                aria-hidden="true"
                className="bi bi-info-circle text-[#d4af37]"
              />

              <span className="font-medium">
                Category information
              </span>
            </span>

            {categoryData.id && (
              <>
                <span
                  aria-hidden="true"
                  className="
                    hidden
                    h-1
                    w-1
                    rounded-full
                    bg-white/25
                    sm:block
                  "
                />

                <span
                  className="
                    inline-flex
                    min-w-0
                    max-w-full
                    items-center
                    gap-1.5
                  "
                >
                  <i
                    aria-hidden="true"
                    className="bi bi-hash text-[#d4af37]"
                  />

                  <span
                    className="
                      max-w-[180px]
                      truncate
                      sm:max-w-[280px]
                    "
                    title={categoryData.id}
                  >
                    {categoryData.id}
                  </span>
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* =====================================================
          ACTIONS
      ===================================================== */}

      <div
        className="
          grid
          w-full
          grid-cols-1
          gap-2.5
          min-[420px]:grid-cols-2
          lg:flex
          lg:w-auto
          lg:shrink-0
          lg:items-center
          lg:justify-end
          lg:gap-3
        "
      >
        {/* Back */}

        <button
          type="button"
          onClick={handleBack}
          className="
            group
            relative
            inline-flex
            min-h-11
            w-full
            min-w-0
            items-center
            justify-center
            gap-2
            overflow-hidden
            rounded-xl
            border
            border-white/15
            bg-white/[0.06]
            px-4
            py-2.5
            text-sm
            font-bold
            text-white
            backdrop-blur-sm
            transition-[transform,background-color,border-color,box-shadow]
            duration-300

            hover:-translate-y-0.5
            hover:border-[#d4af37]/50
            hover:bg-white/[0.10]
            hover:shadow-[0_8px_24px_rgba(0,0,0,0.15)]

            active:translate-y-0
            active:scale-[0.98]

            focus:outline-none
            focus-visible:ring-2
            focus-visible:ring-[#d4af37]
            focus-visible:ring-offset-2
            focus-visible:ring-offset-[#071d49]

            motion-reduce:transform-none

            lg:min-w-[155px]
          "
          aria-label="Go back to categories"
        >
          <span
            aria-hidden="true"
            className="
              pointer-events-none
              absolute
              inset-y-0
              -left-16
              w-12
              -skew-x-12
              bg-white/20
              opacity-0
              transition-[left,opacity]
              duration-700
              group-hover:left-[115%]
              group-hover:opacity-100
              motion-reduce:hidden
            "
          />

          <span
            className="
              relative
              flex
              h-7
              w-7
              shrink-0
              items-center
              justify-center
              rounded-lg
              bg-white/[0.08]
              text-[#d4af37]
              transition-transform
              duration-300
              group-hover:-translate-x-0.5
              motion-reduce:transform-none
            "
          >
            <i
              aria-hidden="true"
              className="bi bi-arrow-left text-sm"
            />
          </span>

          <span className="relative truncate">
            Back
          </span>
        </button>

        {/* Edit */}

        {canEdit && (
          <button
            type="button"
            onClick={handleEdit}
            className="
              group
              relative
              inline-flex
              min-h-11
              w-full
              min-w-0
              items-center
              justify-center
              gap-2
              overflow-hidden
              rounded-xl
              border
              border-[#d4af37]
              bg-[#d4af37]
              px-4
              py-2.5
              text-sm
              font-extrabold
              text-[#071d49]
              shadow-[0_7px_22px_rgba(212,175,55,0.20)]
              transition-[transform,background-color,box-shadow]
              duration-300

              hover:-translate-y-0.5
              hover:bg-[#e6c85c]
              hover:shadow-[0_10px_28px_rgba(212,175,55,0.28)]

              active:translate-y-0
              active:scale-[0.98]

              focus:outline-none
              focus-visible:ring-2
              focus-visible:ring-[#d4af37]
              focus-visible:ring-offset-2
              focus-visible:ring-offset-[#071d49]

              motion-reduce:transform-none

              lg:min-w-[155px]
            "
            aria-label={`Edit ${categoryData.name}`}
          >
            <span
              aria-hidden="true"
              className="
                pointer-events-none
                absolute
                inset-y-0
                -left-16
                w-12
                -skew-x-12
                bg-white/45
                opacity-0
                transition-[left,opacity]
                duration-700
                group-hover:left-[115%]
                group-hover:opacity-100
                motion-reduce:hidden
              "
            />

            <span
              className="
                relative
                flex
                h-7
                w-7
                shrink-0
                items-center
                justify-center
                rounded-lg
                bg-[#071d49]
                text-[#d4af37]
                transition-transform
                duration-300
                group-hover:scale-105
                group-hover:rotate-[-3deg]
                motion-reduce:transform-none
              "
            >
              <i
                aria-hidden="true"
                className="bi bi-pencil-square text-sm"
              />
            </span>

            <span className="relative truncate">
              Edit Category
            </span>
          </button>
        )}
      </div>
    </div>

    {/* =======================================================
        STATUS / META ROW
    ======================================================= */}

    <div
      className="
        mt-4
        flex
        min-w-0
        flex-wrap
        items-center
        gap-2
        sm:mt-5
        sm:gap-2.5
        md:mt-6
      "
    >
      {/* Category status */}

      <div
        className={`
          inline-flex
          min-h-8
          max-w-full
          items-center
          gap-2
          rounded-full
          border
          px-3
          py-1.5
          text-[10px]
          font-bold
          uppercase
          tracking-wide
          transition-transform
          duration-300
          hover:scale-[1.02]
          sm:text-[11px]
          motion-reduce:transform-none
          ${
            categoryData.isActive
              ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-200"
              : "border-white/15 bg-white/[0.06] text-white/65"
          }
        `}
        role="status"
        aria-label={
          categoryData.isActive
            ? "Category is active"
            : "Category is inactive"
        }
      >
        <span
          className={`
            h-2
            w-2
            shrink-0
            rounded-full
            ${
              categoryData.isActive
                ? "bg-emerald-400 animate-seller-pulse-soft motion-reduce:animate-none"
                : "bg-white/40"
            }
          `}
        />

        <span>
          {categoryData.isActive
            ? "Active"
            : "Inactive"}
        </span>
      </div>

      {/* Category level */}

      <div
        className="
          inline-flex
          min-h-8
          items-center
          gap-1.5
          rounded-full
          border
          border-[#d4af37]/20
          bg-[#d4af37]/[0.07]
          px-3
          py-1.5
          text-[10px]
          font-bold
          uppercase
          tracking-wide
          text-[#e6c85c]
          sm:text-[11px]
        "
      >
        <i
          aria-hidden="true"
          className="bi bi-diagram-3"
        />

        <span>
          Category Level
        </span>
      </div>
    </div>
  </div>

  {/* =========================================================
      BOTTOM GOLD ACCENT
  ========================================================= */}

  <div
    aria-hidden="true"
    className="
      relative
      h-[2px]
      w-full
      bg-gradient-to-r
      from-transparent
      via-[#d4af37]
      to-transparent
      opacity-70
    "
  />
</header>


);
};

export default CategoryDetailsHeader;
