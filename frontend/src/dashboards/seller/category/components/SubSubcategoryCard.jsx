"use strict";

import React, {
  useEffect,
  useState,
} from "react";

import "bootstrap-icons/font/bootstrap-icons.css";

/* =========================================================
   SUB-SUBCATEGORY CARD
   ---------------------------------------------------------
   SJR CROWNIA
   • Responsive 320px → 4K
   • Tailwind only
   • Image fallback
   • Entrance animation
   • Hover micro-interactions
   • Touch friendly
   • Keyboard accessible
   • Reduced-motion friendly
========================================================= */

const SubSubcategoryCard = ({
  subSubcategory,
  onEdit,
  onDelete,
  onSelect,
}) => {
  /* =========================================================
     SAFETY
  ========================================================= */

  if (!subSubcategory) {
    return null;
  }

  /* =========================================================
     HELPERS
  ========================================================= */

  const getId = (item) =>
    item?.id ??
    item?._id ??
    item?.subSubcategoryId ??
    item?.value ??
    "";

  const getName = (item) =>
    String(
      item?.name ??
        item?.title ??
        item?.label ??
        "Unnamed Sub-Subcategory"
    );

  const getDescription = (item) =>
    String(
      item?.shortDescription ??
        item?.description ??
        ""
    );

  const getImage = (item) =>
    item?.image ??
    item?.imageUrl ??
    item?.icon ??
    "";

  const getProductCount = (item) =>
    Number(
      item?.productCount ??
        item?.productsCount ??
        item?.products?.length ??
        0
    ) || 0;

  const getIsActive = (item) => {
    if (
      typeof item?.isActive ===
      "boolean"
    ) {
      return item.isActive;
    }

    const normalizedStatus =
      String(
        item?.status ?? "active"
      ).toLowerCase();

    return (
      normalizedStatus === "active" ||
      normalizedStatus === "enabled"
    );
  };

  const getParentName = (item) => {
    if (
      item?.parentCategory &&
      typeof item.parentCategory ===
        "object"
    ) {
      return String(
        item.parentCategory?.name ??
          item.parentCategory?.title ??
          ""
      );
    }

    return String(
      item?.parentCategory ??
        item?.parentCategoryName ??
        ""
    );
  };

  const getParentSubcategoryName = (
    item
  ) => {
    if (
      item?.parentSubcategory &&
      typeof item.parentSubcategory ===
        "object"
    ) {
      return String(
        item.parentSubcategory?.name ??
          item.parentSubcategory?.title ??
          ""
      );
    }

    return String(
      item?.parentSubcategory ??
        item?.parentSubcategoryName ??
        ""
    );
  };

  /* =========================================================
     DATA
  ========================================================= */

  const id =
    getId(subSubcategory);

  const name =
    getName(subSubcategory);

  const description =
    getDescription(
      subSubcategory
    );

  const image =
    getImage(subSubcategory);

  const productCount =
    getProductCount(
      subSubcategory
    );

  const isActive =
    getIsActive(
      subSubcategory
    );

  const parentCategory =
    getParentName(
      subSubcategory
    );

  const parentSubcategory =
    getParentSubcategoryName(
      subSubcategory
    );

  /* =========================================================
     STATE
  ========================================================= */

  const [imageError, setImageError] =
    useState(false);

  const [isVisible, setIsVisible] =
    useState(false);

  /* =========================================================
     ENTRANCE ANIMATION
  ========================================================= */

  useEffect(() => {
    const frame =
      window.requestAnimationFrame(() => {
        setIsVisible(true);
      });

    return () => {
      window.cancelAnimationFrame(
        frame
      );
    };
  }, []);

  /* =========================================================
     IMAGE
  ========================================================= */

  const showImage =
    Boolean(image) &&
    !imageError;

  /* =========================================================
     ACTIONS
  ========================================================= */

  const handleEdit = (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (
      typeof onEdit ===
      "function"
    ) {
      onEdit(subSubcategory);
    }
  };

  const handleDelete = (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (
      typeof onDelete ===
      "function"
    ) {
      onDelete(subSubcategory);
    }
  };

  const handleSelect = () => {
    if (
      typeof onSelect ===
      "function"
    ) {
      onSelect(subSubcategory);
    }
  };

  /* =========================================================
     KEYBOARD
  ========================================================= */

  const handleCardKeyDown = (
    event
  ) => {
    if (
      typeof onSelect !==
      "function"
    ) {
      return;
    }

    if (
      event.key === "Enter" ||
      event.key === " "
    ) {
      event.preventDefault();
      handleSelect();
    }
  };

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <article
      tabIndex={
        typeof onSelect ===
        "function"
          ? 0
          : -1
      }
      role={
        typeof onSelect ===
        "function"
          ? "button"
          : undefined
      }
      aria-label={
        typeof onSelect ===
        "function"
          ? `View ${name}`
          : undefined
      }
      onKeyDown={
        typeof onSelect ===
        "function"
          ? handleCardKeyDown
          : undefined
      }
      className={[
        "group",
        "relative",
        "flex",
        "h-full",
        "min-w-0",
        "flex-col",
        "overflow-hidden",
        "rounded-2xl",
        "border",
        "border-seller-border",
        "bg-seller-white",
        "shadow-sm",

        "transition-all",
        "duration-500",
        "ease-out",

        "hover:-translate-y-1",
        "hover:border-seller-gold/40",
        "hover:shadow-seller",

        "focus:outline-none",
        "focus-visible:border-seller-gold",
        "focus-visible:ring-4",
        "focus-visible:ring-seller-gold/15",

        "motion-reduce:transition-none",
        "motion-reduce:hover:translate-y-0",

        isVisible
          ? "translate-y-0 opacity-100"
          : "translate-y-3 opacity-0",

        "motion-reduce:translate-y-0",
        "motion-reduce:opacity-100",
      ].join(" ")}
    >
      {/* =====================================================
          TOP IMAGE AREA
      ===================================================== */}

      <div
        className="
          relative
          h-40
          w-full
          shrink-0
          overflow-hidden
          bg-linear-to-br
          from-seller-cream
          via-seller-white
          to-seller-gold/10
          min-[380px]:h-44
          sm:h-48
          lg:h-44
          xl:h-48
          2xl:h-52
        "
      >
        {/* ================================================
            IMAGE
        ================================================ */}

        {showImage && (
          <img
            src={image}
            alt={name}
            loading="lazy"
            className="
              h-full
              w-full
              object-cover
              transition-transform
              duration-700
              ease-out
              group-hover:scale-105
              motion-reduce:transition-none
              motion-reduce:group-hover:scale-100
            "
            onError={() =>
              setImageError(true)
            }
          />
        )}

        {/* ================================================
            IMAGE FALLBACK
        ================================================ */}

        {!showImage && (
          <div
            className="
              absolute
              inset-0
              flex
              items-center
              justify-center
              bg-linear-to-br
              from-seller-cream
              via-seller-white
              to-seller-gold/10
            "
          >
            <div
              className="
                flex
                h-16
                w-16
                items-center
                justify-center
                rounded-2xl
                border
                border-seller-gold/20
                bg-seller-white/80
                text-seller-gold-deep
                shadow-sm
                transition-transform
                duration-500
                group-hover:scale-105
                motion-reduce:transition-none
              "
            >
              <i className="bi bi-diagram-3-fill text-2xl" />
            </div>
          </div>
        )}

        {/* ================================================
            IMAGE OVERLAY
        ================================================ */}

        <div
          className="
            pointer-events-none
            absolute
            inset-0
            bg-linear-to-t
            from-seller-navy-deep/55
            via-seller-navy-deep/5
            to-transparent
            opacity-80
          "
          aria-hidden="true"
        />

        {/* ================================================
            TOP DECORATIVE GLOW
        ================================================ */}

        <span
          className="
            pointer-events-none
            absolute
            -right-10
            -top-10
            h-24
            w-24
            rounded-full
            bg-seller-gold/15
            blur-2xl
            opacity-0
            transition-opacity
            duration-500
            group-hover:opacity-100
            motion-reduce:transition-none
          "
          aria-hidden="true"
        />

        {/* ================================================
            STATUS
        ================================================ */}

        <span
          className={[
            "absolute",
            "right-2.5",
            "top-2.5",
            "inline-flex",
            "items-center",
            "gap-1.5",
            "rounded-full",
            "border",
            "px-2.5",
            "py-1",
            "text-[8px]",
            "font-bold",
            "uppercase",
            "tracking-wide",
            "backdrop-blur-md",
            "sm:right-3",
            "sm:top-3",
            "sm:text-[9px]",

            isActive
              ? [
                  "border-emerald-200/80",
                  "bg-emerald-50/95",
                  "text-emerald-700",
                ].join(" ")
              : [
                  "border-slate-200/80",
                  "bg-white/95",
                  "text-slate-500",
                ].join(" "),
          ].join(" ")}
        >
          <span
            className={[
              "h-1.5",
              "w-1.5",
              "rounded-full",
              isActive
                ? "bg-emerald-500"
                : "bg-slate-400",
              isActive
                ? "animate-pulse motion-reduce:animate-none"
                : "",
            ].join(" ")}
          />

          {isActive
            ? "Active"
            : "Inactive"}
        </span>

        {/* ================================================
            LEVEL BADGE
        ================================================ */}

        <span
          className="
            absolute
            bottom-2.5
            left-2.5
            inline-flex
            max-w-[calc(100%-1.25rem)]
            items-center
            gap-1.5
            rounded-full
            border
            border-white/15
            bg-seller-navy-deep/90
            px-2.5
            py-1
            text-[8px]
            font-bold
            uppercase
            tracking-wide
            text-white
            shadow-sm
            backdrop-blur-md
            sm:bottom-3
            sm:left-3
            sm:text-[9px]
          "
        >
          <i
            className="
              bi
              bi-layers-fill
              shrink-0
              text-seller-gold
            "
          />

          <span className="truncate">
            Level 3
          </span>
        </span>

        {/* ================================================
            HOVER VIEW INDICATOR
        ================================================ */}

        {typeof onSelect ===
          "function" && (
          <span
            className="
              pointer-events-none
              absolute
              bottom-3
              right-3
              flex
              h-8
              w-8
              translate-y-2
              items-center
              justify-center
              rounded-full
              border
              border-white/15
              bg-seller-navy-deep/80
              text-white
              opacity-0
              backdrop-blur-md
              transition-all
              duration-300
              group-hover:translate-y-0
              group-hover:opacity-100
              motion-reduce:transition-none
              motion-reduce:translate-y-0
            "
            aria-hidden="true"
          >
            <i className="bi bi-eye text-xs" />
          </span>
        )}
      </div>

      {/* =====================================================
          CONTENT
      ===================================================== */}

      <div
        className="
          flex
          min-w-0
          flex-1
          flex-col
          p-3
          min-[380px]:p-4
          sm:p-4
          xl:p-5
        "
      >
        {/* ===================================================
            CATEGORY PATH
        =================================================== */}

        {(parentCategory ||
          parentSubcategory) && (
          <div
            className="
              mb-3
              flex
              min-w-0
              items-center
              gap-1
              overflow-hidden
              text-[8px]
              font-medium
              text-seller-muted
              sm:gap-1.5
              sm:text-[9px]
            "
          >
            {/* CATEGORY */}

            {parentCategory && (
              <span
                className="
                  flex
                  min-w-0
                  max-w-[42%]
                  items-center
                  gap-1
                  truncate
                "
                title={
                  parentCategory
                }
              >
                <i
                  className="
                    bi
                    bi-folder2
                    shrink-0
                    text-seller-gold-deep
                  "
                />

                <span className="truncate">
                  {parentCategory}
                </span>
              </span>
            )}

            {/* SEPARATOR */}

            {parentCategory &&
              parentSubcategory && (
                <i
                  className="
                    bi
                    bi-chevron-right
                    shrink-0
                    text-[7px]
                    text-seller-gold-deep
                  "
                  aria-hidden="true"
                />
              )}

            {/* SUBCATEGORY */}

            {parentSubcategory && (
              <span
                className="
                  flex
                  min-w-0
                  max-w-[52%]
                  items-center
                  gap-1
                  truncate
                  font-semibold
                  text-seller-navy
                "
                title={
                  parentSubcategory
                }
              >
                <i
                  className="
                    bi
                    bi-folder2-open
                    shrink-0
                    text-seller-gold-deep
                  "
                />

                <span className="truncate">
                  {parentSubcategory}
                </span>
              </span>
            )}
          </div>
        )}

        {/* ===================================================
            TITLE
        =================================================== */}

        <h3
          className="
            line-clamp-2
            min-h-[42px]
            text-[15px]
            font-bold
            leading-[1.4]
            text-seller-navy
            transition-colors
            duration-200
            group-hover:text-seller-gold-deep
            motion-reduce:transition-none
            sm:text-base
          "
          title={name}
        >
          {name}
        </h3>

        {/* ===================================================
            DESCRIPTION
        =================================================== */}

        <p
          className="
            mt-2
            line-clamp-3
            min-h-[54px]
            text-[10px]
            leading-5
            text-seller-muted
            sm:min-h-[60px]
            sm:text-[11px]
          "
        >
          {description ||
            "No description available for this sub-subcategory."}
        </p>

        {/* ===================================================
            DIVIDER
        =================================================== */}

        <div
          className="
            my-3.5
            h-px
            bg-linear-to-r
            from-transparent
            via-seller-border
            to-transparent
            sm:my-4
          "
          aria-hidden="true"
        />

        {/* ===================================================
            STATS
        =================================================== */}

        <div
          className="
            grid
            grid-cols-2
            gap-2
          "
        >
          {/* PRODUCTS */}

          <div
            className="
              min-w-0
              rounded-xl
              border
              border-seller-border
              bg-seller-cream/45
              p-2.5
              transition-all
              duration-300
              group-hover:border-seller-gold/20
              group-hover:bg-seller-cream/70
              motion-reduce:transition-none
              sm:p-3
            "
          >
            <div
              className="
                flex
                min-w-0
                items-center
                gap-2
              "
            >
              <span
                className="
                  flex
                  h-8
                  w-8
                  shrink-0
                  items-center
                  justify-center
                  rounded-lg
                  bg-seller-white
                  text-seller-gold-deep
                  shadow-sm
                  transition-transform
                  duration-300
                  group-hover:scale-105
                  motion-reduce:transition-none
                "
              >
                <i className="bi bi-box-seam text-xs" />
              </span>

              <span
                className="
                  min-w-0
                "
              >
                <strong
                  className="
                    block
                    truncate
                    text-sm
                    font-bold
                    leading-5
                    text-seller-navy
                  "
                >
                  {productCount}
                </strong>

                <small
                  className="
                    block
                    truncate
                    text-[7px]
                    font-semibold
                    uppercase
                    tracking-[0.08em]
                    text-seller-muted
                    sm:text-[8px]
                  "
                >
                  Products
                </small>
              </span>
            </div>
          </div>

          {/* LEVEL */}

          <div
            className="
              min-w-0
              rounded-xl
              border
              border-seller-border
              bg-seller-cream/45
              p-2.5
              transition-all
              duration-300
              group-hover:border-seller-gold/20
              group-hover:bg-seller-cream/70
              motion-reduce:transition-none
              sm:p-3
            "
          >
            <div
              className="
                flex
                min-w-0
                items-center
                gap-2
              "
            >
              <span
                className="
                  flex
                  h-8
                  w-8
                  shrink-0
                  items-center
                  justify-center
                  rounded-lg
                  bg-seller-white
                  text-seller-gold-deep
                  shadow-sm
                  transition-transform
                  duration-300
                  group-hover:scale-105
                  motion-reduce:transition-none
                "
              >
                <i className="bi bi-layers text-xs" />
              </span>

              <span
                className="
                  min-w-0
                "
              >
                <strong
                  className="
                    block
                    truncate
                    text-sm
                    font-bold
                    leading-5
                    text-seller-navy
                  "
                >
                  3
                </strong>

                <small
                  className="
                    block
                    truncate
                    text-[7px]
                    font-semibold
                    uppercase
                    tracking-[0.08em]
                    text-seller-muted
                    sm:text-[8px]
                  "
                >
                  Level
                </small>
              </span>
            </div>
          </div>
        </div>

        {/* ===================================================
            STATUS INFORMATION
        =================================================== */}

        <div
          className="
            mt-3
            flex
            items-center
            gap-2
            rounded-lg
            border
            border-transparent
            px-1
            py-1
            text-[8px]
            text-seller-muted
            sm:text-[9px]
          "
        >
          <span
            className={[
              "h-1.5",
              "w-1.5",
              "shrink-0",
              "rounded-full",
              isActive
                ? "bg-emerald-500"
                : "bg-slate-400",
            ].join(" ")}
          />

          <span className="truncate">
            {isActive
              ? "Available for product assignment"
              : "Currently unavailable"}
          </span>
        </div>

        {/* ===================================================
            ACTIONS
        =================================================== */}

        <div
          className="
            mt-auto
            pt-3.5
            sm:pt-4
          "
        >
          <div
            className="
              grid
              grid-cols-[1fr_auto_auto]
              gap-2
            "
          >
            {/* EDIT */}

            <button
              type="button"
              onClick={handleEdit}
              disabled={
                typeof onEdit !==
                "function"
              }
              aria-label={`Edit ${name}`}
              className="
                inline-flex
                min-h-[42px]
                min-w-0
                items-center
                justify-center
                gap-1.5
                rounded-xl
                border
                border-seller-border
                bg-seller-white
                px-2.5
                text-[9px]
                font-bold
                uppercase
                tracking-wide
                text-seller-navy
                transition-all
                duration-200
                hover:border-seller-gold/50
                hover:bg-seller-cream
                hover:text-seller-gold-deep
                active:scale-[0.97]
                disabled:cursor-not-allowed
                disabled:opacity-40
                motion-reduce:transition-none
              "
            >
              <i className="bi bi-pencil-square text-xs" />

              <span>
                Edit
              </span>
            </button>

            {/* DELETE */}

            <button
              type="button"
              onClick={handleDelete}
              disabled={
                typeof onDelete !==
                "function"
              }
              aria-label={`Delete ${name}`}
              className="
                flex
                min-h-[42px]
                w-10
                shrink-0
                items-center
                justify-center
                rounded-xl
                border
                border-red-100
                bg-red-50
                text-red-500
                transition-all
                duration-200
                hover:border-red-200
                hover:bg-red-100
                hover:text-red-600
                active:scale-90
                disabled:cursor-not-allowed
                disabled:opacity-40
                motion-reduce:transition-none
              "
            >
              <i className="bi bi-trash3 text-xs" />
            </button>

            {/* VIEW */}

            {typeof onSelect ===
              "function" && (
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();

                  handleSelect();
                }}
                aria-label={`View ${name}`}
                className="
                  flex
                  min-h-[42px]
                  w-10
                  shrink-0
                  items-center
                  justify-center
                  rounded-xl
                  bg-seller-navy
                  text-white
                  shadow-seller-button
                  transition-all
                  duration-200
                  hover:bg-seller-navy-hover
                  hover:shadow-seller-button-hover
                  active:scale-90
                  motion-reduce:transition-none
                "
              >
                <i
                  className="
                    bi
                    bi-arrow-right
                    text-sm
                    transition-transform
                    duration-200
                    group-hover:translate-x-0.5
                    motion-reduce:transition-none
                  "
                />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* =====================================================
          GOLD BOTTOM ACCENT
      ===================================================== */}

      <span
        className="
          pointer-events-none
          absolute
          bottom-0
          left-0
          h-0.5
          w-0
          bg-seller-gold
          transition-all
          duration-500
          group-hover:w-full
          motion-reduce:transition-none
        "
        aria-hidden="true"
      />

      {/* =====================================================
          SELECTED / INTERACTION GLOW
      ===================================================== */}

      {typeof onSelect ===
        "function" && (
        <span
          className="
            pointer-events-none
            absolute
            inset-0
            rounded-2xl
            ring-1
            ring-inset
            ring-transparent
            transition-all
            duration-300
            group-hover:ring-seller-gold/10
            motion-reduce:transition-none
          "
          aria-hidden="true"
        />
      )}

      {/* =====================================================
          ACCESSIBLE ID
      ===================================================== */}

      {id && (
        <span className="sr-only">
          Sub-subcategory ID: {id}
        </span>
      )}
    </article>
  );
};

export default SubSubcategoryCard;