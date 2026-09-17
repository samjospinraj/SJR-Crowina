"use strict";

import React, {
  useEffect,
  useState,
} from "react";

import "bootstrap-icons/font/bootstrap-icons.css";

/* =========================================================
   SJR CROWNIA
   SUBCATEGORY CARD

   RESPONSIVE
   ---------------------------------------------------------
   • 320px mobile
   • 375px / 390px mobile
   • 480px
   • 640px tablet
   • 768px tablet
   • 1024px laptop
   • 1280px desktop
   • 1536px large desktop
   • 1920px+
   • 4K

   FEATURES
   ---------------------------------------------------------
   • Responsive card
   • Image fallback
   • Active / inactive state
   • Parent category
   • Product count
   • Child-level count
   • Edit / delete / view
   • Keyboard accessibility
   • Hover animation
   • Image zoom
   • Gold accent animation
   • Touch friendly
   • Reduced motion friendly
========================================================= */


/* =========================================================
   IMAGE COMPONENT
========================================================= */

const SubcategoryImage = ({
  src,
  alt,
  name,
}) => {
  const [imageError, setImageError] =
    useState(false);

  const hasImage =
    Boolean(src) && !imageError;

  return (
    <div
      className="
        absolute
        inset-0
        flex
        items-center
        justify-center
        overflow-hidden
        bg-linear-to-br
        from-seller-cream
        via-seller-white
        to-seller-gold-50
      "
    >
      {hasImage ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          className="
            h-full
            w-full
            object-cover
            transition-transform
            duration-700
            ease-[cubic-bezier(.22,1,.36,1)]
            group-hover:scale-105
            motion-reduce:transition-none
            motion-reduce:group-hover:scale-100
          "
          onError={() =>
            setImageError(true)
          }
        />
      ) : (
        <div
          className="
            flex
            h-20
            w-20
            items-center
            justify-center
            rounded-[1.75rem]
            border
            border-seller-gold/20
            bg-seller-gold/10
            text-seller-gold-deep
            shadow-sm
            transition-transform
            duration-500
            group-hover:scale-105
            motion-reduce:transition-none
            motion-reduce:group-hover:scale-100
            sm:h-24
            sm:w-24
          "
          aria-hidden="true"
        >
          <i
            className="
              bi
              bi-grid-3x3-gap-fill
              text-3xl
              sm:text-4xl
            "
          />
        </div>
      )}
    </div>
  );
};


/* =========================================================
   STAT ITEM
========================================================= */

const StatItem = ({
  icon,
  value,
  label,
  variant = "navy",
}) => {
  const iconClasses =
    variant === "gold"
      ? `
        bg-seller-gold/10
        text-seller-gold-deep
        border-seller-gold/10
      `
      : `
        bg-seller-navy
        text-seller-gold
        border-seller-navy
      `;

  return (
    <div
      className="
        group/stat
        flex
        min-w-0
        items-center
        gap-2.5
        rounded-2xl
        border
        border-seller-border
        bg-seller-cream/45
        px-3
        py-3
        transition-all
        duration-300
        ease-out
        hover:-translate-y-0.5
        hover:border-seller-gold/30
        hover:bg-seller-cream
        motion-reduce:transition-none
        motion-reduce:hover:translate-y-0
        sm:px-3.5
      "
    >
      <span
        className={`
          flex
          h-9
          w-9
          shrink-0
          items-center
          justify-center
          rounded-xl
          border
          text-sm
          shadow-sm
          transition-transform
          duration-300
          group-hover/stat:scale-105
          motion-reduce:transition-none
          motion-reduce:group-hover/stat:scale-100
          ${iconClasses}
        `}
      >
        <i
          className={`bi ${icon}`}
          aria-hidden="true"
        />
      </span>

      <span
        className="
          min-w-0
          flex-1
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
            sm:text-base
          "
        >
          {value}
        </strong>

        <span
          className="
            block
            truncate
            text-[9px]
            font-semibold
            uppercase
            tracking-[0.08em]
            text-seller-muted
            sm:text-[10px]
          "
        >
          {label}
        </span>
      </span>
    </div>
  );
};


/* =========================================================
   MAIN COMPONENT
========================================================= */

const SubcategoryCard = ({
  subcategory,
  onEdit,
  onDelete,
  onSelect,
}) => {
  const [isVisible, setIsVisible] =
    useState(false);

  if (!subcategory) {
    return null;
  }

  /* =======================================================
     NORMALIZE DATA
  ======================================================= */

  const id =
    subcategory?.id ??
    subcategory?._id ??
    subcategory?.subcategoryId ??
    "";

  const name =
    subcategory?.name ??
    subcategory?.title ??
    "Unnamed Subcategory";

  const description =
    subcategory?.shortDescription ??
    subcategory?.description ??
    "";

  const image =
    subcategory?.image ??
    subcategory?.imageUrl ??
    subcategory?.icon ??
    "";

  const productCount =
    Number(
      subcategory?.productCount ??
        subcategory?.productsCount ??
        subcategory?.products?.length ??
        0
    ) || 0;

  const subSubcategoryCount =
    Number(
      subcategory?.subSubcategoryCount ??
        subcategory?.subSubcategoriesCount ??
        subcategory?.childrenCount ??
        subcategory?.subSubcategories
          ?.length ??
        0
    ) || 0;

  const parentCategory =
    typeof subcategory?.parentCategory ===
      "object"
      ? subcategory?.parentCategory?.name ??
        subcategory?.parentCategory?.title ??
        ""
      : subcategory?.parentCategory ??
        subcategory?.parentName ??
        "";

  /* =======================================================
     STATUS
  ======================================================= */

  const rawStatus =
    subcategory?.status ??
    (subcategory?.isActive === false
      ? "inactive"
      : "active");

  const normalizedStatus =
    String(rawStatus).toLowerCase();

  const isActive =
    subcategory?.isActive !== undefined
      ? Boolean(subcategory.isActive)
      : normalizedStatus === "active" ||
        normalizedStatus === "enabled";

  /* =======================================================
     ACTION AVAILABILITY
  ======================================================= */

  const canEdit =
    typeof onEdit === "function";

  const canDelete =
    typeof onDelete === "function";

  const canSelect =
    typeof onSelect === "function";

  /* =======================================================
     ENTRANCE ANIMATION
  ======================================================= */

  useEffect(() => {
    const frame =
      requestAnimationFrame(() => {
        setIsVisible(true);
      });

    return () =>
      cancelAnimationFrame(frame);
  }, []);

  /* =======================================================
     ACTION HANDLERS
  ======================================================= */

  const handleEdit = (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (canEdit) {
      onEdit(subcategory);
    }
  };

  const handleDelete = (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (canDelete) {
      onDelete(subcategory);
    }
  };

  const handleSelect = () => {
    if (canSelect) {
      onSelect(subcategory);
    }
  };

  /* =======================================================
     KEYBOARD
  ======================================================= */

  const handleKeyDown = (event) => {
    if (!canSelect) {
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

  /* =======================================================
     CARD CLASSES
  ======================================================= */

  const cardClasses = [
    "group",
    "relative",
    "flex",
    "h-full",
    "min-w-0",
    "flex-col",
    "overflow-hidden",
    "rounded-[1.5rem]",
    "border",
    "bg-seller-white",
    "shadow-seller",
    "transition-all",
    "duration-500",
    "ease-[cubic-bezier(.22,1,.36,1)]",
    "motion-reduce:transition-none",

    isVisible
      ? "translate-y-0 opacity-100"
      : "translate-y-3 opacity-0",

    isActive
      ? [
          "border-seller-border",
          "hover:-translate-y-1",
          "hover:border-seller-gold/45",
          "hover:shadow-seller-lg",
          "motion-reduce:hover:translate-y-0",
        ].join(" ")
      : [
          "border-seller-border/70",
          "opacity-[0.94]",
          "hover:border-seller-border",
          "hover:shadow-seller",
        ].join(" "),

    canSelect
      ? [
          "cursor-pointer",
          "focus:outline-none",
          "focus-visible:ring-4",
          "focus-visible:ring-seller-gold/20",
          "focus-visible:ring-offset-2",
          "focus-visible:ring-offset-seller-cream",
        ].join(" ")
      : "",
  ].join(" ");

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <article
      id={
        id
          ? `subcategory-card-${id}`
          : undefined
      }
      className={cardClasses}
      onClick={handleSelect}
      onKeyDown={handleKeyDown}
      tabIndex={canSelect ? 0 : undefined}
      role={
        canSelect
          ? "button"
          : undefined
      }
      aria-label={
        canSelect
          ? `View subcategory ${name}`
          : undefined
      }
    >
      {/* ===================================================
          TOP IMAGE AREA
      =================================================== */}

      <div
        className="
          relative
          h-44
          w-full
          shrink-0
          overflow-hidden
          bg-seller-cream
          sm:h-48
          md:h-52
          lg:h-48
          xl:h-52
          2xl:h-56
        "
      >
        <SubcategoryImage
          src={image}
          alt={name}
          name={name}
        />

        {/* IMAGE DARK GRADIENT */}

        <div
          className="
            pointer-events-none
            absolute
            inset-0
            bg-linear-to-t
            from-seller-navy/45
            via-seller-navy/5
            to-transparent
            opacity-70
            transition-opacity
            duration-500
            group-hover:opacity-90
            motion-reduce:transition-none
          "
          aria-hidden="true"
        />

        {/* =================================================
            TOP GOLD GLOW
        ================================================= */}

        <div
          className="
            pointer-events-none
            absolute
            -right-12
            -top-12
            h-32
            w-32
            rounded-full
            bg-seller-gold/15
            blur-3xl
            transition-transform
            duration-700
            group-hover:scale-125
            motion-reduce:transition-none
            motion-reduce:group-hover:scale-100
          "
          aria-hidden="true"
        />

        {/* =================================================
            STATUS BADGE
        ================================================= */}

        <span
          className={[
            "absolute",
            "right-3",
            "top-3",
            "inline-flex",
            "items-center",
            "gap-1.5",
            "rounded-full",
            "border",
            "px-2.5",
            "py-1.5",
            "text-[9px]",
            "font-bold",
            "uppercase",
            "tracking-[0.08em]",
            "shadow-sm",
            "backdrop-blur-md",
            "transition-transform",
            "duration-300",
            "group-hover:scale-[1.03]",
            "motion-reduce:transition-none",
            "motion-reduce:group-hover:scale-100",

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
                ? [
                    "bg-emerald-500",
                    "shadow-[0_0_0_3px_rgba(16,185,129,0.12)]",
                  ].join(" ")
                : "bg-slate-400",
            ].join(" ")}
          />

          {isActive
            ? "Active"
            : "Inactive"}
        </span>

        {/* =================================================
            LEVEL BADGE
        ================================================= */}

        <span
          className="
            absolute
            bottom-3
            left-3
            inline-flex
            max-w-[calc(100%-1.5rem)]
            items-center
            gap-1.5
            rounded-full
            border
            border-white/25
            bg-seller-navy/90
            px-2.5
            py-1.5
            text-[9px]
            font-bold
            uppercase
            tracking-[0.08em]
            text-white
            shadow-sm
            backdrop-blur-md
            transition-transform
            duration-300
            group-hover:-translate-y-0.5
            motion-reduce:transition-none
            motion-reduce:group-hover:translate-y-0
          "
        >
          <i
            className="
              bi
              bi-folder2-open
              shrink-0
              text-seller-gold
            "
            aria-hidden="true"
          />

          <span className="truncate">
            Subcategory
          </span>
        </span>

        {/* =================================================
            IMAGE VIEW INDICATOR
        ================================================= */}

        {canSelect && (
          <span
            className="
              absolute
              bottom-3
              right-3
              flex
              h-8
              w-8
              items-center
              justify-center
              rounded-full
              border
              border-white/20
              bg-white/10
              text-white
              opacity-0
              shadow-sm
              backdrop-blur-md
              transition-all
              duration-300
              group-hover:translate-x-0
              group-hover:opacity-100
              translate-x-1
              motion-reduce:transition-none
              motion-reduce:group-hover:translate-x-0
              motion-reduce:translate-x-0
            "
            aria-hidden="true"
          >
            <i
              className="
                bi
                bi-arrow-up-right
                text-xs
              "
            />
          </span>
        )}
      </div>

      {/* ===================================================
          CONTENT
      =================================================== */}

      <div
        className="
          flex
          flex-1
          flex-col
          p-4
          sm:p-5
          lg:p-5
          2xl:p-6
        "
      >
        {/* =================================================
            PARENT CATEGORY
        ================================================= */}

        {parentCategory && (
          <div
            className="
              mb-2.5
              flex
              min-w-0
              items-center
              gap-1.5
            "
          >
            <span
              className="
                flex
                h-5
                w-5
                shrink-0
                items-center
                justify-center
                rounded-md
                bg-seller-gold/10
                text-seller-gold-deep
              "
              aria-hidden="true"
            >
              <i
                className="
                  bi
                  bi-folder-fill
                  text-[9px]
                "
              />
            </span>

            <span
              className="
                min-w-0
                truncate
                text-[9px]
                font-bold
                uppercase
                tracking-[0.12em]
                text-seller-gold-deep
                sm:text-[10px]
              "
              title={parentCategory}
            >
              {parentCategory}
            </span>
          </div>
        )}

        {/* =================================================
            TITLE
        ================================================= */}

        <h3
          className="
            line-clamp-2
            min-h-[44px]
            text-base
            font-bold
            leading-[1.4]
            tracking-tight
            text-seller-navy
            transition-colors
            duration-300
            group-hover:text-seller-gold-deep
            sm:text-lg
            sm:leading-6
            motion-reduce:transition-none
          "
          title={name}
        >
          {name}
        </h3>

        {/* =================================================
            DESCRIPTION
        ================================================= */}

        <p
          className="
            mt-2
            line-clamp-2
            min-h-[40px]
            text-[11px]
            leading-5
            text-seller-muted
            sm:text-xs
          "
          title={
            description ||
            "No description available"
          }
        >
          {description ||
            "No description available for this subcategory."}
        </p>

        {/* =================================================
            DIVIDER
        ================================================= */}

        <div
          className="
            relative
            my-4
            h-px
            overflow-hidden
            bg-seller-border
          "
          aria-hidden="true"
        >
          <div
            className="
              absolute
              inset-y-0
              left-0
              w-16
              bg-seller-gold
              opacity-0
              transition-all
              duration-500
              group-hover:w-24
              group-hover:opacity-100
              motion-reduce:transition-none
            "
          />
        </div>

        {/* =================================================
            STATISTICS
        ================================================= */}

        <div
          className="
            grid
            grid-cols-1
            gap-2.5
            min-[380px]:grid-cols-2
            sm:gap-3
          "
        >
          <StatItem
            icon="bi-box-seam"
            value={productCount}
            label="Products"
            variant="navy"
          />

          <StatItem
            icon="bi-diagram-3"
            value={subSubcategoryCount}
            label="Child levels"
            variant="gold"
          />
        </div>

        {/* =================================================
            ACTIONS
        ================================================= */}

        {(canEdit ||
          canDelete ||
          canSelect) && (
          <div
            className="
              mt-auto
              grid
              grid-cols-1
              gap-2
              pt-4
              min-[380px]:grid-cols-[1fr_1fr_auto]
              sm:pt-5
            "
          >
            {/* EDIT */}

            {canEdit && (
              <button
                type="button"
                onClick={handleEdit}
                className="
                  inline-flex
                  h-11
                  min-w-0
                  items-center
                  justify-center
                  gap-2
                  rounded-xl
                  border
                  border-seller-border
                  bg-seller-white
                  px-3
                  text-[11px]
                  font-bold
                  text-seller-navy
                  transition-all
                  duration-300
                  ease-out
                  hover:-translate-y-0.5
                  hover:border-seller-gold/50
                  hover:bg-seller-cream
                  hover:text-seller-gold-deep
                  focus:outline-none
                  focus-visible:ring-4
                  focus-visible:ring-seller-gold/15
                  active:translate-y-0
                  motion-reduce:transition-none
                  motion-reduce:hover:translate-y-0
                "
                aria-label={`Edit ${name}`}
              >
                <i
                  className="
                    bi
                    bi-pencil-square
                    text-sm
                    transition-transform
                    duration-300
                    group-hover:scale-105
                    motion-reduce:transition-none
                  "
                  aria-hidden="true"
                />

                <span className="truncate">
                  Edit
                </span>
              </button>
            )}

            {/* DELETE */}

            {canDelete && (
              <button
                type="button"
                onClick={handleDelete}
                className="
                  inline-flex
                  h-11
                  min-w-0
                  items-center
                  justify-center
                  gap-2
                  rounded-xl
                  border
                  border-red-100
                  bg-red-50
                  px-3
                  text-[11px]
                  font-bold
                  text-red-600
                  transition-all
                  duration-300
                  ease-out
                  hover:-translate-y-0.5
                  hover:border-red-200
                  hover:bg-red-100
                  hover:text-red-700
                  focus:outline-none
                  focus-visible:ring-4
                  focus-visible:ring-red-100
                  active:translate-y-0
                  motion-reduce:transition-none
                  motion-reduce:hover:translate-y-0
                "
                aria-label={`Delete ${name}`}
              >
                <i
                  className="
                    bi
                    bi-trash3
                    text-sm
                    transition-transform
                    duration-300
                    group-hover:scale-105
                    motion-reduce:transition-none
                  "
                  aria-hidden="true"
                />

                <span className="truncate">
                  Delete
                </span>
              </button>
            )}

            {/* VIEW */}

            {canSelect && (
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  handleSelect();
                }}
                className="
                  inline-flex
                  h-11
                  w-full
                  shrink-0
                  items-center
                  justify-center
                  gap-2
                  rounded-xl
                  bg-seller-navy
                  px-3
                  text-seller-gold
                  shadow-seller-button
                  transition-all
                  duration-300
                  ease-out
                  hover:-translate-y-0.5
                  hover:bg-seller-navy-light
                  hover:shadow-seller-button-hover
                  focus:outline-none
                  focus-visible:ring-4
                  focus-visible:ring-seller-gold/20
                  active:translate-y-0
                  motion-reduce:transition-none
                  motion-reduce:hover:translate-y-0
                  min-[380px]:w-11
                  min-[380px]:px-0
                "
                aria-label={`View ${name}`}
                title={`View ${name}`}
              >
                <span
                  className="
                    hidden
                    min-[380px]:block
                  "
                >
                  <i
                    className="
                      bi
                      bi-chevron-right
                      text-sm
                      transition-transform
                      duration-300
                      group-hover:translate-x-0.5
                      motion-reduce:transition-none
                    "
                    aria-hidden="true"
                  />
                </span>

                <span
                  className="
                    min-[380px]:hidden
                  "
                >
                  View
                </span>

                <i
                  className="
                    bi
                    bi-arrow-right
                    text-xs
                    min-[380px]:hidden
                  "
                  aria-hidden="true"
                />
              </button>
            )}
          </div>
        )}
      </div>

      {/* ===================================================
          BOTTOM GOLD ACCENT
      =================================================== */}

      <div
        className="
          pointer-events-none
          absolute
          bottom-0
          left-0
          h-0.5
          w-full
          origin-left
          scale-x-0
          bg-linear-to-r
          from-seller-gold-deep
          via-seller-gold
          to-transparent
          transition-transform
          duration-500
          ease-[cubic-bezier(.22,1,.36,1)]
          group-hover:scale-x-100
          motion-reduce:transition-none
        "
        aria-hidden="true"
      />

      {/* ===================================================
          SUBTLE CARD GLOW
      =================================================== */}

      <div
        className="
          pointer-events-none
          absolute
          inset-x-8
          bottom-0
          h-10
          rounded-full
          bg-seller-gold/10
          opacity-0
          blur-2xl
          transition-opacity
          duration-500
          group-hover:opacity-100
          motion-reduce:transition-none
        "
        aria-hidden="true"
      />
    </article>
  );
};

export default SubcategoryCard;