"use strict";

import React, {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import "bootstrap-icons/font/bootstrap-icons.css";

/* =========================================================
   SUBCATEGORY SELECTOR
   ---------------------------------------------------------
   SJR CROWNIA
   • Responsive 320px → 4K
   • Searchable
   • Keyboard accessible
   • Touch friendly
   • Animated dropdown
   • Animated option states
   • Image fallback
   • Loading / empty / error states
   • Category dependent
   • Add new subcategory support
========================================================= */

const SubcategorySelector = ({
  category = null,
  subcategories = [],
  value = null,
  selectedSubcategory = null,
  onChange,
  onAddNew,
  placeholder = "Search or select subcategory",
  label = "SUBCATEGORY",
  disabled = false,
  required = false,
  error = "",
  loading = false,
  emptyMessage = "No subcategories found",
  className = "",
}) => {
  /* =========================================================
     IDS
  ========================================================= */

  const generatedId = useId();

  const inputId = `subcategory-input-${generatedId}`;
  const listboxId = `subcategory-listbox-${generatedId}`;
  const labelId = `subcategory-label-${generatedId}`;
  const helpId = `subcategory-help-${generatedId}`;
  const errorId = `subcategory-error-${generatedId}`;

  /* =========================================================
     REFS
  ========================================================= */

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const optionRefs = useRef([]);

  /* =========================================================
     STATE
  ========================================================= */

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [highlightedIndex, setHighlightedIndex] =
    useState(0);

  /* =========================================================
     SELECTED VALUE
  ========================================================= */

  const selectedValue =
    selectedSubcategory ?? value;

  /* =========================================================
     HELPERS
  ========================================================= */

  const getId = (item) =>
    item?.id ??
    item?._id ??
    item?.subcategoryId ??
    item?.value ??
    "";

  const getName = (item) =>
    String(
      item?.name ??
        item?.title ??
        item?.label ??
        ""
    );

  const getImage = (item) =>
    item?.image ??
    item?.imageUrl ??
    item?.icon ??
    "";

  const getDescription = (item) =>
    String(
      item?.shortDescription ??
        item?.description ??
        ""
    );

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
        item?.subSubcategories?.length ??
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
     SAFE DATA
  ========================================================= */

  const safeSubcategories = useMemo(
    () =>
      Array.isArray(subcategories)
        ? subcategories
        : [],
    [subcategories]
  );

  const categoryName = String(
    category?.name ??
      category?.title ??
      category?.label ??
      "Category"
  );

  const selectedId = getId(
    selectedValue
  );

  const selectedName = getName(
    selectedValue
  );

  /* =========================================================
     FILTER
  ========================================================= */

  const filteredSubcategories =
    useMemo(() => {
      if (!category) {
        return [];
      }

      const query = search
        .trim()
        .toLowerCase();

      if (!query) {
        return safeSubcategories;
      }

      return safeSubcategories.filter(
        (item) => {
          const name =
            getName(item).toLowerCase();

          const description =
            getDescription(
              item
            ).toLowerCase();

          return (
            name.includes(query) ||
            description.includes(query)
          );
        }
      );
    }, [
      category,
      safeSubcategories,
      search,
    ]);

  /* =========================================================
     SELECTED INDEX
  ========================================================= */

  const selectedIndex =
    useMemo(() => {
      if (!selectedValue) {
        return -1;
      }

      return filteredSubcategories.findIndex(
        (item) => {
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

          return (
            getName(item) ===
            selectedName
          );
        }
      );
    }, [
      filteredSubcategories,
      selectedId,
      selectedName,
      selectedValue,
    ]);

  /* =========================================================
     HIGHLIGHT RESET
  ========================================================= */

  useEffect(() => {
    if (
      filteredSubcategories.length ===
      0
    ) {
      setHighlightedIndex(0);
      return;
    }

    setHighlightedIndex((previous) =>
      Math.min(
        Math.max(previous, 0),
        filteredSubcategories.length - 1
      )
    );
  }, [
    filteredSubcategories.length,
  ]);

  /* =========================================================
     CATEGORY CHANGE
  ========================================================= */

  useEffect(() => {
    setOpen(false);
    setSearch("");
    setHighlightedIndex(0);
    optionRefs.current = [];
  }, [
    category?.id,
    category?._id,
    category?.name,
    category?.title,
  ]);

  /* =========================================================
     OUTSIDE CLICK
  ========================================================= */

  useEffect(() => {
    const handleOutsidePointer = (
      event
    ) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(
          event.target
        )
      ) {
        setOpen(false);
        setSearch("");
        setHighlightedIndex(0);
      }
    };

    document.addEventListener(
      "mousedown",
      handleOutsidePointer
    );

    document.addEventListener(
      "touchstart",
      handleOutsidePointer,
      {
        passive: true,
      }
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleOutsidePointer
      );

      document.removeEventListener(
        "touchstart",
        handleOutsidePointer
      );
    };
  }, []);

  /* =========================================================
     SCROLL HIGHLIGHTED OPTION
  ========================================================= */

  useEffect(() => {
    if (!open) {
      return;
    }

    const option =
      optionRefs.current[
        highlightedIndex
      ];

    option?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }, [
    highlightedIndex,
    open,
  ]);

  /* =========================================================
     OPEN
  ========================================================= */

  const openDropdown = (
    focusInput = true
  ) => {
    if (
      disabled ||
      !category
    ) {
      return;
    }

    setOpen(true);

    if (
      highlightedIndex >=
      filteredSubcategories.length
    ) {
      setHighlightedIndex(0);
    }

    if (focusInput) {
      window.requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  };

  /* =========================================================
     CLOSE
  ========================================================= */

  const closeDropdown = () => {
    setOpen(false);
    setSearch("");
    setHighlightedIndex(0);
  };

  /* =========================================================
     TOGGLE
  ========================================================= */

  const toggleDropdown = () => {
    if (
      disabled ||
      !category
    ) {
      return;
    }

    if (open) {
      closeDropdown();
    } else {
      openDropdown(true);
    }
  };

  /* =========================================================
     SELECT
  ========================================================= */

  const handleSelect = (item) => {
    if (
      typeof onChange ===
      "function"
    ) {
      onChange(item);
    }

    setSearch("");
    setOpen(false);
    setHighlightedIndex(0);
  };

  /* =========================================================
     CLEAR
  ========================================================= */

  const handleClear = (event) => {
    event?.preventDefault();
    event?.stopPropagation();

    if (disabled) {
      return;
    }

    if (
      typeof onChange ===
      "function"
    ) {
      onChange(null);
    }

    setSearch("");
    setOpen(false);
    setHighlightedIndex(0);

    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  /* =========================================================
     SEARCH
  ========================================================= */

  const handleSearchChange = (
    event
  ) => {
    const nextValue =
      event.target.value;

    setSearch(nextValue);
    setHighlightedIndex(0);

    if (!open) {
      setOpen(true);
    }
  };

  /* =========================================================
     KEYBOARD
  ========================================================= */

  const handleKeyDown = (event) => {
    if (
      disabled ||
      !category
    ) {
      return;
    }

    /* -----------------------------------------
       ALT + ARROW DOWN
    ----------------------------------------- */

    if (
      event.altKey &&
      event.key === "ArrowDown"
    ) {
      event.preventDefault();

      if (!open) {
        openDropdown(true);
      }

      return;
    }

    /* -----------------------------------------
       ESCAPE
    ----------------------------------------- */

    if (event.key === "Escape") {
      if (open) {
        event.preventDefault();

        closeDropdown();

        window.requestAnimationFrame(() => {
          inputRef.current?.focus();
        });
      }

      return;
    }

    /* -----------------------------------------
       OPEN
    ----------------------------------------- */

    if (!open) {
      if (
        event.key === "Enter" ||
        event.key === " " ||
        event.key === "ArrowDown"
      ) {
        event.preventDefault();

        openDropdown(true);
      }

      return;
    }

    /* -----------------------------------------
       NO OPTIONS
    ----------------------------------------- */

    if (
      filteredSubcategories.length ===
      0
    ) {
      return;
    }

    /* -----------------------------------------
       ARROW DOWN
    ----------------------------------------- */

    if (event.key === "ArrowDown") {
      event.preventDefault();

      setHighlightedIndex(
        (previous) =>
          Math.min(
            previous + 1,
            filteredSubcategories.length - 1
          )
      );

      return;
    }

    /* -----------------------------------------
       ARROW UP
    ----------------------------------------- */

    if (event.key === "ArrowUp") {
      event.preventDefault();

      setHighlightedIndex(
        (previous) =>
          Math.max(
            previous - 1,
            0
          )
      );

      return;
    }

    /* -----------------------------------------
       HOME
    ----------------------------------------- */

    if (event.key === "Home") {
      event.preventDefault();

      setHighlightedIndex(0);

      return;
    }

    /* -----------------------------------------
       END
    ----------------------------------------- */

    if (event.key === "End") {
      event.preventDefault();

      setHighlightedIndex(
        filteredSubcategories.length - 1
      );

      return;
    }

    /* -----------------------------------------
       ENTER
    ----------------------------------------- */

    if (event.key === "Enter") {
      event.preventDefault();

      const item =
        filteredSubcategories[
          highlightedIndex
        ];

      if (item) {
        handleSelect(item);
      }

      return;
    }
  };

  /* =========================================================
     ACTIVE OPTION ID
  ========================================================= */

  const activeOption =
    filteredSubcategories[
      highlightedIndex
    ];

  const activeOptionId = activeOption
    ? `${listboxId}-option-${String(
        getId(activeOption) ||
          highlightedIndex
      ).replace(
        /[^a-zA-Z0-9_-]/g,
        "-"
      )}`
    : undefined;

  /* =========================================================
     IMAGE
  ========================================================= */

  const SelectorImage = ({
    image,
    name,
    selected,
  }) => {
    const [imageError, setImageError] =
      useState(false);

    const showImage =
      Boolean(image) &&
      !imageError;

    return (
      <span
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
          shadow-sm
        "
      >
        {showImage && (
          <img
            src={image}
            alt=""
            loading="lazy"
            className="
              h-full
              w-full
              object-cover
              transition-transform
              duration-300
              ease-out
              group-hover:scale-110
              motion-reduce:transition-none
              motion-reduce:group-hover:scale-100
            "
            onError={() =>
              setImageError(true)
            }
          />
        )}

        {!showImage && (
          <span
            className="
              flex
              h-full
              w-full
              items-center
              justify-center
            "
            aria-hidden="true"
          >
            <i
              className={[
                "bi bi-folder2-open",
                "text-base",
                selected
                  ? "text-seller-gold-deep"
                  : "text-seller-muted",
              ].join(" ")}
            />
          </span>
        )}

        {selected && (
          <span
            className="
              absolute
              bottom-0.5
              right-0.5
              flex
              h-4
              w-4
              items-center
              justify-center
              rounded-full
              border
              border-white
              bg-seller-gold
              text-[8px]
              text-seller-navy-deep
              shadow-sm
              animate-seller-pop-in
              motion-reduce:animate-none
            "
            aria-hidden="true"
          >
            <i className="bi bi-check-lg" />
          </span>
        )}
      </span>
    );
  };

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div
      ref={containerRef}
      className={[
        "relative w-full min-w-0",
        className,
      ].join(" ")}
    >
      {/* =====================================================
          LABEL
      ===================================================== */}

      <div
        className="
          mb-2
          flex
          min-w-0
          items-center
          justify-between
          gap-2
        "
      >
        <label
          id={labelId}
          htmlFor={inputId}
          className="
            min-w-0
            truncate
            text-[10px]
            font-bold
            uppercase
            tracking-[0.15em]
            text-seller-navy
            sm:text-[11px]
          "
        >
          {label}

          {required && (
            <span
              className="
                ml-1
                text-red-500
              "
              aria-hidden="true"
            >
              *
            </span>
          )}
        </label>

        {selectedValue && (
          <button
            type="button"
            onClick={handleClear}
            disabled={disabled}
            className="
              shrink-0
              rounded-lg
              px-2
              py-1.5
              text-[9px]
              font-bold
              uppercase
              tracking-wide
              text-seller-muted
              transition-all
              duration-200
              hover:bg-red-50
              hover:text-red-600
              active:scale-95
              disabled:cursor-not-allowed
              disabled:opacity-50
              motion-reduce:transition-none
            "
            aria-label="Clear selected subcategory"
          >
            <i className="bi bi-x-lg mr-1" />
            Clear
          </button>
        )}
      </div>

      {/* =====================================================
          SELECT CONTROL
      ===================================================== */}

      <div
        className={[
          "relative",
          "rounded-2xl",
          "border",
          "bg-seller-white",
          "shadow-sm",
          "transition-all",
          "duration-200",
          "motion-reduce:transition-none",

          open
            ? [
                "border-seller-gold",
                "ring-4",
                "ring-seller-gold/10",
                "shadow-seller",
              ].join(" ")
            : error
            ? [
                "border-red-400",
                "ring-4",
                "ring-red-500/5",
              ].join(" ")
            : [
                "border-seller-border",
                "hover:border-seller-gold/50",
                "hover:shadow-md",
              ].join(" "),

          disabled || !category
            ? [
                "cursor-not-allowed",
                "bg-slate-50",
                "opacity-70",
              ].join(" ")
            : "",
        ].join(" ")}
      >
        {/* ===================================================
            CONTROL CONTENT
        =================================================== */}

        <div
          className="
            flex
            min-h-[58px]
            w-full
            items-center
            gap-2.5
            px-2.5
            sm:gap-3
            sm:px-3.5
            md:px-4
          "
        >
          {/* -----------------------------------------------
              SEARCH / CATEGORY ICON
          ----------------------------------------------- */}

          <span
            className={[
              "flex",
              "h-9",
              "w-9",
              "shrink-0",
              "items-center",
              "justify-center",
              "rounded-xl",
              "transition-all",
              "duration-200",
              open
                ? "bg-seller-gold/15 text-seller-gold-deep"
                : "bg-seller-cream text-seller-gold-deep",
            ].join(" ")}
            aria-hidden="true"
          >
            <i
              className={[
                "bi",
                open
                  ? "bi-search"
                  : selectedValue
                  ? "bi-check-circle"
                  : "bi-search",
                "text-sm",
              ].join(" ")}
            />
          </span>

          {/* -----------------------------------------------
              INPUT AREA
          ----------------------------------------------- */}

          <div
            className="
              min-w-0
              flex-1
            "
          >
            <input
              ref={inputRef}
              id={inputId}
              type="text"
              value={
                open
                  ? search
                  : selectedName
              }
              onChange={
                handleSearchChange
              }
              onFocus={() => {
                if (
                  !disabled &&
                  category
                ) {
                  setOpen(true);
                }
              }}
              onClick={(event) => {
                event.stopPropagation();

                if (
                  !disabled &&
                  category
                ) {
                  setOpen(true);
                }
              }}
              onKeyDown={handleKeyDown}
              placeholder={
                !category
                  ? "Select category first"
                  : open
                  ? placeholder
                  : selectedName ||
                    placeholder
              }
              disabled={
                disabled ||
                !category
              }
              autoComplete="off"
              spellCheck="false"
              role="combobox"
              aria-labelledby={labelId}
              aria-expanded={open}
              aria-haspopup="listbox"
              aria-controls={listboxId}
              aria-autocomplete="list"
              aria-activedescendant={
                open
                  ? activeOptionId
                  : undefined
              }
              aria-invalid={
                Boolean(error)
              }
              aria-describedby={
                error
                  ? errorId
                  : category
                  ? helpId
                  : undefined
              }
              className="
                block
                w-full
                min-w-0
                border-0
                bg-transparent
                p-0
                text-[13px]
                font-semibold
                text-seller-text
                outline-none
                placeholder:text-seller-muted/60
                focus:border-0
                focus:outline-none
                focus:ring-0
                sm:text-sm
              "
            />
          </div>

          {/* -----------------------------------------------
              MOBILE SELECTED INDICATOR
          ----------------------------------------------- */}

          {selectedValue &&
            !open && (
              <span
                className="
                  hidden
                  shrink-0
                  items-center
                  gap-1
                  rounded-full
                  bg-emerald-50
                  px-2
                  py-1
                  text-[8px]
                  font-bold
                  uppercase
                  tracking-wide
                  text-emerald-700
                  min-[400px]:inline-flex
                "
              >
                <i className="bi bi-check-circle-fill" />
                Selected
              </span>
            )}

          {/* -----------------------------------------------
              CLEAR
          ----------------------------------------------- */}

          {selectedValue &&
            open &&
            !loading && (
              <button
                type="button"
                onClick={handleClear}
                disabled={disabled}
                aria-label="Clear selected subcategory"
                className="
                  flex
                  h-9
                  w-9
                  shrink-0
                  items-center
                  justify-center
                  rounded-xl
                  text-slate-400
                  transition-all
                  duration-200
                  hover:bg-red-50
                  hover:text-red-500
                  active:scale-90
                  disabled:cursor-not-allowed
                  disabled:opacity-50
                  motion-reduce:transition-none
                "
              >
                <i className="bi bi-x-circle-fill text-sm" />
              </button>
            )}

          {/* -----------------------------------------------
              LOADING
          ----------------------------------------------- */}

          {loading ? (
            <span
              className="
                flex
                h-9
                w-9
                shrink-0
                items-center
                justify-center
                rounded-xl
                bg-seller-cream
                text-seller-gold-deep
              "
              aria-label="Loading subcategories"
            >
              <i
                className="
                  bi
                  bi-arrow-repeat
                  animate-spin
                  text-sm
                  motion-reduce:animate-none
                "
              />
            </span>
          ) : (
            /* ---------------------------------------------
               ARROW
            --------------------------------------------- */

            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();

                toggleDropdown();
              }}
              disabled={
                disabled ||
                !category
              }
              tabIndex={-1}
              aria-label={
                open
                  ? "Close subcategory selector"
                  : "Open subcategory selector"
              }
              className="
                flex
                h-9
                w-9
                shrink-0
                items-center
                justify-center
                rounded-xl
                bg-seller-cream
                text-seller-muted
                transition-all
                duration-200
                hover:bg-seller-gold/10
                hover:text-seller-gold-deep
                active:scale-90
                disabled:cursor-not-allowed
                disabled:opacity-50
                motion-reduce:transition-none
              "
            >
              <i
                className={[
                  "bi",
                  "text-xs",
                  "transition-transform",
                  "duration-200",
                  "motion-reduce:transition-none",
                  open
                    ? "bi-chevron-up rotate-0"
                    : "bi-chevron-down",
                ].join(" ")}
              />
            </button>
          )}
        </div>

        {/* =================================================
            ACTIVE GOLD LINE
        ================================================= */}

        <span
          className={[
            "pointer-events-none",
            "absolute",
            "bottom-0",
            "left-5",
            "right-5",
            "h-0.5",
            "rounded-full",
            "bg-seller-gold",
            "transition-all",
            "duration-300",
            "motion-reduce:transition-none",
            open
              ? "opacity-100"
              : "opacity-0",
          ].join(" ")}
          aria-hidden="true"
        />
      </div>

      {/* =====================================================
          NO CATEGORY
      ===================================================== */}

      {!category &&
        !error && (
          <div
            className="
              mt-2.5
              flex
              items-start
              gap-2.5
              rounded-xl
              border
              border-dashed
              border-seller-border
              bg-seller-cream/50
              px-3
              py-2.5
              text-[10px]
              leading-4
              font-medium
              text-seller-muted
              animate-seller-fade-in
              motion-reduce:animate-none
            "
          >
            <span
              className="
                mt-0.5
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
            >
              <i className="bi bi-arrow-up-circle text-[11px]" />
            </span>

            <span>
              Select a category first to
              view its subcategories.
            </span>
          </div>
        )}

      {/* =====================================================
          DROPDOWN
      ===================================================== */}

      {open &&
        !disabled &&
        category && (
          <div
            id={listboxId}
            role="listbox"
            aria-label={`Subcategories under ${categoryName}`}
            className="
              absolute
              left-0
              right-0
              z-50
              mt-2
              overflow-hidden
              rounded-2xl
              border
              border-seller-border
              bg-seller-white
              shadow-seller-lg
              animate-seller-slide-down
              motion-reduce:animate-none
            "
          >
            {/* =============================================
                DROPDOWN HEADER
            ============================================= */}

            <div
              className="
                relative
                overflow-hidden
                border-b
                border-white/10
                bg-linear-to-br
                from-seller-navy-deep
                via-seller-navy
                to-seller-navy-light
                px-3
                py-3
                sm:px-4
                sm:py-3.5
              "
            >
              {/* Decorative glow */}

              <span
                className="
                  pointer-events-none
                  absolute
                  -right-8
                  -top-10
                  h-24
                  w-24
                  rounded-full
                  bg-seller-gold/10
                  blur-2xl
                  animate-seller-bg-one
                  motion-reduce:animate-none
                "
                aria-hidden="true"
              />

              <div
                className="
                  relative
                  flex
                  items-center
                  justify-between
                  gap-3
                "
              >
                <div className="min-w-0">
                  <div
                    className="
                      flex
                      items-center
                      gap-1.5
                      text-[8px]
                      font-bold
                      uppercase
                      tracking-[0.17em]
                      text-seller-gold
                      sm:text-[9px]
                    "
                  >
                    <span
                      className="
                        h-1
                        w-1
                        rounded-full
                        bg-seller-gold
                        shadow-seller-gold
                      "
                    />

                    Choose Subcategory
                  </div>

                  <div
                    className="
                      mt-1
                      truncate
                      text-xs
                      font-semibold
                      text-white
                      sm:text-sm
                    "
                    title={categoryName}
                  >
                    Under {categoryName}
                  </div>
                </div>

                <span
                  className="
                    shrink-0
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
                    sm:px-2.5
                    sm:text-[9px]
                  "
                >
                  {filteredSubcategories.length}{" "}
                  {filteredSubcategories.length ===
                  1
                    ? "item"
                    : "items"}
                </span>
              </div>
            </div>

            {/* =============================================
                OPTION AREA
            ============================================= */}

            <div
              className="
                max-h-[min(62vh,360px)]
                overflow-y-auto
                overscroll-contain
                p-1.5
                sm:max-h-[min(65vh,420px)]
                sm:p-2
              "
            >
              {/* -------------------------------------------
                  LOADING
              ------------------------------------------- */}

              {loading ? (
                <div
                  className="
                    flex
                    flex-col
                    items-center
                    justify-center
                    px-5
                    py-10
                    text-center
                  "
                >
                  <div
                    className="
                      flex
                      h-14
                      w-14
                      items-center
                      justify-center
                      rounded-2xl
                      bg-seller-cream
                      text-seller-gold-deep
                    "
                  >
                    <i
                      className="
                        bi
                        bi-arrow-repeat
                        animate-spin
                        text-xl
                        motion-reduce:animate-none
                      "
                    />
                  </div>

                  <strong
                    className="
                      mt-3
                      text-sm
                      font-bold
                      text-seller-navy
                    "
                  >
                    Loading subcategories
                  </strong>

                  <span
                    className="
                      mt-1
                      text-[10px]
                      text-seller-muted
                    "
                  >
                    Please wait...
                  </span>
                </div>
              ) : filteredSubcategories.length ===
                0 ? (
                /* -----------------------------------------
                   EMPTY
                ----------------------------------------- */

                <div
                  className="
                    flex
                    flex-col
                    items-center
                    justify-center
                    px-4
                    py-10
                    text-center
                    animate-seller-fade-in
                    motion-reduce:animate-none
                  "
                >
                  <div
                    className="
                      flex
                      h-14
                      w-14
                      items-center
                      justify-center
                      rounded-2xl
                      bg-seller-cream
                      text-seller-muted
                    "
                  >
                    <i className="bi bi-folder-x text-xl" />
                  </div>

                  <strong
                    className="
                      mt-3
                      max-w-full
                      truncate
                      text-sm
                      font-bold
                      text-seller-navy
                    "
                  >
                    {search
                      ? "No matching subcategory"
                      : emptyMessage}
                  </strong>

                  <span
                    className="
                      mt-1
                      max-w-xs
                      text-[10px]
                      leading-5
                      text-seller-muted
                    "
                  >
                    {search
                      ? `Nothing matched "${search}". Try another search.`
                      : `No subcategories are available under ${categoryName}.`}
                  </span>

                  {search && (
                    <button
                      type="button"
                      onClick={() =>
                        setSearch("")
                      }
                      className="
                        mt-4
                        rounded-xl
                        border
                        border-seller-border
                        bg-seller-white
                        px-3
                        py-2
                        text-[9px]
                        font-bold
                        uppercase
                        tracking-wide
                        text-seller-navy
                        transition-all
                        hover:border-seller-gold
                        hover:bg-seller-cream
                        active:scale-95
                        motion-reduce:transition-none
                      "
                    >
                      <i className="bi bi-arrow-counterclockwise mr-1" />
                      Reset Search
                    </button>
                  )}
                </div>
              ) : (
                /* -----------------------------------------
                   OPTIONS
                ----------------------------------------- */

                filteredSubcategories.map(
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
                      getProductCount(
                        item
                      );

                    const childCount =
                      getChildCount(item);

                    const isActive =
                      getIsActive(item);

                    const isSelected =
                      selectedId &&
                      id
                        ? String(
                            selectedId
                          ) ===
                          String(id)
                        : selectedName ===
                          name;

                    const isHighlighted =
                      index ===
                      highlightedIndex;

                    const optionId = `${listboxId}-option-${String(
                      id || index
                    ).replace(
                      /[^a-zA-Z0-9_-]/g,
                      "-"
                    )}`;

                    return (
                      <button
                        id={optionId}
                        type="button"
                        key={
                          id ||
                          `${name}-${index}`
                        }
                        ref={(element) => {
                          optionRefs.current[
                            index
                          ] = element;
                        }}
                        role="option"
                        aria-selected={
                          isSelected
                        }
                        onMouseEnter={() =>
                          setHighlightedIndex(
                            index
                          )
                        }
                        onFocus={() =>
                          setHighlightedIndex(
                            index
                          )
                        }
                        onClick={(event) => {
                          event.stopPropagation();

                          handleSelect(
                            item
                          );
                        }}
                        style={{
                          animationDelay: `${Math.min(
                            index * 35,
                            280
                          )}ms`,
                        }}
                        className={[
                          "group",
                          "relative",
                          "flex",
                          "w-full",
                          "items-center",
                          "gap-2.5",
                          "rounded-xl",
                          "border",
                          "p-2.5",
                          "text-left",
                          "opacity-0",
                          "animate-seller-fade-up",
                          "motion-reduce:animate-none",
                          "motion-reduce:opacity-100",
                          "sm:gap-3",
                          "sm:p-3",

                          isSelected
                            ? [
                                "border-seller-gold/40",
                                "bg-seller-gold/10",
                                "shadow-sm",
                              ].join(" ")
                            : isHighlighted
                            ? [
                                "border-seller-gold/25",
                                "bg-seller-cream/80",
                              ].join(" ")
                            : [
                                "border-transparent",
                                "hover:border-seller-border",
                                "hover:bg-seller-cream/60",
                              ].join(" "),
                        ].join(" ")}
                      >
                        {/* =================================
                            SELECTED SIDE ACCENT
                        ================================= */}

                        <span
                          className={[
                            "absolute",
                            "bottom-2",
                            "left-0",
                            "top-2",
                            "w-0.5",
                            "rounded-r-full",
                            "bg-seller-gold",
                            "transition-all",
                            "duration-200",
                            "motion-reduce:transition-none",
                            isSelected
                              ? "opacity-100"
                              : "opacity-0",
                          ].join(" ")}
                          aria-hidden="true"
                        />

                        {/* =================================
                            IMAGE
                        ================================= */}

                        <SelectorImage
                          image={image}
                          name={name}
                          selected={
                            isSelected
                          }
                        />

                        {/* =================================
                            CONTENT
                        ================================= */}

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
                              items-center
                              gap-1.5
                            "
                          >
                            <strong
                              className={[
                                "min-w-0",
                                "flex-1",
                                "truncate",
                                "text-[11px]",
                                "font-bold",
                                "leading-5",
                                "sm:text-xs",
                                isSelected
                                  ? "text-seller-navy"
                                  : "text-seller-text",
                              ].join(" ")}
                              title={name}
                            >
                              {name}
                            </strong>

                            {/* STATUS */}

                            <span
                              className={[
                                "hidden",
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
                                "min-[480px]:inline-flex",
                                isActive
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-slate-100 text-slate-500",
                              ].join(" ")}
                            >
                              <span
                                className={[
                                  "h-1",
                                  "w-1",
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
                          </span>

                          {/* DESCRIPTION */}

                          {description && (
                            <span
                              className="
                                mt-0.5
                                block
                                truncate
                                text-[9px]
                                leading-4
                                text-seller-muted
                                sm:text-[10px]
                              "
                              title={
                                description
                              }
                            >
                              {
                                description
                              }
                            </span>
                          )}

                          {/* STATS */}

                          <span
                            className="
                              mt-1.5
                              flex
                              flex-wrap
                              items-center
                              gap-x-2.5
                              gap-y-1
                              sm:gap-x-3
                            "
                          >
                            <span
                              className="
                                inline-flex
                                items-center
                                gap-1
                                text-[8px]
                                font-medium
                                text-seller-muted
                                sm:text-[9px]
                              "
                            >
                              <i className="bi bi-box-seam text-seller-gold-deep" />

                              {productCount}{" "}
                              {productCount ===
                              1
                                ? "Product"
                                : "Products"}
                            </span>

                            <span
                              className="
                                inline-flex
                                items-center
                                gap-1
                                text-[8px]
                                font-medium
                                text-seller-muted
                                sm:text-[9px]
                              "
                            >
                              <i className="bi bi-diagram-3 text-seller-gold-deep" />

                              {childCount}{" "}
                              {childCount ===
                              1
                                ? "Child"
                                : "Children"}
                            </span>
                          </span>
                        </span>

                        {/* =================================
                            SELECT / ARROW
                        ================================= */}

                        <span
                          className={[
                            "flex",
                            "h-8",
                            "w-8",
                            "shrink-0",
                            "items-center",
                            "justify-center",
                            "rounded-full",
                            "transition-all",
                            "duration-200",
                            "motion-reduce:transition-none",

                            isSelected
                              ? [
                                  "bg-seller-gold",
                                  "text-seller-navy-deep",
                                  "shadow-seller-gold",
                                  "scale-100",
                                ].join(" ")
                              : [
                                  "bg-seller-cream",
                                  "text-seller-muted",
                                  "group-hover:bg-seller-gold/10",
                                  "group-hover:text-seller-gold-deep",
                                  "group-hover:translate-x-0.5",
                                ].join(" "),
                          ].join(" ")}
                          aria-hidden="true"
                        >
                          <i
                            className={[
                              "bi",
                              "text-[10px]",
                              isSelected
                                ? "bi-check-lg"
                                : "bi-chevron-right",
                            ].join(" ")}
                          />
                        </span>
                      </button>
                    );
                  }
                )
              )}
            </div>

            {/* =============================================
                ADD NEW
            ============================================= */}

            {typeof onAddNew ===
              "function" && (
              <div
                className="
                  border-t
                  border-seller-border
                  bg-seller-cream/40
                  p-2
                  sm:p-2.5
                "
              >
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();

                    closeDropdown();

                    onAddNew(category);
                  }}
                  className="
                    group
                    flex
                    min-h-[48px]
                    w-full
                    items-center
                    gap-2.5
                    rounded-xl
                    border
                    border-dashed
                    border-seller-gold/40
                    bg-seller-white
                    px-3
                    py-2.5
                    text-left
                    transition-all
                    duration-200
                    hover:border-seller-gold
                    hover:bg-seller-gold/5
                    hover:shadow-sm
                    active:scale-[0.99]
                    motion-reduce:transition-none
                  "
                >
                  <span
                    className="
                      flex
                      h-9
                      w-9
                      shrink-0
                      items-center
                      justify-center
                      rounded-xl
                      bg-seller-gold/10
                      text-seller-gold-deep
                      transition-all
                      duration-200
                      group-hover:bg-seller-gold
                      group-hover:text-seller-navy-deep
                      group-hover:rotate-90
                      motion-reduce:transition-none
                      motion-reduce:group-hover:rotate-0
                    "
                  >
                    <i className="bi bi-plus-lg text-sm" />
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
                        text-[11px]
                        font-bold
                        text-seller-navy
                        sm:text-xs
                      "
                    >
                      Add New Subcategory
                    </strong>

                    <span
                      className="
                        mt-0.5
                        block
                        truncate
                        text-[8px]
                        text-seller-muted
                        sm:text-[9px]
                      "
                    >
                      Create under{" "}
                      {categoryName}
                    </span>
                  </span>

                  <span
                    className="
                      flex
                      h-7
                      w-7
                      shrink-0
                      items-center
                      justify-center
                      rounded-lg
                      text-seller-muted
                      transition-all
                      duration-200
                      group-hover:bg-seller-gold/10
                      group-hover:text-seller-gold-deep
                      group-hover:translate-x-1
                      motion-reduce:transition-none
                    "
                  >
                    <i className="bi bi-arrow-right text-xs" />
                  </span>
                </button>
              </div>
            )}

            {/* =============================================
                KEYBOARD HELP
            ============================================= */}

            <div
              className="
                hidden
                items-center
                justify-center
                gap-3
                border-t
                border-seller-border
                bg-seller-white
                px-3
                py-2
                text-[8px]
                font-medium
                uppercase
                tracking-wide
                text-seller-muted
                sm:flex
              "
            >
              <span>
                <kbd
                  className="
                    rounded
                    border
                    border-seller-border
                    bg-seller-cream
                    px-1.5
                    py-0.5
                    font-sans
                  "
                >
                  ↑↓
                </kbd>{" "}
                Navigate
              </span>

              <span>
                <kbd
                  className="
                    rounded
                    border
                    border-seller-border
                    bg-seller-cream
                    px-1.5
                    py-0.5
                    font-sans
                  "
                >
                  Enter
                </kbd>{" "}
                Select
              </span>

              <span>
                <kbd
                  className="
                    rounded
                    border
                    border-seller-border
                    bg-seller-cream
                    px-1.5
                    py-0.5
                    font-sans
                  "
                >
                  Esc
                </kbd>{" "}
                Close
              </span>
            </div>
          </div>
        )}

      {/* =====================================================
          ERROR
      ===================================================== */}

      {error && (
        <div
          id={errorId}
          className="
            mt-2.5
            flex
            items-start
            gap-2.5
            rounded-xl
            border
            border-red-200
            bg-red-50
            px-3
            py-2.5
            text-[10px]
            leading-4
            text-red-700
            animate-seller-alert
            motion-reduce:animate-none
          "
          role="alert"
        >
          <span
            className="
              mt-0.5
              flex
              h-5
              w-5
              shrink-0
              items-center
              justify-center
              rounded-md
              bg-red-100
              text-red-600
            "
          >
            <i className="bi bi-exclamation-circle-fill text-[10px]" />
          </span>

          <span className="min-w-0">
            {error}
          </span>
        </div>
      )}

      {/* =====================================================
          HELP TEXT
      ===================================================== */}

      {!error &&
        category && (
          <div
            id={helpId}
            className="
              mt-2
              flex
              min-w-0
              items-center
              gap-2
              text-[9px]
              leading-4
              text-seller-muted
              sm:text-[10px]
            "
          >
            <i
              className="
                bi
                bi-link-45deg
                shrink-0
                text-seller-gold-deep
              "
            />

            <span className="min-w-0 truncate">
              Showing subcategories under{" "}
              <strong
                className="
                  font-semibold
                  text-seller-text
                "
                title={categoryName}
              >
                {categoryName}
              </strong>
              .
            </span>
          </div>
        )}
    </div>
  );
};

export default SubcategorySelector;