"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR HEADER (2026 Edition)

   FILE:
   src/components/moderator/ModeratorHeader.jsx

   DESIGN SYSTEM
   ---------------------------------------------------------
   • Floating Glass Light Aesthetic (matching the ivory/navy).
   • Detached from screen edges with smooth rounded corners.
   • Fluid popover animations (scale + slide + fade).
   • Responsive: Icon-only → Compressed → Full Command Bar.
   • Search trigger perfectly aligned and fully interactive.

   BREAKPOINTS (from src/index.css @theme)
   ---------------------------------------------------------
   • 2xs  320   • xs  360   • sm  375   • smd 480
   • md   640   • lg  768   • xl 1024   • 2xl 1280
   • 3xl 1536   • 4xl 1920 • 5xl 2560   • 6xl 3840

   The header becomes "full" at md (≥640px) where the
   search pill + labels are usable. The hamburger hides at
   xl (≥1024px) because that's where the sidebar becomes
   a persistent rail.
========================================================= */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { useModerator } from "../../contexts/moderator/ModeratorContext";

/* =========================================================
   ICONS (Refined 2026 Line Style)
========================================================= */

function IconMenu({ className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className={className}>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

function IconSearch({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function IconBell({ className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

function IconChevron({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function IconLogout({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  );
}

function IconUser({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 21a7.5 7.5 0 0 1 15 0" />
    </svg>
  );
}

function IconCheck({ className = "h-3.5 w-3.5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="m5 13 4 4L19 7" />
    </svg>
  );
}

/* =========================================================
   HELPERS
========================================================= */

function initialsFrom(name, email) {
  const source = (name || email || "").trim();
  if (!source) return "M";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function buildCrumbs(pathname) {
  const parts = (pathname || "").split("/").filter(Boolean);
  if (parts.length === 0) return [];

  const crumbs = [];
  let acc = "";
  for (let i = 0; i < parts.length; i++) {
    acc += `/${parts[i]}`;
    const isLast = i === parts.length - 1;
    let label = parts[i];

    if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(label)) {
      label = label.slice(0, 6).toUpperCase();
    } else {
      label = label.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    }

    crumbs.push({ label, to: isLast ? null : acc });
  }
  return crumbs;
}

/**
 * Popover hook — click-outside, Escape to close, and optional
 * focus restoration to the trigger on close.
 */
function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const triggerRef = useRef(null);

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) close();
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        close();
        triggerRef.current?.focus?.();
      }
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  return { open, setOpen, close, ref, triggerRef };
}

/* =========================================================
   SUB-COMPONENTS
   ========================================================= */

function Breadcrumbs({ crumbs }) {
  if (crumbs.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className="hidden md:block min-w-0">
      <ol className="flex items-center gap-1.5 text-[11px] text-seller-text-light min-w-0">
        {crumbs.map((crumb, idx) => {
          const isLast = idx === crumbs.length - 1;
          return (
            <li key={idx} className="flex items-center gap-1.5 min-w-0">
              {idx > 0 && (
                <span aria-hidden="true" className="text-seller-border-dark/50 shrink-0">
                  /
                </span>
              )}
              {crumb.to ? (
                <Link
                  to={crumb.to}
                  className="truncate rounded-md px-1.5 py-0.5 font-semibold text-seller-text-secondary hover:text-seller-navy hover:bg-seller-navy-soft/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className="truncate px-1 font-bold text-seller-navy bg-seller-navy/5 rounded-md py-0.5"
                >
                  {crumb.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function NotificationsMenu({ notifications, onMarkAllRead, onNavigate }) {
  const { open, setOpen, close, ref, triggerRef } = usePopover();
  const unread = notifications.filter((n) => !n.read).length;

  return (
    <div className="relative" ref={ref}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={unread > 0 ? `Notifications (${unread} unread)` : "Notifications"}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`
          relative inline-flex h-10 w-10 items-center justify-center rounded-xl
          transition-all duration-200 border
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold
          ${open
            ? "bg-seller-navy text-white border-seller-navy shadow-md"
            : "text-seller-text-secondary bg-white/50 hover:bg-white hover:text-seller-navy hover:shadow-sm border-transparent hover:border-seller-border/50"}
        `}
      >
        <IconBell />
        {unread > 0 && (
          <>
            <span
              aria-hidden="true"
              className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-seller-burgundy-500 ring-2 ring-white animate-[seller-status-pulse_2s_ease-in-out_infinite]"
            />
            <span
              aria-hidden="true"
              className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-seller-burgundy-500 px-1 text-center text-[9px] font-black leading-[18px] text-white shadow-md ring-2 ring-white"
            >
              {unread > 99 ? "99+" : unread}
            </span>
          </>
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Notifications"
          className="
            absolute right-0 top-full z-[60] mt-3
            w-[22rem] max-w-[calc(100vw-2rem)]
            origin-top-right rounded-2xl border border-white/60
            bg-white/95 backdrop-blur-xl
            shadow-[0_20px_40px_-15px_rgba(0,0,0,0.15)]
            animate-[seller-slide-down_260ms_cubic-bezier(0.22,1,0.36,1)_both]
            overflow-hidden
          "
        >
          <header className="flex items-center justify-between border-b border-seller-border/50 px-5 py-4 bg-seller-ivory/50">
            <div className="min-w-0">
              <p className="text-sm font-black text-seller-navy tracking-tight truncate">
                Notifications
              </p>
              <p className="text-[11px] font-medium text-seller-text-light">
                {unread > 0 ? `${unread} unread` : "You're all caught up"}
              </p>
            </div>
            {unread > 0 && onMarkAllRead && (
              <button
                type="button"
                role="menuitem"
                onClick={onMarkAllRead}
                className="
                  shrink-0 inline-flex items-center gap-1 rounded-lg
                  px-2.5 py-1.5 text-[11px] font-bold
                  bg-seller-navy/5 text-seller-navy hover:bg-seller-navy/10
                  transition-colors
                "
              >
                <IconCheck className="h-3 w-3" />
                <span className="hidden xs:inline">Mark all read</span>
                <span className="xs:hidden">Mark</span>
              </button>
            )}
          </header>

          <ul className="max-h-[400px] overflow-y-auto seller-scrollable">
            {notifications.length === 0 ? (
              <li className="px-4 py-10 text-center text-xs font-medium text-seller-text-light">
                No notifications yet.
              </li>
            ) : (
              notifications.map((n) => (
                <li key={n.id}>
                  <Link
                    to={n.href || "#"}
                    onClick={() => {
                      close();
                      onNavigate?.(n.href);
                    }}
                    className={[
                      "group flex gap-3 px-5 py-4 transition-colors duration-200",
                      "border-b border-seller-border/30 last:border-b-0",
                      n.read
                        ? "bg-transparent hover:bg-seller-ivory"
                        : "bg-seller-gold/5 hover:bg-seller-gold/10",
                    ].join(" ")}
                  >
                    <span
                      aria-hidden="true"
                      className={[
                        "mt-1.5 h-2 w-2 shrink-0 rounded-full transition-transform group-hover:scale-125",
                        n.read
                          ? "bg-seller-border-dark/40"
                          : "bg-seller-gold shadow-[0_0_8px_rgba(234,179,8,0.6)]",
                      ].join(" ")}
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={[
                          "truncate text-xs tracking-wide",
                          n.read
                            ? "font-medium text-seller-text-secondary"
                            : "font-bold text-seller-navy",
                        ].join(" ")}
                      >
                        {n.title || "Notification"}
                      </p>
                      {n.body && (
                        <p className="mt-1 line-clamp-2 text-[11px] font-medium leading-relaxed text-seller-text-light">
                          {n.body}
                        </p>
                      )}
                    </div>
                  </Link>
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

function ProfileMenu({ displayName, email, role, onSignOut, signingOut }) {
  const { open, setOpen, close, ref, triggerRef } = usePopover();
  const initials = useMemo(
    () => initialsFrom(displayName, email),
    [displayName, email]
  );

  return (
    <div className="relative" ref={ref}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        className={`
          group inline-flex items-center gap-2 rounded-xl p-1 pr-2
          transition-all duration-200 border
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold
          ${open
            ? "bg-white border-seller-border/50 shadow-sm"
            : "bg-white/50 hover:bg-white border-transparent hover:border-seller-border/50 hover:shadow-sm"}
        `}
      >
        <span
          aria-hidden="true"
          className="
            flex h-8 w-8 items-center justify-center rounded-lg
            bg-gradient-to-br from-seller-navy to-seller-navy-light
            text-[11px] font-black text-seller-gold
            ring-1 ring-seller-gold/30 group-hover:ring-seller-gold/60 transition-all
          "
        >
          {initials}
        </span>
        <span className="hidden md:flex md:flex-col md:text-left min-w-0">
          <span className="max-w-[120px] truncate text-xs font-bold text-seller-navy">
            {displayName || "Moderator"}
          </span>
          <span className="max-w-[120px] truncate text-[10px] font-medium text-seller-text-light">
            {role || "Moderator"}
          </span>
        </span>
        <IconChevron
          className={`
            hidden md:inline h-4 w-4 text-seller-text-light
            transition-transform duration-200
            ${open ? "rotate-180" : ""}
          `}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Account menu"
          className="
            absolute right-0 top-full z-[60] mt-3
            w-[min(18rem,calc(100vw-2rem))]
            origin-top-right rounded-2xl border border-white/60
            bg-white/95 backdrop-blur-xl
            shadow-[0_20px_40px_-15px_rgba(0,0,0,0.15)]
            animate-[seller-slide-down_260ms_cubic-bezier(0.22,1,0.36,1)_both]
            overflow-hidden
          "
        >
          <div className="px-5 py-4 bg-seller-ivory/50">
            <p className="truncate text-sm font-black text-seller-navy">
              {displayName || "Moderator"}
            </p>
            <p className="truncate text-[11px] font-medium text-seller-text-light mt-0.5">
              {email || "—"}
            </p>
            {role && (
              <p className="mt-2 inline-flex items-center gap-1 rounded-md bg-seller-navy/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-seller-navy">
                {role}
              </p>
            )}
          </div>

          <div className="h-px bg-seller-border/50" />

          <Link
            to="/moderator/profile"
            onClick={close}
            role="menuitem"
            className="
              flex w-full items-center gap-2.5 px-5 py-3
              text-xs font-bold text-seller-text-secondary
              hover:bg-seller-navy/5 hover:text-seller-navy
              transition-colors
            "
          >
            <IconUser className="h-4 w-4" />
            Account Settings
          </Link>

          <div className="h-px bg-seller-border/50" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              onSignOut?.();
            }}
            disabled={signingOut}
            className="
              flex w-full items-center gap-2.5 px-5 py-3
              text-xs font-bold text-seller-burgundy-600
              hover:bg-rose-50 hover:text-seller-burgundy-700
              disabled:opacity-50 disabled:cursor-not-allowed
              transition-colors
            "
          >
            <IconLogout className="h-4 w-4" />
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   MAIN HEADER COMPONENT
========================================================= */

export default function ModeratorHeader({
  title,
  subtitle,
  onOpenSidebar,
  onOpenSearch,
  notifications = [],
  onMarkAllRead,
  onNavigate,
  className = "",
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { displayName, email, role, logout, logoutLoading } = useModerator();

  const handleSignOut = useCallback(async () => {
    try {
      await logout();
    } catch {
      /* handled in slice */
    }
    const next = encodeURIComponent("/moderator");
    navigate(`/moderator/login?next=${next}`, { replace: true });
  }, [logout, navigate]);

  const crumbs = useMemo(() => buildCrumbs(location.pathname), [location.pathname]);
  const resolvedTitle = useMemo(
    () => title || crumbs[crumbs.length - 1]?.label || "Dashboard",
    [title, crumbs]
  );

  // Keyboard shortcuts: Cmd/Ctrl+K → search; Cmd/Ctrl+B → sidebar (mobile/tablet only)
  useEffect(() => {
    const onKey = (e) => {
      const meta = e.metaKey || e.ctrlKey;
      if (!meta) return;

      // Ignore when typing in an input/textarea/contenteditable
      const t = e.target;
      const isEditing =
        t &&
        (t.tagName === "INPUT" ||
          t.tagName === "TEXTAREA" ||
          t.isContentEditable);
      if (isEditing) return;

      if (e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenSearch?.();
      }
      if (
        e.key.toLowerCase() === "b" &&
        window.matchMedia("(max-width: 1023.98px)").matches
      ) {
        e.preventDefault();
        onOpenSidebar?.();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onOpenSearch, onOpenSidebar]);

  return (
    // Floating wrapper — detaches the header from screen edges.
    // `z-40` sits below the mobile sidebar (z-50) but above page content.
    <div
      className="
        sticky top-0 z-40 w-full
        px-4 pt-4 pb-2
        smd:px-5 smd:pt-5 smd:pb-3
        xl:pl-0 xl:pr-6 xl:pt-6 xl:pb-4
        transition-all will-change-transform
      "
    >
      <header
        className={[
          "flex h-16 items-center justify-between gap-2 sm:gap-3",
          "rounded-2xl border border-white/60 bg-white/80 backdrop-blur-2xl",
          "shadow-[0_8px_30px_rgb(0,0,0,0.04)] ring-1 ring-black/5",
          "px-3 smd:px-4 xl:px-5",
          "animate-[seller-slide-down_400ms_cubic-bezier(0.22,1,0.36,1)_both]",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {/* --- LEFT: Menu & Title --- */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          {onOpenSidebar && (
            <button
              type="button"
              onClick={onOpenSidebar}
              aria-label="Open navigation"
              className="
                xl:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl
                bg-seller-ivory text-seller-text-secondary border border-seller-border/50
                hover:bg-seller-navy/5 hover:text-seller-navy transition-colors
                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold
              "
            >
              <IconMenu />
            </button>
          )}

          <div className="min-w-0 flex flex-col justify-center">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <h1 className="truncate text-sm font-black tracking-tight text-seller-navy">
                {resolvedTitle}
              </h1>
              <Breadcrumbs crumbs={crumbs} />
            </div>
            {subtitle && (
              <p className="hidden smd:block truncate text-[11px] font-medium text-seller-text-light mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {/* --- RIGHT: Actions --- */}
        <div className="flex items-center gap-1.5 sm:gap-2 xl:gap-3 shrink-0">
          {/* Search Trigger */}
          {onOpenSearch && (
            <>
              {/* Icon-only below md */}
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Open search"
                className="
                  md:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl
                  bg-white/50 border border-transparent
                  hover:border-seller-border/50 hover:bg-white
                  text-seller-text-secondary hover:text-seller-navy
                  transition-all duration-200
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold
                "
              >
                <IconSearch />
              </button>

              {/* Pill trigger at md+ */}
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Open command palette (Ctrl+K)"
                className="
                  group hidden md:inline-flex items-center gap-2.5
                  h-10 rounded-xl border border-seller-border/60
                  bg-white/50 px-3 pr-1.5
                  text-xs font-semibold text-seller-text-light
                  hover:bg-white hover:border-seller-gold/30 hover:shadow-sm
                  transition-all duration-300
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold
                "
              >
                <IconSearch className="h-4 w-4 text-seller-text-light group-hover:text-seller-navy transition-colors" />
                <span className="group-hover:text-seller-navy transition-colors">
                  Search…
                </span>
                <kbd
                  className="
                    ml-2 inline-flex items-center gap-0.5 rounded-lg
                    border border-seller-border/50 bg-seller-ivory/80 px-1.5 py-1
                    text-[10px] font-bold text-seller-text-light
                    group-hover:bg-white transition-colors
                  "
                >
                  <span className="hidden xl:inline">⌘</span>
                  <span className="xl:hidden">Ctrl</span>
                  <span>K</span>
                </kbd>
              </button>
            </>
          )}

          {/* Divider — appears only when both sides have content */}
          <div className="hidden md:block h-6 w-px bg-seller-border/50 mx-1" />

          {/* Notifications */}
          {notifications && (
            <NotificationsMenu
              notifications={notifications}
              onMarkAllRead={onMarkAllRead}
              onNavigate={onNavigate}
            />
          )}

          {/* Profile */}
          <ProfileMenu
            displayName={displayName}
            email={email}
            role={role}
            onSignOut={handleSignOut}
            signingOut={logoutLoading}
          />
        </div>
      </header>
    </div>
  );
}