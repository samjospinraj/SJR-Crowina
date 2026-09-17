"use strict";

import React, {
  useMemo,
} from "react";


const CategoryDetailsLockBadge = ({
  locked = false,
}) => {
  const isLocked = Boolean(locked);

  const config = useMemo(() => {
    if (isLocked) {
      return {
        label: "Locked",
        icon: "bi-lock-fill",
        ariaLabel: "Category is locked",
        title:
          "This category is locked and cannot be modified",
        wrapper: `
          border-amber-200
          bg-amber-50
          text-amber-700
          shadow-[0_4px_14px_rgba(245,158,11,0.10)]
          hover:border-amber-300
          hover:bg-amber-100
        `,
        iconWrapper: `
          border-amber-200
          bg-amber-100
          text-amber-700
          group-hover/lock:rotate-[-6deg]
        `,
        dot: "bg-amber-500",
      };
    }

    return {
      label: "Available",
      icon: "bi-unlock-fill",
      ariaLabel: "Category is available",
      title:
        "This category is available for modification",
      wrapper: `
        border-emerald-200
        bg-emerald-50
        text-emerald-700
        shadow-[0_4px_14px_rgba(16,185,129,0.08)]
        hover:border-emerald-300
        hover:bg-emerald-100
      `,
      iconWrapper: `
        border-emerald-200
        bg-emerald-100
        text-emerald-700
        group-hover/lock:rotate-[6deg]
      `,
      dot: "bg-emerald-500",
    };
  }, [isLocked]);

  return (
    <span
      role="status"
      aria-label={config.ariaLabel}
      title={config.title}
      className={`
        group/lock
        inline-flex
        min-w-0
        max-w-full
        items-center
        gap-1.5
        rounded-full
        border
        px-2.5
        py-1.5
        text-[10px]
        font-bold
        leading-none
        tracking-wide
        transition-[transform,box-shadow,border-color,background-color]
        duration-300
        ease-out

        min-[375px]:gap-2
        min-[375px]:px-3
        min-[375px]:py-1.5
        min-[375px]:text-[11px]

        sm:text-xs

        hover:-translate-y-0.5
        hover:shadow-md

        focus-within:ring-2
        focus-within:ring-[#d4af37]/30

        motion-reduce:transform-none
        motion-reduce:transition-none

        ${config.wrapper}
      `}
    >
      {/* =====================================================
          STATUS DOT
      ===================================================== */}

      <span
        aria-hidden="true"
        className="
          relative
          flex
          h-1.5
          w-1.5
          shrink-0
          items-center
          justify-center

          min-[375px]:h-2
          min-[375px]:w-2
        "
      >
        <span
          className={`
            absolute
            inset-0
            rounded-full
            opacity-30
            animate-seller-pulse-soft
            motion-reduce:animate-none
            ${config.dot}
          `}
        />

        <span
          className={`
            relative
            h-1.5
            w-1.5
            rounded-full

            min-[375px]:h-2
            min-[375px]:w-2

            ${config.dot}
          `}
        />
      </span>

      {/* =====================================================
          ICON
      ===================================================== */}

      <span
        aria-hidden="true"
        className={`
          flex
          h-6
          w-6
          shrink-0
          items-center
          justify-center
          rounded-full
          border
          transition-[transform,box-shadow,background-color]
          duration-300
          ease-out

          min-[375px]:h-6.5
          min-[375px]:w-6.5

          group-hover/lock:scale-105
          group-hover/lock:shadow-sm

          motion-reduce:transition-none

          ${config.iconWrapper}
        `}
      >
        <i
          className={`
            bi
            ${config.icon}
            text-[10px]

            min-[375px]:text-[11px]

            transition-transform
            duration-300
            motion-reduce:transition-none
          `}
        />
      </span>

      {/* =====================================================
          LABEL
      ===================================================== */}

      <span
        className="
          min-w-0
          truncate
          whitespace-nowrap
        "
      >
        {config.label}
      </span>
    </span>
  );
};

export default CategoryDetailsLockBadge;