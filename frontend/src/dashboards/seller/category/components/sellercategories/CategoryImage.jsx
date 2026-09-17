"use strict";

import React, {
  memo,
  useCallback,
  useEffect,
  useState,
} from "react";

import { getImage } from "../categoryHelpers";

/* =========================================================
   SJR CROWNIA — CATEGORY IMAGE
   ---------------------------------------------------------
   PERFORMANCE EDITION
   ---------------------------------------------------------
   Designed for category grids where this component may be
   rendered many times.

   PERFORMANCE
   ---------------------------------------------------------
   • Minimal DOM
   • No blur filters
   • No backdrop blur
   • No shimmer animation
   • No animated orbiting dot
   • Lightweight rotation only
   • Short image transition
   • Small hover transform
   • React.memo
   • Async image decoding
   • Lazy loading
   • Motion-reduce support

   STATES
   ---------------------------------------------------------
   1. Loading
   2. Loaded
   3. Failed
   4. No image

   RESPONSIVE
   ---------------------------------------------------------
   320px  → compact
   375px  → comfortable
   640px  → medium
   1024px → full frame
   1920px+ → spacious
========================================================= */

/* =========================================================
   STATIC CLASS CONSTANTS
========================================================= */

const FRAME_CORNERS = {
  tl: `
    left-2
    top-2
    border-l-2
    border-t-2
    rounded-tl-lg

    sm:left-3
    sm:top-3
    sm:rounded-tl-xl
  `,

  tr: `
    right-2
    top-2
    border-r-2
    border-t-2
    rounded-tr-lg

    sm:right-3
    sm:top-3
    sm:rounded-tr-xl
  `,

  bl: `
    bottom-2
    left-2
    border-l-2
    border-b-2
    rounded-bl-lg

    sm:bottom-3
    sm:left-3
    sm:rounded-bl-xl
  `,

  br: `
    bottom-2
    right-2
    border-r-2
    border-b-2
    rounded-br-lg

    sm:bottom-3
    sm:right-3
    sm:rounded-br-xl
  `,
};

/* =========================================================
   FRAME CORNER
========================================================= */

const FrameCorner = memo(function FrameCorner({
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
        z-30

        h-3.5
        w-3.5

        border-[#d4af37]

        motion-safe:animate-seller-pop-in
        motion-reduce:animate-none

        transition-transform
        duration-200
        ease-out

        group-hover:scale-110

        motion-reduce:transition-none
        motion-reduce:transform-none

        sm:h-5
        sm:w-5

        ${FRAME_CORNERS[position] || ""}
      `}
    />
  );
});

/* =========================================================
   LOADING FRAME
   ---------------------------------------------------------
   Deliberately lightweight because this can appear in many
   cards simultaneously.
========================================================= */

const LoadingFrame = memo(function LoadingFrame() {
  return (
    <div
      aria-hidden="true"
      className="
        absolute
        inset-0
        z-20
        flex
        items-center
        justify-center

        bg-gradient-to-br
        from-[#fdfbf6]
        via-[#f8f6ef]
        to-[#f5f0e0]
      "
    >
      {/* Single lightweight rotating ring */}

      <span
        className="
          absolute

          h-12
          w-12

          rounded-full
          border
          border-dashed
          border-[#d4af37]/35

          motion-safe:animate-spin
          motion-reduce:animate-none

          sm:h-16
          sm:w-16

          lg:h-20
          lg:w-20
        "
        style={{
          animationDuration: "12s",
        }}
      />

      {/* Static inner ring */}

      <span
        className="
          absolute

          h-8
          w-8

          rounded-full
          border
          border-[#071d49]/10

          sm:h-11
          sm:w-11

          lg:h-14
          lg:w-14
        "
      />

      {/* Center badge */}

      <span
        className="
          relative
          z-10

          flex
          h-8
          w-8
          items-center
          justify-center

          rounded-full

          border
          border-[#d4af37]/25

          bg-white

          text-[#8c6818]

          shadow-[0_4px_12px_rgba(7,29,73,0.08)]

          sm:h-10
          sm:w-10

          lg:h-11
          lg:w-11
        "
      >
        <i
          className="
            bi
            bi-gem
            text-[10px]

            sm:text-xs

            lg:text-sm
          "
          aria-hidden="true"
        />
      </span>
    </div>
  );
});

/* =========================================================
   LOADED IMAGE FRAME
========================================================= */

const LoadedImageFrame = memo(function LoadedImageFrame({
  image,
  onLoad,
  onError,
  className,
}) {
  return (
    <div
      className={`
        group
        relative
        h-full
        w-full
        min-w-0
        overflow-hidden
        bg-[#f8f6ef]

        ${className}
      `}
    >
      {/* =================================================
          IMAGE
      ================================================= */}

      <img
        src={image}
        alt=""
        loading="lazy"
        decoding="async"
        draggable="false"
        onLoad={onLoad}
        onError={onError}
        className="
          relative
          z-10

          block
          h-full
          w-full

          object-cover

          opacity-0
          scale-[1.02]

          transition-[transform,opacity]
          duration-300
          ease-out

          group-hover:scale-[1.03]

          motion-reduce:transition-none
          motion-reduce:transform-none
        "
      />

      {/* =================================================
          CORNER ORNAMENTS
      ================================================= */}

      <FrameCorner
        position="tl"
        delay="0ms"
      />

      <FrameCorner
        position="tr"
        delay="40ms"
      />

      <FrameCorner
        position="bl"
        delay="80ms"
      />

      <FrameCorner
        position="br"
        delay="120ms"
      />

      {/* =================================================
          LIGHT HOVER SCRIM
          Opacity only — cheap
      ================================================= */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          inset-0
          z-20

          bg-gradient-to-t
          from-[#071d49]/[0.14]
          to-transparent

          opacity-0

          transition-opacity
          duration-200

          group-hover:opacity-100

          motion-reduce:transition-none
        "
      />

      {/* =================================================
          BOTTOM GOLD SEAM
      ================================================= */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          bottom-0
          left-1/2
          z-30

          h-px
          w-8

          -translate-x-1/2

          rounded-full

          bg-[#d4af37]/70

          transition-[width]
          duration-200
          ease-out

          group-hover:w-14

          motion-reduce:transition-none

          sm:w-10
          sm:group-hover:w-16
        "
      />
    </div>
  );
});

/* =========================================================
   FALLBACK FRAME
   ---------------------------------------------------------
   Used for:
   • no image
   • broken image
========================================================= */

const FallbackFrame = memo(function FallbackFrame({
  failed,
  icon,
  className,
}) {
  return (
    <div
      role="img"
      aria-label={
        failed
          ? "Category image could not be loaded"
          : "No category image available"
      }
      className={`
        group
        relative
        flex
        h-full
        w-full
        min-w-0
        items-center
        justify-center
        overflow-hidden

        bg-gradient-to-br
        from-[#fdfbf6]
        via-[#f8f6ef]
        to-[#f5f0e0]

        text-[#071d49]

        ${className}
      `}
    >
      {/* =================================================
          SIMPLE CENTER GLOW
          No blur filter
      ================================================= */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          left-1/2
          top-1/2

          h-24
          w-24

          -translate-x-1/2
          -translate-y-1/2

          rounded-full

          bg-[#d4af37]/[0.07]

          sm:h-32
          sm:w-32

          lg:h-40
          lg:w-40
        "
      />

      {/* =================================================
          SUBTLE PATTERN
      ================================================= */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          inset-0

          opacity-[0.07]

          [background-image:linear-gradient(135deg,rgba(212,175,55,0.5)_1px,transparent_1px)]
          [background-size:28px_28px]
        "
      />

      {/* =================================================
          INNER FRAME
      ================================================= */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          inset-2

          rounded-xl

          border
          border-[#d4af37]/18

          transition-[border-color]
          duration-200

          group-hover:border-[#d4af37]/35

          motion-reduce:transition-none

          min-[375px]:inset-3

          sm:rounded-2xl
        "
      />

      {/* =================================================
          CORNER MARKS
      ================================================= */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          left-3
          top-3

          h-3
          w-3

          border-l-2
          border-t-2
          border-[#d4af37]/55

          transition-transform
          duration-200

          group-hover:-translate-x-0.5
          group-hover:-translate-y-0.5

          motion-reduce:transition-none
        "
      />

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          right-3
          top-3

          h-3
          w-3

          border-r-2
          border-t-2
          border-[#d4af37]/55

          transition-transform
          duration-200

          group-hover:translate-x-0.5
          group-hover:-translate-y-0.5

          motion-reduce:transition-none
        "
      />

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          bottom-3
          left-3

          h-3
          w-3

          border-l-2
          border-b-2
          border-[#d4af37]/55

          transition-transform
          duration-200

          group-hover:-translate-x-0.5
          group-hover:translate-y-0.5

          motion-reduce:transition-none
        "
      />

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          bottom-3
          right-3

          h-3
          w-3

          border-r-2
          border-b-2
          border-[#d4af37]/55

          transition-transform
          duration-200

          group-hover:translate-x-0.5
          group-hover:translate-y-0.5

          motion-reduce:transition-none
        "
      />

      {/* =================================================
          CREST
      ================================================= */}

      <div
        className="
          relative
          z-10

          motion-safe:animate-seller-fade-in
          motion-reduce:animate-none
        "
      >
        {/* Static outer ring */}

        <span
          aria-hidden="true"
          className="
            pointer-events-none
            absolute

            -inset-2.5

            rounded-full

            border
            border-dashed
            border-[#d4af37]/22

            sm:-inset-3
          "
        />

        {/* Badge */}

        <span
          className="
            relative

            flex
            h-11
            w-11
            items-center
            justify-center

            overflow-hidden

            rounded-xl

            border
            border-[#d4af37]/35

            bg-white

            text-[#8c6818]

            shadow-[0_7px_18px_rgba(7,29,73,0.08)]

            transition-[transform,border-color,box-shadow]
            duration-200

            group-hover:scale-105
            group-hover:border-[#d4af37]/60
            group-hover:shadow-[0_9px_22px_rgba(212,175,55,0.16)]

            motion-reduce:transition-none
            motion-reduce:transform-none

            min-[375px]:h-13
            min-[375px]:w-13

            sm:h-15
            sm:w-15

            lg:h-[68px]
            lg:w-[68px]
          "
        >
          {/* Inner diamond */}

          <span
            aria-hidden="true"
            className="
              pointer-events-none
              absolute
              inset-2

              rotate-45

              rounded-md

              border
              border-[#d4af37]/20

              sm:inset-2.5
            "
          />

          {/* Icon */}

          <i
            className={`
              bi
              ${failed ? "bi-image-alt" : icon}

              relative
              z-10

              text-base
              text-[#8c6818]

              min-[375px]:text-lg

              sm:text-xl

              lg:text-2xl
            `}
            aria-hidden="true"
          />
        </span>
      </div>

      {/* =================================================
          STATUS DOT
      ================================================= */}

      <span
        aria-hidden="true"
        className="
          absolute
          right-2.5
          top-2.5

          h-2
          w-2

          rounded-full

          bg-[#d4af37]/75

          ring-2
          ring-[#d4af37]/10

          sm:right-3
          sm:top-3
          sm:h-2.5
          sm:w-2.5
        "
      />

      {/* =================================================
          GOLD BOTTOM LINE
      ================================================= */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          bottom-0
          left-1/2

          h-px
          w-8

          -translate-x-1/2

          rounded-full

          bg-[#d4af37]/60

          transition-[width]
          duration-200

          group-hover:w-14

          motion-reduce:transition-none

          sm:w-10
          sm:group-hover:w-16
        "
      />
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryImage = ({
  item,
  icon = "bi-image",
  className = "",
}) => {
  /* =======================================================
     IMAGE SOURCE
  ======================================================= */

  const image = getImage(item);

  const normalizedImage =
    typeof image === "string"
      ? image.trim()
      : image;

  const hasImage = Boolean(normalizedImage);

  /* =======================================================
     STATE
  ======================================================= */

  const [loading, setLoading] = useState(hasImage);
  const [failed, setFailed] = useState(false);

  /* =======================================================
     RESET WHEN IMAGE CHANGES
  ======================================================= */

  useEffect(() => {
    const nextImage =
      typeof image === "string"
        ? image.trim()
        : image;

    setLoading(Boolean(nextImage));
    setFailed(false);
  }, [image]);

  /* =======================================================
     LOAD HANDLER
  ======================================================= */

  const handleLoad = useCallback(() => {
    setLoading(false);
    setFailed(false);
  }, []);

  /* =======================================================
     ERROR HANDLER
  ======================================================= */

  const handleError = useCallback(() => {
    setLoading(false);
    setFailed(true);
  }, []);

  /* =======================================================
     FALLBACK
  ======================================================= */

  if (!hasImage || failed) {
    return (
      <FallbackFrame
        failed={failed}
        icon={icon}
        className={className}
      />
    );
  }

  /* =======================================================
     IMAGE FRAME
  ======================================================= */

  return (
    <div
      className={`
        relative
        h-full
        w-full
        min-w-0
        overflow-hidden
        bg-[#f8f6ef]

        ${className}
      `}
    >
      {/* ===================================================
          IMAGE
      =================================================== */}

      <img
        src={normalizedImage}
        alt=""
        loading="lazy"
        decoding="async"
        draggable="false"
        onLoad={handleLoad}
        onError={handleError}
        className={`
          relative
          z-10

          block
          h-full
          w-full

          object-cover

          transition-[transform,opacity]
          duration-300
          ease-out

          ${
            loading
              ? "scale-[1.02] opacity-0"
              : "scale-100 opacity-100"
          }

          hover:scale-[1.03]

          motion-reduce:transition-none
          motion-reduce:transform-none
        `}
      />

      {/* ===================================================
          LOADING
      =================================================== */}

      {loading && <LoadingFrame />}

      {/* ===================================================
          POST-LOAD ORNAMENTS
      =================================================== */}

      {!loading && (
        <>
          <FrameCorner
            position="tl"
            delay="0ms"
          />

          <FrameCorner
            position="tr"
            delay="40ms"
          />

          <FrameCorner
            position="bl"
            delay="80ms"
          />

          <FrameCorner
            position="br"
            delay="120ms"
          />

          {/* Lightweight hover overlay */}

          <span
            aria-hidden="true"
            className="
              pointer-events-none
              absolute
              inset-0
              z-20

              bg-gradient-to-t
              from-[#071d49]/[0.14]
              to-transparent

              opacity-0

              transition-opacity
              duration-200

              group-hover:opacity-100

              motion-reduce:transition-none
            "
          />

          {/* Bottom gold seam */}

          <span
            aria-hidden="true"
            className="
              pointer-events-none
              absolute
              bottom-0
              left-1/2
              z-30

              h-px
              w-8

              -translate-x-1/2

              rounded-full

              bg-[#d4af37]/70

              transition-[width]
              duration-200

              group-hover:w-14

              motion-reduce:transition-none

              sm:w-10
              sm:group-hover:w-16
            "
          />
        </>
      )}
    </div>
  );
};

/* =========================================================
   EXPORT
========================================================= */

export default memo(CategoryImage);