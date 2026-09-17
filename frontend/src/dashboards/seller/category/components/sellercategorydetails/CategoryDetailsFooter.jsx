"use strict";

import React from "react";

const CategoryDetailsFooter = ({
  onBack,
  onEdit,
  canEdit,
}) => {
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

  return (
    <footer
      className="
        relative
        isolate
        w-full
        overflow-hidden
        border-t
        border-[#e6e2d6]
        bg-white/95
        backdrop-blur-xl
        shadow-[0_-8px_30px_rgba(7,21,47,0.06)]
        animate-seller-fade-up
        motion-reduce:animate-none
      "
      aria-label="Category details actions"
    >
      {/* =========================================================
          TOP GOLD ACCENT
      ========================================================= */}
      <div
        aria-hidden="true"
        className="
          absolute
          inset-x-0
          top-0
          h-px
          bg-gradient-to-r
          from-transparent
          via-[#d4af37]
          to-transparent
          opacity-80
        "
      />

      {/* =========================================================
          SOFT BACKGROUND GLOW
      ========================================================= */}
      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          -left-20
          top-1/2
          h-32
          w-32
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
          -right-20
          top-1/2
          h-32
          w-32
          -translate-y-1/2
          rounded-full
          bg-[#071d49]/[0.06]
          blur-3xl
        "
      />

      {/* =========================================================
          CONTENT
      ========================================================= */}
      <div
        className="
          relative
          mx-auto
          flex
          w-full
          max-w-[2560px]
          flex-col
          gap-3
          px-3
          py-3
          min-[360px]:px-4
          min-[360px]:py-4
          min-[480px]:gap-4
          sm:flex-row
          sm:items-center
          sm:justify-between
          sm:px-6
          sm:py-5
          md:px-7
          lg:px-8
          xl:px-10
          2xl:px-12
          min-[1920px]:px-16
          min-[2560px]:px-20
        "
      >
        {/* =======================================================
            LEFT SIDE
        ======================================================= */}
        <div
          className="
            flex
            min-w-0
            items-center
            gap-3
          "
        >
          {/* Small decorative icon */}
          <div
            aria-hidden="true"
            className="
              hidden
              h-10
              w-10
              shrink-0
              items-center
              justify-center
              rounded-xl
              border
              border-[#d4af37]/25
              bg-[#f8f6ef]
              text-[#8c6818]
              shadow-[0_4px_14px_rgba(212,175,55,0.10)]
              sm:flex
              md:h-11
              md:w-11
            "
          >
            <i className="bi bi-shield-check text-base md:text-lg" />
          </div>

          <div className="min-w-0">
            <p
              className="
                hidden
                truncate
                text-[10px]
                font-extrabold
                uppercase
                tracking-[0.18em]
                text-[#8c6818]
                min-[480px]:block
                sm:text-[11px]
              "
            >
              SJR CROWNIA
            </p>

            <p
              className="
                truncate
                text-xs
                font-semibold
                text-[#666666]
                min-[360px]:text-sm
              "
            >
              Manage this category
            </p>
          </div>
        </div>

        {/* =======================================================
            ACTIONS
        ======================================================= */}
        <div
          className="
            grid
            w-full
            grid-cols-1
            gap-2.5
            min-[420px]:grid-cols-2
            sm:flex
            sm:w-auto
            sm:shrink-0
            sm:items-center
            sm:gap-3
          "
        >
          {/* =====================================================
              BACK BUTTON
          ===================================================== */}
          <button
            type="button"
            onClick={handleBack}
            className="
              group
              relative
              inline-flex
              min-h-11
              w-full
              items-center
              justify-center
              gap-2
              overflow-hidden
              rounded-xl
              border
              border-[#e6e2d6]
              bg-white
              px-4
              py-2.5
              text-sm
              font-bold
              text-[#071d49]
              shadow-[0_3px_12px_rgba(7,21,47,0.05)]
              transition-all
              duration-300
              ease-out

              hover:-translate-y-0.5
              hover:border-[#d4af37]
              hover:bg-[#f8f6ef]
              hover:shadow-[0_8px_22px_rgba(7,21,47,0.10)]

              active:translate-y-0
              active:scale-[0.98]

              focus:outline-none
              focus-visible:ring-2
              focus-visible:ring-[#d4af37]
              focus-visible:ring-offset-2

              motion-reduce:transform-none
              sm:min-w-[170px]
              sm:w-auto
              sm:px-5
            "
            aria-label="Go back to categories"
          >
            {/* Shine */}
            <span
              aria-hidden="true"
              className="
                pointer-events-none
                absolute
                inset-y-0
                -left-20
                w-16
                -skew-x-12
                bg-white/60
                opacity-0
                transition-all
                duration-700
                group-hover:left-[120%]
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
                bg-[#f8f6ef]
                text-[#071d49]
                transition-all
                duration-300
                group-hover:bg-[#d4af37]/15
                group-hover:text-[#8c6818]
                group-hover:-translate-x-0.5
                motion-reduce:transform-none
              "
            >
              <i
                aria-hidden="true"
                className="
                  bi
                  bi-arrow-left
                  text-sm
                  transition-transform
                  duration-300
                  group-hover:-translate-x-0.5
                  motion-reduce:transform-none
                "
              />
            </span>

            <span className="relative truncate">
              Back to Categories
            </span>
          </button>

          {/* =====================================================
              EDIT BUTTON
          ===================================================== */}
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
                items-center
                justify-center
                gap-2
                overflow-hidden
                rounded-xl
                border
                border-[#d4af37]
                bg-[#071d49]
                px-4
                py-2.5
                text-sm
                font-bold
                text-white
                shadow-[0_6px_18px_rgba(7,29,73,0.18)]
                transition-all
                duration-300
                ease-out

                hover:-translate-y-0.5
                hover:bg-[#0b2c68]
                hover:shadow-[0_10px_26px_rgba(7,29,73,0.24)]

                active:translate-y-0
                active:scale-[0.98]

                focus:outline-none
                focus-visible:ring-2
                focus-visible:ring-[#d4af37]
                focus-visible:ring-offset-2

                motion-reduce:transform-none
                sm:min-w-[170px]
                sm:w-auto
                sm:px-5
              "
              aria-label="Edit category"
            >
              {/* Gold shine */}
              <span
                aria-hidden="true"
                className="
                  pointer-events-none
                  absolute
                  inset-y-0
                  -left-20
                  w-16
                  -skew-x-12
                  bg-white/20
                  opacity-0
                  transition-all
                  duration-700
                  group-hover:left-[120%]
                  group-hover:opacity-100
                  motion-reduce:hidden
                "
              />

              {/* Soft gold glow */}
              <span
                aria-hidden="true"
                className="
                  pointer-events-none
                  absolute
                  inset-0
                  rounded-xl
                  bg-[#d4af37]/10
                  opacity-0
                  blur-xl
                  transition-opacity
                  duration-300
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
                  bg-[#d4af37]
                  text-[#071d49]
                  shadow-[0_3px_10px_rgba(212,175,55,0.25)]
                  transition-all
                  duration-300
                  group-hover:scale-105
                  group-hover:rotate-[-3deg]
                  motion-reduce:transform-none
                "
              >
                <i
                  aria-hidden="true"
                  className="
                    bi
                    bi-pencil-square
                    text-sm
                  "
                />
              </span>

              <span className="relative truncate">
                Edit Category
              </span>
            </button>
          )}
        </div>
      </div>

      {/* =========================================================
          BOTTOM GOLD ACCENT
      ========================================================= */}
      <div
        aria-hidden="true"
        className="
          relative
          mx-auto
          h-px
          w-full
          max-w-[2560px]
          bg-gradient-to-r
          from-transparent
          via-[#d4af37]/35
          to-transparent
        "
      />
    </footer>
  );
};

export default CategoryDetailsFooter;