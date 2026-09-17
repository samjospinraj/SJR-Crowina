"use strict";

import React, {
  useEffect,
  useState,
} from "react";

import "bootstrap-icons/font/bootstrap-icons.css";

/* =========================================================
   SJR CROWNIA
   SUBCATEGORY HIERARCHY

   RESPONSIVE
   ---------------------------------------------------------
   320px  → Mobile
   375px  → Mobile
   480px  → Large Mobile
   640px  → Tablet
   768px  → Tablet
   1024px → Laptop
   1280px → Desktop
   1536px → Large Desktop
   1920px+ → Wide Desktop
   4K     → Ultra Wide

   FEATURES
   ---------------------------------------------------------
   • Responsive hierarchy
   • Animated header
   • Animated list items
   • Selected state
   • Image fallback
   • Active / inactive state
   • Product count
   • Child count
   • Keyboard accessibility
   • Touch friendly
   • Reduced motion support
========================================================= */


/* =========================================================
   SUBCATEGORY IMAGE
========================================================= */

const HierarchyImage = ({
  src,
  alt,
  isSelected,
}) => {
  const [hasError, setHasError] =
    useState(false);

  const showImage =
    Boolean(src) && !hasError;

  return (
    <div
      className="
        relative
        h-14
        w-14
        shrink-0
        overflow-hidden
        rounded-xl
        border
        border-seller-border
        bg-seller-cream
        sm:h-16
        sm:w-16
      "
    >
      {showImage ? (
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
            duration-500
            ease-[cubic-bezier(.22,1,.36,1)]
            group-hover:scale-110
            motion-reduce:transition-none
            motion-reduce:group-hover:scale-100
          "
          onError={() =>
            setHasError(true)
          }
        />
      ) : (
        <div
          className="
            absolute
            inset-0
            flex
            items-center
            justify-center
            bg-linear-to-br
            from-seller-cream
            to-seller-gold-50
          "
          aria-hidden="true"
        >
          <i
            className={[
              "bi bi-folder-fill text-lg",
              isSelected
                ? "text-seller-gold-deep"
                : "text-seller-muted",
            ].join(" ")}
          />
        </div>
      )}

      {/* IMAGE GLOW */}

      <div
        className="
          pointer-events-none
          absolute
          inset-0
          rounded-xl
          ring-1
          ring-inset
          ring-white/20
        "
        aria-hidden="true"
      />
    </div>
  );
};


/* =========================================================
   MAIN COMPONENT
========================================================= */

const SubcategoryHierarchy = ({
  category,
  subcategories = [],
  selectedSubcategory = null,
  onSelect,
}) => {
  /* =======================================================
     NORMALIZE
  ======================================================= */

  const categoryName =
    category?.name ??
    category?.title ??
    "Category";

  const safeSubcategories =
    Array.isArray(subcategories)
      ? subcategories
      : [];

  /* =======================================================
     ANIMATION STATE
  ======================================================= */

  const [isVisible, setIsVisible] =
    useState(false);

  useEffect(() => {
    const frame =
      requestAnimationFrame(() => {
        setIsVisible(true);
      });

    return () =>
      cancelAnimationFrame(frame);
  }, []);

  /* =======================================================
     HELPERS
  ======================================================= */

  const getId = (item) =>
    item?.id ??
    item?._id ??
    item?.subcategoryId ??
    item?.value ??
    "";

  const getName = (item) =>
    item?.name ??
    item?.title ??
    item?.label ??
    "Unnamed Subcategory";

  const getImage = (item) =>
    item?.image ??
    item?.imageUrl ??
    item?.icon ??
    "";

  const getDescription = (item) =>
    item?.shortDescription ??
    item?.description ??
    "";

  const getProductCount = (item) =>
    Number(
      item?.productCount ??
        item?.productsCount ??
        item?.products?.length ??
        0
    ) || 0;

  const getChildCount = (item) =>
    Number(
      item?.subSubcategoryCount ??
        item?.subSubcategoriesCount ??
        item?.childrenCount ??
        item?.subSubcategories
          ?.length ??
        0
    ) || 0;

  const getIsActive = (item) => {
    if (
      typeof item?.isActive ===
      "boolean"
    ) {
      return item.isActive;
    }

    const status = String(
      item?.status ?? "active"
    ).toLowerCase();

    return (
      status === "active" ||
      status === "enabled"
    );
  };

  /* =======================================================
     SELECTED ITEM
  ======================================================= */

  const selectedId =
    selectedSubcategory
      ? getId(selectedSubcategory)
      : "";

  const isItemSelected = (item) => {
    const itemId = getId(item);

    if (
      selectedId &&
      itemId
    ) {
      return (
        String(itemId) ===
        String(selectedId)
      );
    }

    if (!selectedSubcategory) {
      return false;
    }

    return (
      getName(item) ===
      getName(selectedSubcategory)
    );
  };

  /* =======================================================
     SELECT
  ======================================================= */

  const handleSelect = (
    subcategory
  ) => {
    if (
      typeof onSelect !==
      "function"
    ) {
      return;
    }

    onSelect(subcategory);
  };

  /* =======================================================
     KEYBOARD
  ======================================================= */

  const handleKeyDown = (
    event,
    subcategory
  ) => {
    if (
      event.key === "Enter" ||
      event.key === " "
    ) {
      event.preventDefault();

      handleSelect(
        subcategory
      );
    }
  };

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <section
      className={[
        "relative w-full overflow-hidden",
        "rounded-[1.5rem] border",
        "border-seller-border",
        "bg-seller-white",
        "shadow-seller",
        "transition-all duration-500",
        "motion-reduce:transition-none",
        isVisible
          ? "translate-y-0 opacity-100"
          : "translate-y-3 opacity-0",
      ].join(" ")}
      aria-label="Subcategory hierarchy"
    >
      {/* ===================================================
          HEADER
      =================================================== */}

      <header
        className="
          relative
          overflow-hidden
          border-b
          border-seller-border
          bg-linear-to-br
          from-seller-navy-deep
          via-seller-navy
          to-seller-navy-light
          px-4
          py-5
          sm:px-6
          sm:py-6
          lg:px-7
          lg:py-7
          2xl:px-8
        "
      >
        {/* =================================================
            ANIMATED DECORATION
        ================================================= */}

        <div
          className="
            pointer-events-none
            absolute
            -right-12
            -top-16
            h-40
            w-40
            rounded-full
            border
            border-seller-gold/10
            bg-seller-gold/5
            blur-[1px]
            animate-seller-bg-one
            motion-reduce:animate-none
          "
          aria-hidden="true"
        />

        <div
          className="
            pointer-events-none
            absolute
            -bottom-20
            right-1/4
            h-36
            w-36
            rounded-full
            border
            border-white/5
            bg-white/5
            animate-seller-bg-two
            motion-reduce:animate-none
          "
          aria-hidden="true"
        />

        <div
          className="
            pointer-events-none
            absolute
            left-1/3
            top-0
            h-px
            w-32
            bg-linear-to-r
            from-transparent
            via-seller-gold/50
            to-transparent
            opacity-70
          "
          aria-hidden="true"
        />

        {/* =================================================
            HEADER CONTENT
        ================================================= */}

        <div
          className="
            relative
            flex
            flex-col
            gap-5
            sm:flex-row
            sm:items-start
            sm:justify-between
          "
        >
          {/* LEFT */}

          <div
            className="
              min-w-0
              flex-1
            "
          >
            {/* EYEBROW */}

            <div
              className="
                mb-2.5
                flex
                items-center
                gap-2
              "
            >
              <span
                className="
                  h-px
                  w-7
                  shrink-0
                  bg-seller-gold
                  sm:w-9
                "
              />

              <span
                className="
                  text-[9px]
                  font-bold
                  uppercase
                  tracking-[0.2em]
                  text-seller-gold
                  sm:text-[10px]
                "
              >
                Subcategory Structure
              </span>
            </div>

            {/* TITLE */}

            <h3
              className="
                max-w-full
                truncate
                text-lg
                font-bold
                leading-7
                tracking-tight
                text-white
                sm:text-xl
                lg:text-2xl
              "
              title={`${categoryName} Subcategories`}
            >
              {categoryName} Subcategories
            </h3>

            {/* DESCRIPTION */}

            <p
              className="
                mt-1.5
                max-w-2xl
                text-[11px]
                leading-5
                text-white/65
                sm:text-xs
                lg:text-sm
              "
            >
              Select a subcategory to
              continue building your
              product hierarchy.
            </p>

            {/* =================================================
                META
            ================================================= */}

            <div
              className="
                mt-4
                flex
                flex-wrap
                items-center
                gap-2
              "
            >
              {/* COUNT */}

              <span
                className="
                  inline-flex
                  max-w-full
                  items-center
                  gap-1.5
                  rounded-full
                  border
                  border-white/10
                  bg-white/5
                  px-3
                  py-1.5
                  text-[9px]
                  font-semibold
                  uppercase
                  tracking-wide
                  text-white/75
                  backdrop-blur-sm
                  sm:text-[10px]
                "
              >
                <i
                  className="
                    bi
                    bi-folder-fill
                    shrink-0
                    text-seller-gold
                  "
                  aria-hidden="true"
                />

                <span>
                  {safeSubcategories.length}{" "}
                  {safeSubcategories.length ===
                  1
                    ? "Subcategory"
                    : "Subcategories"}
                </span>
              </span>

              {/* SELECTED */}

              {selectedSubcategory && (
                <span
                  className="
                    inline-flex
                    min-w-0
                    max-w-[calc(100vw-5rem)]
                    items-center
                    gap-1.5
                    rounded-full
                    border
                    border-emerald-400/20
                    bg-emerald-400/10
                    px-3
                    py-1.5
                    text-[9px]
                    font-semibold
                    uppercase
                    tracking-wide
                    text-emerald-300
                    backdrop-blur-sm
                    sm:max-w-[260px]
                    sm:text-[10px]
                  "
                >
                  <i
                    className="
                      bi
                      bi-check-circle-fill
                      shrink-0
                    "
                    aria-hidden="true"
                  />

                  <span
                    className="truncate"
                    title={getName(
                      selectedSubcategory
                    )}
                  >
                    {getName(
                      selectedSubcategory
                    )}
                  </span>
                </span>
              )}
            </div>
          </div>

          {/* =================================================
              HEADER ICON
          ================================================= */}

          <div
            className="
              hidden
              h-14
              w-14
              shrink-0
              items-center
              justify-center
              rounded-2xl
              border
              border-seller-gold/25
              bg-seller-gold/10
              text-seller-gold
              shadow-lg
              transition-transform
              duration-500
              hover:rotate-3
              hover:scale-105
              motion-reduce:transition-none
              motion-reduce:hover:rotate-0
              motion-reduce:hover:scale-100
              sm:flex
              lg:h-16
              lg:w-16
            "
            aria-hidden="true"
          >
            <i
              className="
                bi
                bi-diagram-2
                text-xl
                lg:text-2xl
              "
            />
          </div>
        </div>
      </header>

      {/* ===================================================
          EMPTY STATE
      =================================================== */}

      {safeSubcategories.length ===
        0 && (
        <div
          className="
            bg-seller-cream/30
            px-4
            py-10
            sm:px-6
            sm:py-14
            lg:px-8
            lg:py-16
          "
        >
          <div
            className="
              mx-auto
              flex
              max-w-md
              flex-col
              items-center
              text-center
            "
          >
            {/* ICON */}

            <div
              className="
                group/empty
                flex
                h-16
                w-16
                items-center
                justify-center
                rounded-[1.5rem]
                border
                border-seller-border
                bg-seller-white
                text-seller-muted
                shadow-sm
                transition-all
                duration-500
                hover:-translate-y-1
                hover:border-seller-gold/30
                hover:text-seller-gold-deep
                hover:shadow-seller
                motion-reduce:transition-none
                motion-reduce:hover:translate-y-0
              "
            >
              <i
                className="
                  bi
                  bi-folder-x
                  text-2xl
                  transition-transform
                  duration-500
                  group-hover/empty:scale-110
                  motion-reduce:transition-none
                "
                aria-hidden="true"
              />
            </div>

            {/* TITLE */}

            <h4
              className="
                mt-4
                text-base
                font-bold
                text-seller-navy
                sm:text-lg
              "
            >
              No subcategories available
            </h4>

            {/* DESCRIPTION */}

            <p
              className="
                mt-1.5
                max-w-sm
                text-[11px]
                leading-5
                text-seller-muted
                sm:text-xs
              "
            >
              This category does not have
              any subcategories yet.
            </p>

            {/* HINT */}

            <div
              className="
                mt-5
                inline-flex
                max-w-full
                items-center
                gap-2
                rounded-xl
                border
                border-dashed
                border-seller-gold/30
                bg-seller-gold/5
                px-3
                py-2.5
                text-[9px]
                font-medium
                text-seller-gold-deep
                sm:text-[10px]
              "
            >
              <i
                className="
                  bi
                  bi-info-circle
                  shrink-0
                "
                aria-hidden="true"
              />

              <span>
                Create a subcategory
                to continue.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================
          LIST
      =================================================== */}

      {safeSubcategories.length >
        0 && (
        <div
          className="
            bg-seller-cream/30
            p-3
            sm:p-4
            md:p-5
            lg:p-6
            2xl:p-7
          "
        >
          <div
            className="
              grid
              grid-cols-1
              gap-3
              lg:grid-cols-2
              xl:gap-4
            "
            role="listbox"
            aria-label={`${categoryName} subcategories`}
          >
            {safeSubcategories.map(
              (
                subcategory,
                index
              ) => {
                const itemId =
                  getId(subcategory);

                const name =
                  getName(
                    subcategory
                  );

                const description =
                  getDescription(
                    subcategory
                  );

                const image =
                  getImage(
                    subcategory
                  );

                const productCount =
                  getProductCount(
                    subcategory
                  );

                const childCount =
                  getChildCount(
                    subcategory
                  );

                const isActive =
                  getIsActive(
                    subcategory
                  );

                const isSelected =
                  isItemSelected(
                    subcategory
                  );

                return (
                  <button
                    type="button"
                    key={
                      itemId ||
                      `${name}-${index}`
                    }
                    onClick={() =>
                      handleSelect(
                        subcategory
                      )
                    }
                    onKeyDown={(
                      event
                    ) =>
                      handleKeyDown(
                        event,
                        subcategory
                      )
                    }
                    role="option"
                    aria-selected={
                      isSelected
                    }
                    aria-label={`Select ${name}`}
                    className={[
                      "group",
                      "relative",
                      "w-full",
                      "min-w-0",
                      "overflow-hidden",
                      "rounded-2xl",
                      "border",
                      "text-left",
                      "focus:outline-none",
                      "focus-visible:ring-4",
                      "focus-visible:ring-seller-gold/15",
                      "focus-visible:ring-offset-1",
                      "transition-all",
                      "duration-500",
                      "ease-[cubic-bezier(.22,1,.36,1)]",
                      "motion-reduce:transition-none",

                      /* STAGGER */

                      isVisible
                        ? "translate-y-0 opacity-100"
                        : "translate-y-3 opacity-0",

                      /* SELECTED */

                      isSelected
                        ? [
                            "border-seller-gold",
                            "bg-seller-white",
                            "shadow-seller",
                          ].join(" ")
                        : [
                            "border-seller-border",
                            "bg-seller-white",
                            "hover:-translate-y-0.5",
                            "hover:border-seller-gold/45",
                            "hover:shadow-seller",
                            "motion-reduce:hover:translate-y-0",
                          ].join(" "),
                    ].join(" ")}
                    style={{
                      transitionDelay:
                        isVisible
                          ? `${Math.min(
                              index * 60,
                              360
                            )}ms`
                          : "0ms",
                    }}
                  >
                    {/* =====================================
                        SELECTED SIDE ACCENT
                    ===================================== */}

                    <span
                      className={[
                        "absolute",
                        "inset-y-0",
                        "left-0",
                        "w-1",
                        "rounded-r-full",
                        "bg-seller-gold",
                        "transition-all",
                        "duration-300",
                        isSelected
                          ? "opacity-100"
                          : "opacity-0 group-hover:opacity-60",
                      ].join(" ")}
                      aria-hidden="true"
                    />

                    {/* =====================================
                        TOP SHINE
                    ===================================== */}

                    <span
                      className="
                        pointer-events-none
                        absolute
                        -left-20
                        top-0
                        h-px
                        w-24
                        bg-seller-gold
                        opacity-0
                        transition-all
                        duration-700
                        group-hover:left-[120%]
                        group-hover:opacity-60
                        motion-reduce:transition-none
                      "
                      aria-hidden="true"
                    />

                    {/* =====================================
                        MAIN CONTENT
                    ===================================== */}

                    <div
                      className="
                        flex
                        min-w-0
                        items-center
                        gap-3
                        p-3
                        sm:gap-4
                        sm:p-4
                      "
                    >
                      {/* IMAGE */}

                      <HierarchyImage
                        src={image}
                        alt=""
                        isSelected={
                          isSelected
                        }
                      />

                      {/* CONTENT */}

                      <div
                        className="
                          min-w-0
                          flex-1
                        "
                      >
                        {/* TITLE + STATUS */}

                        <div
                          className="
                            flex
                            min-w-0
                            items-center
                            gap-2
                          "
                        >
                          <h4
                            className={[
                              "min-w-0 flex-1 truncate",
                              "text-sm font-bold leading-5",
                              "transition-colors duration-300",
                              isSelected
                                ? "text-seller-navy"
                                : "text-seller-text",
                              "group-hover:text-seller-gold-deep",
                              "motion-reduce:transition-none",
                            ].join(" ")}
                            title={name}
                          >
                            {name}
                          </h4>

                          {/* DESKTOP STATUS */}

                          <span
                            className={[
                              "hidden shrink-0 items-center gap-1.5",
                              "rounded-full px-2 py-1",
                              "text-[8px] font-bold uppercase",
                              "tracking-wide",
                              "sm:inline-flex",
                              isActive
                                ? [
                                    "bg-emerald-50",
                                    "text-emerald-700",
                                  ].join(" ")
                                : [
                                    "bg-slate-100",
                                    "text-slate-500",
                                  ].join(" "),
                            ].join(" ")}
                          >
                            <span
                              className={[
                                "h-1.5 w-1.5 rounded-full",
                                isActive
                                  ? "bg-emerald-500"
                                  : "bg-slate-400",
                              ].join(" ")}
                            />

                            {isActive
                              ? "Active"
                              : "Inactive"}
                          </span>
                        </div>

                        {/* DESCRIPTION */}

                        {description ? (
                          <p
                            className="
                              mt-1
                              line-clamp-1
                              text-[10px]
                              leading-5
                              text-seller-muted
                              sm:text-[11px]
                            "
                            title={
                              description
                            }
                          >
                            {description}
                          </p>
                        ) : (
                          <p
                            className="
                              mt-1
                              text-[10px]
                              italic
                              leading-5
                              text-seller-muted/70
                            "
                          >
                            No description
                          </p>
                        )}

                        {/* STATS */}

                        <div
                          className="
                            mt-2
                            flex
                            flex-wrap
                            items-center
                            gap-x-3
                            gap-y-1
                          "
                        >
                          {/* PRODUCTS */}

                          <span
                            className="
                              inline-flex
                              items-center
                              gap-1
                              text-[9px]
                              font-semibold
                              text-seller-muted
                              sm:text-[10px]
                            "
                          >
                            <i
                              className="
                                bi
                                bi-box-seam
                                text-seller-gold-deep
                              "
                              aria-hidden="true"
                            />

                            {productCount}{" "}
                            {productCount ===
                            1
                              ? "Product"
                              : "Products"}
                          </span>

                          {/* CHILDREN */}

                          <span
                            className="
                              inline-flex
                              items-center
                              gap-1
                              text-[9px]
                              font-semibold
                              text-seller-muted
                              sm:text-[10px]
                            "
                          >
                            <i
                              className="
                                bi
                                bi-diagram-3
                                text-seller-gold-deep
                              "
                              aria-hidden="true"
                            />

                            {childCount}{" "}
                            {childCount ===
                            1
                              ? "Child"
                              : "Children"}
                          </span>
                        </div>
                      </div>

                      {/* ===================================
                          SELECT INDICATOR
                      =================================== */}

                      <div
                        className="
                          shrink-0
                        "
                      >
                        <span
                          className={[
                            "flex",
                            "h-9",
                            "w-9",
                            "items-center",
                            "justify-center",
                            "rounded-full",
                            "transition-all",
                            "duration-300",
                            "motion-reduce:transition-none",

                            isSelected
                              ? [
                                  "bg-seller-gold",
                                  "text-seller-navy-deep",
                                  "shadow-seller-gold",
                                  "scale-105",
                                ].join(" ")
                              : [
                                  "bg-seller-cream",
                                  "text-seller-muted",
                                  "group-hover:bg-seller-gold/10",
                                  "group-hover:text-seller-gold-deep",
                                  "group-hover:translate-x-0.5",
                                ].join(" "),
                          ].join(" ")}
                        >
                          <i
                            className={[
                              "bi",
                              "text-sm",
                              isSelected
                                ? "bi-check-lg"
                                : "bi-chevron-right",
                            ].join(" ")}
                            aria-hidden="true"
                          />
                        </span>
                      </div>
                    </div>

                    {/* =====================================
                        MOBILE FOOTER
                    ===================================== */}

                    <div
                      className="
                        flex
                        items-center
                        justify-between
                        border-t
                        border-seller-border
                        px-3
                        py-2
                        sm:hidden
                      "
                    >
                      {/* STATUS */}

                      <span
                        className="
                          inline-flex
                          items-center
                          gap-1.5
                          text-[8px]
                          font-bold
                          uppercase
                          tracking-wide
                          text-seller-muted
                        "
                      >
                        <span
                          className={[
                            "h-1.5",
                            "w-1.5",
                            "rounded-full",
                            isActive
                              ? "bg-emerald-500"
                              : "bg-slate-400",
                          ].join(" ")}
                        />

                        {isActive
                          ? "Active"
                          : "Inactive"}
                      </span>

                      {/* SELECT STATUS */}

                      <span
                        className={[
                          "text-[8px]",
                          "font-bold",
                          "uppercase",
                          "tracking-wide",
                          isSelected
                            ? "text-seller-gold-deep"
                            : "text-seller-muted",
                        ].join(" ")}
                      >
                        {isSelected
                          ? "Selected"
                          : "Tap to select"}
                      </span>
                    </div>

                    {/* =====================================
                        SELECTED GLOW
                    ===================================== */}

                    <span
                      className={[
                        "pointer-events-none",
                        "absolute",
                        "inset-0",
                        "rounded-2xl",
                        "ring-1",
                        "ring-inset",
                        "ring-seller-gold/20",
                        "transition-opacity",
                        "duration-300",
                        isSelected
                          ? "opacity-100"
                          : "opacity-0",
                      ].join(" ")}
                      aria-hidden="true"
                    />
                  </button>
                );
              }
            )}
          </div>
        </div>
      )}

      {/* ===================================================
          FOOTER
      =================================================== */}

      {safeSubcategories.length >
        0 && (
        <footer
          className="
            flex
            min-w-0
            items-center
            justify-between
            gap-3
            border-t
            border-seller-border
            bg-seller-white
            px-4
            py-3
            sm:px-6
            lg:px-7
          "
        >
          {/* INFO */}

          <div
            className="
              flex
              min-w-0
              items-center
              gap-2
              text-[9px]
              text-seller-muted
              sm:text-[10px]
            "
          >
            <i
              className="
                bi
                bi-info-circle
                shrink-0
                text-seller-gold-deep
              "
              aria-hidden="true"
            />

            <span className="truncate">
              Select a subcategory to
              continue.
            </span>
          </div>

          {/* SELECTED */}

          {selectedSubcategory && (
            <span
              className="
                hidden
                shrink-0
                items-center
                gap-1.5
                rounded-lg
                bg-seller-gold/10
                px-2.5
                py-1.5
                text-[9px]
                font-bold
                text-seller-gold-deep
                sm:inline-flex
              "
            >
              <i
                className="
                  bi
                  bi-check-circle-fill
                "
                aria-hidden="true"
              />

              Selected
            </span>
          )}
        </footer>
      )}

      {/* ===================================================
          BOTTOM GOLD LINE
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
          bg-linear-to-r
          from-seller-gold-deep
          via-seller-gold
          to-transparent
          opacity-80
        "
        aria-hidden="true"
      />
    </section>
  );
};

export default SubcategoryHierarchy;