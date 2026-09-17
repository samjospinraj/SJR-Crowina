"use strict";

import React from "react";

/* =========================================================
SJR CROWNIA
CATEGORY DETAILS PLACEHOLDER

Handles:

* Missing category image
* Broken image fallback
* Responsive layout
* Premium royal visual
* Subtle animation
* Reduced motion
  ========================================================= */

const CategoryDetailsPlaceholder = ({
className = "",
}) => {
return (
<div
role="img"
aria-label="Category image unavailable"
className={`
group/category-placeholder
relative
isolate
flex
h-full
min-h-[250px]
w-full
items-center
justify-center
overflow-hidden
bg-[#07152f]


    min-[375px]:min-h-[270px]
    min-[480px]:min-h-[310px]
    sm:min-h-[350px]
    md:min-h-[390px]
    lg:min-h-[500px]
    xl:min-h-[550px]
    2xl:min-h-[600px]
    min-[2560px]:min-h-[660px]

    ${className}
  `}
>

  {/* =====================================================
      PREMIUM BACKGROUND
  ===================================================== */}

  <div
    aria-hidden="true"
    className="
      pointer-events-none
      absolute
      inset-0
      bg-gradient-to-br
      from-[#07152f]
      via-[#071d49]
      to-[#0b2c68]
    "
  />


  {/* =====================================================
      GOLD RADIAL GLOW
  ===================================================== */}

  <div
    aria-hidden="true"
    className="
      pointer-events-none
      absolute
      left-1/2
      top-1/2
      h-[55%]
      w-[55%]
      -translate-x-1/2
      -translate-y-1/2
      rounded-full
      bg-[#d4af37]/10
      blur-3xl
      animate-[seller-bg-pulse_4s_ease-in-out_infinite]
      motion-reduce:animate-none

      min-[480px]:h-[50%]
      min-[480px]:w-[50%]
    "
  />


  {/* =====================================================
      SECONDARY NAVY GLOW
  ===================================================== */}

  <div
    aria-hidden="true"
    className="
      pointer-events-none
      absolute
      -left-20
      -top-20
      h-52
      w-52
      rounded-full
      bg-[#0b2c68]/60
      blur-3xl
      opacity-70
    "
  />

  <div
    aria-hidden="true"
    className="
      pointer-events-none
      absolute
      -bottom-24
      -right-20
      h-60
      w-60
      rounded-full
      bg-[#d4af37]/[0.07]
      blur-3xl
    "
  />


  {/* =====================================================
      PREMIUM GRID
  ===================================================== */}

  <div
    aria-hidden="true"
    className="
      pointer-events-none
      absolute
      inset-0
      opacity-[0.07]
      bg-[linear-gradient(rgba(212,175,55,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(212,175,55,0.35)_1px,transparent_1px)]
      bg-[size:36px_36px]
      animate-[seller-grid_18s_linear_infinite]
      motion-reduce:animate-none

      sm:bg-[size:44px_44px]
      lg:bg-[size:52px_52px]
    "
  />


  {/* =====================================================
      FLOATING DECORATIVE PARTICLES
  ===================================================== */}

  <span
    aria-hidden="true"
    className="
      pointer-events-none
      absolute
      left-[14%]
      top-[20%]
      h-1
      w-1
      rounded-full
      bg-[#d4af37]/70
      animate-[seller-float_4s_ease-in-out_infinite]
      motion-reduce:animate-none
    "
  />

  <span
    aria-hidden="true"
    className="
      pointer-events-none
      absolute
      right-[18%]
      top-[30%]
      h-1.5
      w-1.5
      rounded-full
      bg-[#e6c85c]/60
      animate-[seller-float_5s_ease-in-out_0.8s_infinite]
      motion-reduce:animate-none
    "
  />

  <span
    aria-hidden="true"
    className="
      pointer-events-none
      absolute
      bottom-[22%]
      left-[22%]
      h-1.5
      w-1.5
      rounded-full
      bg-[#d4af37]/50
      animate-[seller-float_5s_ease-in-out_1.2s_infinite]
      motion-reduce:animate-none
    "
  />


  {/* =====================================================
      CENTRAL CONTENT
  ===================================================== */}

  <div
    className="
      relative
      z-20
      flex
      flex-col
      items-center
      justify-center
      px-5
      text-center

      sm:px-8
      md:px-10
    "
  >

    {/* ===================================================
        ICON OUTER RING
    =================================================== */}

    <div
      className="
        relative
        flex
        h-20
        w-20
        items-center
        justify-center
        rounded-[1.75rem]
        border
        border-[#d4af37]/35
        bg-white/[0.07]
        shadow-[0_20px_60px_rgba(0,0,0,0.25)]
        backdrop-blur-md

        min-[375px]:h-22
        min-[375px]:w-22

        sm:h-24
        sm:w-24

        md:h-28
        md:w-28

        transition-[transform,box-shadow]
        duration-500
        group-hover/category-placeholder:scale-105
        group-hover/category-placeholder:shadow-[0_24px_70px_rgba(212,175,55,0.16)]

        motion-reduce:transition-none
      "
    >

      {/* Rotating gold ring */}

      <span
        aria-hidden="true"
        className="
          absolute
          -inset-1
          rounded-[1.9rem]
          border
          border-transparent
          border-t-[#d4af37]/70
          border-r-[#d4af37]/25
          animate-spin
          motion-reduce:animate-none

          sm:-inset-1.5
        "
      />


      {/* Inner glow */}

      <span
        aria-hidden="true"
        className="
          absolute
          inset-2
          rounded-2xl
          bg-[#d4af37]/10
          blur-md
        "
      />


      {/* Icon */}

      <i
        aria-hidden="true"
        className="
          bi
          bi-grid-3x3-gap-fill
          relative
          z-10
          text-3xl
          text-[#e6c85c]
          drop-shadow-[0_4px_12px_rgba(212,175,55,0.30)]

          min-[375px]:text-4xl
          sm:text-4xl
          md:text-5xl

          animate-[seller-float_4s_ease-in-out_infinite]
          motion-reduce:animate-none
        "
      />

    </div>


    {/* ===================================================
        LABEL
    =================================================== */}

    <div
      className="
        mt-5
        rounded-full
        border
        border-[#d4af37]/25
        bg-white/[0.07]
        px-3
        py-1.5
        text-[9px]
        font-black
        uppercase
        tracking-[0.18em]
        text-[#e6c85c]
        shadow-sm
        backdrop-blur-md

        min-[375px]:mt-6
        min-[375px]:text-[10px]
        sm:px-4
        sm:py-2
        sm:text-[11px]
      "
    >
      Category Image
    </div>


    {/* ===================================================
        DESCRIPTION
    =================================================== */}

    <p
      className="
        mt-2
        max-w-[240px]
        text-[10px]
        font-medium
        leading-5
        text-white/55

        min-[375px]:max-w-[280px]
        min-[375px]:text-[11px]

        sm:max-w-[320px]
        sm:text-xs
      "
    >
      Image preview is currently unavailable
    </p>

  </div>


  {/* =====================================================
      TOP ROYAL CORNER
  ===================================================== */}

  <div
    aria-hidden="true"
    className="
      pointer-events-none
      absolute
      right-5
      top-5
      h-10
      w-10
      rounded-tr-2xl
      border-r-2
      border-t-2
      border-[#d4af37]/50

      sm:right-6
      sm:top-6
      sm:h-12
      sm:w-12
    "
  />


  {/* =====================================================
      BOTTOM ROYAL CORNER
  ===================================================== */}

  <div
    aria-hidden="true"
    className="
      pointer-events-none
      absolute
      bottom-5
      left-5
      h-10
      w-10
      rounded-bl-2xl
      border-b-2
      border-l-2
      border-[#d4af37]/30

      sm:bottom-6
      sm:left-6
      sm:h-12
      sm:w-12
    "
  />


  {/* =====================================================
      GOLD BOTTOM ACCENT
  ===================================================== */}

  <div
    aria-hidden="true"
    className="
      absolute
      bottom-0
      left-0
      right-0
      z-30
      h-1
      bg-gradient-to-r
      from-[#8c6818]
      via-[#d4af37]
      to-[#8c6818]
      shadow-[0_-2px_12px_rgba(212,175,55,0.20)]
    "
  />

</div>


);
};

export default CategoryDetailsPlaceholder;
