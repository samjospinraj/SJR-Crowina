"use strict";

import { memo, useCallback } from "react";

/* =========================================================
   SJR CROWNIA — CATEGORY TOOLBAR
   ---------------------------------------------------------
   SPEED-FIRST VERSION
   ---------------------------------------------------------
   • Minimal DOM
   • No blur filters
   • No animated background glow
   • No transition-all
   • No infinite animations
   • No unnecessary useMemo
   • Memoized components
   • Stable callbacks
   • Responsive 320px → 4K+
   • Accessible keyboard/focus states
========================================================= */

const CategoryToolbar = memo(
  ({
    search = "",
    setSearch,
    statusFilter = "all",
    setStatusFilter,
    viewMode = "table",
    setViewMode,
    levelConfig = {},
  }) => {
    /* =======================================================
       SAFE DATA
    ======================================================= */

    const label =
      typeof levelConfig?.label === "string" &&
      levelConfig.label.trim()
        ? levelConfig.label.trim()
        : "Categories";

    const safeSearch = typeof search === "string" ? search : "";

    const safeStatusFilter =
      typeof statusFilter === "string" ? statusFilter : "all";

    const safeViewMode = ["table", "card", "tree"].includes(viewMode)
      ? viewMode
      : "table";

    const searchPlaceholder = `Search ${label.toLowerCase()}...`;

    const hasSearch = safeSearch.length > 0;

    const hasStatusFilter = safeStatusFilter !== "all";

    const hasActiveFilters = hasSearch || hasStatusFilter;

    /* =======================================================
       HANDLERS
    ======================================================= */

    const handleSearchChange = useCallback(
      (event) => {
        if (typeof setSearch === "function") {
          setSearch(event.target.value);
        }
      },
      [setSearch]
    );

    const handleClearSearch = useCallback(() => {
      if (typeof setSearch === "function") {
        setSearch("");
      }
    }, [setSearch]);

    const handleStatusChange = useCallback(
      (event) => {
        if (typeof setStatusFilter === "function") {
          setStatusFilter(event.target.value);
        }
      },
      [setStatusFilter]
    );

    const handleViewChange = useCallback(
      (mode) => {
        if (typeof setViewMode === "function") {
          setViewMode(mode);
        }
      },
      [setViewMode]
    );

    const handleClearStatus = useCallback(() => {
      if (typeof setStatusFilter === "function") {
        setStatusFilter("all");
      }
    }, [setStatusFilter]);

    const handleClearAll = useCallback(() => {
      if (typeof setSearch === "function") {
        setSearch("");
      }

      if (typeof setStatusFilter === "function") {
        setStatusFilter("all");
      }
    }, [setSearch, setStatusFilter]);

    return (
      <section
        aria-label="Category filters and view controls"
        className="
          relative
          w-full
          min-w-0
          overflow-hidden

          border-b
          border-[#e6e2d6]

          bg-white

          animate-seller-fade-in
          motion-reduce:animate-none
        "
      >
        {/* ===================================================
            TOP GOLD ACCENT
        =================================================== */}

        <span
          aria-hidden="true"
          className="
            pointer-events-none
            absolute
            inset-x-0
            top-0
            z-20

            h-px

            bg-gradient-to-r
            from-transparent
            via-[#d4af37]
            to-transparent

            opacity-70
          "
        />

        {/* ===================================================
            MAIN TOOLBAR
        =================================================== */}

        <div
          className="
            relative
            z-10

            mx-auto
            flex
            w-full
            min-w-0
            max-w-[2200px]

            flex-col

            gap-2.5
            p-3

            min-[375px]:gap-3
            min-[375px]:p-4

            sm:gap-3.5
            sm:p-5

            lg:flex-row
            lg:items-center
            lg:justify-between

            xl:px-6
            xl:py-4

            2xl:px-8

            min-[1920px]:px-10
            min-[2560px]:px-12
            min-[3840px]:px-16
          "
        >
          {/* =================================================
              SEARCH
          ================================================== */}

          <div
            className="
              group/search

              flex
              min-h-11
              min-w-0
              w-full
              flex-1

              items-center

              rounded-xl

              border
              border-[#e6e2d6]

              bg-[#f8f6ef]/60

              px-2

              transition-[border-color,background-color]
              duration-150
              ease-out

              hover:border-[#d4af37]/35

              focus-within:border-[#d4af37]
              focus-within:bg-white

              motion-reduce:transition-none

              sm:min-h-12
              sm:px-2.5

              lg:max-w-none

              xl:max-w-[720px]

              2xl:max-w-[820px]

              min-[1920px]:max-w-[900px]

              min-[2560px]:max-w-[1050px]
            "
          >
            {/* SEARCH ICON */}

            <span
              aria-hidden="true"
              className="
                flex
                h-8
                w-8
                shrink-0

                items-center
                justify-center

                rounded-lg

                text-[#666666]

                transition-[background-color,color]
                duration-150

                group-focus-within/search:bg-[#071d49]
                group-focus-within/search:text-[#d4af37]

                motion-reduce:transition-none

                sm:h-9
                sm:w-9
              "
            >
              <i
                className="bi bi-search text-sm sm:text-base"
                aria-hidden="true"
              />
            </span>

            {/* INPUT */}

            <input
              type="search"
              value={safeSearch}
              onChange={handleSearchChange}
              placeholder={searchPlaceholder}
              maxLength={100}
              aria-label={`Search ${label}`}
              autoComplete="off"
              spellCheck="false"
              className="
                min-h-10
                min-w-0
                flex-1

                border-0
                bg-transparent

                px-2

                text-xs
                font-semibold

                text-[#17233c]

                outline-none

                placeholder:text-[#666666]/55

                selection:bg-[#d4af37]/20

                [&::-webkit-search-cancel-button]:hidden
                [&::-webkit-search-decoration]:hidden

                sm:text-sm
              "
            />

            {/* CHARACTER COUNT */}

            {hasSearch && (
              <span
                aria-hidden="true"
                className="
                  hidden
                  shrink-0

                  px-1

                  text-[9px]
                  font-bold

                  text-[#666666]

                  min-[640px]:block
                "
              >
                {safeSearch.length}/100
              </span>
            )}

            {/* CLEAR SEARCH */}

            {hasSearch && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search"
                title="Clear search"
                className="
                  ml-1

                  flex
                  h-8
                  w-8
                  shrink-0

                  items-center
                  justify-center

                  rounded-lg

                  text-[#666666]

                  transition-[background-color,color]
                  duration-100

                  hover:bg-red-50
                  hover:text-red-500

                  active:scale-95

                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-red-400
                  focus-visible:ring-offset-1

                  motion-reduce:transition-none
                "
              >
                <i
                  className="bi bi-x-lg text-xs"
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          {/* =================================================
              FILTER + VIEW
          ================================================== */}

          <div
            className="
              grid
              w-full
              min-w-0

              grid-cols-[minmax(0,1fr)_auto]

              gap-2

              min-[480px]:flex
              min-[480px]:items-center
              min-[480px]:justify-end

              lg:w-auto
              lg:shrink-0
            "
          >
            {/* =================================================
                STATUS FILTER
            ================================================== */}

            <label
              className="
                group/filter

                relative

                flex
                min-h-11
                min-w-0

                items-center

                rounded-xl

                border
                border-[#e6e2d6]

                bg-white

                px-2

                transition-[border-color,box-shadow]
                duration-150

                hover:border-[#d4af37]/40

                focus-within:border-[#d4af37]
                focus-within:ring-2
                focus-within:ring-[#d4af37]/10

                motion-reduce:transition-none

                sm:min-h-12
                sm:px-2.5

                lg:min-w-[150px]
              "
            >
              {/* FILTER ICON */}

              <span
                aria-hidden="true"
                className="
                  flex
                  h-7
                  w-7
                  shrink-0

                  items-center
                  justify-center

                  rounded-lg

                  bg-[#f8f6ef]

                  text-[#8c6818]

                  sm:h-8
                  sm:w-8
                "
              >
                <i
                  className="bi bi-funnel text-xs"
                  aria-hidden="true"
                />
              </span>

              {/* SELECT */}

              <select
                value={safeStatusFilter}
                onChange={handleStatusChange}
                aria-label="Filter by status"
                className="
                  min-h-10
                  min-w-0
                  flex-1

                  cursor-pointer
                  appearance-none

                  border-0
                  bg-transparent

                  px-2
                  pr-6

                  text-[10px]
                  font-black

                  text-[#071d49]

                  outline-none

                  sm:text-xs
                "
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>

              {/* CHEVRON */}

              <i
                aria-hidden="true"
                className="
                  pointer-events-none

                  bi
                  bi-chevron-down

                  absolute
                  right-2.5

                  text-[9px]

                  text-[#666666]
                "
              />
            </label>

            {/* =================================================
                VIEW MODE
            ================================================== */}

            <div
              role="group"
              aria-label="Change category view"
              className="
                flex
                min-h-11

                items-center

                rounded-xl

                border
                border-[#e6e2d6]

                bg-[#f8f6ef]/70

                p-1
              "
            >
              <ViewButton
                mode="table"
                active={safeViewMode === "table"}
                icon="bi-table"
                label="Table view"
                onClick={handleViewChange}
              />

              <ViewButton
                mode="card"
                active={safeViewMode === "card"}
                icon="bi-grid-3x3-gap"
                label="Card view"
                onClick={handleViewChange}
              />

              <ViewButton
                mode="tree"
                active={safeViewMode === "tree"}
                icon="bi-diagram-3"
                label="Tree view"
                onClick={handleViewChange}
              />
            </div>
          </div>
        </div>

        {/* =====================================================
            ACTIVE FILTER BAR
        ===================================================== */}

        {hasActiveFilters && (
          <div
            className="
              relative
              z-10

              flex
              min-w-0
              flex-wrap

              items-center

              gap-1.5

              border-t
              border-[#e6e2d6]/70

              bg-[#f8f6ef]/45

              px-3
              py-2

              animate-seller-fade-in
              motion-reduce:animate-none

              min-[375px]:px-4

              sm:px-5

              xl:px-6

              2xl:px-8

              min-[1920px]:px-10

              min-[2560px]:px-12

              min-[3840px]:px-16
            "
          >
            {/* LABEL */}

            <span
              className="
                mr-1
                shrink-0

                text-[8px]
                font-black
                uppercase

                tracking-[0.14em]

                text-[#666666]

                sm:text-[9px]
              "
            >
              Active filters
            </span>

            {/* SEARCH CHIP */}

            {hasSearch && (
              <FilterChip
                icon="bi-search"
                label={`"${safeSearch}"`}
                onClear={handleClearSearch}
                ariaLabel="Clear search filter"
              />
            )}

            {/* STATUS CHIP */}

            {hasStatusFilter && (
              <FilterChip
                icon="bi-funnel"
                label={
                  safeStatusFilter === "active"
                    ? "Active"
                    : "Inactive"
                }
                onClear={handleClearStatus}
                ariaLabel="Clear status filter"
              />
            )}

            {/* CLEAR ALL */}

            {hasSearch && hasStatusFilter && (
              <button
                type="button"
                onClick={handleClearAll}
                className="
                  ml-auto
                  shrink-0

                  rounded-full

                  px-2
                  py-1

                  text-[8px]
                  font-black
                  uppercase

                  tracking-[0.08em]

                  text-[#8c6818]

                  transition-[background-color,color]
                  duration-100

                  hover:bg-[#f5e8b3]
                  hover:text-[#071d49]

                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-[#d4af37]
                  focus-visible:ring-offset-1

                  motion-reduce:transition-none

                  sm:text-[9px]
                "
              >
                Clear all
              </button>
            )}
          </div>
        )}

        {/* =====================================================
            BOTTOM GOLD ACCENT
        ===================================================== */}

        <span
          aria-hidden="true"
          className="
            pointer-events-none

            absolute
            bottom-0
            left-1/2

            h-px
            w-16

            -translate-x-1/2

            bg-gradient-to-r
            from-transparent
            via-[#d4af37]/60
            to-transparent

            sm:w-20
            lg:w-28
          "
        />
      </section>
    );
  }
);

/* =========================================================
   VIEW BUTTON
========================================================= */

const ViewButton = memo(
  ({ mode, active, icon, label, onClick }) => {
    const handleClick = useCallback(() => {
      onClick(mode);
    }, [mode, onClick]);

    return (
      <button
        type="button"
        onClick={handleClick}
        title={label}
        aria-label={label}
        aria-pressed={active}
        className={`
          relative

          flex
          h-9
          w-9

          items-center
          justify-center

          rounded-lg

          transition-[background-color,color]
          duration-100

          active:scale-95

          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-[#d4af37]
          focus-visible:ring-offset-1

          motion-reduce:transition-none

          sm:h-10
          sm:w-10

          ${
            active
              ? `
                bg-[#071d49]
                text-[#d4af37]
              `
              : `
                text-[#666666]

                hover:bg-white
                hover:text-[#071d49]
              `
          }
        `}
      >
        {/* ACTIVE INDICATOR */}

        {active && (
          <span
            aria-hidden="true"
            className="
              absolute

              bottom-1
              left-1/2

              h-0.5
              w-4

              -translate-x-1/2

              rounded-full

              bg-[#d4af37]
            "
          />
        )}

        <i
          className={`
            bi
            ${icon}

            text-xs

            sm:text-sm
          `}
          aria-hidden="true"
        />
      </button>
    );
  }
);

/* =========================================================
   FILTER CHIP
========================================================= */

const FilterChip = memo(
  ({ icon, label, onClear, ariaLabel }) => {
    return (
      <button
        type="button"
        onClick={onClear}
        aria-label={ariaLabel}
        title={ariaLabel}
        className="
          group/chip

          inline-flex

          min-h-7
          max-w-[220px]

          items-center

          gap-1.5

          rounded-full

          border
          border-[#d4af37]/25

          bg-[#d4af37]/[0.07]

          px-2.5
          py-1

          text-[9px]
          font-bold

          text-[#8c6818]

          transition-[background-color,border-color]
          duration-100

          hover:border-[#d4af37]/50
          hover:bg-[#d4af37]/[0.12]

          active:scale-95

          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-[#d4af37]
          focus-visible:ring-offset-1

          motion-reduce:transition-none

          sm:text-[10px]
        "
      >
        <i
          className={`
            bi
            ${icon}

            shrink-0

            text-[9px]

            sm:text-[10px]
          `}
          aria-hidden="true"
        />

        <span className="min-w-0 truncate">
          {label}
        </span>

        <i
          className="
            bi
            bi-x

            shrink-0

            text-[11px]

            opacity-60

            group-hover/chip:opacity-100
          "
          aria-hidden="true"
        />
      </button>
    );
  }
);

CategoryToolbar.displayName = "CategoryToolbar";
ViewButton.displayName = "ViewButton";
FilterChip.displayName = "FilterChip";

export default CategoryToolbar;