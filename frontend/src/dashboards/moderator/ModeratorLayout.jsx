"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR LAYOUT (2026 Edition)

   FILE:
   src/layouts/moderator/ModeratorLayout.jsx

   RESPONSIBILITY
   ---------------------------------------------------------
   • Wraps every /moderator/* page inside the dashboard shell
   • Renders <ModeratorSidebar /> + <ModeratorHeader />
   • Owns the mobile drawer open/close state
   • Owns the command-palette open/close state
   • Redirects unauthenticated moderators to the login page
   • Shows a full-page splash while the auth slice hydrates
   • Animates route transitions between child pages

   DESIGN SYSTEM
   ---------------------------------------------------------
   • Floating layout structure (sidebar and header have margins).
   • Soft radial mesh background.
   • Fluid transitions and route animations.

   BREAKPOINTS (from src/index.css @theme)
   ---------------------------------------------------------
   2xs 320  xs 360  sm 375  smd 480  md 640
   lg  768  xl 1024 2xl 1280 3xl 1536 4xl 1920
   5xl 2560 6xl 3840

   Sidebar transition:
   • < lg (768)  → off-canvas drawer
   • lg–xl (768–1024) → 80px rail
   • ≥ xl (1024) → 280px expanded
========================================================= */

import React, {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";

import ModeratorSidebar from "./ModeratorSidebar";
import ModeratorHeader from "./ModeratorHeader";
import CommandPalette from "./CommandPalette";
import { useModerator } from "../../contexts/moderator/ModeratorContext";

/* =========================================================
   CONSTANTS
========================================================= */

const NOTIFICATIONS_EMPTY = Object.freeze([]);

/* =========================================================
   BODY SCROLL LOCK (ref-counted, StrictMode-safe)
=========================================================
   Multiple components may want to lock scroll. A shared
   counter prevents the "restore wins last" bug where two
   locks fight each other.
========================================================= */

let lockCount = 0;
let savedOverflow = "";

function lockBodyScroll() {
  if (typeof document === "undefined") return;
  lockCount += 1;
  if (lockCount === 1) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
}

function unlockBodyScroll() {
  if (typeof document === "undefined") return;
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount === 0) {
    document.body.style.overflow = savedOverflow;
    savedOverflow = "";
  }
}

/* =========================================================
   SPLASH (shown while the auth slice hydrates)
========================================================= */

function ModeratorAuthSplash() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="
        flex min-h-dvh min-h-screen items-center justify-center
        bg-[#09152b] seller-safe-x seller-safe-top seller-safe-bottom
      "
    >
      <div className="flex flex-col items-center gap-5 animate-seller-fade-in">
        <span
          aria-hidden="true"
          className="
            flex h-16 w-16 items-center justify-center rounded-2xl
            bg-gradient-to-br from-seller-navy-light to-seller-navy-deep
            text-seller-gold font-black text-xl
            ring-1 ring-white/10
            animate-seller-logo-glow
          "
        >
          SJR
        </span>
        <div className="text-center">
          <p className="text-sm font-bold tracking-wide text-white">
            Loading Moderator Console
          </p>
          <p className="mt-1 text-xs font-medium text-slate-400">
            Verifying secure session…
          </p>
        </div>
        <div
          aria-hidden="true"
          className="h-1 w-36 overflow-hidden rounded-full bg-white/10"
        >
          <span
            className="
              block h-full w-1/2 rounded-full
              bg-seller-gold shadow-[0_0_10px_rgba(212,175,55,0.5)]
              animate-loading-bar
            "
          />
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   LAYOUT MAIN
========================================================= */

export default function ModeratorLayout() {
  const navigate = useNavigate();
  const location = useLocation();

  const { isReady, hydrated, isPending, logout } = useModerator();

  /* ---- shell state ---- */
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  // Delay-mount the palette until first open so it isn't part
  // of the first-paint tree on every route.
  const [paletteMounted, setPaletteMounted] = useState(false);

  /* ---- a11y ids ---- */
  const mainId = useId();
  const mainLabelId = useId();

  /* ---- stable ref to captured search/hash at redirect time ---- */
  const locationRef = useRef(location);
  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  /* ---------------------------------------------------------
     Notifications placeholder.
     Wire `notifications` to your slice when ready.
  --------------------------------------------------------- */
  const notifications = NOTIFICATIONS_EMPTY;
  const handleMarkAllRead = useCallback(() => {
    /* no-op placeholder — wire to your notifications slice */
  }, []);

  /* ---------------------------------------------------------
     Auth redirect. Only runs when the auth state changes,
     not on every location change (re-runs are wasteful and
     can cause a flash if `isReady` briefly flips).
  --------------------------------------------------------- */
  useEffect(() => {
    if (!hydrated) return;
    if (isReady) return;
    if (isPending) return;

    const { pathname, search } = locationRef.current;
    const next = encodeURIComponent(pathname + search);
    navigate(`/moderator/login?next=${next}`, { replace: true });
  }, [hydrated, isReady, isPending, navigate]);

  /* ---------------------------------------------------------
     Open the command palette (mount on first use).
  --------------------------------------------------------- */
  const openCommandPalette = useCallback(() => {
    setPaletteMounted(true);
    setCommandPaletteOpen(true);
  }, []);

  /* ---------------------------------------------------------
     Close the drawer on route change.
  --------------------------------------------------------- */
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  /* ---------------------------------------------------------
     Lock body scroll when the drawer is open (mobile only).
     Desktop rail shouldn't lock — `drawerOpen` is only
     meaningful below xl (1024px).
  --------------------------------------------------------- */
  useEffect(() => {
    if (!drawerOpen) return undefined;

    const isDesktop = window.matchMedia("(min-width: 1024px)").matches;
    if (isDesktop) return undefined;

    lockBodyScroll();
    return () => unlockBodyScroll();
  }, [drawerOpen]);

  /* ---------------------------------------------------------
     Reset scroll on route change (pathname only — query
     changes for filters should preserve scroll).
  --------------------------------------------------------- */
  useEffect(() => {
    const el = document.getElementById(mainId);
    if (el) el.scrollTo?.({ top: 0 });
    // Also reset window scroll for layouts that don't scroll
    // inside main.
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  /* ---------------------------------------------------------
     Sign out — navigate after the thunk resolves.
  --------------------------------------------------------- */
  const handleSignOut = useCallback(async () => {
    try {
      await logout();
    } catch {
      /* errors land in the slice; still navigate */
    }
    const next = encodeURIComponent("/moderator");
    navigate(`/moderator/login?next=${next}`, { replace: true });
  }, [logout, navigate]);

  /* ---------------------------------------------------------
     Splash screens
  --------------------------------------------------------- */
  if (!hydrated) {
    return <ModeratorAuthSplash />;
  }

  if (!isReady && !isPending) {
    return <ModeratorAuthSplash />;
  }

  return (
    <div className="relative flex min-h-dvh min-h-screen bg-seller-cream font-sans selection:bg-seller-gold/30 selection:text-seller-navy-deep">
      {/* ------------------------------------------------------- */}
      {/* Skip link — a11y: keyboard users can leap past the       */}
      {/* 10-item sidebar to the main content.                     */}
      {/* ------------------------------------------------------- */}
      <a
        href={`#${mainId}`}
        className="
          sr-only focus:not-sr-only
          focus:absolute focus:left-4 focus:top-4 focus:z-[100]
          focus:inline-flex focus:items-center focus:gap-2
          focus:rounded-xl focus:bg-seller-navy focus:px-4 focus:py-2.5
          focus:text-sm focus:font-bold focus:text-white
          focus:shadow-lg focus:ring-2 focus:ring-seller-gold
          focus:outline-none
        "
      >
        Skip to content
      </a>

      {/* Abstract Background Mesh (2026 aesthetic) — subtle, non-blocking */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-[20%] -right-[10%] h-[60vh] w-[60vw] rounded-full bg-seller-navy/[0.04] blur-[120px]" />
        <div className="absolute -bottom-[20%] -left-[10%] h-[60vh] w-[60vw] rounded-full bg-seller-gold/[0.05] blur-[120px]" />
      </div>

      {/* --------------------------------------------------- */}
      {/* SIDEBAR                                             */}
      {/* --------------------------------------------------- */}
      <ModeratorSidebar
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        activeRoute={location.pathname}
        onNavigate={() => setDrawerOpen(false)}
      />

      {/* --------------------------------------------------- */}
      {/* MAIN COLUMN                                         */}
      {/* --------------------------------------------------- */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* ---------- TOP BAR ---------- */}
        <ModeratorHeader
          onOpenSidebar={() => setDrawerOpen(true)}
          onOpenSearch={openCommandPalette}
          notifications={notifications}
          onMarkAllRead={handleMarkAllRead}
          onNavigate={() => {
            setDrawerOpen(false);
            setCommandPaletteOpen(false);
          }}
        />

        {/* ---------- PAGE CONTENT ---------- */}
        <main
          id={mainId}
          aria-labelledby={mainLabelId}
          aria-busy={false}
          className="
            flex-1 w-full mx-auto
            px-3 pb-10 pt-2
            2xs:px-3
            xs:px-3.5
            sm:px-4
            smd:px-5
            md:px-6
            lg:px-7 lg:pt-3
            xl:px-8 xl:pt-4
            2xl:px-10
            3xl:px-12 3xl:max-w-[1800px]
            4xl:px-16 4xl:max-w-[2200px]
            max-w-[1600px]
          "
        >
          {/* Route transition wrapper — fade-up via themed keyframe */}
          <div
            key={location.pathname}
            className="animate-seller-content-reveal"
          >
            <Outlet />
          </div>
        </main>
      </div>

      {/* --------------------------------------------------- */}
      {/* COMMAND PALETTE (⌘K / Ctrl+K)                       */}
      {/* --------------------------------------------------- */}
      {paletteMounted && (
        <CommandPalette
          open={commandPaletteOpen}
          onClose={() => setCommandPaletteOpen(false)}
        />
      )}
    </div>
  );
}