"use strict";

import React, {
  useEffect,
  useState,
} from "react";

import "bootstrap-icons/font/bootstrap-icons.css";

/* =========================================================
   SJR CROWNIA
   SUB-SUBCATEGORY HIERARCHY

   RESPONSIVE
   ---------------------------------------------------------
   • 320px mobile
   • 380px mobile
   • 480px mobile
   • Tablet
   • Desktop
   • Large desktop
   • 4K

   DESIGN
   ---------------------------------------------------------
   • Navy + Gold + Cream
   • Thoughtful micro interactions
   • Staggered entrance animation
   • Selection animation
   • Image fallback
   • Keyboard accessible
   • Reduced motion support
========================================================= */

const SubSubcategoryHierarchy = ({
  subcategory = null,
  subSubcategories = [],
  selectedSubSubcategory = null,
  onSelect,
}) => {
  /* =========================================================
     IMAGE FALLBACK STATE
  ========================================================= */

  const [brokenImages, setBrokenImages] =
    useState({});

  /* =========================================================
     ENTRANCE ANIMATION
  ========================================================= */

  const [isVisible, setIsVisible] =
    useState(false);

  useEffect(() => {
    const frame =
      requestAnimationFrame(() => {
        setIsVisible(true);
      });

    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);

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
    item?.name ??
    item?.title ??
    item?.label ??
    "Unnamed Sub-Subcategory";

  const getDescription = (item) =>
    item?.shortDescription ??
    item?.description ??
    "";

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

    const status = String(
      item?.status ?? "active"
    ).toLowerCase();

    return (
      status === "active" ||
      status === "enabled"
    );
  };

  /* =========================================================
     DATA
  ========================================================= */

  const subcategoryName =
    subcategory?.name ??
    subcategory?.title ??
    subcategory?.label ??
    "Subcategory";

  const safeSubSubcategories =
    Array.isArray(subSubcategories)
      ? subSubcategories
      : [];

  const selectedId =
    getId(selectedSubSubcategory);

  const selectedName =
    getName(selectedSubSubcategory);

  /* =========================================================
     IMAGE KEY
  ========================================================= */

  const getImageKey = (
    item,
    index
  ) => {
    const id = getId(item);

    return String(
      id || `${getName(item)}-${index}`
    );
  };

  /* =========================================================
     SELECTED CHECK
  ========================================================= */

  const isItemSelected = (
    item
  ) => {
    const itemId = getId(item);
    const itemName = getName(item);

    if (
      selectedId !== "" &&
      itemId !== ""
    ) {
      return (
        String(selectedId) ===
        String(itemId)
      );
    }

    return (
      Boolean(selectedName) &&
      selectedName === itemName
    );
  };

  /* =========================================================
     IMAGE ERROR
  ========================================================= */

  const handleImageError = (
    imageKey
  ) => {
    setBrokenImages((previous) => ({
      ...previous,
      [imageKey]: true,
    }));
  };

  /* =========================================================
     SELECT
  ========================================================= */

  const handleSelect = (
    item
  ) => {
    if (
      typeof onSelect ===
      "function"
    ) {
      onSelect(item);
    }
  };

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <section
      aria-label={`${subcategoryName} sub-subcategory hierarchy`}
      className={[
        "group/hierarchy",
        "w-full",
        "overflow-hidden",
        "rounded-2xl",
        "border border-seller-border",
        "bg-seller-white",
        "shadow-sm",
        "transition-all duration-500",
        "motion-reduce:transition-none",
        isVisible
          ? "translate-y-0 opacity-100"
          : "translate-y-2 opacity-0",
      ].join(" ")}
    >
      {/* =====================================================
          HEADER
      ===================================================== */}

      <header
        className="
          relative
          isolate
          overflow-hidden
          bg-linear-to-br
          from-seller-navy-deep
          via-seller-navy
          to-seller-navy-light
          px-3.5
          py-4
          min-[380px]:px-4
          min-[380px]:py-5
          sm:px-5
          sm:py-6
          lg:px-6
        "
      >
        {/* -----------------------------------------------------
            DECORATIVE CIRCLES
        ----------------------------------------------------- */}

        <span
          aria-hidden="true"
          className="
            pointer-events-none
            absolute
            -right-10
            -top-12
            h-28
            w-28
            rounded-full
            border
            border-seller-gold/15
            transition-transform
            duration-700
            group-hover/hierarchy:scale-110
            motion-reduce:transition-none
          "
        />

        <span
          aria-hidden="true"
          className="
            pointer-events-none
            absolute
            -bottom-20
            right-8
            h-40
            w-40
            rounded-full
            bg-seller-gold/5
            blur-[1px]
            transition-transform
            duration-1000
            group-hover/hierarchy:translate-x-3
            group-hover/hierarchy:-translate-y-2
            motion-reduce:transition-none
          "
        />

        <span
          aria-hidden="true"
          className="
            pointer-events-none
            absolute
            left-1/2
            top-0
            h-px
            w-32
            -translate-x-1/2
            bg-linear-to-r
            from-transparent
            via-seller-gold/40
            to-transparent
          "
        />

        {/* -----------------------------------------------------
            HEADER CONTENT
        ----------------------------------------------------- */}

        <div
          className="
            relative
            flex
            items-start
            gap-3
            sm:gap-4
          "
        >
          {/* TEXT */}

          <div
            className="
              min-w-0
              flex-1
            "
          >
            {/* EYEBROW */}

            <div
              className="
                mb-1.5
                flex
                min-w-0
                items-center
                gap-1.5
                min-[380px]:gap-2
              "
            >
              <span
                aria-hidden="true"
                className="
                  h-px
                  w-4
                  shrink-0
                  bg-seller-gold
                  min-[380px]:w-5
                "
              />

              <span
                className="
                  truncate
                  text-[8px]
                  font-bold
                  uppercase
                  tracking-[0.16em]
                  text-seller-gold
                  min-[380px]:text-[9px]
                "
              >
                Final Category Level
              </span>
            </div>

            {/* TITLE */}

            <h3
              className="
                min-w-0
                text-sm
                font-bold
                leading-5
                text-white
                min-[380px]:text-base
                sm:text-lg
                sm:leading-6
              "
              title={`${subcategoryName} Subcategories`}
            >
              <span className="break-words">
                {subcategoryName}
              </span>

              <span
                className="
                  ml-1
                  font-medium
                  text-white/55
                  min-[380px]:ml-1.5
                "
              >
                Subcategories
              </span>
            </h3>

            {/* DESCRIPTION */}

            <p
              className="
                mt-1.5
                max-w-2xl
                text-[9px]
                leading-4
                text-white/60
                min-[380px]:text-[10px]
                min-[380px]:leading-5
                sm:text-[11px]
              "
            >
              Select the final product
              category level for your
              product hierarchy.
            </p>
          </div>

          {/* ---------------------------------------------------
              HEADER ICON
          --------------------------------------------------- */}

          <div
            aria-hidden="true"
            className="
              flex
              h-9
              w-9
              shrink-0
              items-center
              justify-center
              rounded-xl
              border
              border-seller-gold/20
              bg-white/10
              text-seller-gold
              shadow-inner
              backdrop-blur-sm
              transition-transform
              duration-500
              group-hover/hierarchy:rotate-3
              group-hover/hierarchy:scale-105
              min-[380px]:h-10
              min-[380px]:w-10
              sm:h-12
              sm:w-12
              motion-reduce:transition-none
            "
          >
            <i
              className="
                bi bi-boxes
                text-base
                min-[380px]:text-lg
                sm:text-xl
              "
            />
          </div>
        </div>

        {/* =====================================================
            HEADER META
        ===================================================== */}

        <div
          className="
            relative
            mt-3
            flex
            flex-wrap
            items-center
            gap-1.5
            min-[380px]:mt-4
            min-[380px]:gap-2
          "
        >
          {/* COUNT */}

          <span
            className="
              inline-flex
              min-h-6
              items-center
              gap-1.5
              rounded-full
              border
              border-white/10
              bg-white/10
              px-2
              py-1
              text-[8px]
              font-semibold
              text-white/75
              backdrop-blur-sm
              min-[380px]:px-2.5
              min-[380px]:text-[9px]
            "
          >
            <i
              aria-hidden="true"
              className="
                bi bi-layers-fill
                text-seller-gold
              "
            />

            <span>
              {safeSubSubcategories.length}
            </span>

            <span className="hidden min-[380px]:inline">
              {safeSubSubcategories.length ===
              1
                ? "Sub-subcategory"
                : "Sub-subcategories"}
            </span>

            <span className="min-[380px]:hidden">
              {safeSubSubcategories.length ===
              1
                ? "Item"
                : "Items"}
            </span>
          </span>

          {/* SELECTED */}

          {selectedSubSubcategory && (
            <span
              className="
                inline-flex
                min-h-6
                items-center
                gap-1.5
                rounded-full
                bg-seller-gold
                px-2
                py-1
                text-[8px]
                font-bold
                text-seller-navy-deep
                shadow-seller-gold
                min-[380px]:px-2.5
                min-[380px]:text-[9px]
                animate-seller-pop-in
                motion-reduce:animate-none
              "
            >
              <i
                aria-hidden="true"
                className="bi bi-check-circle-fill"
              />

              Selected
            </span>
          )}
        </div>
      </header>

      {/* =====================================================
          CONTENT
      ===================================================== */}

      {safeSubSubcategories.length ===
      0 ? (
        /* ===================================================
           EMPTY STATE
        =================================================== */

        <div
          className="
            flex
            flex-col
            items-center
            justify-center
            px-4
            py-10
            text-center
            min-[380px]:px-5
            min-[380px]:py-12
            sm:py-14
          "
        >
          {/* ICON */}

          <div
            className="
              flex
              h-14
              w-14
              items-center
              justify-center
              rounded-2xl
              border
              border-seller-gold/20
              bg-seller-cream
              text-seller-gold-deep
              shadow-sm
              transition-transform
              duration-300
              hover:scale-105
              motion-reduce:transition-none
            "
          >
            <i
              aria-hidden="true"
              className="
                bi bi-box-seam
                text-xl
                min-[380px]:text-2xl
              "
            />
          </div>

          {/* TITLE */}

          <h4
            className="
              mt-3.5
              text-xs
              font-bold
              text-seller-navy
              min-[380px]:mt-4
              min-[380px]:text-sm
            "
          >
            No sub-subcategories available
          </h4>

          {/* DESCRIPTION */}

          <p
            className="
              mt-1.5
              max-w-xs
              text-[10px]
              leading-5
              text-seller-muted
              min-[380px]:max-w-sm
              min-[380px]:text-[11px]
            "
          >
            This subcategory does not
            have any sub-subcategories
            yet. Create one to continue
            building the product hierarchy.
          </p>

          {/* INFO */}

          {typeof onSelect ===
            "function" && (
            <div
              className="
                mt-4
                inline-flex
                min-h-7
                items-center
                gap-1.5
                rounded-full
                bg-seller-cream
                px-3
                py-1.5
                text-[8px]
                font-semibold
                text-seller-muted
                min-[380px]:text-[9px]
              "
            >
              <i
                aria-hidden="true"
                className="
                  bi bi-info-circle
                  text-seller-gold-deep
                "
              />

              Final hierarchy level
            </div>
          )}
        </div>
      ) : (
        /* ===================================================
           LIST
        =================================================== */

        <div
          className="
            p-2.5
            min-[380px]:p-3
            sm:p-4
            lg:p-5
          "
          aria-label={`${subcategoryName} sub-subcategories`}
        >
          <div
            className="
              grid
              grid-cols-1
              gap-2
              min-[380px]:gap-2.5
              md:grid-cols-2
              md:gap-3
              xl:gap-3.5
            "
          >
            {safeSubSubcategories.map(
              (item, index) => {
                const id =
                  getId(item);

                const name =
                  getName(item);

                const image =
                  getImage(item);

                const description =
                  getDescription(item);

                const productCount =
                  getProductCount(item);

                const isActive =
                  getIsActive(item);

                const isSelected =
                  isItemSelected(item);

                const imageKey =
                  getImageKey(
                    item,
                    index
                  );

                const hasBrokenImage =
                  brokenImages[
                    imageKey
                  ];

                return (
                  <button
                    type="button"
                    key={
                      id ||
                      `${name}-${index}`
                    }
                    aria-pressed={
                      isSelected
                    }
                    aria-label={`Select ${name}`}
                    onClick={() =>
                      handleSelect(
                        item
                      )
                    }
                    style={{
                      transitionDelay:
                        isVisible
                          ? `${Math.min(
                              index * 55,
                              330
                            )}ms`
                          : "0ms",
                    }}
                    className={[
                      /* BASE */

                      "group relative",
                      "flex w-full",
                      "min-w-0",
                      "items-center",
                      "gap-2.5",
                      "overflow-hidden",
                      "rounded-xl",
                      "border",
                      "p-2.5",
                      "text-left",

                      /* MOBILE */

                      "min-[380px]:gap-3",
                      "min-[380px]:p-3",

                      /* DESKTOP */

                      "sm:rounded-2xl",

                      /* TRANSITION */

                      "transition-all",
                      "duration-300",
                      "ease-out",
                      "motion-reduce:transition-none",

                      /* ENTRANCE */

                      isVisible
                        ? "translate-y-0 opacity-100"
                        : "translate-y-3 opacity-0",

                      /* FOCUS */

                      "focus:outline-none",
                      "focus-visible:ring-4",
                      "focus-visible:ring-seller-gold/15",
                      "focus-visible:ring-offset-1",

                      /* SELECTED */

                      isSelected
                        ? [
                            "border-seller-gold",
                            "bg-seller-gold/5",
                            "shadow-seller",
                            "scale-[1.005]",
                          ].join(" ")
                        : [
                            "border-seller-border",
                            "bg-seller-white",
                            "hover:-translate-y-0.5",
                            "hover:border-seller-gold/40",
                            "hover:bg-seller-cream/35",
                            "hover:shadow-seller",
                            "active:scale-[0.995]",
                          ].join(" "),
                    ].join(" ")}
                  >
                    {/* =================================================
                        SELECTED LEFT ACCENT
                    ================================================= */}

                    <span
                      aria-hidden="true"
                      className={[
                        "absolute",
                        "bottom-2",
                        "left-0",
                        "top-2",
                        "w-0.5",
                        "rounded-r-full",
                        "bg-seller-gold",
                        "transition-all duration-300",
                        "motion-reduce:transition-none",

                        isSelected
                          ? "scale-y-100 opacity-100"
                          : "scale-y-50 opacity-0",
                      ].join(" ")}
                    />

                    {/* =================================================
                        NUMBER
                    ================================================= */}

                    <span
                      aria-hidden="true"
                      className={[
                        "flex",
                        "h-7",
                        "w-7",
                        "shrink-0",
                        "items-center",
                        "justify-center",
                        "rounded-lg",
                        "text-[9px]",
                        "font-bold",
                        "transition-all",
                        "duration-300",

                        "min-[380px]:h-8",
                        "min-[380px]:w-8",
                        "min-[380px]:text-[10px]",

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
                              "text-seller-gold-deep",
                              "group-hover:bg-seller-gold/15",
                              "group-hover:text-seller-gold-deep",
                            ].join(" "),
                      ].join(" ")}
                    >
                      {String(
                        index + 1
                      ).padStart(2, "0")}
                    </span>

                    {/* =================================================
                        IMAGE
                    ================================================= */}

                    <span
                      aria-hidden="true"
                      className="
                        relative
                        flex
                        h-11
                        w-11
                        shrink-0
                        items-center
                        justify-center
                        overflow-hidden
                        rounded-xl
                        border
                        border-seller-border
                        bg-seller-cream
                        min-[380px]:h-12
                        min-[380px]:w-12
                        sm:h-13
                        sm:w-13
                      "
                    >
                      {/* IMAGE */}

                      {image &&
                      !hasBrokenImage ? (
                        <img
                          src={image}
                          alt=""
                          loading="lazy"
                          className="
                            h-full
                            w-full
                            object-cover
                            transition-transform
                            duration-500
                            ease-out
                            group-hover:scale-110
                            motion-reduce:transition-none
                          "
                          onError={() =>
                            handleImageError(
                              imageKey
                            )
                          }
                        />
                      ) : (
                        /* FALLBACK */

                        <span
                          className="
                            flex
                            h-full
                            w-full
                            items-center
                            justify-center
                            bg-linear-to-br
                            from-seller-cream
                            to-seller-gold-50
                          "
                        >
                          <i
                            className={[
                              "bi bi-box-seam",
                              "text-sm",
                              "transition-transform",
                              "duration-300",
                              "group-hover:scale-110",
                              "min-[380px]:text-base",
                              "motion-reduce:transition-none",

                              isSelected
                                ? "text-seller-gold-deep"
                                : "text-seller-muted",
                            ].join(" ")}
                          />
                        </span>
                      )}

                      {/* IMAGE HOVER SHINE */}

                      <span
                        className="
                          pointer-events-none
                          absolute
                          inset-0
                          -translate-x-full
                          bg-linear-to-r
                          from-transparent
                          via-white/30
                          to-transparent
                          transition-transform
                          duration-700
                          group-hover:translate-x-full
                          motion-reduce:hidden
                        "
                      />
                    </span>

                    {/* =================================================
                        CONTENT
                    ================================================= */}

                    <span
                      className="
                        min-w-0
                        flex-1
                      "
                    >
                      {/* TITLE + STATUS */}

                      <span
                        className="
                          flex
                          min-w-0
                          items-start
                          gap-1.5
                          min-[380px]:gap-2
                        "
                      >
                        <strong
                          title={name}
                          className={[
                            "min-w-0",
                            "flex-1",
                            "line-clamp-1",
                            "text-[10px]",
                            "font-bold",
                            "leading-4",
                            "min-[380px]:text-xs",
                            "sm:text-sm",

                            isSelected
                              ? "text-seller-navy"
                              : "text-seller-text",
                          ].join(" ")}
                        >
                          {name}
                        </strong>

                        {/* STATUS */}

                        <span
                          className={[
                            "inline-flex",
                            "shrink-0",
                            "items-center",
                            "gap-1",
                            "rounded-full",
                            "px-1.5",
                            "py-0.5",
                            "text-[7px]",
                            "font-bold",
                            "uppercase",
                            "tracking-wide",
                            "min-[380px]:text-[8px]",
                            "sm:px-2",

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
                              "h-1",
                              "w-1",
                              "shrink-0",
                              "rounded-full",

                              isActive
                                ? "bg-emerald-500"
                                : "bg-slate-400",
                            ].join(" ")}
                          />

                          <span className="hidden min-[380px]:inline">
                            {isActive
                              ? "Active"
                              : "Inactive"}
                          </span>
                        </span>
                      </span>

                      {/* DESCRIPTION */}

                      {description && (
                        <span
                          title={
                            description
                          }
                          className="
                            mt-0.5
                            block
                            line-clamp-1
                            text-[8px]
                            leading-4
                            text-seller-muted
                            min-[380px]:text-[9px]
                            sm:text-[10px]
                          "
                        >
                          {description}
                        </span>
                      )}

                      {/* PRODUCT COUNT */}

                      <span
                        className="
                          mt-1
                          inline-flex
                          min-h-5
                          items-center
                          gap-1
                          rounded-md
                          bg-seller-cream
                          px-1.5
                          py-0.5
                          text-[7px]
                          font-semibold
                          text-seller-muted
                          min-[380px]:mt-1.5
                          min-[380px]:text-[8px]
                          sm:px-2
                        "
                      >
                        <i
                          aria-hidden="true"
                          className="
                            bi bi-box-seam
                            text-seller-gold-deep
                          "
                        />

                        <span>
                          {productCount}
                        </span>

                        <span>
                          {productCount ===
                          1
                            ? "Product"
                            : "Products"}
                        </span>
                      </span>
                    </span>

                    {/* =================================================
                        RIGHT SELECT INDICATOR
                    ================================================= */}

                    <span
                      aria-hidden="true"
                      className={[
                        "flex",
                        "h-8",
                        "w-8",
                        "shrink-0",
                        "items-center",
                        "justify-center",
                        "rounded-full",
                        "transition-all",
                        "duration-300",

                        "min-[380px]:h-9",
                        "min-[380px]:w-9",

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
                          "text-[10px]",
                          "min-[380px]:text-xs",
                          isSelected
                            ? [
                                "bi-check-lg",
                                "animate-seller-check-bounce",
                                "motion-reduce:animate-none",
                              ].join(" ")
                            : "bi-chevron-right",
                        ].join(" ")}
                      />
                    </span>

                    {/* =================================================
                        TOP SHINE
                    ================================================= */}

                    <span
                      aria-hidden="true"
                      className="
                        pointer-events-none
                        absolute
                        inset-x-0
                        top-0
                        h-px
                        -translate-x-full
                        bg-linear-to-r
                        from-transparent
                        via-seller-gold/50
                        to-transparent
                        transition-transform
                        duration-700
                        group-hover:translate-x-full
                        motion-reduce:hidden
                      "
                    />
                  </button>
                );
              }
            )}
          </div>
        </div>
      )}

      {/* =====================================================
          FOOTER
      ===================================================== */}

      {safeSubSubcategories.length >
        0 && (
        <footer
          className="
            border-t
            border-seller-border
            bg-seller-cream/30
            px-3
            py-2.5
            min-[380px]:px-4
            min-[380px]:py-3
            sm:px-5
          "
        >
          <div
            className="
              flex
              min-w-0
              flex-col
              gap-2
              sm:flex-row
              sm:items-center
              sm:justify-between
              sm:gap-3
            "
          >
            {/* HIERARCHY INFO */}

            <div
              className="
                flex
                min-w-0
                items-center
                gap-1.5
                text-[8px]
                text-seller-muted
                min-[380px]:gap-2
                min-[380px]:text-[9px]
              "
            >
              <i
                aria-hidden="true"
                className="
                  bi bi-diagram-3
                  shrink-0
                  text-seller-gold-deep
                "
              />

              <span className="min-w-0 truncate">
                <strong className="text-seller-navy">
                  {subcategoryName}
                </strong>

                <span className="mx-1">
                  →
                </span>

                Final product level
              </span>
            </div>

            {/* SELECTION */}

            {selectedSubSubcategory ? (
              <span
                title={getName(
                  selectedSubSubcategory
                )}
                className="
                  inline-flex
                  max-w-full
                  min-h-6
                  shrink-0
                  items-center
                  gap-1.5
                  self-start
                  rounded-full
                  bg-emerald-50
                  px-2
                  py-1
                  text-[8px]
                  font-bold
                  text-emerald-700
                  min-[380px]:px-2.5
                  min-[380px]:text-[9px]
                  sm:self-auto
                "
              >
                <i
                  aria-hidden="true"
                  className="
                    bi bi-check-circle-fill
                    shrink-0
                  "
                />

                <span className="max-w-[180px] truncate">
                  {getName(
                    selectedSubSubcategory
                  )}
                </span>
              </span>
            ) : (
              <span
                className="
                  inline-flex
                  min-h-6
                  shrink-0
                  items-center
                  gap-1.5
                  self-start
                  rounded-full
                  bg-seller-white
                  px-2
                  py-1
                  text-[8px]
                  font-semibold
                  text-seller-muted
                  min-[380px]:px-2.5
                  min-[380px]:text-[9px]
                  sm:self-auto
                "
              >
                <i
                  aria-hidden="true"
                  className="
                    bi bi-hand-index-thumb
                    text-seller-gold-deep
                  "
                />

                Select one
              </span>
            )}
          </div>
        </footer>
      )}

      {/* =====================================================
          BOTTOM GOLD ACCENT
      ===================================================== */}

      <div
        aria-hidden="true"
        className="
          h-px
          w-full
          bg-linear-to-r
          from-transparent
          via-seller-gold/50
          to-transparent
          opacity-70
        "
      />
    </section>
  );
};

export default SubSubcategoryHierarchy;