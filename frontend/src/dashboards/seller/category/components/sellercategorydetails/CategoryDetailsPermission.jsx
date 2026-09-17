"use strict";

import React, {
  useMemo,
} from "react";

import CategoryDetailsLockBadge
  from "./CategoryDetailsLockBadge";


const CategoryDetailsPermission = ({
  locked = false,
  isCreator = false,
  isAdmin = false,
  canEdit = false,
}) => {
  const permissionState = useMemo(() => {
    if (isAdmin) {
      return {
        title: "Administrative Access",
        subtitle: "Full category management access",
        message:
          "Administrative access allows category management.",
        icon: "bi-shield-check",
        iconWrapper: `
          border-[#d4af37]/30
          bg-[#d4af37]/10
          text-[#8c6818]
        `,
        messageWrapper: `
          border-[#d4af37]/25
          bg-[#f5e8b3]/30
        `,
        accent: "bg-[#d4af37]",
      };
    }

    if (locked) {
      return {
        title: "Category Locked",
        subtitle: "Product-linked category protection",
        message:
          "This category is locked because it is connected to products.",
        icon: "bi-lock-fill",
        iconWrapper: `
          border-amber-200
          bg-amber-50
          text-amber-700
        `,
        messageWrapper: `
          border-amber-200
          bg-amber-50/70
        `,
        accent: "bg-amber-500",
      };
    }

    if (canEdit) {
      return {
        title: "Edit Permission",
        subtitle: "Category management access",
        message:
          "You have permission to edit this category.",
        icon: "bi-pencil-fill",
        iconWrapper: `
          border-emerald-200
          bg-emerald-50
          text-emerald-700
        `,
        messageWrapper: `
          border-emerald-200
          bg-emerald-50/60
        `,
        accent: "bg-emerald-500",
      };
    }

    return {
      title: "View Access",
      subtitle: "Category visibility",
      message:
        "You can view this category.",
      icon: "bi-eye-fill",
      iconWrapper: `
        border-[#d4af37]/25
        bg-[#f8f6ef]
        text-[#8c6818]
      `,
      messageWrapper: `
        border-[#e6e2d6]
        bg-[#f8f6ef]/70
      `,
      accent: "bg-[#d4af37]",
    };
  }, [
    locked,
    isAdmin,
    canEdit,
  ]);


  const showCreator =
    Boolean(isCreator);

  const showAdmin =
    Boolean(isAdmin);

  const showProductLinked =
    Boolean(locked);


  return (
    <section
      aria-labelledby="category-permission-title"
      className="
        group/permission
        relative
        isolate
        w-full
        max-w-[2560px]
        overflow-hidden
        rounded-3xl
        border
        border-[#e6e2d6]
        bg-white
        p-4
        shadow-[0_10px_30px_rgba(7,21,47,0.06)]
        transition-[box-shadow,border-color,transform]
        duration-300
        ease-out

        min-[375px]:p-5
        min-[480px]:p-6
        sm:p-7
        md:p-8
        lg:p-8
        xl:p-9
        2xl:p-10

        hover:border-[#d4af37]/35
        hover:shadow-[0_18px_42px_rgba(7,21,47,0.09)]

        motion-reduce:transition-none
        motion-reduce:transform-none
      "
    >

      {/* =====================================================
          DECORATIVE BACKGROUND
      ===================================================== */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          -right-20
          -top-20
          h-48
          w-48
          rounded-full
          bg-[#d4af37]/[0.06]
          blur-3xl
          transition-transform
          duration-700
          group-hover/permission:scale-125
          motion-reduce:transition-none
        "
      />

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          -bottom-20
          -left-20
          h-44
          w-44
          rounded-full
          bg-[#071d49]/[0.035]
          blur-3xl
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
          h-[3px]
          bg-gradient-to-r
          from-[#8c6818]
          via-[#d4af37]
          to-[#e6c85c]
        "
      />

      {/* =====================================================
          HEADER
      ===================================================== */}

      <div
        className="
          relative
          z-10
          mb-5
          flex
          min-w-0
          flex-col
          gap-4

          min-[420px]:flex-row
          min-[420px]:items-center
          min-[420px]:justify-between

          sm:mb-6
        "
      >

        {/* Header identity */}

        <div
          className="
            flex
            min-w-0
            items-center
            gap-3
            sm:gap-4
          "
        >

          {/* Shield icon */}

          <div
            className="
              relative
              flex
              h-11
              w-11
              shrink-0
              items-center
              justify-center
              rounded-2xl
              border
              border-[#d4af37]/30
              bg-[#f8f6ef]
              text-[#8c6818]
              shadow-[0_8px_20px_rgba(212,175,55,0.12)]
              transition-[transform,box-shadow]
              duration-300

              min-[375px]:h-12
              min-[375px]:w-12
              sm:h-14
              sm:w-14

              group-hover/permission:scale-105
              group-hover/permission:shadow-[0_10px_24px_rgba(212,175,55,0.18)]

              motion-reduce:transition-none
            "
          >
            <i
              aria-hidden="true"
              className="
                bi
                bi-shield-lock-fill
                text-lg
                sm:text-xl
              "
            />

            {/* Status dot */}

            <span
              aria-hidden="true"
              className="
                absolute
                -right-0.5
                -top-0.5
                h-2.5
                w-2.5
                rounded-full
                bg-[#d4af37]
                ring-2
                ring-white
                animate-seller-pulse-soft
                motion-reduce:animate-none
              "
            />
          </div>


          {/* Header text */}

          <div className="min-w-0">
            <p
              className="
                mb-0.5
                text-[9px]
                font-black
                uppercase
                tracking-[0.16em]
                text-[#8c6818]

                min-[375px]:text-[10px]
                sm:text-[11px]
              "
            >
              SJR CROWNIA
            </p>

            <h3
              id="category-permission-title"
              className="
                truncate
                text-base
                font-black
                leading-tight
                text-[#071d49]

                min-[375px]:text-lg
                sm:text-xl
              "
            >
              Permission
            </h3>

            <p
              className="
                mt-1
                truncate
                text-[10px]
                font-medium
                text-[#666666]

                min-[375px]:text-xs
              "
            >
              Access and ownership
            </p>
          </div>
        </div>


        {/* Lock badge */}

        <div
          className="
            shrink-0
            self-start

            min-[420px]:self-auto
          "
        >
          <CategoryDetailsLockBadge
            locked={locked}
          />
        </div>

      </div>


      {/* =====================================================
          PERMISSION MESSAGE
      ===================================================== */}

      <div
        className={`
          relative
          z-10
          overflow-hidden
          rounded-2xl
          border
          p-4
          transition-[transform,box-shadow]
          duration-300

          min-[375px]:p-5
          sm:p-6

          hover:shadow-[0_10px_25px_rgba(7,21,47,0.06)]

          motion-reduce:transition-none

          ${permissionState.messageWrapper}
        `}
      >

        {/* State accent */}

        <div
          aria-hidden="true"
          className={`
            absolute
            bottom-0
            left-0
            top-0
            w-1
            ${permissionState.accent}
          `}
        />


        <div
          className="
            flex
            min-w-0
            items-start
            gap-3

            min-[375px]:gap-4
          "
        >

          {/* Permission icon */}

          <div
            className={`
              flex
              h-10
              w-10
              shrink-0
              items-center
              justify-center
              rounded-xl
              border
              shadow-sm
              transition-[transform,box-shadow]
              duration-300

              min-[375px]:h-11
              min-[375px]:w-11
              sm:h-12
              sm:w-12

              group-hover/permission:scale-105

              motion-reduce:transition-none

              ${permissionState.iconWrapper}
            `}
          >
            <i
              aria-hidden="true"
              className={`
                bi
                ${permissionState.icon}
                text-base
                sm:text-lg
              `}
            />
          </div>


          {/* Message */}

          <div className="min-w-0 flex-1">

            <p
              className="
                text-[13px]
                font-black
                leading-5
                text-[#17233c]

                min-[375px]:text-sm
                sm:text-base
                sm:leading-6
              "
            >
              {permissionState.title}
            </p>

            <p
              className="
                mt-0.5
                text-[10px]
                font-medium
                text-[#666666]

                min-[375px]:text-xs
              "
            >
              {permissionState.subtitle}
            </p>

            <p
              className="
                mt-3
                break-words
                text-xs
                font-semibold
                leading-5
                text-[#34415a]

                min-[375px]:text-[13px]
                sm:text-sm
                sm:leading-6
              "
            >
              {permissionState.message}
            </p>


            {/* =================================================
                PERMISSION TAGS
            ================================================= */}

            {(showCreator ||
              showAdmin ||
              showProductLinked) && (
              <div
                className="
                  mt-4
                  flex
                  flex-wrap
                  gap-2
                "
                aria-label="Permission details"
              >

                {/* Creator */}

                {showCreator && (
                  <span
                    className="
                      inline-flex
                      min-h-8
                      items-center
                      gap-1.5
                      rounded-full
                      border
                      border-[#d4af37]/25
                      bg-white
                      px-2.5
                      py-1.5
                      text-[10px]
                      font-bold
                      text-[#071d49]
                      shadow-sm
                      transition-[transform,box-shadow]
                      duration-300
                      hover:-translate-y-0.5
                      hover:shadow-md

                      min-[375px]:px-3
                      min-[375px]:text-[11px]
                      sm:text-xs

                      motion-reduce:transition-none
                    "
                  >
                    <i
                      className="
                        bi
                        bi-person-check-fill
                        text-[#8c6818]
                      "
                      aria-hidden="true"
                    />

                    <span>
                      Creator
                    </span>
                  </span>
                )}


                {/* Administrator */}

                {showAdmin && (
                  <span
                    className="
                      inline-flex
                      min-h-8
                      items-center
                      gap-1.5
                      rounded-full
                      border
                      border-[#d4af37]/50
                      bg-[#d4af37]
                      px-2.5
                      py-1.5
                      text-[10px]
                      font-black
                      text-[#071d49]
                      shadow-[0_5px_15px_rgba(212,175,55,0.18)]
                      transition-[transform,box-shadow]
                      duration-300
                      hover:-translate-y-0.5
                      hover:shadow-[0_8px_20px_rgba(212,175,55,0.25)]

                      min-[375px]:px-3
                      min-[375px]:text-[11px]
                      sm:text-xs

                      motion-reduce:transition-none
                    "
                  >
                    <i
                      className="
                        bi
                        bi-shield-fill-check
                      "
                      aria-hidden="true"
                    />

                    <span>
                      Administrator
                    </span>
                  </span>
                )}


                {/* Product linked */}

                {showProductLinked && (
                  <span
                    className="
                      inline-flex
                      min-h-8
                      items-center
                      gap-1.5
                      rounded-full
                      border
                      border-amber-200
                      bg-amber-50
                      px-2.5
                      py-1.5
                      text-[10px]
                      font-bold
                      text-amber-800
                      shadow-sm
                      transition-[transform,box-shadow]
                      duration-300
                      hover:-translate-y-0.5
                      hover:shadow-md

                      min-[375px]:px-3
                      min-[375px]:text-[11px]
                      sm:text-xs

                      motion-reduce:transition-none
                    "
                  >
                    <i
                      className="
                        bi
                        bi-link-45deg
                      "
                      aria-hidden="true"
                    />

                    <span>
                      Product Linked
                    </span>
                  </span>
                )}

              </div>
            )}

          </div>

        </div>
      </div>


      {/* =====================================================
          FOOTER STATUS LINE
      ===================================================== */}

      <div
        className="
          relative
          z-10
          mt-4
          flex
          flex-wrap
          items-center
          gap-x-3
          gap-y-2
          border-t
          border-[#efede5]
          pt-4

          sm:mt-5
          sm:pt-5
        "
      >

        <span
          className="
            inline-flex
            items-center
            gap-1.5
            text-[10px]
            font-bold
            uppercase
            tracking-[0.08em]
            text-[#666666]

            sm:text-[11px]
          "
        >
          <span
            className="
              h-1.5
              w-1.5
              rounded-full
              bg-emerald-500
              animate-seller-pulse-soft
              motion-reduce:animate-none
            "
            aria-hidden="true"
          />

          Access verified
        </span>

        <span
          aria-hidden="true"
          className="
            hidden
            h-1
            w-1
            rounded-full
            bg-[#d4af37]/60
            min-[375px]:block
          "
        />

        <span
          className="
            text-[10px]
            font-medium
            text-[#666666]

            sm:text-[11px]
          "
        >
          SJR CROWNIA category security
        </span>

      </div>


      {/* =====================================================
          BOTTOM GOLD ACCENT
      ===================================================== */}

      <div
        aria-hidden="true"
        className="
          absolute
          bottom-0
          left-1/2
          h-[2px]
          w-0
          -translate-x-1/2
          bg-gradient-to-r
          from-transparent
          via-[#d4af37]
          to-transparent
          transition-[width]
          duration-500
          group-hover/permission:w-2/3
          motion-reduce:transition-none
        "
      />

    </section>
  );
};


export default CategoryDetailsPermission;