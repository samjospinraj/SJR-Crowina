
"use strict";

import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import "bootstrap-icons/font/bootstrap-icons.css";

/* =========================================================
   SJR CROWNIA
   CATEGORY SELECTOR
========================================================= */

const CategorySelector = ({
  categories = [],
  value = null,
  selectedCategory = null,

  onChange,
  onAddNew,

  placeholder =
    "Search or select category",

  label = "CATEGORY",

  disabled = false,
  required = false,

  error = "",
  loading = false,

  emptyMessage =
    "No categories found",

  className = "",
}) => {
  /* =========================================================
     REFS
  ========================================================= */

  const containerRef =
    useRef(null);

  const inputRef =
    useRef(null);

  const listboxRef =
    useRef(null);

  const optionRefs =
    useRef([]);

  /* =========================================================
     STATE
  ========================================================= */

  const [open, setOpen] =
    useState(false);

  const [search, setSearch] =
    useState("");

  const [highlightedIndex, setHighlightedIndex] =
    useState(0);

  /* =========================================================
     SELECTED VALUE
  ========================================================= */

  const selectedValue =
    selectedCategory ?? value;

  /* =========================================================
     HELPERS
  ========================================================= */

  const getId = (item) =>
    item?.id ??
    item?._id ??
    item?.categoryId ??
    item?.value ??
    "";

  const getName = (item) =>
    item?.name ??
    item?.title ??
    item?.label ??
    "";

  const getImage = (item) =>
    item?.image ??
    item?.imageUrl ??
    item?.icon ??
    "";

  const getDescription = (item) =>
    item?.shortDescription ??
    item?.description ??
    "";

  /* =========================================================
     SELECTED DATA
  ========================================================= */

  const selectedId =
    selectedValue
      ? getId(selectedValue)
      : "";

  const selectedName =
    selectedValue
      ? getName(selectedValue)
      : "";

  const selectedImage =
    selectedValue
      ? getImage(selectedValue)
      : "";

  /* =========================================================
     SAFE CATEGORIES
  ========================================================= */

  const safeCategories =
    useMemo(() => {
      return Array.isArray(categories)
        ? categories
        : [];
    }, [categories]);

  /* =========================================================
     FILTER
  ========================================================= */

  const filteredCategories =
    useMemo(() => {
      const query =
        search
          .trim()
          .toLowerCase();

      if (!query) {
        return safeCategories;
      }

      return safeCategories.filter(
        (category) => {
          const name =
            getName(category)
              .toString()
              .toLowerCase();

          const description =
            getDescription(category)
              .toString()
              .toLowerCase();

          return (
            name.includes(query) ||
            description.includes(query)
          );
        }
      );
    }, [
      safeCategories,
      search,
    ]);

  /* =========================================================
     SELECTED INDEX
  ========================================================= */

  const selectedIndex =
    useMemo(() => {
      if (!selectedId) {
        return -1;
      }

      return filteredCategories.findIndex(
        (category) =>
          String(getId(category)) ===
          String(selectedId)
      );
    }, [
      filteredCategories,
      selectedId,
    ]);

  /* =========================================================
     RESET HIGHLIGHT
  ========================================================= */

  useEffect(() => {
    if (!open) {
      return;
    }

    if (
      filteredCategories.length === 0
    ) {
      setHighlightedIndex(0);
      return;
    }

    if (selectedIndex >= 0) {
      setHighlightedIndex(
        selectedIndex
      );
    } else {
      setHighlightedIndex(0);
    }
  }, [
    open,
    search,
    selectedIndex,
    filteredCategories.length,
  ]);

  /* =========================================================
     OUTSIDE CLICK
  ========================================================= */

  useEffect(() => {
    const handlePointerDown = (
      event
    ) => {
      if (
        !containerRef.current
      ) {
        return;
      }

      if (
        !containerRef.current.contains(
          event.target
        )
      ) {
        setOpen(false);
        setSearch("");
      }
    };

    document.addEventListener(
      "mousedown",
      handlePointerDown
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handlePointerDown
      );
    };
  }, []);

  /* =========================================================
     ESCAPE WHEN OPEN
  ========================================================= */

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleEscape = (
      event
    ) => {
      if (
        event.key === "Escape"
      ) {
        setOpen(false);
        setSearch("");

        window.requestAnimationFrame(
          () => {
            inputRef.current?.focus();
          }
        );
      }
    };

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, [open]);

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
     OPEN DROPDOWN
  ========================================================= */

  const openDropdown = () => {
    if (disabled) {
      return;
    }

    setOpen(true);

    window.requestAnimationFrame(
      () => {
        inputRef.current?.focus();
      }
    );
  };

  /* =========================================================
     SELECT
  ========================================================= */

  const handleSelect = (
    category
  ) => {
    if (
      !category ||
      disabled
    ) {
      return;
    }

    onChange?.(category);

    setSearch("");
    setOpen(false);

    window.requestAnimationFrame(
      () => {
        inputRef.current?.focus();
      }
    );
  };

  /* =========================================================
     CLEAR
  ========================================================= */

  const handleClear = (
    event
  ) => {
    event?.stopPropagation();

    if (disabled) {
      return;
    }

    onChange?.(null);

    setSearch("");
    setOpen(false);

    window.requestAnimationFrame(
      () => {
        inputRef.current?.focus();
      }
    );
  };

  /* =========================================================
     SEARCH CHANGE
  ========================================================= */

  const handleSearchChange = (
    event
  ) => {
    const nextValue =
      event.target.value;

    setSearch(nextValue);
    setOpen(true);
    setHighlightedIndex(0);
  };

  /* =========================================================
     KEYBOARD NAVIGATION
  ========================================================= */

  const handleKeyDown = (
    event
  ) => {
    if (disabled) {
      return;
    }

    /* ---------------------------------------------
       OPEN
    --------------------------------------------- */

    if (!open) {
      if (
        event.key === "Enter" ||
        event.key === " " ||
        event.key === "ArrowDown"
      ) {
        event.preventDefault();
        openDropdown();
      }

      return;
    }

    /* ---------------------------------------------
       DOWN
    --------------------------------------------- */

    if (
      event.key === "ArrowDown"
    ) {
      event.preventDefault();

      if (
        filteredCategories.length ===
        0
      ) {
        return;
      }

      setHighlightedIndex(
        (previous) =>
          Math.min(
            previous + 1,
            filteredCategories.length -
              1
          )
      );

      return;
    }

    /* ---------------------------------------------
       UP
    --------------------------------------------- */

    if (
      event.key === "ArrowUp"
    ) {
      event.preventDefault();

      if (
        filteredCategories.length ===
        0
      ) {
        return;
      }

      setHighlightedIndex(
        (previous) =>
          Math.max(
            previous - 1,
            0
          )
      );

      return;
    }

    /* ---------------------------------------------
       HOME
    --------------------------------------------- */

    if (
      event.key === "Home"
    ) {
      if (
        filteredCategories.length > 0
      ) {
        event.preventDefault();

        setHighlightedIndex(0);
      }

      return;
    }

    /* ---------------------------------------------
       END
    --------------------------------------------- */

    if (
      event.key === "End"
    ) {
      if (
        filteredCategories.length > 0
      ) {
        event.preventDefault();

        setHighlightedIndex(
          filteredCategories.length -
            1
        );
      }

      return;
    }

    /* ---------------------------------------------
       ENTER
    --------------------------------------------- */

    if (
      event.key === "Enter"
    ) {
      event.preventDefault();

      const category =
        filteredCategories[
          highlightedIndex
        ];

      if (category) {
        handleSelect(category);
      }

      return;
    }

    /* ---------------------------------------------
       TAB
    --------------------------------------------- */

    if (
      event.key === "Tab"
    ) {
      setOpen(false);
      setSearch("");

      return;
    }
  };

  /* =========================================================
     DISPLAY VALUE
  ========================================================= */

  const inputPlaceholder =
    search
      ? placeholder
      : selectedName ||
        placeholder;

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
          gap-3
        "
      >
        <label
          htmlFor="category-selector-input"
          className="
            flex
            min-w-0
            items-center
            gap-1.5

            text-[10px]
            font-extrabold
            uppercase
            tracking-[0.16em]

            text-seller-navy

            sm:text-[11px]

            dark:text-white
          "
        >
          <span className="truncate">
            {label}
          </span>

          {required && (
            <span
              className="
                shrink-0
                text-sm
                font-extrabold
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
              min-h-8
              shrink-0

              rounded-lg

              px-2

              text-[10px]
              font-bold

              text-seller-muted

              transition-all
              duration-200

              hover:bg-seller-cream
              hover:text-seller-navy

              active:scale-95

              focus:outline-none
              focus:ring-2
              focus:ring-seller-gold

              disabled:cursor-not-allowed
              disabled:opacity-40

              sm:text-[11px]

              dark:hover:bg-white/5
              dark:hover:text-white

              motion-reduce:transition-none
              motion-reduce:transform-none
            "
          >
            Clear
          </button>
        )}
      </div>

      {/* =====================================================
          CONTROL
      ===================================================== */}

      <div
        className={`
          relative

          flex
          min-h-[56px]
          w-full
          min-w-0
          items-center

          rounded-2xl
          border

          bg-seller-white

          transition-all
          duration-300

          sm:min-h-[60px]

          motion-reduce:transition-none

          dark:bg-seller-navy-deep

          ${
            disabled
              ? `
                cursor-not-allowed

                border-seller-border/70
                bg-seller-cream/60

                opacity-60

                dark:border-white/10
                dark:bg-white/[0.03]
              `
              : open
                ? `
                  cursor-text

                  border-seller-gold

                  ring-4
                  ring-seller-gold/10

                  shadow-seller

                  dark:ring-seller-gold/10
                `
                : error
                  ? `
                    border-red-400

                    ring-4
                    ring-red-50

                    dark:border-red-400/60
                    dark:ring-red-500/10
                  `
                  : `
                    cursor-text

                    border-seller-border

                    hover:border-seller-gold/50
                    hover:shadow-sm

                    dark:border-white/10
                    dark:hover:border-seller-gold/40
                  `
          }
        `}
        onClick={() => {
          if (!disabled) {
            openDropdown();
          }
        }}
      >
        {/* ===================================================
            SEARCH ICON
        =================================================== */}

        <div
          className="
            flex
            h-full
            w-11
            shrink-0
            items-center
            justify-center

            text-seller-muted

            sm:w-12
          "
        >
          <i
            className={`
              bi
              bi-search
              text-sm

              transition-colors
              duration-200

              sm:text-base

              ${
                open
                  ? "text-seller-gold-deep"
                  : ""
              }
            `}
            aria-hidden="true"
          />
        </div>

        {/* ===================================================
            SELECTED IMAGE
        =================================================== */}

        {selectedValue &&
          !search && (
            <div
              className="
                mr-2

                flex
                h-9
                w-9
                shrink-0
                items-center
                justify-center

                overflow-hidden

                rounded-xl

                border
                border-seller-border

                bg-seller-cream

                sm:h-10
                sm:w-10

                dark:border-white/10
                dark:bg-white/5
              "
            >
              {selectedImage ? (
                <img
                  src={selectedImage}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="
                    h-full
                    w-full
                    object-cover
                  "
                  onError={(
                    event
                  ) => {
                    event.currentTarget.style.display =
                      "none";
                  }}
                />
              ) : (
                <i
                  className="
                    bi
                    bi-folder-fill
                    text-sm
                    text-seller-gold-deep

                    sm:text-base

                    dark:text-seller-gold-300
                  "
                  aria-hidden="true"
                />
              )}
            </div>
          )}

        {/* ===================================================
            INPUT
        =================================================== */}

        <input
          id="category-selector-input"
          ref={inputRef}
          type="text"
          value={search}
          onChange={
            handleSearchChange
          }
          onFocus={() => {
            if (!disabled) {
              setOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            inputPlaceholder
          }
          disabled={disabled}
          autoComplete="off"
          spellCheck="false"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={
            open
              ? "category-selector-listbox"
              : undefined
          }
          aria-autocomplete="list"
          aria-activedescendant={
            open &&
            filteredCategories[
              highlightedIndex
            ]
              ? `category-option-${String(
                  getId(
                    filteredCategories[
                      highlightedIndex
                    ]
                  )
                )}`
              : undefined
          }
          aria-invalid={
            Boolean(error)
          }
          aria-required={required}
          className="
            min-w-0
            flex-1

            bg-transparent

            py-3
            pr-1

            text-xs
            font-semibold

            text-seller-text

            outline-none

            placeholder:font-medium
            placeholder:text-seller-muted

            disabled:cursor-not-allowed

            sm:text-sm

            dark:text-white
            dark:placeholder:text-white/35
          "
        />

        {/* ===================================================
            RIGHT ACTIONS
        =================================================== */}

        <div
          className="
            flex
            shrink-0
            items-center
            gap-0.5
            pr-2

            sm:gap-1
            sm:pr-3
          "
        >
          {loading ? (
            <span
              className="
                flex
                h-9
                w-9
                items-center
                justify-center

                text-seller-gold-deep

                sm:h-10
                sm:w-10

                dark:text-seller-gold-300
              "
              aria-label="Loading categories"
            >
              <i
                className="
                  bi
                  bi-arrow-repeat
                  animate-spin
                  text-base
                "
                aria-hidden="true"
              />
            </span>
          ) : (
            <>
              {/* CLEAR */}

              {selectedValue &&
                search === "" && (
                  <button
                    type="button"
                    onClick={
                      handleClear
                    }
                    disabled={disabled}
                    aria-label="Clear selected category"
                    className="
                      flex
                      h-9
                      w-9
                      items-center
                      justify-center

                      rounded-lg

                      text-seller-muted

                      transition-all
                      duration-200

                      hover:bg-seller-cream
                      hover:text-seller-navy

                      active:scale-90

                      focus:outline-none
                      focus:ring-2
                      focus:ring-seller-gold

                      disabled:cursor-not-allowed
                      disabled:opacity-40

                      sm:h-10
                      sm:w-10

                      dark:hover:bg-white/5
                      dark:hover:text-white

                      motion-reduce:transition-none
                      motion-reduce:transform-none
                    "
                  >
                    <i
                      className="
                        bi
                        bi-x-circle-fill
                        text-sm
                      "
                      aria-hidden="true"
                    />
                  </button>
                )}

              {/* CHEVRON */}

              <span
                className="
                  flex
                  h-9
                  w-9
                  items-center
                  justify-center

                  text-seller-muted

                  sm:h-10
                  sm:w-10
                "
                aria-hidden="true"
              >
                <i
                  className={`
                    bi
                    text-xs

                    transition-transform
                    duration-300

                    ${
                      open
                        ? `
                          bi-chevron-up
                          rotate-180
                          text-seller-gold-deep

                          dark:text-seller-gold-300
                        `
                        : `
                          bi-chevron-down
                        `
                    }

                    motion-reduce:transition-none
                  `}
                />
              </span>
            </>
          )}
        </div>

        {/* ===================================================
            ACTIVE GOLD LINE
        =================================================== */}

        <span
          aria-hidden="true"
          className={`
            pointer-events-none

            absolute
            bottom-0
            left-4
            right-4

            h-0.5

            origin-center

            rounded-full

            bg-seller-gold

            transition-transform
            duration-300

            ${
              open
                ? "scale-x-100 opacity-100"
                : "scale-x-0 opacity-0"
            }

            motion-reduce:transition-none
          `}
        />
      </div>

      {/* =====================================================
          DROPDOWN
      ===================================================== */}

      {open && !disabled && (
        <div
          id="category-selector-listbox"
          ref={listboxRef}
          role="presentation"
          className="
            absolute
            left-0
            right-0
            z-[100]

            mt-2

            overflow-hidden

            rounded-2xl

            border
            border-seller-border

            bg-seller-white

            shadow-seller-modal

            animate-seller-fade-in

            dark:border-white/10
            dark:bg-seller-navy-deep

            motion-reduce:animate-none
          "
        >
          {/* =================================================
              DROPDOWN HEADER
          ================================================= */}

          <div
            className="
              border-b
              border-seller-border

              bg-seller-cream/70

              px-3
              py-3

              sm:px-4

              dark:border-white/10
              dark:bg-white/[0.03]
            "
          >
            <div
              className="
                flex
                min-w-0
                items-center
                justify-between
                gap-3
              "
            >
              <div
                className="
                  flex
                  min-w-0
                  items-center
                  gap-2

                  text-[10px]
                  font-extrabold
                  uppercase
                  tracking-wide

                  text-seller-muted

                  sm:text-[11px]

                  dark:text-white/40
                "
              >
                <span
                  className="
                    flex
                    h-7
                    w-7
                    shrink-0
                    items-center
                    justify-center

                    rounded-lg

                    bg-seller-gold/10

                    text-seller-gold-deep

                    dark:text-seller-gold-300
                  "
                >
                  <i
                    className="
                      bi
                      bi-grid-3x3-gap-fill
                      text-xs
                    "
                    aria-hidden="true"
                  />
                </span>

                <span className="truncate">
                  {filteredCategories.length}{" "}
                  {filteredCategories.length ===
                  1
                    ? "category"
                    : "categories"}
                </span>
              </div>

              {search && (
                <span
                  className="
                    max-w-[48%]
                    truncate

                    text-[9px]
                    font-medium

                    text-seller-muted

                    sm:text-[10px]

                    dark:text-white/40
                  "
                  title={search}
                >
                  "{search}"
                </span>
              )}
            </div>
          </div>

          {/* =================================================
              LIST
          ================================================= */}

          <div
            className="
              max-h-[min(55vh,360px)]

              overflow-y-auto
              overscroll-contain

              p-1.5

              sm:p-2
            "
          >
            {/* =================================================
                LOADING
            ================================================= */}

            {loading ? (
              <div
                className="
                  flex
                  min-h-[180px]
                  flex-col
                  items-center
                  justify-center

                  gap-3

                  px-5

                  text-center
                "
              >
                <div
                  className="
                    flex
                    h-12
                    w-12
                    items-center
                    justify-center

                    rounded-2xl

                    bg-seller-gold/10

                    text-seller-gold-deep

                    animate-seller-pop-in

                    dark:text-seller-gold-300

                    motion-reduce:animate-none
                  "
                >
                  <i
                    className="
                      bi
                      bi-arrow-repeat
                      animate-spin
                      text-xl
                    "
                    aria-hidden="true"
                  />
                </div>

                <div>
                  <p
                    className="
                      text-xs
                      font-extrabold

                      text-seller-text

                      sm:text-sm

                      dark:text-white
                    "
                  >
                    Loading categories
                  </p>

                  <p
                    className="
                      mt-1
                      text-[10px]

                      text-seller-muted

                      sm:text-xs

                      dark:text-white/40
                    "
                  >
                    Please wait...
                  </p>
                </div>
              </div>
            ) : filteredCategories.length ===
              0 ? (
              /* ===============================================
                 EMPTY
              =============================================== */

              <div
                className="
                  flex
                  min-h-[190px]
                  flex-col
                  items-center
                  justify-center

                  gap-3

                  px-5

                  text-center

                  animate-seller-fade-up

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

                    dark:bg-white/5
                    dark:text-white/30
                  "
                >
                  <i
                    className="
                      bi
                      bi-search
                      text-xl
                    "
                    aria-hidden="true"
                  />
                </div>

                <div>
                  <p
                    className="
                      text-xs
                      font-extrabold

                      text-seller-text

                      sm:text-sm

                      dark:text-white
                    "
                  >
                    {emptyMessage}
                  </p>

                  <p
                    className="
                      mx-auto
                      mt-1
                      max-w-xs

                      text-[10px]
                      leading-5

                      text-seller-muted

                      sm:text-xs

                      dark:text-white/40
                    "
                  >
                    {search
                      ? "Try another search term or create a new category."
                      : "There are no categories available right now."}
                  </p>
                </div>
              </div>
            ) : (
              /* ===============================================
                 CATEGORY OPTIONS
              =============================================== */

              filteredCategories.map(
                (
                  category,
                  index
                ) => {
                  const id =
                    getId(
                      category
                    );

                  const name =
                    getName(
                      category
                    );

                  const image =
                    getImage(
                      category
                    );

                  const description =
                    getDescription(
                      category
                    );

                  const isSelected =
                    selectedId !== "" &&
                    String(id) ===
                      String(
                        selectedId
                      );

                  const isHighlighted =
                    index ===
                    highlightedIndex;

                  return (
                    <button
                      ref={(element) => {
                        optionRefs.current[
                          index
                        ] =
                          element;
                      }}
                      id={`category-option-${String(
                        id || index
                      )}`}
                      key={
                        id ||
                        name ||
                        index
                      }
                      type="button"
                      role="option"
                      aria-selected={
                        isSelected
                      }
                      onMouseEnter={() =>
                        setHighlightedIndex(
                          index
                        )
                      }
                      onClick={() =>
                        handleSelect(
                          category
                        )
                      }
                      className={`
                        group
                        relative

                        flex
                        w-full
                        min-w-0
                        items-center

                        gap-2.5

                        rounded-xl

                        px-2.5
                        py-2.5

                        text-left

                        transition-all
                        duration-200

                        sm:gap-3
                        sm:px-3
                        sm:py-3

                        motion-reduce:transition-none

                        ${
                          isHighlighted
                            ? `
                              bg-seller-cream

                              dark:bg-white/5
                            `
                            : `
                              hover:bg-seller-cream/70

                              dark:hover:bg-white/[0.04]
                            `
                        }

                        ${
                          isSelected
                            ? `
                              ring-1
                              ring-inset
                              ring-seller-gold/40
                            `
                            : ""
                        }
                      `}
                    >
                      {/* =====================================
                          GOLD ACTIVE BAR
                      ===================================== */}

                      <span
                        aria-hidden="true"
                        className={`
                          absolute
                          inset-y-2
                          left-0

                          w-0.5

                          rounded-r-full

                          bg-seller-gold

                          transition-opacity
                          duration-200

                          ${
                            isHighlighted ||
                            isSelected
                              ? "opacity-100"
                              : "opacity-0"
                          }

                          motion-reduce:transition-none
                        `}
                      />

                      {/* =====================================
                          IMAGE
                      ===================================== */}

                      <span
                        className={`
                          flex
                          h-10
                          w-10
                          shrink-0
                          items-center
                          justify-center

                          overflow-hidden

                          rounded-xl

                          border

                          transition-all
                          duration-200

                          sm:h-11
                          sm:w-11

                          ${
                            isSelected
                              ? `
                                border-seller-gold/50
                                bg-seller-gold/10

                                group-hover:scale-105
                              `
                              : `
                                border-seller-border
                                bg-seller-white

                                group-hover:border-seller-gold/30

                                dark:border-white/10
                                dark:bg-white/5
                              `
                          }

                          motion-reduce:transition-none
                          motion-reduce:transform-none
                        `}
                      >
                        {image ? (
                          <img
                            src={image}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="
                              h-full
                              w-full
                              object-cover
                            "
                            onError={(
                              event
                            ) => {
                              event.currentTarget.style.display =
                                "none";

                              const parent =
                                event
                                  .currentTarget
                                  .parentElement;

                              if (
                                parent
                              ) {
                                parent
                                  .classList
                                  .add(
                                    "bg-seller-cream"
                                  );
                              }
                            }}
                          />
                        ) : (
                          <i
                            className={`
                              bi
                              bi-folder-fill
                              text-base

                              ${
                                isSelected
                                  ? `
                                    text-seller-gold-deep

                                    dark:text-seller-gold-300
                                  `
                                  : `
                                    text-seller-muted
                                  `
                              }
                            `}
                            aria-hidden="true"
                          />
                        )}
                      </span>

                      {/* =====================================
                          CONTENT
                      ===================================== */}

                      <span
                        className="
                          min-w-0
                          flex-1
                        "
                      >
                        <span
                          title={
                            name ||
                            "Unnamed category"
                          }
                          className={`
                            block

                            truncate

                            text-xs
                            font-extrabold

                            sm:text-sm

                            ${
                              isSelected
                                ? `
                                  text-seller-navy

                                  dark:text-seller-gold-300
                                `
                                : `
                                  text-seller-text

                                  dark:text-white
                                `
                            }
                          `}
                        >
                          {name ||
                            "Unnamed category"}
                        </span>

                        {description && (
                          <span
                            title={
                              description
                            }
                            className="
                              mt-0.5

                              block

                              truncate

                              text-[9px]
                              leading-4

                              text-seller-muted

                              sm:text-xs
                              sm:leading-5

                              dark:text-white/40
                            "
                          >
                            {
                              description
                            }
                          </span>
                        )}

                        {isSelected && (
                          <span
                            className="
                              mt-0.5
                              block

                              text-[8px]
                              font-bold
                              uppercase
                              tracking-wide

                              text-seller-gold-deep

                              sm:text-[9px]

                              dark:text-seller-gold-300
                            "
                          >
                            Current selection
                          </span>
                        )}
                      </span>

                      {/* =====================================
                          ACTION
                      ===================================== */}

                      {isSelected ? (
                        <span
                          className="
                            flex
                            h-8
                            w-8
                            shrink-0
                            items-center
                            justify-center

                            rounded-full

                            bg-seller-gold/10

                            text-seller-gold-deep

                            animate-seller-check-bounce

                            dark:text-seller-gold-300

                            motion-reduce:animate-none
                          "
                        >
                          <i
                            className="
                              bi
                              bi-check-circle-fill
                              text-base
                            "
                            aria-hidden="true"
                          />
                        </span>
                      ) : (
                        <span
                          className="
                            flex
                            h-8
                            w-8
                            shrink-0
                            items-center
                            justify-center

                            text-seller-muted/40

                            transition-all
                            duration-200

                            group-hover:translate-x-0.5
                            group-hover:text-seller-gold-deep

                            sm:h-9
                            sm:w-9

                            dark:group-hover:text-seller-gold-300

                            motion-reduce:transition-none
                            motion-reduce:transform-none
                          "
                          aria-hidden="true"
                        >
                          <i
                            className="
                              bi
                              bi-chevron-right
                              text-[10px]
                            "
                          />
                        </span>
                      )}
                    </button>
                  );
                }
              )
            )}
          </div>

          {/* =================================================
              ADD NEW
          ================================================= */}

          {typeof onAddNew ===
            "function" && (
            <div
              className="
                border-t
                border-seller-border

                bg-seller-cream/40

                p-2

                dark:border-white/10
                dark:bg-white/[0.02]
              "
            >
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setSearch("");
                  onAddNew();
                }}
                className="
                  group

                  flex
                  min-h-12
                  w-full
                  min-w-0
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

                  active:scale-[0.995]

                  focus:outline-none
                  focus:ring-2
                  focus:ring-seller-gold

                  sm:gap-3

                  dark:border-seller-gold/30
                  dark:bg-seller-navy-deep
                  dark:hover:bg-seller-gold/5

                  motion-reduce:transition-none
                  motion-reduce:transform-none
                "
              >
                {/* PLUS */}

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
                    group-hover:scale-105

                    sm:h-10
                    sm:w-10

                    dark:text-seller-gold-300

                    motion-reduce:transition-none
                    motion-reduce:transform-none
                  "
                >
                  <i
                    className="
                      bi
                      bi-plus-lg
                      text-sm
                    "
                    aria-hidden="true"
                  />
                </span>

                {/* TEXT */}

                <span
                  className="
                    min-w-0
                    flex-1
                  "
                >
                  <span
                    className="
                      block
                      truncate

                      text-xs
                      font-extrabold

                      text-seller-navy

                      sm:text-sm

                      dark:text-white
                    "
                  >
                    Add New Category
                  </span>

                  <span
                    className="
                      mt-0.5
                      block
                      truncate

                      text-[9px]

                      text-seller-muted

                      sm:text-[10px]

                      dark:text-white/40
                    "
                  >
                    Create a new category
                  </span>
                </span>

                {/* ARROW */}

                <i
                  className="
                    bi
                    bi-arrow-right
                    shrink-0

                    text-xs
                    text-seller-muted

                    transition-all
                    duration-200

                    group-hover:translate-x-1
                    group-hover:text-seller-gold-deep

                    sm:text-sm

                    dark:group-hover:text-seller-gold-300

                    motion-reduce:transition-none
                    motion-reduce:transform-none
                  "
                  aria-hidden="true"
                />
              </button>
            </div>
          )}

          {/* =================================================
              KEYBOARD FOOTER
          ================================================= */}

          {filteredCategories.length >
            0 && (
            <div
              className="
                hidden

                items-center
                justify-between
                gap-3

                border-t
                border-seller-border

                px-4
                py-2.5

                text-[9px]
                text-seller-muted

                sm:flex

                dark:border-white/10
                dark:text-white/35
              "
            >
              <span
                className="
                  flex
                  items-center
                  gap-1.5
                "
              >
                <i
                  className="
                    bi
                    bi-keyboard
                  "
                  aria-hidden="true"
                />

                Keyboard navigation
              </span>

              <span
                className="
                  flex
                  items-center
                  gap-1.5
                "
              >
                <kbd
                  className="
                    rounded
                    border
                    border-seller-border

                    bg-seller-cream

                    px-1.5
                    py-0.5

                    font-mono
                    text-[8px]

                    dark:border-white/10
                    dark:bg-white/5
                  "
                >
                  ↑
                </kbd>

                <kbd
                  className="
                    rounded
                    border
                    border-seller-border

                    bg-seller-cream

                    px-1.5
                    py-0.5

                    font-mono
                    text-[8px]

                    dark:border-white/10
                    dark:bg-white/5
                  "
                >
                  ↓
                </kbd>

                <span>
                  Navigate
                </span>

                <kbd
                  className="
                    ml-1

                    rounded
                    border
                    border-seller-border

                    bg-seller-cream

                    px-1.5
                    py-0.5

                    font-mono
                    text-[8px]

                    dark:border-white/10
                    dark:bg-white/5
                  "
                >
                  Enter
                </kbd>

                <span>
                  Select
                </span>
              </span>
            </div>
          )}
        </div>
      )}

      {/* =====================================================
          ERROR
      ===================================================== */}

      {error && (
        <div
          role="alert"
          className="
            mt-2

            flex
            min-w-0
            items-start
            gap-2

            rounded-xl

            border
            border-red-200

            bg-red-50

            px-3
            py-2.5

            text-[10px]
            leading-5

            text-red-700

            animate-seller-alert

            sm:text-xs

            dark:border-red-400/20
            dark:bg-red-500/10
            dark:text-red-300

            motion-reduce:animate-none
          "
        >
          <i
            className="
              bi
              bi-exclamation-circle-fill
              mt-0.5
              shrink-0
            "
            aria-hidden="true"
          />

          <span className="min-w-0">
            {error}
          </span>
        </div>
      )}

      {/* =====================================================
          HELP TEXT
      ===================================================== */}

      {!error && (
        <div
          className="
            mt-2

            flex
            min-w-0
            items-start
            gap-1.5

            px-1

            text-[9px]
            leading-4

            text-seller-muted

            sm:text-[10px]

            dark:text-white/35
          "
        >
          <i
            className="
              bi
              bi-info-circle
              mt-0.5
              shrink-0
            "
            aria-hidden="true"
          />

          <span className="min-w-0">
            Search by category name or
            description.
          </span>
        </div>
      )}
    </div>
  );
};

export default CategorySelector;