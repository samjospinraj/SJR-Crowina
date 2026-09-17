
"use strict";

import React, {
  useMemo,
} from "react";


/* =========================================================
   SJR CROWNIA
   CATEGORY DETAILS — DESCRIPTION

   RESPONSIBILITY
   ---------------------------------------------------------
   • Display full category description
   • No Short Description
   • Responsive typography
   • Long-content safe
   • Preserve line breaks
   • Premium SJR CROWNIA design
   • Smooth subtle interaction

   RESPONSIVE
   ---------------------------------------------------------
   • 320px
   • 375px
   • 480px
   • 640px
   • 768px
   • 1024px
   • 1280px
   • 1536px
   • 1920px
   • 2560px
   • 4K+

   DESIGN
   ---------------------------------------------------------
   • Light mode only
   • Navy / Gold / Cream palette
   • Tailwind only
   • Accessible
   • Motion-reduction friendly
========================================================= */


const CategoryDetailsDescription = ({
  description,
}) => {

  /* =======================================================
     NORMALIZE DESCRIPTION
  ======================================================= */

  const normalizedDescription = useMemo(
    () => {
      if (
        typeof description === "string"
      ) {
        return description.trim();
      }

      if (
        description === null ||
        description === undefined
      ) {
        return "";
      }

      return String(description).trim();
    },
    [description],
  );


  const hasDescription =
    normalizedDescription.length > 0;


  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <section
      aria-labelledby="category-description-title"
      className="
        group relative
        w-full min-w-0
        overflow-hidden
        rounded-3xl

        border border-[#e6e2d6]
        bg-white

        p-4

        shadow-[0_12px_35px_rgba(7,21,47,0.08)]

        transition-all duration-500 ease-out

        hover:border-[#d4af37]/40
        hover:shadow-[0_18px_45px_rgba(7,21,47,0.11)]

        animate-seller-fade-up

        min-[375px]:p-5
        sm:p-6
        lg:p-7
        2xl:p-8

        motion-reduce:transition-none
        motion-reduce:transform-none
      "
    >

      {/* =================================================
          TOP GOLD ACCENT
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

          group-hover:opacity-100

          motion-reduce:transition-none
        "
      />


      {/* =================================================
          SOFT DECORATIVE GLOW
      ================================================= */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          -right-20
          -top-20

          h-40
          w-40

          rounded-full

          bg-[#d4af37]/[0.06]

          blur-3xl

          transition-transform
          duration-700

          group-hover:scale-125

          motion-reduce:transition-none
        "
      />


      {/* =================================================
          HEADER
      ================================================= */}

      <header
        className="
          relative z-10

          mb-5

          flex
          min-w-0
          items-center
          gap-3

          min-[375px]:mb-6

          sm:gap-4

          lg:mb-7
        "
      >

        {/* ===============================================
            ICON
        ================================================ */}

        <div
          aria-hidden="true"
          className="
            relative

            flex
            h-11
            w-11
            shrink-0
            items-center
            justify-center

            overflow-hidden
            rounded-2xl

            border
            border-[#d4af37]/30

            bg-[#f5e8b3]/45

            text-[#8c6818]

            shadow-[0_6px_18px_rgba(212,175,55,0.10)]

            transition-all
            duration-500
            ease-out

            group-hover:scale-105
            group-hover:rotate-1
            group-hover:border-[#d4af37]/60

            min-[375px]:h-12
            min-[375px]:w-12

            sm:h-13
            sm:w-13

            motion-reduce:transition-none
            motion-reduce:transform-none
          "
        >

          {/* Icon shine */}

          <span
            aria-hidden="true"
            className="
              absolute
              -left-10
              top-0

              h-full
              w-6

              rotate-12

              bg-white/60

              opacity-0

              transition-all
              duration-700

              group-hover:left-[130%]
              group-hover:opacity-100

              motion-reduce:hidden
            "
          />

          <i
            className="
              bi
              bi-text-paragraph

              relative z-10

              text-lg

              min-[375px]:text-xl
            "
          />

        </div>


        {/* ===============================================
            HEADING
        ================================================ */}

        <div
          className="
            min-w-0
            flex-1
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
            Category Information
          </p>


          <h3
            id="category-description-title"
            className="
              min-w-0
              truncate

              text-base
              font-black
              tracking-tight

              text-[#17233c]

              sm:text-lg
              lg:text-xl
            "
          >
            Description
          </h3>


          <p
            className="
              mt-0.5

              truncate

              text-xs
              leading-5

              text-[#666666]

              sm:text-sm
            "
          >
            Full category information
          </p>

        </div>

      </header>


      {/* =================================================
          DESCRIPTION CONTENT
      ================================================= */}

      <div
        className="
          relative z-10

          min-w-0
          overflow-hidden

          rounded-2xl

          border
          border-[#e6e2d6]

          bg-[#f8f6ef]/55

          transition-all
          duration-500

          group-hover:border-[#d4af37]/30
          group-hover:bg-[#f8f6ef]/80

          motion-reduce:transition-none
        "
      >

        {/* Inner gold line */}

        <div
          aria-hidden="true"
          className="
            absolute
            left-0
            top-0
            bottom-0

            w-0.5

            bg-gradient-to-b
            from-[#8c6818]
            via-[#d4af37]
            to-transparent

            opacity-70
          "
        />


        {hasDescription ? (

          /* =============================================
             DESCRIPTION EXISTS
          ============================================== */

          <div
            className="
              min-w-0

              px-4
              py-4

              min-[375px]:px-5
              min-[375px]:py-5

              sm:px-6
              sm:py-6

              lg:px-7
              lg:py-7

              2xl:px-8
              2xl:py-8
            "
          >

            <p
              className="
                min-w-0

                whitespace-pre-line
                break-words

                text-xs
                leading-6

                text-[#34415a]

                sm:text-sm
                sm:leading-7

                lg:text-[15px]
                lg:leading-7

                2xl:text-base
                2xl:leading-8

                selection:bg-[#d4af37]/20
              "
            >
              {normalizedDescription}
            </p>

          </div>

        ) : (

          /* =============================================
             EMPTY DESCRIPTION
          ============================================== */

          <div
            role="status"
            aria-live="polite"
            className="
              flex

              min-h-[150px]

              flex-col
              items-center
              justify-center

              px-5
              py-8

              text-center

              min-[375px]:min-h-[165px]

              sm:min-h-[180px]
              sm:px-8
              sm:py-10

              lg:min-h-[200px]
            "
          >

            {/* Empty icon */}

            <div
              aria-hidden="true"
              className="
                mb-3

                flex
                h-12
                w-12
                items-center
                justify-center

                rounded-2xl

                border
                border-[#d4af37]/30

                bg-white

                text-[#8c6818]

                shadow-[0_6px_20px_rgba(7,21,47,0.07)]

                transition-all
                duration-500

                hover:scale-105
                hover:-rotate-2

                sm:h-14
                sm:w-14

                motion-reduce:transition-none
                motion-reduce:transform-none
              "
            >
              <i
                className="
                  bi
                  bi-file-text

                  text-xl

                  sm:text-2xl
                "
              />
            </div>


            {/* Empty eyebrow */}

            <span
              className="
                mb-1

                text-[9px]
                font-bold
                uppercase
                tracking-[0.15em]

                text-[#8c6818]

                sm:text-[10px]
              "
            >
              No Content
            </span>


            {/* Empty title */}

            <h4
              className="
                text-sm
                font-extrabold
                tracking-tight

                text-[#17233c]

                sm:text-base
              "
            >
              No description available
            </h4>


            {/* Empty helper */}

            <p
              className="
                mt-1
                max-w-md

                text-xs
                leading-5

                text-[#666666]

                sm:text-sm
                sm:leading-6
              "
            >
              This category does not have a description yet.
            </p>

          </div>

        )}

      </div>


      {/* =================================================
          FOOTER INFORMATION
      ================================================= */}

      {hasDescription && (
        <div
          className="
            relative z-10

            mt-4

            flex
            min-w-0
            items-center
            gap-2

            text-[10px]
            font-medium

            text-[#666666]

            sm:text-xs
          "
        >

          <span
            aria-hidden="true"
            className="
              flex
              h-5
              w-5
              shrink-0
              items-center
              justify-center

              rounded-full

              bg-[#f5e8b3]/50

              text-[#8c6818]
            "
          >
            <i
              className="
                bi
                bi-info
                text-[9px]
              "
            />
          </span>

          <span className="min-w-0 truncate">
            Category description
          </span>

        </div>
      )}


      {/* =================================================
          BOTTOM GOLD ACCENT
      ================================================= */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none

          absolute
          bottom-0
          left-1/2

          h-0.5
          w-24

          -translate-x-1/2

          bg-gradient-to-r
          from-transparent
          via-[#d4af37]
          to-transparent

          opacity-60

          transition-all
          duration-500

          group-hover:w-36
          group-hover:opacity-100

          motion-reduce:transition-none
        "
      />

    </section>
  );
};


export default CategoryDetailsDescription;