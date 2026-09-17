"use strict";

import React, {
  useMemo,
} from "react";


const CategoryDetailsInfoItem = ({
  icon = "bi-info-circle",
  label = "Information",
  value,
  wide = false,
  mono = false,
}) => {
  const safeLabel = useMemo(() => {
    return typeof label === "string" && label.trim()
      ? label.trim()
      : "Information";
  }, [label]);

  const safeValue = useMemo(() => {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return "—";
    }

    return String(value);
  }, [value]);

  const safeIcon = useMemo(() => {
    return typeof icon === "string" && icon.trim()
      ? icon.trim()
      : "bi-info-circle";
  }, [icon]);

  return (
    <article
      className={`
        group/info
        relative
        isolate
        min-w-0
        overflow-hidden
        rounded-2xl
        border
        border-[#e6e2d6]
        bg-white
        p-4
        shadow-[0_8px_24px_rgba(7,21,47,0.06)]
        transition-[transform,box-shadow,border-color]
        duration-300
        ease-out

        min-[375px]:p-4
        min-[480px]:rounded-[1.25rem]
        min-[480px]:p-5
        sm:p-5
        md:p-5
        lg:p-5
        xl:p-6
        2xl:p-6

        hover:-translate-y-1
        hover:border-[#d4af37]/45
        hover:shadow-[0_16px_34px_rgba(7,21,47,0.10)]

        focus-within:border-[#d4af37]/55
        focus-within:shadow-[0_16px_34px_rgba(7,21,47,0.10)]

        motion-reduce:transform-none
        motion-reduce:transition-none

        ${
          wide
            ? "sm:col-span-2"
            : ""
        }
      `}
    >
      {/* =====================================================
          DECORATIVE BACKGROUND
      ===================================================== */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          -right-10
          -top-10
          h-24
          w-24
          rounded-full
          bg-[#d4af37]/[0.07]
          blur-2xl
          transition-transform
          duration-500
          group-hover/info:scale-125
          motion-reduce:transition-none
        "
      />

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          bottom-0
          left-0
          h-px
          w-0
          bg-gradient-to-r
          from-[#d4af37]
          via-[#e6c85c]
          to-transparent
          transition-[width]
          duration-500
          ease-out
          group-hover/info:w-full
          motion-reduce:transition-none
        "
      />

      {/* =====================================================
          TOP GOLD ACCENT
      ===================================================== */}

      <div
        aria-hidden="true"
        className="
          absolute
          inset-x-0
          top-0
          h-[2px]
          origin-left
          scale-x-0
          bg-gradient-to-r
          from-[#8c6818]
          via-[#d4af37]
          to-[#e6c85c]
          transition-transform
          duration-500
          ease-out
          group-hover/info:scale-x-100
          motion-reduce:transition-none
        "
      />

      {/* =====================================================
          CONTENT
      ===================================================== */}

      <div className="relative z-10 min-w-0">
        {/* Label */}
        <div
          className="
            mb-2.5
            flex
            min-w-0
            items-center
            gap-2
            text-[10px]
            font-bold
            uppercase
            tracking-[0.12em]
            text-[#666666]

            min-[375px]:text-[11px]
            sm:mb-3
            sm:text-xs
          "
        >
          {/* Icon */}
          <span
            className="
              flex
              h-8
              w-8
              shrink-0
              items-center
              justify-center
              rounded-xl
              border
              border-[#d4af37]/25
              bg-[#f8f6ef]
              text-[#8c6818]
              shadow-[0_4px_12px_rgba(212,175,55,0.10)]
              transition-[transform,background-color,box-shadow]
              duration-300
              group-hover/info:scale-105
              group-hover/info:bg-[#d4af37]/10
              group-hover/info:shadow-[0_6px_16px_rgba(212,175,55,0.18)]
              motion-reduce:transition-none

              min-[480px]:h-9
              min-[480px]:w-9
              min-[480px]:rounded-[0.8rem]
            "
            aria-hidden="true"
          >
            <i
              className={`
                bi
                ${safeIcon}
                text-sm
                transition-transform
                duration-300
                group-hover/info:rotate-[-4deg]
                motion-reduce:transition-none
              `}
            />
          </span>

          {/* Label text */}
          <span
            className="
              min-w-0
              truncate
              leading-5
            "
            title={safeLabel}
          >
            {safeLabel}
          </span>
        </div>

        {/* =================================================
            VALUE
        ================================================= */}

        <div
          className={`
            min-w-0
            max-w-full
            ${
              mono
                ? `
                  break-all
                  font-mono
                  text-[11px]
                  font-medium
                  leading-5
                  tracking-tight
                  text-[#17233c]

                  min-[375px]:text-xs
                  sm:text-[13px]
                  md:text-sm
                `
                : `
                  break-words
                  text-sm
                  font-bold
                  leading-6
                  text-[#17233c]

                  min-[375px]:text-[15px]
                  sm:text-base
                  md:text-[17px]
                  lg:text-base
                  xl:text-[17px]
                `
            }
          `}
          title={safeValue}
        >
          {safeValue}
        </div>

        {/* =================================================
            VALUE UNDERLINE
        ================================================= */}

        <div
          aria-hidden="true"
          className="
            mt-3
            h-px
            w-8
            bg-[#d4af37]/45
            transition-[width]
            duration-300
            group-hover/info:w-14
            motion-reduce:transition-none
          "
        />
      </div>

      {/* =====================================================
          CORNER DECORATION
      ===================================================== */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          bottom-3
          right-3
          h-2
          w-2
          rounded-full
          bg-[#d4af37]/45
          opacity-60
          transition-[transform,opacity]
          duration-300
          group-hover/info:scale-125
          group-hover/info:opacity-100
          motion-reduce:transition-none

          min-[480px]:bottom-4
          min-[480px]:right-4
        "
      />
    </article>
  );
};

export default CategoryDetailsInfoItem;