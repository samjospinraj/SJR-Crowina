
"use strict";

import React, {
  useEffect,
  useId,
  useRef,
  useState,
} from "react";


/* =========================================================
   SJR CROWNIA
   CATEGORY DETAILS — ERROR MODAL

   RESPONSIBILITY
   ---------------------------------------------------------
   • Display category loading/error message
   • Allow user to retry
   • Allow user to close
   • Keyboard accessible
   • Mobile friendly
   • Long error message safe

   UI
   ---------------------------------------------------------
   • Light mode only
   • Navy / Gold / Cream palette
   • 320px → 4K responsive
   • Premium modal animation
   • Tailwind only
   • Reduced-motion friendly
========================================================= */


const CategoryDetailsErrorModal = ({
  open,
  message,
  onClose,
  onRetry,
}) => {

  /* =======================================================
     IDS
  ======================================================= */

  const titleId =
    useId();

  const descriptionId =
    useId();


  /* =======================================================
     REFS
  ======================================================= */

  const modalRef =
    useRef(null);

  const closeButtonRef =
    useRef(null);


  /* =======================================================
     RETRY STATE
  ======================================================= */

  const [isRetrying, setIsRetrying] =
    useState(false);


  /* =======================================================
     NORMALIZED MESSAGE
  ======================================================= */

  const safeMessage =
    typeof message === "string" &&
    message.trim()
      ? message.trim()
      : "Unable to load category details.";


  /* =======================================================
     OPEN MODAL EFFECT
  ======================================================= */

  useEffect(() => {

    if (!open) {
      setIsRetrying(false);
      return;
    }


    /* -----------------------------------------------
       Prevent background scroll
    ------------------------------------------------ */

    const previousOverflow =
      document.body.style.overflow;

    document.body.style.overflow =
      "hidden";


    /* -----------------------------------------------
       Focus close button
    ------------------------------------------------ */

    const timer =
      window.setTimeout(() => {
        closeButtonRef.current?.focus();
      }, 50);


    /* -----------------------------------------------
       Escape key
    ------------------------------------------------ */

    const handleKeyDown =
      (event) => {

        if (
          event.key === "Escape"
        ) {
          event.preventDefault();
          onClose?.();
        }

      };


    document.addEventListener(
      "keydown",
      handleKeyDown,
    );


    /* -----------------------------------------------
       Cleanup
    ------------------------------------------------ */

    return () => {

      window.clearTimeout(
        timer,
      );

      document.removeEventListener(
        "keydown",
        handleKeyDown,
      );

      document.body.style.overflow =
        previousOverflow;
    };

  }, [
    open,
    onClose,
  ]);


  /* =======================================================
     RETRY HANDLER
  ======================================================= */

  const handleRetry =
    async () => {

      if (
        isRetrying ||
        typeof onRetry !== "function"
      ) {
        return;
      }


      try {

        setIsRetrying(true);

        await onRetry();

      } catch (error) {

        /*
          Parent component owns
          actual error handling.

          Keep modal stable if retry
          callback throws.
        */

        console.error(
          "Category details retry failed:",
          error,
        );

      } finally {

        setIsRetrying(false);

      }

    };


  /* =======================================================
     BACKDROP HANDLER
  ======================================================= */

  const handleBackdropClick =
    (event) => {

      if (
        event.target === event.currentTarget
      ) {
        onClose?.();
      }

    };


  /* =======================================================
     RENDER
  ======================================================= */

  if (!open) {
    return null;
  }


  return (
    <div
      className="
        fixed inset-0 z-[9999]

        flex
        min-h-[100dvh]
        items-center
        justify-center

        overflow-y-auto

        bg-[#07152f]/75

        p-3
        min-[375px]:p-4
        sm:p-6
        lg:p-8

        backdrop-blur-md

        animate-seller-fade-in

        motion-reduce:animate-none
      "
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onMouseDown={handleBackdropClick}
    >

      {/* =================================================
          MODAL CARD
      ================================================= */}

      <div
        ref={modalRef}
        className="
          relative
          w-full

          max-w-[calc(100vw-1.5rem)]

          overflow-hidden
          rounded-3xl

          border
          border-[#e6e2d6]

          bg-white

          shadow-[0_30px_90px_rgba(0,0,0,0.28)]

          animate-seller-modal-in

          min-[375px]:max-w-[calc(100vw-2rem)]

          sm:max-w-md
          sm:rounded-[28px]

          lg:max-w-lg

          motion-reduce:animate-none
        "
        onMouseDown={(event) => {
          event.stopPropagation();
        }}
      >

        {/* =================================================
            TOP GOLD ACCENT
        ================================================= */}

        <div
          aria-hidden="true"
          className="
            absolute
            inset-x-0
            top-0
            z-20
            h-1

            bg-gradient-to-r
            from-[#8c6818]
            via-[#d4af37]
            to-[#e6c85c]
          "
        />


        {/* =================================================
            SOFT BACKGROUND GLOW
        ================================================= */}

        <div
          aria-hidden="true"
          className="
            pointer-events-none

            absolute
            -right-16
            -top-16

            h-32
            w-32

            rounded-full

            bg-red-500/[0.05]

            blur-3xl
          "
        />


        {/* =================================================
            HEADER
        ================================================= */}

        <header
          className="
            relative z-10

            flex
            min-w-0
            items-center
            justify-between

            gap-3

            border-b
            border-[#e6e2d6]

            px-4
            py-4

            min-[375px]:px-5

            sm:px-6
            sm:py-5
          "
        >

          {/* ===============================================
              TITLE GROUP
          ================================================ */}

          <div
            className="
              flex
              min-w-0
              items-center
              gap-3
            "
          >

            {/* Error icon */}

            <div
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
                rounded-2xl

                border
                border-red-200

                bg-red-50

                text-red-600

                shadow-sm

                transition-transform
                duration-300

                hover:scale-105

                sm:h-12
                sm:w-12

                motion-reduce:transition-none
                motion-reduce:transform-none
              "
            >

              <span
                aria-hidden="true"
                className="
                  absolute
                  inset-0

                  rounded-2xl

                  bg-red-500/5

                  animate-seller-pulse-soft

                  motion-reduce:animate-none
                "
              />

              <i
                className="
                  bi
                  bi-exclamation-triangle-fill

                  relative z-10

                  text-base

                  sm:text-lg
                "
              />

            </div>


            {/* Heading */}

            <div
              className="
                min-w-0
                flex-1
              "
            >

              <p
                className="
                  mb-0.5

                  text-[9px]
                  font-bold
                  uppercase
                  tracking-[0.15em]

                  text-red-600

                  sm:text-[10px]
                "
              >
                Category Details
              </p>

              <h3
                id={titleId}
                className="
                  truncate

                  text-sm
                  font-black
                  tracking-tight

                  text-[#17233c]

                  min-[375px]:text-base

                  sm:text-lg
                "
              >
                Something went wrong
              </h3>

            </div>

          </div>


          {/* ===============================================
              CLOSE BUTTON
          ================================================ */}

          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => onClose?.()}
            aria-label="Close error dialog"
            title="Close"
            className="
              flex
              h-9
              w-9
              shrink-0
              items-center
              justify-center

              rounded-xl

              border
              border-[#e6e2d6]

              bg-[#f8f6ef]

              text-[#666666]

              transition-all
              duration-300

              hover:border-[#d4af37]/50
              hover:bg-[#f5e8b3]/40
              hover:text-[#071d49]

              active:scale-95

              focus:outline-none
              focus-visible:ring-2
              focus-visible:ring-[#d4af37]
              focus-visible:ring-offset-2

              sm:h-10
              sm:w-10

              motion-reduce:transition-none
              motion-reduce:transform-none
            "
          >
            <i
              className="
                bi
                bi-x-lg
                text-xs
                sm:text-sm
              "
            />
          </button>

        </header>


        {/* =================================================
            BODY
        ================================================= */}

        <div
          className="
            relative z-10

            p-4

            min-[375px]:p-5

            sm:p-6
          "
        >

          {/* Error message container */}

          <div
            className="
              relative

              overflow-hidden

              rounded-2xl

              border
              border-red-100

              bg-red-50/70

              px-4
              py-4

              sm:px-5
              sm:py-5
            "
          >

            {/* Left accent */}

            <div
              aria-hidden="true"
              className="
                absolute
                bottom-0
                left-0
                top-0

                w-0.5

                bg-gradient-to-b
                from-red-500
                via-red-400
                to-transparent
              "
            />


            <p
              id={descriptionId}
              className="
                min-w-0

                break-words

                text-xs
                leading-6

                text-[#34415a]

                sm:text-sm
                sm:leading-7
              "
            >
              {safeMessage}
            </p>

          </div>


          {/* Helper message */}

          <div
            className="
              mt-4

              flex
              min-w-0
              items-start
              gap-2

              text-[10px]
              leading-5

              text-[#666666]

              sm:text-xs
            "
          >

            <span
              aria-hidden="true"
              className="
                mt-0.5

                flex
                h-5
                w-5
                shrink-0
                items-center
                justify-center

                rounded-full

                bg-[#f5e8b3]/60

                text-[#8c6818]
              "
            >
              <i
                className="
                  bi
                  bi-info
                  text-[9px]
                "
              />
            </span>

            <span>
              You can close this message or try loading
              the category details again.
            </span>

          </div>

        </div>


        {/* =================================================
            FOOTER
        ================================================= */}

        <footer
          className="
            relative z-10

            flex
            flex-col-reverse
            gap-2.5

            border-t
            border-[#e6e2d6]

            p-4

            min-[375px]:p-5

            sm:flex-row
            sm:justify-end
            sm:gap-3
            sm:px-6
            sm:py-5
          "
        >

          {/* ===============================================
              CLOSE
          ================================================ */}

          <button
            type="button"
            onClick={() => onClose?.()}
            disabled={isRetrying}
            className="
              inline-flex
              min-h-11
              w-full
              items-center
              justify-center
              gap-2

              rounded-xl

              border
              border-[#e6e2d6]

              bg-white

              px-5
              py-3

              text-sm
              font-bold

              text-[#17233c]

              transition-all
              duration-300

              hover:border-[#d4af37]/50
              hover:bg-[#f8f6ef]
              hover:text-[#071d49]

              active:scale-[0.98]

              disabled:cursor-not-allowed
              disabled:opacity-50

              focus:outline-none
              focus-visible:ring-2
              focus-visible:ring-[#d4af37]
              focus-visible:ring-offset-2

              sm:w-auto

              motion-reduce:transition-none
              motion-reduce:transform-none
            "
          >
            <i
              aria-hidden="true"
              className="bi bi-x-circle"
            />

            <span>
              Close
            </span>

          </button>


          {/* ===============================================
              RETRY
          ================================================ */}

          <button
            type="button"
            onClick={handleRetry}
            disabled={
              isRetrying ||
              typeof onRetry !== "function"
            }
            aria-busy={isRetrying}
            className="
              inline-flex
              min-h-11
              w-full
              items-center
              justify-center
              gap-2

              rounded-xl

              border
              border-[#071d49]

              bg-[#071d49]

              px-5
              py-3

              text-sm
              font-bold

              text-white

              shadow-[0_7px_20px_rgba(7,29,73,0.16)]

              transition-all
              duration-300

              hover:border-[#0b2c68]
              hover:bg-[#0b2c68]
              hover:text-[#d4af37]
              hover:shadow-[0_10px_25px_rgba(7,29,73,0.22)]

              active:scale-[0.98]

              disabled:cursor-not-allowed
              disabled:opacity-60

              focus:outline-none
              focus-visible:ring-2
              focus-visible:ring-[#d4af37]
              focus-visible:ring-offset-2

              sm:w-auto

              motion-reduce:transition-none
              motion-reduce:transform-none
            "
          >

            {isRetrying ? (
              <>
                <span
                  aria-hidden="true"
                  className="
                    h-4
                    w-4

                    animate-spin

                    rounded-full

                    border-2
                    border-white/30
                    border-t-[#d4af37]

                    motion-reduce:animate-none
                  "
                />

                <span>
                  Trying Again...
                </span>
              </>
            ) : (
              <>
                <i
                  aria-hidden="true"
                  className="
                    bi
                    bi-arrow-clockwise
                    transition-transform
                    duration-300

                    group-hover:rotate-180
                  "
                />

                <span>
                  Try Again
                </span>
              </>
            )}

          </button>

        </footer>


        {/* =================================================
            BOTTOM GOLD ACCENT
        ================================================= */}

        <div
          aria-hidden="true"
          className="
            h-0.5
            w-full

            bg-gradient-to-r
            from-transparent
            via-[#d4af37]
            to-transparent

            opacity-70
          "
        />

      </div>

    </div>
  );
};


export default CategoryDetailsErrorModal;