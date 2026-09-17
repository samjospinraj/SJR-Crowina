"use strict";

import React, {
  useMemo,
} from "react";


const CategoryDetailsStatusBadge = ({
  status,
}) => {
  /* =========================================================
     NORMALIZE STATUS
  ========================================================= */

  const normalizedStatus =
    useMemo(
      () =>
        String(
          status ?? ""
        )
          .trim()
          .toLowerCase(),
      [status]
    );


  const isActive =
    normalizedStatus === "active";


  /* =========================================================
     STATUS CONFIG
  ========================================================= */

  const config =
    useMemo(() => {
      if (isActive) {
        return {
          label: "Active",
          ariaLabel:
            "Category status: Active",

          container:
            "border-emerald-200 bg-emerald-50 text-emerald-700",

          dot:
            "bg-emerald-500",

          glow:
            "shadow-[0_4px_16px_rgba(16,185,129,0.10)]",

          accent:
            "bg-emerald-500",

          icon:
            "bi-check-circle-fill",
        };
      }

      return {
        label: "Inactive",
        ariaLabel:
          "Category status: Inactive",

        container:
          "border-red-200 bg-red-50 text-red-700",

        dot:
          "bg-red-500",

        glow:
          "shadow-[0_4px_16px_rgba(239,68,68,0.10)]",

        accent:
          "bg-red-500",

        icon:
          "bi-x-circle-fill",
      };
    }, [isActive]);


  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <span
      role="status"
      aria-label={config.ariaLabel}
      title={config.ariaLabel}
      className={`
        group/status
        relative
        inline-flex
        min-w-0
        max-w-full
        items-center
        overflow-hidden
        rounded-full
        border
        ${config.container}
        ${config.glow}
        px-2.5
        py-1.5
        text-[10px]
        font-extrabold
        uppercase
        tracking-[0.12em]
        transition-all
        duration-300
        ease-out
        hover:-translate-y-0.5
        hover:shadow-md

        min-[375px]:px-3
        min-[375px]:text-[11px]

        sm:px-3.5
        sm:py-1.5
        sm:text-xs

        md:px-4
        md:py-2

        motion-reduce:transform-none
        motion-reduce:transition-none
      `}
    >

      {/* =====================================================
          TOP SHINE
      ===================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          inset-x-0
          top-0
          h-px
          bg-white/80
        "
      />


      {/* =====================================================
          STATUS DOT
      ===================================================== */}

      <span
        aria-hidden="true"
        className="
          relative
          flex
          h-2
          w-2
          shrink-0
          items-center
          justify-center

          min-[375px]:h-2.5
          min-[375px]:w-2.5

          sm:h-2.5
          sm:w-2.5
        "
      >

        {/* Outer pulse */}

        <span
          className={`
            absolute
            inset-0
            rounded-full
            ${config.dot}
            opacity-30
            ${
              isActive
                ? "animate-seller-pulse-soft"
                : "animate-[seller-pulse-soft_2.8s_ease-in-out_infinite]"
            }
            motion-reduce:animate-none
          `}
        />


        {/* Core dot */}

        <span
          className={`
            relative
            h-1.5
            w-1.5
            rounded-full
            ${config.dot}

            min-[375px]:h-2
            min-[375px]:w-2
          `}
        />
      </span>


      {/* =====================================================
          STATUS ICON
      ===================================================== */}

      <i
        aria-hidden="true"
        className={`
          bi
          ${config.icon}
          shrink-0
          text-[10px]
          transition-transform
          duration-300
          group-hover/status:scale-110
          sm:text-xs
          md:text-sm
          motion-reduce:transition-none
        `}
      />


      {/* =====================================================
          LABEL
      ===================================================== */}

      <span
        className="
          min-w-0
          truncate
          leading-none
        "
      >
        {config.label}
      </span>


      {/* =====================================================
          BOTTOM ACCENT
      ===================================================== */}

      <span
        aria-hidden="true"
        className={`
          pointer-events-none
          absolute
          inset-x-3
          bottom-0
          h-px
          ${config.accent}
          opacity-50
          transition-all
          duration-300
          group-hover/status:inset-x-1
          motion-reduce:transition-none
        `}
      />

    </span>
  );
};


export default CategoryDetailsStatusBadge;