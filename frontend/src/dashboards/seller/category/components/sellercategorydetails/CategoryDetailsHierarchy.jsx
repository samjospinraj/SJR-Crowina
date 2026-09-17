"use strict";

import React, {
useMemo,
} from "react";

const CategoryDetailsHierarchy = ({
type,
item,
}) => {
const categoryName =
item?.category?.name ??
item?.parentCategory?.name ??
item?.categoryName ??
item?.parentCategoryName ??
null;

const subcategoryName =
item?.subcategory?.name ??
item?.subCategory?.name ??
item?.parentSubcategory?.name ??
item?.parentSubCategory?.name ??
item?.subcategoryName ??
item?.subCategoryName ??
null;

const currentName =
item?.name ??
"Unnamed";

const safeType =
String(type || "")
.trim()
.toLowerCase();

const safeCurrentName =
String(currentName || "Unnamed").trim();

const safeCategoryName =
categoryName
? String(categoryName).trim()
: "Parent Category";

const safeSubcategoryName =
subcategoryName
? String(subcategoryName).trim()
: "Parent Sub Category";

/* =========================================================
BUILD HIERARCHY
========================================================= */

const levels = useMemo(() => {
if (safeType === "category") {
return [
{
id: "category",
label: "Category",
name: safeCurrentName,
icon: "bi-grid-3x3-gap-fill",
current: true,
description: "Top-level category",
},
];
}


if (safeType === "subcategory") {
  return [
    {
      id: "category",
      label: "Category",
      name: safeCategoryName,
      icon: "bi-grid-3x3-gap-fill",
      current: false,
      description: "Parent category",
    },
    {
      id: "subcategory",
      label: "Sub Category",
      name: safeCurrentName,
      icon: "bi-diagram-2-fill",
      current: true,
      description: "Current sub category",
    },
  ];
}


if (safeType === "subsubcategory") {
  return [
    {
      id: "category",
      label: "Category",
      name: safeCategoryName,
      icon: "bi-grid-3x3-gap-fill",
      current: false,
      description: "Root category",
    },
    {
      id: "subcategory",
      label: "Sub Category",
      name: safeSubcategoryName,
      icon: "bi-diagram-2-fill",
      current: false,
      description: "Parent sub category",
    },
    {
      id: "subsubcategory",
      label: "Sub Sub Category",
      name: safeCurrentName,
      icon: "bi-diagram-3-fill",
      current: true,
      description: "Current sub sub category",
    },
  ];
}


return [
  {
    id: "category",
    label: "Category",
    name: safeCurrentName,
    icon: "bi-grid-3x3-gap-fill",
    current: true,
    description: "Current category",
  },
];


}, [
safeType,
safeCurrentName,
safeCategoryName,
safeSubcategoryName,
]);

const currentIndex =
Math.max(
0,
levels.findIndex(
(level) => level.current
)
);

const hierarchySummary =
levels.length === 1
? "Single-level category"
: `${levels.length}-level category structure`;

return ( <section
   aria-labelledby="category-hierarchy-title"
   className="
     group/hierarchy
     relative
     isolate
     w-full
     max-w-[2560px]
     overflow-hidden
     rounded-[24px]
     border
     border-[#e6e2d6]
     bg-white
     p-4
     shadow-[0_12px_35px_rgba(7,21,47,0.07)]
     animate-seller-fade-up
     motion-reduce:animate-none
     sm:rounded-[28px]
     sm:p-6
     lg:p-7
     xl:p-8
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
        -right-20
        -top-20
        h-52
        w-52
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
        -bottom-24
        -left-20
        h-56
        w-56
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
      HEADER
  ====================================================== */}

  <div
    className="
      mb-6
      flex
      min-w-0
      items-start
      justify-between
      gap-4
      sm:mb-7
      lg:mb-8
    "
  >

    <div
      className="
        flex
        min-w-0
        items-center
        gap-3
        sm:gap-4
      "
    >

      {/* Header icon */}

      <div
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
          bg-[#f8f6ef]
          text-[#8c6818]
          shadow-sm
          transition-transform
          duration-300
          group-hover/hierarchy:scale-105
          sm:h-12
          sm:w-12
          lg:h-14
          lg:w-14
          motion-reduce:transform-none
        "
      >

        <span
          aria-hidden="true"
          className="
            absolute
            inset-0
            rounded-2xl
            bg-[#d4af37]/10
            animate-seller-bg-pulse
            motion-reduce:animate-none
          "
        />

        <i
          aria-hidden="true"
          className="
            bi
            bi-diagram-3-fill
            relative
            text-lg
            sm:text-xl
            lg:text-2xl
          "
        />

      </div>


      {/* Header text */}

      <div className="min-w-0">

        <div
          className="
            mb-0.5
            flex
            items-center
            gap-2
          "
        >

          <h3
            id="category-hierarchy-title"
            className="
              truncate
              text-base
              font-black
              tracking-tight
              text-[#071d49]
              sm:text-lg
              lg:text-xl
            "
          >
            Category Hierarchy
          </h3>

        </div>

        <p
          className="
            truncate
            text-[11px]
            font-medium
            text-[#666666]
            sm:text-xs
          "
        >
          {hierarchySummary}
        </p>

      </div>

    </div>


    {/* Level count */}

    <div
      className="
        hidden
        shrink-0
        items-center
        gap-2
        rounded-full
        border
        border-[#d4af37]/30
        bg-[#f8f6ef]
        px-3
        py-1.5
        text-[10px]
        font-black
        uppercase
        tracking-[0.12em]
        text-[#8c6818]
        min-[480px]:inline-flex
        sm:px-4
        sm:py-2
        sm:text-[11px]
      "
    >

      <span
        aria-hidden="true"
        className="
          h-1.5
          w-1.5
          rounded-full
          bg-[#d4af37]
          animate-seller-pulse-soft
          motion-reduce:animate-none
        "
      />

      {levels.length}{" "}
      {levels.length === 1
        ? "Level"
        : "Levels"}

    </div>

  </div>


  {/* =====================================================
      MOBILE / DESKTOP HIERARCHY
  ====================================================== */}

  <div
    role="list"
    aria-label="Category hierarchy"
    className="
      relative
      min-w-0
    "
  >

    {levels.map(
      (level, index) => {
        const isCurrent =
          level.current;

        const isPast =
          index < currentIndex;

        const isLast =
          index === levels.length - 1;

        return (
          <React.Fragment
            key={level.id}
          >

            {/* =================================================
                LEVEL CARD
            ================================================== */}

            <div
              role="listitem"
              className={`
                group/level
                relative
                min-w-0
                overflow-hidden
                rounded-2xl
                border
                p-3
                transition-[transform,box-shadow,border-color,background-color]
                duration-300
                animate-seller-fade-up
                motion-reduce:animate-none
                sm:p-4
                lg:p-5

                ${
                  isCurrent
                    ? `
                      border-[#d4af37]
                      bg-[#f8f6ef]
                      shadow-[0_10px_28px_rgba(212,175,55,0.12)]
                      hover:-translate-y-0.5
                      hover:shadow-[0_16px_35px_rgba(212,175,55,0.16)]
                    `
                    : `
                      border-[#e6e2d6]
                      bg-white
                      hover:-translate-y-0.5
                      hover:border-[#d4af37]/40
                      hover:shadow-[0_12px_30px_rgba(7,21,47,0.07)]
                    `
                }

                motion-reduce:transform-none
              `}
              style={{
                animationDelay:
                  `${Math.min(index * 90, 180)}ms`,
              }}
            >

              {/* Current gold glow */}

              {isCurrent && (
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
                    bg-[#d4af37]/15
                    blur-2xl
                    animate-seller-bg-pulse
                    motion-reduce:animate-none
                  "
                />
              )}


              {/* Current top accent */}

              {isCurrent && (
                <div
                  aria-hidden="true"
                  className="
                    absolute
                    left-4
                    right-4
                    top-0
                    h-0.5
                    rounded-full
                    bg-gradient-to-r
                    from-transparent
                    via-[#d4af37]
                    to-transparent
                    sm:left-5
                    sm:right-5
                  "
                />
              )}


              <div
                className="
                  relative
                  flex
                  min-w-0
                  items-center
                  gap-3
                  sm:gap-4
                "
              >

                {/* =========================================
                    ICON
                ========================================== */}

                <div
                  className={`
                    relative
                    flex
                    h-11
                    w-11
                    shrink-0
                    items-center
                    justify-center
                    overflow-hidden
                    rounded-xl
                    transition-[transform,box-shadow]
                    duration-300
                    group-hover/level:scale-105
                    sm:h-12
                    sm:w-12
                    lg:h-14
                    lg:w-14
                    motion-reduce:transform-none

                    ${
                      isCurrent
                        ? `
                          bg-[#d4af37]
                          text-[#071d49]
                          shadow-[0_8px_20px_rgba(212,175,55,0.28)]
                        `
                        : `
                          bg-[#f8f6ef]
                          text-[#071d49]
                          border
                          border-[#e6e2d6]
                        `
                    }
                  `}
                >

                  <i
                    aria-hidden="true"
                    className={`
                      bi
                      ${level.icon}
                      text-base
                      sm:text-lg
                      lg:text-xl
                    `}
                  />

                  {/* Icon shine */}

                  <span
                    aria-hidden="true"
                    className="
                      pointer-events-none
                      absolute
                      inset-y-0
                      -left-1/2
                      w-1/3
                      skew-x-[-20deg]
                      bg-white/30
                      opacity-0
                      transition-all
                      duration-700
                      group-hover/level:left-[120%]
                      group-hover/level:opacity-100
                      motion-reduce:hidden
                    "
                  />

                </div>


                {/* =========================================
                    LEVEL INFORMATION
                ========================================== */}

                <div
                  className="
                    min-w-0
                    flex-1
                  "
                >

                  <div
                    className="
                      mb-0.5
                      flex
                      min-w-0
                      items-center
                      gap-2
                    "
                  >

                    <span
                      className={`
                        truncate
                        text-[9px]
                        font-black
                        uppercase
                        tracking-[0.13em]
                        sm:text-[10px]
                        sm:tracking-[0.16em]
                        ${
                          isCurrent
                            ? "text-[#8c6818]"
                            : "text-[#666666]"
                        }
                      `}
                    >
                      {level.label}
                    </span>

                    {isPast && (
                      <span
                        className="
                          hidden
                          items-center
                          gap-1
                          text-[9px]
                          font-bold
                          text-emerald-600
                          sm:inline-flex
                        "
                      >
                        <i
                          aria-hidden="true"
                          className="bi bi-check-circle-fill"
                        />

                        Parent
                      </span>
                    )}

                  </div>


                  <div
                    className={`
                      min-w-0
                      break-words
                      text-sm
                      font-black
                      leading-5
                      sm:text-base
                      sm:leading-6
                      lg:text-lg
                      ${
                        isCurrent
                          ? "text-[#071d49]"
                          : "text-[#17233c]"
                      }
                    `}
                    title={level.name}
                  >
                    {level.name}
                  </div>


                  <div
                    className="
                      mt-0.5
                      hidden
                      text-[10px]
                      font-medium
                      text-[#666666]
                      sm:block
                    "
                  >
                    {level.description}
                  </div>

                </div>


                {/* =========================================
                    CURRENT BADGE
                ========================================== */}

                {isCurrent && (
                  <div
                    className="
                      flex
                      shrink-0
                      items-center
                      gap-1.5
                      rounded-full
                      border
                      border-[#071d49]
                      bg-[#071d49]
                      px-2
                      py-1
                      text-[8px]
                      font-black
                      uppercase
                      tracking-[0.12em]
                      text-white
                      shadow-sm
                      sm:px-3
                      sm:py-1.5
                      sm:text-[9px]
                    "
                  >

                    <span
                      aria-hidden="true"
                      className="
                        h-1.5
                        w-1.5
                        rounded-full
                        bg-[#d4af37]
                        animate-seller-pulse-soft
                        motion-reduce:animate-none
                      "
                    />

                    <span className="hidden min-[375px]:inline">
                      Current
                    </span>

                  </div>
                )}

              </div>


              {/* Mobile description */}

              <div
                className="
                  relative
                  mt-2
                  pl-14
                  text-[10px]
                  font-medium
                  text-[#666666]
                  sm:hidden
                "
              >
                {level.description}
              </div>

            </div>


            {/* =================================================
                CONNECTOR
            ================================================== */}

            {!isLast && (
              <div
                aria-hidden="true"
                className="
                  relative
                  ml-5
                  h-7
                  w-px
                  sm:ml-6
                  sm:h-8
                  lg:ml-7
                "
              >

                <div
                  className={`
                    absolute
                    inset-y-0
                    left-0
                    w-px
                    ${
                      isPast
                        ? "bg-[#d4af37]"
                        : "bg-[#e6e2d6]"
                    }
                  `}
                />

                <div
                  className="
                    absolute
                    bottom-0
                    left-1/2
                    h-2
                    w-2
                    -translate-x-1/2
                    rotate-45
                    border-b
                    border-r
                    border-[#d4af37]
                    bg-white
                  "
                />

              </div>
            )}

          </React.Fragment>
        );
      }
    )}

  </div>


  {/* =====================================================
      FOOTER SUMMARY
  ====================================================== */}

  <div
    className="
      mt-5
      flex
      min-w-0
      flex-col
      gap-2
      border-t
      border-[#efede5]
      pt-4
      sm:mt-6
      sm:flex-row
      sm:items-center
      sm:justify-between
      sm:pt-5
    "
  >

    <div
      className="
        flex
        min-w-0
        items-center
        gap-2
        text-[10px]
        font-bold
        text-[#666666]
        sm:text-xs
      "
    >

      <i
        aria-hidden="true"
        className="
          bi
          bi-signpost-2-fill
          shrink-0
          text-[#8c6818]
        "
      />

      <span className="truncate">
        Current level:{" "}
        <span className="font-black text-[#071d49]">
          {levels[currentIndex]?.label ||
            "Category"}
        </span>
      </span>

    </div>


    <div
      className="
        flex
        shrink-0
        items-center
        gap-2
        text-[9px]
        font-black
        uppercase
        tracking-[0.12em]
        text-[#8c6818]
        sm:text-[10px]
      "
    >

      <span
        aria-hidden="true"
        className="
          h-1.5
          w-1.5
          rounded-full
          bg-[#d4af37]
        "
      />

      SJR CROWNIA

    </div>

  </div>


  {/* Bottom accent */}

  <div
    aria-hidden="true"
    className="
      absolute
      bottom-0
      left-0
      h-0.5
      w-full
      bg-gradient-to-r
      from-transparent
      via-[#d4af37]/70
      to-transparent
    "
  />

</section>


);
};

export default CategoryDetailsHierarchy;
