"use strict";

import React, { memo, useCallback } from "react";

/* =========================================================
   SJR CROWNIA
   CATEGORY EMPTY STATE — PERFORMANCE EDITION
   ---------------------------------------------------------
   PERFORMANCE GOALS
   ---------------------------------------------------------
   • Fast first render
   • Low DOM complexity
   • Lightweight animations
   • No large backdrop/blur effects
   • No shine-sweep animation
   • No expensive continuous shadows
   • Transform/opacity based motion
   • Full responsive support: 320px → 4K+
   • Motion-reduce support
========================================================= */

/* =========================================================
   STATIC CLASS CONSTANTS
   ---------------------------------------------------------
   Keeping repeated class strings outside the render path
   reduces unnecessary string creation.
========================================================= */

const CORNER_POSITIONS = {
  tl: "left-2.5 top-2.5 border-l border-t rounded-tl-xl sm:left-4 sm:top-4 sm:h-6 sm:w-6",
  tr: "right-2.5 top-2.5 border-r border-t rounded-tr-xl sm:right-4 sm:top-4 sm:h-6 sm:w-6",
  bl: "bottom-2.5 left-2.5 border-l border-b rounded-bl-xl sm:bottom-4 sm:left-4 sm:h-6 sm:w-6",
  br: "bottom-2.5 right-2.5 border-r border-b rounded-br-xl sm:bottom-4 sm:right-4 sm:h-6 sm:w-6",
};

const ACTION_BUTTON_CLASS = `
  group/btn
  relative
  inline-flex
  min-h-11
  w-full
  items-center
  justify-center
  gap-2
  overflow-hidden
  rounded-xl
  bg-gradient-to-br
  from-[#071d49]
  via-[#0b2c68]
  to-[#071d49]
  px-5
  py-2.5
  text-xs
  font-black
  text-white
  shadow-[0_6px_18px_rgba(7,29,73,0.16)]
  ring-1
  ring-inset
  ring-[#d4af37]/20
  transition-[transform,box-shadow,ring-color]
  duration-200
  ease-out
  hover:-translate-y-0.5
  hover:ring-[#d4af37]/40
  hover:shadow-[0_9px_22px_rgba(7,29,73,0.20)]
  active:translate-y-0
  active:scale-[0.98]
  focus-visible:outline-none
  focus-visible:ring-2
  focus-visible:ring-[#d4af37]
  focus-visible:ring-offset-2
  motion-reduce:transition-none
  motion-reduce:transform-none
  min-[420px]:w-auto
  sm:min-h-12
  sm:min-w-[160px]
  sm:text-sm
`;

const TITLE_CLASS = `
  max-w-full
  px-2
  text-lg
  font-black
  leading-tight
  tracking-tight
  motion-safe:animate-seller-fade-up
  motion-reduce:animate-none
  min-[375px]:text-xl
  sm:text-2xl
  lg:text-[1.75rem]
`;

const DESCRIPTION_CLASS = `
  mt-3
  max-w-[310px]
  px-2
  text-[11px]
  font-medium
  leading-5
  text-[#666666]
  motion-safe:animate-seller-fade-up
  motion-reduce:animate-none
  min-[375px]:max-w-sm
  min-[375px]:text-xs
  sm:mt-4
  sm:max-w-md
  sm:text-sm
  sm:leading-6
  lg:max-w-lg
`;

/* =========================================================
   CORNER ORNAMENT
========================================================= */

const CornerOrnament = memo(function CornerOrnament({
  position,
  delay = "0ms",
}) {
  return (
    <span
      aria-hidden="true"
      style={{ animationDelay: delay }}
      className={`
        pointer-events-none
        absolute
        h-5
        w-5
        border-[#d4af37]/35
        motion-safe:animate-seller-fade-in
        motion-reduce:animate-none
        ${CORNER_POSITIONS[position] || ""}
      `}
    />
  );
});

/* =========================================================
   EMPTY STATE EMBLEM
   ---------------------------------------------------------
   Lightweight version:
   • One orbit
   • One inner diamond
   • One badge
   • No large blur
   • No expensive continuous pulse
========================================================= */

const EmptyStateEmblem = memo(function EmptyStateEmblem({
  filtered,
}) {
  return (
    <div
      className="
        relative
        mb-6
        mt-7
        h-[4.75rem]
        w-[4.75rem]
        shrink-0

        motion-safe:animate-seller-pop-in
        motion-reduce:animate-none

        min-[375px]:h-[5.25rem]
        min-[375px]:w-[5.25rem]

        sm:mb-7
        sm:mt-8
        sm:h-24
        sm:w-24

        md:h-[6.5rem]
        md:w-[6.5rem]

        lg:h-28
        lg:w-28
      "
    >
      {/* ===================================================
          LIGHTWEIGHT ORBIT
      =================================================== */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          -inset-2
          motion-safe:animate-spin
          motion-reduce:animate-none
          sm:-inset-3
          md:-inset-4
        "
        style={{
          animationDuration: "32s",
        }}
      >
        <span
          className="
            absolute
            inset-0
            rounded-full
            border
            border-dashed
            border-[#d4af37]/25
          "
        />

        <span
          className="
            absolute
            left-1/2
            top-0
            h-1.5
            w-1.5
            -translate-x-1/2
            -translate-y-1/2
            rounded-full
            bg-[#d4af37]
            sm:h-2
            sm:w-2
          "
        />
      </div>

      {/* ===================================================
          SECOND RING
          Hidden on very small screens for performance
      =================================================== */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          -inset-5
          hidden
          motion-safe:animate-spin
          motion-reduce:animate-none
          sm:block
          md:-inset-6
        "
        style={{
          animationDuration: "45s",
          animationDirection: "reverse",
        }}
      >
        <span
          className="
            absolute
            inset-0
            rounded-full
            border
            border-[#071d49]/[0.08]
          "
        />

        <span
          className="
            absolute
            bottom-0
            left-1/2
            h-1
            w-1
            -translate-x-1/2
            translate-y-1/2
            rounded-full
            bg-[#8c6818]/70
          "
        />
      </div>

      {/* ===================================================
          BADGE
      =================================================== */}

      <div
        className="
          relative
          flex
          h-full
          w-full
          items-center
          justify-center
          overflow-hidden
          rounded-[1.3rem]
          border
          border-[#d4af37]/25
          bg-gradient-to-br
          from-white
          via-[#fdfbf6]
          to-[#f8f6ef]
          shadow-[0_8px_22px_rgba(7,29,73,0.08)]
          motion-safe:animate-seller-float
          motion-reduce:animate-none
          sm:rounded-[1.5rem]
        "
      >
        {/* INNER GOLD FRAME */}

        <span
          aria-hidden="true"
          className="
            pointer-events-none
            absolute
            inset-2
            rounded-[1rem]
            border
            border-[#d4af37]/10
            sm:rounded-[1.2rem]
          "
        />

        {/* INNER DIAMOND */}

        <span
          aria-hidden="true"
          className="
            pointer-events-none
            absolute
            inset-4
            rotate-45
            rounded-lg
            border
            border-[#d4af37]/12
            sm:inset-5
          "
        />

        {/* ICON */}

        <i
          className={`
            bi
            ${filtered ? "bi-search" : "bi-folder-x"}
            relative
            z-10
            text-[1.55rem]
            text-[#071d49]
            min-[375px]:text-[1.75rem]
            sm:text-[2rem]
            md:text-[2.25rem]
            lg:text-[2.5rem]
            ${
              filtered
                ? "motion-safe:animate-seller-pulse-soft motion-reduce:animate-none"
                : ""
            }
          `}
          aria-hidden="true"
        />

        {/* CARDINAL NODES */}

        <span
          aria-hidden="true"
          className="
            absolute
            left-1/2
            top-2
            h-1
            w-1
            -translate-x-1/2
            rounded-full
            bg-[#d4af37]/65
          "
        />

        <span
          aria-hidden="true"
          className="
            absolute
            right-2
            top-1/2
            h-1
            w-1
            -translate-y-1/2
            rounded-full
            bg-[#d4af37]/65
          "
        />

        <span
          aria-hidden="true"
          className="
            absolute
            bottom-2
            left-1/2
            h-1
            w-1
            -translate-x-1/2
            rounded-full
            bg-[#d4af37]/65
          "
        />

        <span
          aria-hidden="true"
          className="
            absolute
            left-2
            top-1/2
            h-1
            w-1
            -translate-y-1/2
            rounded-full
            bg-[#d4af37]/65
          "
        />
      </div>
    </div>
  );
});

/* =========================================================
   ACTION BUTTON
========================================================= */

const EmptyStateAction = memo(function EmptyStateAction({
  filtered,
  addLabel,
  onClick,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={
        filtered ? "Clear category filters" : addLabel
      }
      className={ACTION_BUTTON_CLASS}
    >
      <i
        className={`
          bi
          ${
            filtered
              ? "bi-arrow-counterclockwise"
              : "bi-plus-lg"
          }
          relative
          z-10
          text-sm
          transition-transform
          duration-200
          ease-out
          ${
            filtered
              ? "group-hover/btn:-rotate-90"
              : "group-hover/btn:rotate-90"
          }
          motion-reduce:transition-none
          motion-reduce:transform-none
        `}
        aria-hidden="true"
      />

      <span className="relative z-10 min-w-0 truncate">
        {filtered ? "Clear Filters" : addLabel}
      </span>
    </button>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryEmptyState = ({
  search = "",
  statusFilter = "all",
  levelConfig = {},
  onClear,
  onAdd,
}) => {
  /* =======================================================
     NORMALIZE INPUTS
  ======================================================= */

  const normalizedSearch =
    typeof search === "string"
      ? search.trim()
      : "";

  const normalizedStatus =
    typeof statusFilter === "string"
      ? statusFilter.trim()
      : "all";

  const hasSearch = normalizedSearch.length > 0;

  const hasStatusFilter =
    normalizedStatus !== "" &&
    normalizedStatus.toLowerCase() !== "all";

  const filtered = hasSearch || hasStatusFilter;

  /* =======================================================
     LEVEL LABEL
  ======================================================= */

  const levelLabel =
    typeof levelConfig?.label === "string" &&
    levelConfig.label.trim()
      ? levelConfig.label.trim()
      : "Categories";

  const normalizedLabel =
    levelLabel.toLowerCase();

  const addLabel =
    typeof levelConfig?.addLabel === "string" &&
    levelConfig.addLabel.trim()
      ? levelConfig.addLabel.trim()
      : `Add ${levelLabel}`;

  /* =======================================================
     DESCRIPTION
  ======================================================= */

  let description;

  if (!filtered) {
    description = `Your ${normalizedLabel} collection is empty. Create your first ${normalizedLabel} to begin.`;
  } else if (hasSearch && hasStatusFilter) {
    description = `Nothing matches "${normalizedSearch}" with the selected status filter. Try adjusting either.`;
  } else if (hasSearch) {
    description = `Nothing matches "${normalizedSearch}". Try a different search term.`;
  } else {
    description =
      "There are no items matching the selected status filter.";
  }

  /* =======================================================
     ACTION
  ======================================================= */

  const handleAction = useCallback(() => {
    if (filtered) {
      if (typeof onClear === "function") {
        onClear();
      }
      return;
    }

    if (typeof onAdd === "function") {
      onAdd();
    }
  }, [filtered, onClear, onAdd]);

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <section
      role="status"
      aria-live="polite"
      aria-label={
        filtered
          ? `No matching ${normalizedLabel}`
          : `No ${normalizedLabel} available`
      }
      className="
        relative
        isolate
        flex
        min-h-[360px]
        w-full
        min-w-0
        items-center
        justify-center
        overflow-hidden
        rounded-2xl
        border
        border-[#e6e2d6]
        bg-white
        px-3
        py-10

        motion-safe:animate-seller-fade-up
        motion-reduce:animate-none

        min-[375px]:min-h-[390px]
        min-[375px]:px-4
        min-[375px]:py-12

        sm:min-h-[430px]
        sm:rounded-3xl
        sm:px-6
        sm:py-14

        md:min-h-[450px]

        lg:min-h-[480px]
        lg:px-10
        lg:py-16

        xl:min-h-[500px]

        2xl:min-h-[520px]

        min-[2560px]:min-h-[560px]
      "
    >
      {/* ===================================================
          LIGHT BACKGROUND ACCENTS
          No blur / no continuous animation
      =================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          left-1/2
          top-1/2
          -z-10
          h-44
          w-44
          -translate-x-1/2
          -translate-y-1/2
          rounded-full
          bg-[#d4af37]/[0.035]
          sm:h-60
          sm:w-60
          lg:h-72
          lg:w-72
        "
      />

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          -bottom-16
          -left-16
          -z-10
          h-32
          w-32
          rounded-full
          bg-[#071d49]/[0.025]
          sm:h-44
          sm:w-44
        "
      />

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          -right-16
          -top-16
          -z-10
          h-32
          w-32
          rounded-full
          bg-[#d4af37]/[0.025]
          sm:h-44
          sm:w-44
        "
      />

      {/* ===================================================
          CORNERS
      =================================================== */}

      <CornerOrnament
        position="tl"
        delay="30ms"
      />

      <CornerOrnament
        position="tr"
        delay="70ms"
      />

      <CornerOrnament
        position="bl"
        delay="110ms"
      />

      <CornerOrnament
        position="br"
        delay="150ms"
      />

      {/* ===================================================
          CONTENT
      =================================================== */}

      <div
        className="
          relative
          z-10
          flex
          w-full
          min-w-0
          max-w-xl
          flex-col
          items-center
          text-center
        "
      >
        {/* =================================================
            RIBBON
        ================================================= */}

        <div
          style={{ animationDelay: "60ms" }}
          className="
            flex
            w-full
            max-w-sm
            min-w-0
            items-center
            gap-2
            px-2

            motion-safe:animate-seller-fade-in
            motion-reduce:animate-none

            sm:gap-3
          "
        >
          {/* LEFT LINE */}

          <span
            aria-hidden="true"
            className="
              h-px
              min-w-0
              flex-1
              bg-gradient-to-r
              from-transparent
              to-[#d4af37]/50
            "
          />

          {/* LABEL */}

          <span
            className="
              inline-flex
              min-w-0
              shrink
              items-center
              gap-1.5
              rounded-full
              border
              border-[#d4af37]/25
              bg-[#f8f6ef]
              px-2.5
              py-1
              text-[8px]
              font-black
              uppercase
              tracking-[0.14em]
              text-[#8c6818]
              shadow-sm

              min-[375px]:px-3
              min-[375px]:text-[9px]

              sm:text-[10px]
              sm:tracking-[0.16em]
            "
          >
            <i
              className={
                filtered
                  ? "bi bi-funnel-fill shrink-0"
                  : "bi bi-gem shrink-0"
              }
              aria-hidden="true"
            />

            <span className="truncate">
              {filtered
                ? "No matches"
                : "Empty collection"}
            </span>
          </span>

          {/* RIGHT LINE */}

          <span
            aria-hidden="true"
            className="
              h-px
              min-w-0
              flex-1
              bg-gradient-to-l
              from-transparent
              to-[#d4af37]/50
            "
          />
        </div>

        {/* =================================================
            EMBLEM
        ================================================= */}

        <EmptyStateEmblem filtered={filtered} />

        {/* =================================================
            TITLE
        ================================================= */}

        <h3
          style={{ animationDelay: "180ms" }}
          className={TITLE_CLASS}
        >
          <span
            className="
              bg-gradient-to-br
              from-[#071d49]
              via-[#0b2c68]
              to-[#071d49]
              bg-clip-text
              text-transparent
            "
          >
            {filtered
              ? `No ${normalizedLabel} found`
              : `No ${normalizedLabel} yet`}
          </span>
        </h3>

        {/* =================================================
            DESCRIPTION
        ================================================= */}

        <p
          style={{ animationDelay: "240ms" }}
          className={DESCRIPTION_CLASS}
        >
          {description}
        </p>

        {/* =================================================
            ACTION
        ================================================= */}

        <div
          style={{ animationDelay: "300ms" }}
          className="
            mt-6
            flex
            w-full
            items-center
            justify-center

            motion-safe:animate-seller-fade-up
            motion-reduce:animate-none

            min-[420px]:w-auto

            sm:mt-7
          "
        >
          <EmptyStateAction
            filtered={filtered}
            addLabel={addLabel}
            onClick={handleAction}
          />
        </div>

        {/* =================================================
            FILTER CHIPS / HINT
        ================================================= */}

        {filtered ? (
          <div
            style={{ animationDelay: "360ms" }}
            className="
              mt-5
              flex
              max-w-full
              flex-wrap
              items-center
              justify-center
              gap-1.5

              motion-safe:animate-seller-fade-up
              motion-reduce:animate-none

              sm:mt-6
              sm:gap-2
            "
          >
            {/* SEARCH CHIP */}

            {hasSearch && (
              <span
                title={normalizedSearch}
                className="
                  inline-flex
                  min-w-0
                  max-w-[min(210px,82vw)]
                  items-center
                  gap-1.5
                  rounded-full
                  border
                  border-[#e6e2d6]
                  bg-white
                  px-2.5
                  py-1.5
                  text-[9px]
                  font-bold
                  text-[#666666]
                  shadow-sm
                  sm:text-[10px]
                "
              >
                <i
                  className="
                    bi
                    bi-search
                    shrink-0
                    text-[#8c6818]
                  "
                  aria-hidden="true"
                />

                <span className="min-w-0 truncate">
                  {normalizedSearch}
                </span>
              </span>
            )}

            {/* STATUS CHIP */}

            {hasStatusFilter && (
              <span
                className="
                  inline-flex
                  max-w-[170px]
                  min-w-0
                  items-center
                  gap-1.5
                  rounded-full
                  border
                  border-[#d4af37]/20
                  bg-[#d4af37]/[0.06]
                  px-2.5
                  py-1.5
                  text-[9px]
                  font-bold
                  capitalize
                  text-[#8c6818]
                  sm:text-[10px]
                "
              >
                <i
                  className="
                    bi
                    bi-funnel-fill
                    shrink-0
                  "
                  aria-hidden="true"
                />

                <span className="min-w-0 truncate">
                  {normalizedStatus}
                </span>
              </span>
            )}
          </div>
        ) : (
          <div
            style={{ animationDelay: "360ms" }}
            className="
              mt-5
              inline-flex
              max-w-full
              items-center
              justify-center
              gap-1.5
              px-2
              text-[9px]
              font-semibold
              text-[#666666]

              motion-safe:animate-seller-fade-up
              motion-reduce:animate-none

              sm:mt-6
              sm:text-[10px]
            "
          >
            <i
              className="
                bi
                bi-lightbulb
                shrink-0
                text-[#8c6818]
              "
              aria-hidden="true"
            />

            <span className="truncate">
              Start building your collection
            </span>
          </div>
        )}
      </div>

      {/* ===================================================
          BOTTOM GOLD ACCENT
      =================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          bottom-0
          left-1/2
          h-px
          w-14
          -translate-x-1/2
          bg-gradient-to-r
          from-transparent
          via-[#d4af37]/55
          to-transparent

          min-[375px]:w-16
          sm:w-24
          lg:w-32
          xl:w-40
        "
      />
    </section>
  );
};

export default memo(CategoryEmptyState);