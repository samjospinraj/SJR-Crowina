"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR COMMAND PALETTE (2026 Edition)

   FILE:
   src/components/moderator/CommandPalette.jsx

   DESIGN SYSTEM
   ---------------------------------------------------------
   • Floating Glassmorphism (matching Sidebar/Header).
   • Buttery-smooth entrance/exit animations (theme tokens).
   • Deep shadow and elegant royal-navy contrast.
   • Fully keyboard accessible (Up, Down, Enter, Esc, Tab).
   • Body scroll lock + focus trap while open.
   • Focus restored to the previously-focused element on close.

   RESPONSIVE (src/index.css @theme)
   ---------------------------------------------------------
   2xs 320 · xs 360 · sm 375 · smd 480 · md 640
   lg 768 · xl 1024 · 2xl 1280 · 3xl 1536 · 4xl 1920

   Panel width: max-w-[calc(100vw-2rem)] on tiny, lg up to max-w-xl
   Panel height: capped at 100dvh-2rem, list scrolls internally.
========================================================= */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";

/* =========================================================
   ROUTES
========================================================= */

const ROUTES = [
  { label: "Dashboard", to: "/moderator", keywords: "home overview", icon: "grid" },
  { label: "Sellers", to: "/moderator/sellers", keywords: "vendors merchants", icon: "users" },
  { label: "Products", to: "/moderator/products", keywords: "listings items", icon: "box" },
  { label: "Categories", to: "/moderator/categories", keywords: "taxonomy", icon: "layers" },
  { label: "Orders", to: "/moderator/orders", keywords: "purchases", icon: "shopping-bag" },
  { label: "Reviews", to: "/moderator/reviews", keywords: "ratings feedback", icon: "star" },
  { label: "Audit Log", to: "/moderator/audit", keywords: "history events", icon: "file-text" },
];

/* =========================================================
   ICONS
========================================================= */

function IconSearch({ className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function IconCornerDownLeft({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M9 10l-5 5 5 5" />
      <path d="M20 4v7a4 4 0 0 1-4 4H4" />
    </svg>
  );
}

function ItemIcon({ name, className = "h-4 w-4" }) {
  const paths = {
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
      </>
    ),
    users: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
        <circle cx="17.5" cy="9.5" r="2.5" />
        <path d="M15 20a5 5 0 0 1 6.5-4.7" />
      </>
    ),
    box: (
      <>
        <path d="M3 7.5 12 3l9 4.5-9 4.5-9-4.5Z" />
        <path d="M3 7.5V17l9 4.5V12" />
        <path d="M21 7.5V17l-9 4.5" />
      </>
    ),
    layers: (
      <>
        <path d="M12 3 3 7.5l9 4.5 9-4.5L12 3Z" />
        <path d="m3 12 9 4.5 9-4.5" />
        <path d="m3 16.5 9 4.5 9-4.5" />
      </>
    ),
    "shopping-bag": (
      <>
        <path d="M6 4h12l1.5 3H4.5L6 4Z" />
        <path d="M4.5 7v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7" />
        <path d="M9 11h6" />
      </>
    ),
    star: (
      <path d="M12 3.5 14.7 9l6 .9-4.35 4.25 1.03 6L12 17.3 6.6 20.2l1.03-6L3.3 9.9l6-.9L12 3.5Z" />
    ),
    "file-text": (
      <>
        <path d="M6 3h9l5 5v13H6z" />
        <path d="M15 3v5h5" />
        <path d="M9 13h6M9 17h6" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {paths[name] || paths.grid}
    </svg>
  );
}

/* =========================================================
   BODY SCROLL LOCK (ref-counted, StrictMode-safe)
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
   HELPERS
========================================================= */

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input, textarea, select, [tabindex]:not([tabindex="-1"])';

function trapFocusIn(container, event) {
  if (!container || event.key !== "Tab") return;
  const nodes = container.querySelectorAll(FOCUSABLE_SELECTOR);
  if (nodes.length === 0) return;
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  const active = document.activeElement;

  if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

/* =========================================================
   COMPONENT
========================================================= */

export default function CommandPalette({ open, onClose }) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [isVisible, setIsVisible] = useState(false);

  const navigate = useNavigate();
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const restoreFocusRef = useRef(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ROUTES;
    return ROUTES.filter((r) =>
      `${r.label} ${r.keywords || ""}`.toLowerCase().includes(q)
    );
  }, [query]);

  /* ---------------------------------------------------------
     Mount / unmount lifecycle
     - On open: mount → next frame add "in" class → focus input
     - On close: remove "in" class → unmount after transition
  --------------------------------------------------------- */
  useEffect(() => {
    if (open) {
      // Save the currently focused element to restore on close.
      restoreFocusRef.current =
        typeof document !== "undefined" ? document.activeElement : null;

      setIsVisible(true);
      lockBodyScroll();

      // Focus after the next paint so the panel is laid out.
      const raf = requestAnimationFrame(() => {
        inputRef.current?.focus({ preventScroll: true });
      });
      return () => {
        cancelAnimationFrame(raf);
        unlockBodyScroll();
      };
    }

    // Closing: clear input state and fade out.
    setQuery("");
    setActiveIndex(0);

    const panel = panelRef.current;
    if (!panel) {
      setIsVisible(false);
      return undefined;
    }

    const onEnd = (e) => {
      if (e.target === panel && e.propertyName === "opacity") {
        setIsVisible(false);
      }
    };
    panel.addEventListener("transitionend", onEnd);

    // Fallback in case the transitionend event is dropped.
    const fallback = window.setTimeout(() => setIsVisible(false), 320);

    return () => {
      panel.removeEventListener("transitionend", onEnd);
      window.clearTimeout(fallback);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  /* ---------------------------------------------------------
     Clamp activeIndex when the filtered list shrinks.
  --------------------------------------------------------- */
  useEffect(() => {
    setActiveIndex((i) => {
      if (matches.length === 0) return 0;
      return Math.min(i, matches.length - 1);
    });
  }, [matches]);

  /* ---------------------------------------------------------
     Keep the active row scrolled into view.
  --------------------------------------------------------- */
  useEffect(() => {
    if (!open || matches.length === 0) return;
    const el = listRef.current?.querySelector(
      `[data-cmd-index="${activeIndex}"]`
    );
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, matches.length, open]);

  /* ---------------------------------------------------------
     Global key handling while open.
  --------------------------------------------------------- */
  useEffect(() => {
    if (!open) return undefined;

    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose?.();
        return;
      }

      if (e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        setActiveIndex((i) => Math.min(i + 1, Math.max(matches.length - 1, 0)));
        return;
      }

      if (e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        setActiveIndex((i) => Math.max(i - 1, 0));
        return;
      }

      if (e.key === "Home") {
        e.preventDefault();
        setActiveIndex(0);
        return;
      }

      if (e.key === "End") {
        e.preventDefault();
        setActiveIndex(Math.max(matches.length - 1, 0));
        return;
      }

      if (e.key === "Enter" && matches[activeIndex]) {
        e.preventDefault();
        e.stopPropagation();
        onClose?.();
        navigate(matches[activeIndex].to);
        return;
      }

      // Trap Tab within the palette.
      if (e.key === "Tab") {
        trapFocusIn(panelRef.current, e);
      }
    };

    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, matches, activeIndex, navigate, onClose]);

  /* ---------------------------------------------------------
     Restore focus when fully closed.
  --------------------------------------------------------- */
  useEffect(() => {
    if (isVisible) return;
    const el = restoreFocusRef.current;
    if (el && typeof el.focus === "function") {
      // Defer to next frame — avoids focus stealing from a
      // route change triggered by the palette's Enter handler.
      const t = window.setTimeout(() => el.focus({ preventScroll: true }), 0);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [isVisible]);

  if (!open && !isVisible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onMouseDown={(e) => {
        // Close only when the backdrop itself is pressed,
        // not when a drag ends over it.
        if (e.target === e.currentTarget) onClose?.();
      }}
      className={`
        fixed inset-0 z-[100] flex items-start justify-center
        px-3 smd:px-4 pt-4 smd:pt-[10vh] md:pt-[12vh]
        bg-seller-navy-deep/45 backdrop-blur-sm
        transition-opacity duration-200
        ${open ? "opacity-100" : "opacity-0 pointer-events-none"}
      `}
    >
      <div
        ref={panelRef}
        role="document"
        className={`
          flex w-full max-w-[calc(100vw-1.5rem)] smd:max-w-[480px] md:max-w-lg lg:max-w-xl
          max-h-[calc(100dvh-2rem)] flex-col overflow-hidden
          rounded-2xl border border-white/60
          bg-white/95 backdrop-blur-xl
          shadow-seller-modal ring-1 ring-black/5
          transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] origin-top
          ${open
            ? "opacity-100 translate-y-0 scale-100"
            : "opacity-0 -translate-y-3 scale-[0.97]"}
        `}
      >
        {/* Search Input Area */}
        <div className="flex shrink-0 items-center gap-3 border-b border-seller-border-light px-4 py-3.5 smd:px-5 smd:py-4">
          <IconSearch className="h-5 w-5 shrink-0 text-seller-gold-deep" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Jump to page…"
            aria-label="Search pages"
            aria-autocomplete="list"
            aria-controls="command-palette-results"
            aria-activedescendant={
              matches[activeIndex] ? `cmd-item-${activeIndex}` : undefined
            }
            className="flex-1 bg-transparent text-sm font-medium text-seller-text outline-none placeholder:text-seller-text-faint"
          />
          <kbd className="hidden smd:inline-flex items-center justify-center rounded-md border border-seller-border bg-seller-surface-muted px-2 py-1 text-[10px] font-bold text-seller-text-light">
            Esc
          </kbd>
        </div>

        {/* Results List */}
        <ul
          id="command-palette-results"
          ref={listRef}
          role="listbox"
          aria-label="Pages"
          className="min-h-0 flex-1 overflow-y-auto p-2 seller-scrollable"
        >
          {matches.length === 0 ? (
            <li
              role="option"
              aria-selected="false"
              aria-disabled="true"
              className="px-4 py-10 text-center text-sm font-medium text-seller-text-light"
            >
              No results found for{" "}
              <span className="font-bold text-seller-text-secondary">
                “{query}”
              </span>
              .
            </li>
          ) : (
            matches.map((r, i) => {
              const isActive = i === activeIndex;
              return (
                <li
                  key={r.to}
                  id={`cmd-item-${i}`}
                  role="option"
                  aria-selected={isActive}
                  data-cmd-index={i}
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    onMouseEnter={() => setActiveIndex(i)}
                    onFocus={() => setActiveIndex(i)}
                    onClick={() => {
                      onClose?.();
                      navigate(r.to);
                    }}
                    className={`
                      group flex w-full items-center justify-between rounded-xl px-2.5 py-2.5 text-left smd:px-3 smd:py-3
                      transition-colors duration-150
                      focus:outline-none
                      ${isActive
                        ? "bg-seller-navy text-white"
                        : "text-seller-text-secondary hover:bg-seller-surface-hover"}
                    `}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`
                          flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors
                          ${isActive
                            ? "bg-white/10 text-seller-gold-light"
                            : "bg-seller-surface-muted text-seller-text-light group-hover:bg-seller-gold-50 group-hover:text-seller-gold-deep"}
                        `}
                      >
                        <ItemIcon name={r.icon} />
                      </span>
                      <span
                        className={`truncate text-sm font-semibold ${
                          isActive ? "text-white" : "text-seller-text"
                        }`}
                      >
                        {r.label}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 smd:gap-3">
                      <span
                        className={`
                          hidden truncate text-[11px] font-medium smd:inline max-w-[160px]
                          ${isActive ? "text-white/60" : "text-seller-text-faint"}
                        `}
                      >
                        {r.to}
                      </span>
                      {isActive && (
                        <IconCornerDownLeft className="h-4 w-4 text-seller-gold-light animate-seller-pop-in" />
                      )}
                    </div>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        {/* Footer hint */}
        <div className="hidden smd:flex shrink-0 items-center gap-4 border-t border-seller-border-light bg-seller-surface-soft/70 px-5 py-2 text-[11px] font-medium text-seller-text-light">
          <span className="flex items-center gap-1.5">
            <kbd className="rounded border border-seller-border bg-white px-1.5 py-0.5">↑</kbd>
            <kbd className="rounded border border-seller-border bg-white px-1.5 py-0.5">↓</kbd>
            to navigate
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="rounded border border-seller-border bg-white px-1.5 py-0.5">↵</kbd>
            to select
          </span>
          <span className="ml-auto flex items-center gap-1.5">
            <kbd className="rounded border border-seller-border bg-white px-1.5 py-0.5">Esc</kbd>
            to close
          </span>
        </div>
      </div>
    </div>
  );
}