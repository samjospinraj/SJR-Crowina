"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER LAYOUT

   FILE:
   src/components/seller/layout/SellerLayout.jsx

   COMPANIONS:
   src/components/seller/layout/SellerHeader.jsx
   src/components/seller/layout/SellerSidebar.jsx

   BREAKPOINT CONTRACT (from src/index.css @theme)
   ---------------------------------------------------------
     2xs  320px
     xs   360px
     sm   375px
     smd  480px
     md   640px
     lg   768px   ← tablet: sidebar still a drawer
     xl   1024px  ← true desktop: sidebar locks in
     2xl  1280px
     3xl  1536px
     4xl  1920px
     5xl  2560px

   IMPORTANT
   ---------------------------------------------------------
   The sidebar offset (lg:ml-[280px] in the old file) is now
   xl:ml-[280px], matching SellerHeader.xl:hidden on the
   hamburger and SellerSidebar.xl:translate-x-0 on the pane.

   All three components MUST agree on 1024px. Otherwise the
   content shifts by 280px at 768–1023px while no sidebar
   is actually rendered there.

   RESPONSIBILITIES
   ---------------------------------------------------------
   • Owns sidebar open/close state
   • Renders ambient royal background (gold + navy orbs)
   • Renders header, sidebar, main content, footer
   • Handles ESC-to-close, body scroll lock, route-change
     auto-close, and resize-to-desktop auto-close
   • Provides royal background + grid decor
========================================================= */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  Outlet,
  useLocation,
} from "react-router-dom";

import SellerSidebar from "./SellerSidebar";
import SellerHeader from "./SellerHeader";
import { useSeller } from "../../contexts/seller/SellerContext";
import { useSocket } from "../../contexts/socket/SocketProvider";

/* =========================================================
   CONSTANTS
========================================================= */

/* Sidebar becomes permanent at xl (1024px). Below this, it
   behaves as a drawer. Must match SellerHeader + SellerSidebar. */
const DESKTOP_BREAKPOINT = 1024;

/* =========================================================
   SELLER LAYOUT
========================================================= */

const SellerLayout = () => {
  const location = useLocation();
  const { token, loading: sellerAuthLoading } = useSeller();
  const { connect: connectSocket } = useSocket();

  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (sellerAuthLoading || !token) return;
    connectSocket(token);
  }, [sellerAuthLoading, token, location.pathname, connectSocket]);

  /* =======================================================
     PAGE KEY (used to retrigger content reveal animation)
  ======================================================= */

  const pageKey = useMemo(() => {
    return `${location.pathname}${location.search}${location.hash}`;
  }, [
    location.pathname,
    location.search,
    location.hash,
  ]);

  /* =======================================================
     OPEN SIDEBAR
  ======================================================= */

  const handleMenuClick = useCallback(() => {
    setSidebarOpen(true);
  }, []);

  /* =======================================================
     CLOSE SIDEBAR
  ======================================================= */

  const handleCloseSidebar = useCallback(() => {
    setSidebarOpen(false);
  }, []);

  /* =======================================================
     CLOSE SIDEBAR AFTER ROUTE CHANGE
  ======================================================= */

  useEffect(() => {
    setSidebarOpen(false);
  }, [
    location.pathname,
    location.search,
    location.hash,
  ]);

  /* =======================================================
     ESCAPE KEY
  ======================================================= */

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      setSidebarOpen(false);
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  /* =======================================================
     BODY SCROLL LOCK (below xl only)
  ======================================================= */

  useEffect(() => {
    if (typeof document === "undefined") return undefined;

    if (!sidebarOpen) {
      document.body.style.overflow = "";
      return undefined;
    }

    if (
      typeof window !== "undefined" &&
      window.innerWidth < DESKTOP_BREAKPOINT
    ) {
      document.body.style.overflow = "hidden";
    }

    return () => {
      document.body.style.overflow = "";
    };
  }, [sidebarOpen]);

  /* =======================================================
     AUTO-CLOSE SIDEBAR WHEN RESIZED TO DESKTOP
  ======================================================= */

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return undefined;
    }

    const mediaQuery = window.matchMedia(
      `(min-width: ${DESKTOP_BREAKPOINT}px)`
    );

    const handleMediaChange = (event) => {
      if (event.matches) {
        setSidebarOpen(false);
      }
    };

    if (mediaQuery.matches) {
      setSidebarOpen(false);
    }

    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", handleMediaChange);

      return () => {
        mediaQuery.removeEventListener("change", handleMediaChange);
      };
    }

    mediaQuery.addListener(handleMediaChange);

    return () => {
      mediaQuery.removeListener(handleMediaChange);
    };
  }, []);

  /* =======================================================
     RESIZE SAFETY (in case media query listener is lost)
  ======================================================= */

  useEffect(() => {
    if (!sidebarOpen) return undefined;

    const handleResize = () => {
      if (window.innerWidth >= DESKTOP_BREAKPOINT) {
        setSidebarOpen(false);
      }
    };

    window.addEventListener("resize", handleResize, { passive: true });

    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, [sidebarOpen]);

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div
      className="
        relative
        flex
        min-h-dvh
        w-full
        min-w-0
        overflow-x-clip
        bg-seller-cream
        text-seller-text
        selection:bg-seller-gold-100
        selection:text-seller-navy
      "
    >
      {/* ===================================================
          MOBILE / TABLET BACKDROP (below xl)
      =================================================== */}

      <div
        aria-hidden={!sidebarOpen}
        className={[
          "fixed",
          "inset-0",
          "z-40",
          "bg-seller-navy-deep/55",
          "backdrop-blur-[2px]",
          "transition-all",
          "duration-300",
          "ease-out",
          "xl:hidden",
          sidebarOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0",
          "motion-reduce:transition-none",
        ].join(" ")}
      >
        <button
          type="button"
          aria-label="Close seller navigation"
          tabIndex={sidebarOpen ? 0 : -1}
          onClick={handleCloseSidebar}
          className="
            absolute
            inset-0
            h-full
            w-full
            cursor-default
            border-0
            bg-transparent
            p-0
            outline-none
          "
        />
      </div>

      {/* ===================================================
          SIDEBAR
      =================================================== */}

      <SellerSidebar
        open={sidebarOpen}
        onClose={handleCloseSidebar}
      />

      {/* ===================================================
          MAIN APPLICATION AREA
      =================================================== */}

      <div
        className="
          relative
          flex
          min-h-dvh
          min-w-0
          flex-1
          flex-col

          xl:ml-[280px]
        "
      >
        {/* =================================================
            ROYAL AMBIENT BACKGROUND
        ================================================= */}

        <div
          aria-hidden="true"
          className="
            pointer-events-none
            absolute
            inset-x-0
            top-0
            z-0
            h-[360px]
            overflow-hidden

            sm:h-[420px]

            lg:h-[480px]

            2xl:h-[540px]

            4xl:h-[620px]
          "
        >
          {/* GOLD ORB */}
          <div
            className="
              absolute
              -left-28
              -top-28
              h-64
              w-64
              rounded-full
              bg-seller-gold/10
              blur-3xl

              sm:h-72
              sm:w-72

              lg:h-80
              lg:w-80

              motion-safe:animate-seller-bg-one
              motion-reduce:animate-none
            "
          />

          {/* NAVY ORB */}
          <div
            className="
              absolute
              -right-28
              top-12
              h-72
              w-72
              rounded-full
              bg-seller-navy/5
              blur-3xl

              sm:h-80
              sm:w-80

              lg:h-96
              lg:w-96

              motion-safe:animate-seller-bg-two
              motion-reduce:animate-none
            "
          />

          {/* CENTER GOLD ORB */}
          <div
            className="
              absolute
              left-1/2
              top-32
              h-40
              w-40
              -translate-x-1/2
              rounded-full
              bg-seller-gold/5
              blur-3xl

              sm:h-52
              sm:w-52

              lg:h-64
              lg:w-64

              motion-safe:animate-seller-bg-pulse
              motion-reduce:animate-none
            "
          />

          {/* FINE ROYAL GRID */}
          <div
            className="
              absolute
              inset-0
              opacity-30

              sm:opacity-40

              [mask-image:linear-gradient(to_bottom,black_0%,black_35%,transparent_100%)]
            "
          >
            <div
              className="
                h-full
                w-full
                seller-grid-background
              "
            />
          </div>

          {/* BOTTOM FADE */}
          <div
            className="
              absolute
              inset-x-0
              bottom-0
              h-32
              bg-gradient-to-b
              from-transparent
              to-seller-cream
            "
          />
        </div>

        {/* =================================================
            HEADER
        ================================================= */}

        <div
          className="
            relative
            z-30
            shrink-0
          "
        >
          <SellerHeader
            sidebarOpen={sidebarOpen}
            onMenuClick={handleMenuClick}
            onCloseSidebar={handleCloseSidebar}
          />
        </div>

        {/* =================================================
            PAGE CONTENT
        ================================================= */}

        <main
          className="
            relative
            z-10
            min-w-0
            flex-1
            bg-transparent
          "
        >
          <div
            key={pageKey}
            className="
              mx-auto
              flex
              min-h-full
              w-full
              max-w-[2200px]
              min-w-0
              flex-col

              px-3
              py-4

              min-[360px]:px-4
              min-[360px]:py-5

              min-[375px]:px-4

              sm:px-5
              sm:py-6

              md:px-6
              md:py-7

              lg:px-8
              lg:py-8

              xl:px-10

              2xl:px-12

              3xl:px-14

              4xl:px-20

              5xl:px-24

              motion-safe:animate-seller-content-reveal
              motion-reduce:animate-none
            "
          >
            <Outlet />
          </div>
        </main>

        {/* =================================================
            FOOTER
        ================================================= */}

        <footer
          className="
            relative
            z-10
            shrink-0
            border-t
            border-seller-border-light
            bg-white/85
            backdrop-blur-md
          "
        >
          <div
            className="
              mx-auto
              flex
              w-full
              max-w-[2200px]
              flex-col
              gap-2

              px-3
              py-4

              min-[360px]:px-4

              sm:flex-row
              sm:items-center
              sm:justify-between
              sm:gap-4
              sm:px-5

              md:px-6

              lg:px-8

              xl:px-10

              2xl:px-12

              3xl:px-14

              4xl:px-20

              5xl:px-24
            "
          >
            {/* COPYRIGHT */}
            <p
              className="
                m-0
                max-w-full
                break-words
                text-center
                text-[11px]
                leading-5
                text-seller-muted

                min-[375px]:text-xs

                sm:text-left
              "
            >
              © {new Date().getFullYear()} SJR CROWNIA.
              All rights reserved.
            </p>

            {/* ROYAL EXPERIENCE LABEL */}
            <div
              className="
                flex
                items-center
                justify-center
                gap-2
                text-center

                sm:justify-end
                sm:text-right
              "
            >
              <span
                aria-hidden="true"
                className="
                  h-1.5
                  w-1.5
                  shrink-0
                  rounded-full
                  bg-seller-gold
                  shadow-[0_0_10px_rgba(212,175,55,0.55)]
                  motion-safe:animate-seller-pulse-soft
                  motion-reduce:animate-none
                "
              />

              <p
                className="
                  m-0
                  text-[11px]
                  font-semibold
                  tracking-wide
                  text-seller-gold-deep

                  min-[375px]:text-xs
                "
              >
                Royal Seller Experience
              </p>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default SellerLayout;