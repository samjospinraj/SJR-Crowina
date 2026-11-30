"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN LAYOUT

   FILE:
   src/dashboards/admin/AdminLayout.jsx

   COMPANIONS:
   src/dashboards/admin/components/AdminHeader.jsx
   src/dashboards/admin/components/AdminSidebar.jsx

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

   IMPORTANT — BREAKPOINT ALIGNMENT
   ---------------------------------------------------------
   The sidebar offset (xl:ml-[280px]) MUST match:
     • AdminHeader's hamburger visibility (lg:hidden or xl:hidden)
     • AdminSidebar's permanent-pane breakpoint (xl:translate-x-0)

   All three components use xl (1024px) as the boundary. If
   you change one, change all three. Otherwise the content
   column shifts by 280px at 768–1023px while no sidebar is
   actually rendered there.

   RESPONSIBILITIES
   ---------------------------------------------------------
   • Own sidebar open/close state (mobile drawer)
   • Own desktop rail collapse state (persisted)
   • Render ambient royal background (gold + navy orbs)
   • Render header, sidebar, main content, footer
   • ESC-to-close, body scroll lock, route-change auto-close,
     resize-to-desktop auto-close
   • Expose setBreadcrumb / setPageTitle via AdminLayoutContext
     so pages can push breadcrumbs into the header without
     prop-drilling

   PROVIDER OWNERSHIP — CRITICAL
   ---------------------------------------------------------
   DO NOT wrap this layout in <AdminProvider>. That is owned
   by <AdminProviderGate> in App.jsx, which wraps the entire
   /admin/* route tree. Mounting a second provider here
   would create two independent session trees and break
   session-expiry handling.

   CONTRACT WITH AdminRoutes
   ---------------------------------------------------------
   Mounted as a layout route:

       <Route element={<AdminLayout />}>
         <Route path="dashboard" element={<Dashboard />} />
         <Route path="sellers"   element={<Sellers />} />
         ...
       </Route>

   Removing <Outlet /> breaks every nested admin route.
========================================================= */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  Outlet,
  useLocation,
} from "react-router-dom";

import AdminSidebar from "./AdminSidebar";
import AdminHeader from "./AdminHeader";

/* =========================================================
   CONSTANTS
========================================================= */

/* Sidebar becomes permanent at xl (1024px). Below this, it
   behaves as a drawer. Must match AdminHeader + AdminSidebar. */
const DESKTOP_BREAKPOINT = 1024;

/* Width of the sidebar in expanded and rail mode. The main
   column's margin changes between these two values. */
const SIDEBAR_WIDTH_EXPANDED = 280;
const SIDEBAR_WIDTH_RAIL = 76;

/* Persisted preference key. */
const SIDEBAR_RAIL_KEY = "sjr.admin.sidebar.rail";

/* =========================================================
   LAYOUT CONTEXT
   ---------------------------------------------------------
   Pages can push a breadcrumb + page title into the header
   without prop-drilling. The header reads from this context.

   Usage from a page component:

       import { useAdminLayout } from "../../AdminLayout";

       useAdminLayout().setBreadcrumb([
         { label: "Sellers", to: "/admin/sellers" },
         { label: "Acme Co." },
       ]);

   The context is optional. Pages that don't use it still
   render, and the header falls back to a title derived
   from the current pathname.
========================================================= */

const AdminLayoutContext = createContext(null);

export function useAdminLayout() {
  const ctx = useContext(AdminLayoutContext);
  if (!ctx) {
    throw new Error(
      "useAdminLayout() must be used inside <AdminLayout>. " +
        "Only pages rendered via the admin <Outlet /> may call it."
    );
  }
  return ctx;
}

/* =========================================================
   SAFE LOCAL STORAGE
========================================================= */

function readSidebarRail() {
  try {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(SIDEBAR_RAIL_KEY) === "1";
  } catch {
    return false;
  }
}

function writeSidebarRail(value) {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(SIDEBAR_RAIL_KEY, value ? "1" : "0");
  } catch {
    /* ignore */
  }
}

/* =========================================================
   HELPERS
========================================================= */

/**
 * Derive a human-readable title from a pathname.
 *   /admin/dashboard          → "Dashboard"
 *   /admin/sellers            → "Sellers"
 *   /admin/audit-logs         → "Audit Logs"
 */
function deriveTitleFromPath(pathname) {
  const seg = String(pathname || "")
    .split("/")
    .filter(Boolean)
    .pop();

  if (!seg) return "Admin";

  return seg
    .split("-")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ");
}

/* =========================================================
   ADMIN LAYOUT
========================================================= */

export default function AdminLayout() {
  const location = useLocation();

  /* ---------------------------------------------------
     SIDEBAR STATE
     ---------------------------------------------------
     sidebarOpen         → mobile drawer (transient)
     sidebarRail         → desktop rail mode (persisted)
  --------------------------------------------------- */
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarRail, setSidebarRail] = useState(() =>
    readSidebarRail()
  );

  /* ---------------------------------------------------
     BREADCRUMB / TITLE
     ---------------------------------------------------
     Pages push these via useAdminLayout(). Reset on every
     route change so stale crumbs never leak.
  --------------------------------------------------- */
  const [breadcrumb, setBreadcrumbState] = useState([]);
  const [pageTitle, setPageTitle] = useState(null);

  useEffect(() => {
    setBreadcrumbState([]);
    setPageTitle(null);
    setSidebarOpen(false);
  }, [location.pathname, location.search, location.hash]);

  const setBreadcrumb = useCallback((crumbs) => {
    setBreadcrumbState(Array.isArray(crumbs) ? crumbs : []);
  }, []);

  const clearBreadcrumb = useCallback(() => {
    setBreadcrumbState([]);
  }, []);

  /* ---------------------------------------------------
     PAGE KEY (used to retrigger content reveal animation)
  --------------------------------------------------- */
  const pageKey = useMemo(
    () => `${location.pathname}${location.search}${location.hash}`,
    [location.pathname, location.search, location.hash]
  );

  /* ---------------------------------------------------
     DRAWER CONTROLS
  --------------------------------------------------- */
  const handleMenuClick = useCallback(() => {
    setSidebarOpen(true);
  }, []);

  const handleCloseSidebar = useCallback(() => {
    setSidebarOpen(false);
  }, []);

  /* ---------------------------------------------------
     RAIL TOGGLE
  --------------------------------------------------- */
  const handleToggleRail = useCallback(() => {
    setSidebarRail((prev) => {
      const next = !prev;
      writeSidebarRail(next);
      return next;
    });
  }, []);

  /* ---------------------------------------------------
     ESCAPE KEY
  --------------------------------------------------- */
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

  /* ---------------------------------------------------
     BODY SCROLL LOCK (below xl only, drawer open only)
  --------------------------------------------------- */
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

  /* ---------------------------------------------------
     AUTO-CLOSE DRAWER WHEN RESIZED TO DESKTOP
  --------------------------------------------------- */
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

  /* ---------------------------------------------------
     RESIZE SAFETY (in case media query listener is lost)
  --------------------------------------------------- */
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

  /* ---------------------------------------------------
     LAYOUT CONTEXT VALUE
  --------------------------------------------------- */
  const layoutContextValue = useMemo(
    () => ({
      setBreadcrumb,
      clearBreadcrumb,
      breadcrumb,
      pageTitle,
      setPageTitle,
      collapsed: sidebarRail,
      toggleCollapsed: handleToggleRail,
      openDrawer: handleMenuClick,
      closeDrawer: handleCloseSidebar,
      isDrawerOpen: sidebarOpen,
    }),
    [
      setBreadcrumb,
      clearBreadcrumb,
      breadcrumb,
      pageTitle,
      sidebarRail,
      handleToggleRail,
      handleMenuClick,
      handleCloseSidebar,
      sidebarOpen,
    ]
  );

  /* ---------------------------------------------------
     DERIVED TITLE
  --------------------------------------------------- */
  const derivedTitle =
    pageTitle || deriveTitleFromPath(location.pathname);

  /* ---------------------------------------------------
     MAIN COLUMN OFFSET
     ---------------------------------------------------
     Only applies at xl+. Below that, the sidebar is a
     drawer and the main column has no margin.
  --------------------------------------------------- */
  const mainOffsetStyle = {
    "--admin-sidebar-width": `${
      sidebarRail ? SIDEBAR_WIDTH_RAIL : SIDEBAR_WIDTH_EXPANDED
    }px`,
  };

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <AdminLayoutContext.Provider value={layoutContextValue}>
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
        style={mainOffsetStyle}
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
            aria-label="Close admin navigation"
            tabIndex={sidebarOpen ? 0 : -1}
            onClick={handleCloseSidebar}
            className="
              absolute inset-0 h-full w-full
              cursor-default border-0 bg-transparent p-0 outline-none
            "
          />
        </div>

        {/* ===================================================
            SIDEBAR
            ---------------------------------------------------
            Hidden below xl via transform; slides in when
            sidebarOpen. At xl+ it becomes a permanent pane
            and the rail/expanded width is driven by the
            `collapsed` prop.
        =================================================== */}

        <aside
          className={[
            "fixed",
            "inset-y-0",
            "left-0",
            "z-50",
            "flex",
            "shrink-0",
            "flex-col",
            "overflow-hidden",
            "border-r",
            "border-seller-border-light",
            "bg-seller-ivory",
            "shadow-[18px_0_60px_rgba(7,21,47,0.10)]",
            "transition-[transform,width]",
            "duration-300",
            "ease-[cubic-bezier(.22,1,.36,1)]",
            "motion-reduce:transition-none",
            sidebarOpen ? "translate-x-0" : "-translate-x-full",
            "xl:translate-x-0",
            "xl:shadow-[8px_0_35px_rgba(7,21,47,0.06)]",
          ].join(" ")}
          style={{
            width: sidebarRail
              ? `${SIDEBAR_WIDTH_RAIL}px`
              : `${SIDEBAR_WIDTH_EXPANDED}px`,
            maxWidth: "calc(100vw - 14px)",
          }}
          aria-label="Admin navigation"
        >
          <AdminSidebar
            collapsed={sidebarRail}
            onToggleCollapsed={handleToggleRail}
            onNavigate={handleCloseSidebar}
            variant="desktop"
          />
        </aside>

        {/* ===================================================
            MAIN APPLICATION AREA
        =================================================== */}

        <div
          className="
            relative flex min-h-dvh min-w-0 flex-1 flex-col
            transition-[margin] duration-300 ease-out
            motion-reduce:transition-none
          "
          style={{
            /* Only offset at xl+. Below that the sidebar is
               a drawer and the main column has no margin. */
            marginLeft: "0px",
          }}
        >
          {/* Track the sidebar offset only at xl+ via CSS var. */}
          <style>{`
            @media (min-width: ${DESKTOP_BREAKPOINT}px) {
              .admin-main-offset {
                margin-left: var(--admin-sidebar-width);
              }
            }
          `}</style>

          <div className="admin-main-offset contents" />

          {/* Wrapper that actually takes the offset. */}
          <div className="admin-main-offset flex min-h-dvh min-w-0 flex-1 flex-col">
            {/* =================================================
                ROYAL AMBIENT BACKGROUND
            ================================================= */}

            <div
              aria-hidden="true"
              className="
                pointer-events-none absolute inset-x-0 top-0 z-0
                h-[360px] overflow-hidden
                sm:h-[420px]
                lg:h-[480px]
                2xl:h-[540px]
                4xl:h-[620px]
              "
            >
              {/* GOLD ORB */}
              <div
                className="
                  absolute -left-28 -top-28 h-64 w-64
                  rounded-full bg-seller-gold/10 blur-3xl
                  sm:h-72 sm:w-72
                  lg:h-80 lg:w-80
                  motion-safe:animate-seller-bg-one
                  motion-reduce:animate-none
                "
              />

              {/* NAVY ORB */}
              <div
                className="
                  absolute -right-28 top-12 h-72 w-72
                  rounded-full bg-seller-navy/5 blur-3xl
                  sm:h-80 sm:w-80
                  lg:h-96 lg:w-96
                  motion-safe:animate-seller-bg-two
                  motion-reduce:animate-none
                "
              />

              {/* CENTER GOLD ORB */}
              <div
                className="
                  absolute left-1/2 top-32 h-40 w-40
                  -translate-x-1/2 rounded-full
                  bg-seller-gold/5 blur-3xl
                  sm:h-52 sm:w-52
                  lg:h-64 lg:w-64
                  motion-safe:animate-seller-bg-pulse
                  motion-reduce:animate-none
                "
              />

              {/* FINE ROYAL GRID */}
              <div
                className="
                  absolute inset-0 opacity-30 sm:opacity-40
                  [mask-image:linear-gradient(to_bottom,black_0%,black_35%,transparent_100%)]
                "
              >
                <div className="h-full w-full seller-grid-background" />
              </div>

              {/* BOTTOM FADE */}
              <div
                className="
                  absolute inset-x-0 bottom-0 h-32
                  bg-gradient-to-b from-transparent to-seller-cream
                "
              />
            </div>

            {/* =================================================
                HEADER
            ================================================= */}

            <div className="relative z-30 shrink-0">
              <AdminHeader
                title={derivedTitle}
                breadcrumb={breadcrumb}
                sidebarOpen={sidebarOpen}
                onMenuClick={handleMenuClick}
                onCloseSidebar={handleCloseSidebar}
                collapsed={sidebarRail}
                onToggleCollapsed={handleToggleRail}
              />
            </div>

            {/* =================================================
                PAGE CONTENT
            ================================================= */}

            <main className="relative z-10 min-w-0 flex-1 bg-transparent">
              <div
                key={pageKey}
                className="
                  mx-auto flex min-h-full w-full max-w-[2200px]
                  min-w-0 flex-col

                  px-3 py-4

                  min-[360px]:px-4 min-[360px]:py-5
                  min-[375px]:px-4

                  sm:px-5 sm:py-6
                  md:px-6 md:py-7
                  lg:px-8 lg:py-8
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
                relative z-10 shrink-0 border-t
                border-seller-border-light
                bg-white/85 backdrop-blur-md
              "
            >
              <div
                className="
                  mx-auto flex w-full max-w-[2200px] flex-col gap-2

                  px-3 py-4

                  min-[360px]:px-4

                  sm:flex-row sm:items-center sm:justify-between
                  sm:gap-4 sm:px-5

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
                    m-0 max-w-full break-words text-center
                    text-[11px] leading-5 text-seller-muted
                    min-[375px]:text-xs
                    sm:text-left
                  "
                >
                  © {new Date().getFullYear()} SJR CROWNIA.
                  All rights reserved.
                </p>

                {/* ROYAL ADMIN LABEL */}
                <div
                  className="
                    flex items-center justify-center gap-2
                    text-center
                    sm:justify-end sm:text-right
                  "
                >
                  <span
                    aria-hidden="true"
                    className="
                      h-1.5 w-1.5 shrink-0 rounded-full bg-seller-gold
                      shadow-[0_0_10px_rgba(212,175,55,0.55)]
                      motion-safe:animate-seller-pulse-soft
                      motion-reduce:animate-none
                    "
                  />
                  <p
                    className="
                      m-0 text-[11px] font-semibold tracking-wide
                      text-seller-gold-deep
                      min-[375px]:text-xs
                    "
                  >
                    Royal Admin Console
                  </p>
                </div>
              </div>
            </footer>
          </div>
        </div>
      </div>
    </AdminLayoutContext.Provider>
  );
}

AdminLayout.displayName = "AdminLayout";