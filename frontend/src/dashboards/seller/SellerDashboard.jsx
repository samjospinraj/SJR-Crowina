"use strict";

import React from "react";

import SellerOverview from "./overview/SellerOverview";


/* =========================================================
   SJR CROWNIA
   SELLER DASHBOARD
   =========================================================
   RESPONSIVE
   ---------------------------------------------------------
   • 320px+ Mobile
   • 360px+ Large Mobile
   • 375px+ Mobile
   • 640px+ Tablet
   • 768px+ Large Tablet
   • 1024px+ Laptop
   • 1280px+ Desktop
   • 1536px+ Large Desktop
   • 1920px+ Full HD
   • 2560px+ 4K
   • 3840px+ Ultra Wide

   DESIGN
   ---------------------------------------------------------
   • Tailwind CSS v4
   • Royal Navy
   • Royal Gold
   • Cream
   • Light mode only
   • Premium seller UI
   • Subtle animations
   • Ambient background
   • Accessibility
   • Reduced-motion support
========================================================= */


const SellerDashboard = () => {
  return (
    <main
      aria-label="Seller Dashboard"
      className="
        relative
        isolate
        min-h-full
        w-full
        min-w-0
        overflow-x-clip

        bg-seller-cream
        text-seller-text

        selection:bg-seller-gold-100
        selection:text-seller-navy
      "
    >

      {/* =====================================================
          AMBIENT BACKGROUND
      ===================================================== */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          inset-0
          z-0
          overflow-hidden
        "
      >

        {/* ---------------------------------------------------
            TOP GOLD GLOW
        --------------------------------------------------- */}

        <div
          className="
            absolute
            -right-24
            -top-24

            h-56
            w-56

            rounded-full

            bg-seller-gold/8
            blur-3xl

            sm:-right-28
            sm:-top-28
            sm:h-72
            sm:w-72

            lg:-right-36
            lg:-top-36
            lg:h-96
            lg:w-96

            2xl:h-[30rem]
            2xl:w-[30rem]

            motion-safe:animate-seller-bg-one
            motion-reduce:animate-none
          "
        />


        {/* ---------------------------------------------------
            LEFT NAVY GLOW
        --------------------------------------------------- */}

        <div
          className="
            absolute
            -left-24
            top-[32%]

            h-52
            w-52

            rounded-full

            bg-seller-navy/4
            blur-3xl

            sm:-left-28
            sm:h-64
            sm:w-64

            md:h-72
            md:w-72

            lg:-left-40
            lg:h-96
            lg:w-96

            2xl:h-[28rem]
            2xl:w-[28rem]

            motion-safe:animate-seller-bg-two
            motion-reduce:animate-none
          "
        />


        {/* ---------------------------------------------------
            BOTTOM GOLD GLOW
        --------------------------------------------------- */}

        <div
          className="
            absolute
            -bottom-32
            right-[10%]

            h-64
            w-64

            rounded-full

            bg-seller-gold/4
            blur-3xl

            sm:h-72
            sm:w-72

            lg:h-96
            lg:w-96

            motion-safe:animate-seller-bg-pulse
            motion-reduce:animate-none
          "
        />


        {/* ---------------------------------------------------
            SUBTLE GRID
        --------------------------------------------------- */}

        <div
          className="
            absolute
            inset-0

            opacity-[0.012]

            [background-image:linear-gradient(to_right,#071d49_1px,transparent_1px),linear-gradient(to_bottom,#071d49_1px,transparent_1px)]
            [background-size:24px_24px]

            sm:opacity-[0.016]
            sm:[background-size:30px_30px]

            md:[background-size:34px_34px]

            lg:opacity-[0.02]
            lg:[background-size:40px_40px]

            2xl:[background-size:48px_48px]

            motion-safe:animate-seller-grid
            motion-reduce:animate-none
          "
        />


        {/* ---------------------------------------------------
            TOP FADE
        --------------------------------------------------- */}

        <div
          className="
            absolute
            inset-x-0
            top-0
            h-48

            bg-gradient-to-b
            from-white/25
            to-transparent

            sm:h-64

            lg:h-80
          "
        />


        {/* ---------------------------------------------------
            BOTTOM FADE
        --------------------------------------------------- */}

        <div
          className="
            absolute
            inset-x-0
            bottom-0
            h-40

            bg-gradient-to-t
            from-seller-cream
            to-transparent

            sm:h-56

            lg:h-72
          "
        />

      </div>


      {/* =====================================================
          MAIN CONTENT CONTAINER
      ===================================================== */}

      <div
        className="
          relative
          z-10

          mx-auto
          w-full
          min-w-0

          max-w-[2200px]

          px-3
          py-4

          min-[360px]:px-4
          min-[360px]:py-5

          min-[375px]:px-4

          sm:px-5
          sm:py-6

          md:px-6
          md:py-7

          lg:px-8
          lg:py-8

          xl:px-10
          xl:py-9

          2xl:px-12
          2xl:py-10

          3xl:px-14
          3xl:py-12

          4xl:px-20
          4xl:py-14

          5xl:px-24
          5xl:py-16
        "
      >

        {/* ===================================================
            DASHBOARD HERO
        =================================================== */}

        <header
          className="
            group
            relative
            mb-5
            w-full
            min-w-0
            overflow-hidden

            rounded-2xl
            border
            border-seller-border

            bg-white

            shadow-seller

            sm:mb-6
            sm:rounded-3xl

            md:mb-7

            lg:mb-8

            xl:mb-9

            motion-safe:animate-seller-fade-up
            motion-reduce:animate-none
          "
        >

          {/* -------------------------------------------------
              ROYAL TOP BORDER
          ------------------------------------------------- */}

          <div
            aria-hidden="true"
            className="
              absolute
              inset-x-0
              top-0
              h-[3px]

              bg-gradient-to-r
              from-seller-navy
              via-seller-gold
              to-seller-navy

              opacity-90
            "
          />


          {/* -------------------------------------------------
              SOFT GOLD CORNER GLOW
          ------------------------------------------------- */}

          <div
            aria-hidden="true"
            className="
              pointer-events-none
              absolute
              -right-20
              -top-20

              h-44
              w-44

              rounded-full

              bg-seller-gold/8
              blur-3xl

              transition-transform
              duration-700

              group-hover:scale-110

              motion-reduce:transition-none
            "
          />


          {/* -------------------------------------------------
              HERO CONTENT
          ------------------------------------------------- */}

          <div
            className="
              relative
              flex
              min-w-0
              flex-col

              gap-5

              px-4
              pb-5
              pt-6

              min-[360px]:px-5

              sm:px-6
              sm:pb-6
              sm:pt-7

              md:flex-row
              md:items-center
              md:justify-between
              md:gap-8

              lg:px-8
              lg:pb-8
              lg:pt-9

              xl:px-9
              xl:pb-9

              2xl:px-10
              2xl:pb-10
            "
          >

            {/* =================================================
                LEFT HERO CONTENT
            ================================================= */}

            <div
              className="
                min-w-0
                flex-1

                motion-safe:animate-seller-fade-left
                motion-reduce:animate-none
              "
            >

              {/* -------------------------------------------------
                  EYEBROW
              ------------------------------------------------- */}

              <div
                className="
                  mb-2

                  flex
                  min-w-0
                  items-center
                  gap-2
                "
              >

                <span
                  aria-hidden="true"
                  className="
                    h-1.5
                    w-6
                    shrink-0
                    rounded-full

                    bg-seller-gold

                    sm:w-8

                    motion-safe:animate-seller-pulse-soft
                    motion-reduce:animate-none
                  "
                />

                <span
                  className="
                    truncate

                    text-[9px]
                    font-extrabold
                    uppercase
                    tracking-[0.16em]

                    text-seller-gold-deep

                    sm:text-[10px]
                    sm:tracking-[0.2em]

                    md:text-xs
                  "
                >
                  Seller Center
                </span>

              </div>


              {/* -------------------------------------------------
                  TITLE
              ------------------------------------------------- */}

              <h1
                className="
                  m-0
                  max-w-full

                  text-[1.45rem]
                  font-black
                  leading-[1.12]
                  tracking-[-0.03em]

                  text-seller-navy

                  min-[360px]:text-[1.55rem]

                  min-[375px]:text-[1.65rem]

                  sm:text-2xl

                  md:text-3xl

                  lg:text-[2.15rem]

                  xl:text-4xl

                  2xl:text-[2.65rem]

                  3xl:text-5xl
                "
              >
                Seller Dashboard
              </h1>


              {/* -------------------------------------------------
                  DESCRIPTION
              ------------------------------------------------- */}

              <p
                className="
                  m-0
                  mt-2

                  max-w-2xl

                  text-[11px]
                  leading-5

                  text-seller-muted

                  min-[375px]:text-xs

                  sm:mt-2.5
                  sm:text-sm
                  sm:leading-6

                  md:max-w-3xl

                  lg:text-[15px]
                "
              >
                Monitor your store performance, products,
                orders and business activity from one place.
              </p>

            </div>


            {/* =================================================
                STORE STATUS
            ================================================= */}

            <div
              className="
                flex
                w-full
                shrink-0
                items-center

                md:w-auto

                motion-safe:animate-seller-fade-right
                motion-reduce:animate-none
              "
            >

              <div
                className="
                  flex
                  w-full
                  items-center
                  justify-center
                  gap-2.5

                  rounded-full

                  border
                  border-seller-gold-200

                  bg-seller-gold-50

                  px-4
                  py-2.5

                  text-[11px]
                  font-bold

                  text-seller-gold-deep

                  shadow-sm

                  transition-all
                  duration-300

                  hover:border-seller-gold-300
                  hover:shadow-md

                  min-[375px]:text-xs

                  sm:w-auto
                  sm:px-5
                  sm:py-3

                  md:px-5

                  motion-reduce:transition-none
                "
              >

                {/* STATUS DOT */}

                <span
                  aria-hidden="true"
                  className="
                    relative
                    flex
                    h-2
                    w-2
                    shrink-0
                  "
                >

                  <span
                    className="
                      absolute
                      inset-0
                      rounded-full

                      bg-seller-success-500
                      opacity-50

                      motion-safe:animate-ping
                      motion-reduce:animate-none
                    "
                  />

                  <span
                    className="
                      relative
                      h-2
                      w-2
                      rounded-full
                      bg-seller-success-500
                    "
                  />

                </span>


                <span className="whitespace-nowrap">
                  Store Active
                </span>

              </div>

            </div>

          </div>


          {/* -------------------------------------------------
              HERO BOTTOM LINE
          ------------------------------------------------- */}

          <div
            aria-hidden="true"
            className="
              h-px
              w-full

              bg-gradient-to-r
              from-transparent
              via-seller-gold/30
              to-transparent
            "
          />

        </header>


        {/* ===================================================
            OVERVIEW SECTION
        =================================================== */}

        <section
          aria-labelledby="seller-overview-title"
          className="
            relative
            min-w-0

            motion-safe:animate-seller-fade-up
            motion-reduce:animate-none
          "
        >

          <h2
            id="seller-overview-title"
            className="sr-only"
          >
            Seller Overview
          </h2>

          <SellerOverview />

        </section>

      </div>


      {/* =====================================================
          DESKTOP DECORATION
      ===================================================== */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          bottom-20
          right-[-3rem]

          hidden

          h-28
          w-28

          rounded-full

          border
          border-seller-gold/10

          lg:block

          xl:right-[-4rem]
          xl:h-40
          xl:w-40

          2xl:h-52
          2xl:w-52

          motion-safe:animate-seller-decoration
          motion-reduce:animate-none
        "
      />


      {/* =====================================================
          SMALL ROYAL ORNAMENT
      ===================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          bottom-12
          left-[8%]

          hidden

          h-1.5
          w-1.5

          rounded-full

          bg-seller-gold/40

          lg:block

          motion-safe:animate-seller-pulse-soft
          motion-reduce:animate-none
        "
      />

    </main>
  );
};


export default SellerDashboard;