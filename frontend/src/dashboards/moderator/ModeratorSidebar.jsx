"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR SIDEBAR (2026 Seller Portal Model)

   FILE:
   src/components/moderator/ModeratorSidebar.jsx

   ✅ FIXES IN THIS REVISION
   ---------------------------------------------------------
   • 🔴 FIX (<li> nesting): NavItem returns an <li>; the
     caller ALSO wrapped it in an <li>, producing
     <ul><li><li>… which React/HTML reject (hydration
     error). The outer wrapper is removed; the stagger
     animation now lives on NavItem's own <li> via an
     `animationDelay` prop.

   • 🔴 FIX (animation keyframe): the previous class
     `animate-[slideInLeft_…]` referenced a keyframe that
     does not exist in src/index.css. The nav items were
     silently static. Swapped for the theme's existing
     `seller-menu-slide-in-left` keyframe via arbitrary
     value syntax (preserves the original 400 ms timing).

   • 🔴 FIX (drawer behaviour at 768–1023 px): `lg` in the
     theme is 1024 px, so 768–1023 is STILL drawer mode —
     the backdrop, the close button, and the off-canvas
     transform all still apply there. But `isMobile` was
     `(max-width: 767.98px)`, so Escape-to-close and
     body-scroll-lock silently did nothing in that range.
     Renamed to `isDrawer` and widened to
     `(max-width: 1023.98px)`.

   • 🟢 FIX (comment): updated the responsive note to match
     the actual theme breakpoints (lg = 1024, xl = 1280).
========================================================= */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { useModerator } from "../../contexts/moderator/ModeratorContext";

/* =========================================================
   BRAND ASSET
========================================================= */
const LOGO_SRC = "/images/sjr-crownia.png";

/* =========================================================
   ICONS (Refined Line Style)
========================================================= */
function Icon({ path, className = "h-5 w-5" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 transition-transform duration-300 ${className}`}
    >
      {path}
    </svg>
  );
}

const ICONS = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </>
  ),
  sellers: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <circle cx="17.5" cy="9.5" r="2.5" />
      <path d="M15 20a5 5 0 0 1 6.5-4.7" />
    </>
  ),
  products: (
    <>
      <path d="M3 7.5 12 3l9 4.5-9 4.5-9-4.5Z" />
      <path d="M3 7.5V17l9 4.5V12" />
      <path d="M21 7.5V17l-9 4.5" />
    </>
  ),
  categories: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  orders: (
    <>
      <path d="M6 4h12l1.5 3H4.5L6 4Z" />
      <path d="M4.5 7v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7" />
      <path d="M9 11h6" />
    </>
  ),
  reviews: (
    <>
      <path d="M12 3.5 14.7 9l6 .9-4.35 4.25 1.03 6L12 17.3 6.6 20.2l1.03-6L3.3 9.9l6-.9L12 3.5Z" />
    </>
  ),
  audit: (
    <>
      <path d="M6 3h9l5 5v13H6z" />
      <path d="M15 3v5h5" />
      <path d="M9 13h6M9 17h6" />
    </>
  ),
  close: (
    <>
      <path d="M6 6l12 12M18 6 6 18" />
    </>
  ),
  logout: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </>
  ),
  chevronRight: <path d="m9 18 6-6-6-6" />,
  store: (
    <>
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </>
  ),
};

/* =========================================================
   BRAND MARK
========================================================= */
function BrandMark() {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <span
      className="
        relative flex h-[42px] w-[42px] shrink-0 items-center justify-center
        overflow-hidden rounded-xl bg-white
        shadow-sm ring-1 ring-white/20
      "
    >
      {!imageFailed ? (
        <img
          src={LOGO_SRC}
          alt="SJR Crownia"
          onError={() => setImageFailed(true)}
          className="h-full w-full object-contain p-1"
        />
      ) : (
        <span className="text-seller-navy font-black text-sm tracking-tighter">
          SJR
        </span>
      )}
    </span>
  );
}

/* =========================================================
   NAV CONFIG
========================================================= */
const NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      {
        to: "/moderator",
        label: "Dashboard",
        icon: "dashboard",
        permission: null,
        exact: true,
      },
    ],
  },
  {
    label: "Marketplace",
    items: [
      { to: "/moderator/sellers", label: "Sellers", icon: "sellers", permission: "seller.view" },
      { to: "/moderator/products", label: "Products", icon: "products", permission: "product.view" },
      { to: "/moderator/categories", label: "Categories", icon: "categories", permission: "category.view" },
      { to: "/moderator/orders", label: "Orders", icon: "orders", permission: "order.view" },
      { to: "/moderator/reviews", label: "Reviews", icon: "reviews", permission: "review.view" },
    ],
  },
  {
    label: "Governance",
    items: [
      { to: "/moderator/audit", label: "Audit Log", icon: "audit", permission: "audit.view" },
    ],
  },
];

/* =========================================================
   HELPERS
========================================================= */
function isActiveRoute(activeRoute, item) {
  if (!activeRoute) return false;
  if (item.exact) return activeRoute === item.to;
  if (activeRoute === item.to) return true;
  return activeRoute.startsWith(`${item.to}/`);
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

function trapFocusIn(container, event) {
  if (!container || event.key !== "Tab") return;
  const focusable = container.querySelectorAll(FOCUSABLE_SELECTOR);
  if (focusable.length === 0) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;

  if (event.shiftKey && (active === first || active === container)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

/* Small matchMedia hook — avoids reading window during render. */
function useMediaQuery(query) {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    if (mql.addEventListener) mql.addEventListener("change", onChange);
    else if (mql.addListener) mql.addListener(onChange); // Safari < 14
    return () => {
      if (mql.removeEventListener) mql.removeEventListener("change", onChange);
      else if (mql.removeListener) mql.removeListener(onChange);
    };
  }, [query]);
  return matches;
}

/* =========================================================
   NAV ITEM
   ---------------------------------------------------------
   ✅ FIX (<li> nesting): this component now owns the ONLY
   <li> in each list item. The caller no longer wraps it.
   ✅ FIX (animation): the animation is applied here, using
   the theme's existing `seller-menu-slide-in-left` keyframe
   (previously `slideInLeft`, which was undefined and so
   never animated). The `animationDelay` prop drives the
   per-item stagger previously held by the outer <li>.
========================================================= */
function NavItem({ item, activeRoute, onNavigate, animationDelay = "0ms" }) {
  const active = isActiveRoute(activeRoute, item);

  return (
    <li
      className="
        relative group
        animate-[seller-menu-slide-in-left_400ms_cubic-bezier(0.22,1,0.36,1)_both]
      "
      style={{ animationDelay }}
    >
      <Link
        to={item.to}
        onClick={() => onNavigate?.(item.to)}
        aria-current={active ? "page" : undefined}
        aria-label={item.label}
        className={`
          relative flex items-center rounded-xl
          transition-all duration-200 ease-out
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold
          focus-visible:ring-offset-2 focus-visible:ring-offset-[#09152b]
          lg:justify-center xl:justify-between
          lg:px-0 xl:px-3.5
          px-3.5 py-3
          ${active
            ? "bg-white/[0.06] text-white shadow-sm ring-1 ring-white/5"
            : "text-slate-300 hover:bg-white/[0.04] hover:text-white"}
        `}
      >
        <div className="flex items-center gap-3.5 lg:gap-0 xl:gap-3.5">
          <Icon
            path={ICONS[item.icon]}
            className={`h-[18px] w-[18px] ${
              active
                ? "text-white"
                : "text-slate-400 group-hover:text-slate-300"
            }`}
          />
          <span className="tracking-wide text-[13px] font-bold lg:hidden xl:inline">
            {item.label}
          </span>
        </div>

        {/* Right chevron — expanded mode only */}
        <Icon
          path={ICONS.chevronRight}
          className={`
            hidden xl:block h-4 w-4 transition-all duration-300
            ${active
              ? "text-white/50 translate-x-0"
              : "text-slate-600 group-hover:text-slate-400 group-hover:translate-x-0.5"}
          `}
        />
      </Link>

      {/* Rail tooltip — visible on hover in the 1024–1279 rail range */}
      <span
        role="tooltip"
        className="
          pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2
          hidden lg:block xl:hidden
          whitespace-nowrap rounded-lg bg-[#0d1f3d] px-3 py-1.5
          text-xs font-semibold text-white
          opacity-0 shadow-xl ring-1 ring-white/10
          transition-all duration-200
          group-hover:opacity-100 group-hover:translate-x-0
        "
      >
        {item.label}
      </span>
    </li>
  );
}

/* =========================================================
   SIDEBAR MAIN
========================================================= */
export default function ModeratorSidebar({
  open = false,
  onClose = null,
  activeRoute = "",
  onNavigate = null,
  className = "",
}) {
  const { permissions, canAll, displayName, email, logout, logoutLoading } =
    useModerator();
  const hasCloseHandler = typeof onClose === "function";
  const asideRef = useRef(null);

  /* ✅ FIX: drawer mode is active at <1024px in the theme
     (lg = 1024). 768–1023 is drawer, not "mobile-only".
     Escape and scroll-lock must therefore run through 1023. */
  const isDrawer = useMediaQuery("(max-width: 1023.98px)");

  /* Filter nav items by permission */
  const visibleGroups = useMemo(() => {
    const can = (perm) => {
      if (!perm) return true;
      if (Array.isArray(permissions)) return permissions.includes(perm);
      return typeof canAll === "function" ? canAll([perm]) : false;
    };

    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => can(item.permission)),
    })).filter((group) => group.items.length > 0);
  }, [permissions, canAll]);

  /* A11y & keyboard navigation — drawer mode only */
  useEffect(() => {
    if (!open || !isDrawer) return;

    const onKey = (e) => {
      if (e.key === "Escape") {
        onClose?.();
        return;
      }
      trapFocusIn(asideRef.current, e);
    };

    document.addEventListener("keydown", onKey);
    asideRef.current?.focus({ preventScroll: true });

    return () => document.removeEventListener("keydown", onKey);
  }, [open, isDrawer, onClose]);

  /* Prevent body scroll while the drawer is open */
  useEffect(() => {
    if (!open || !isDrawer) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [open, isDrawer]);

  const initials = useMemo(() => {
    const source = (displayName || email || "").trim();
    if (!source) return "M";
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }, [displayName, email]);

  return (
    <>
      {/* Mobile / tablet backdrop — desktop rail is pointer-events-none */}
      <div
        aria-hidden="true"
        onClick={hasCloseHandler ? onClose : undefined}
        className={`
          fixed inset-0 z-40 bg-black/60 backdrop-blur-sm
          transition-opacity duration-300
          lg:hidden
          ${open ? "opacity-100" : "pointer-events-none opacity-0"}
        `}
      />

      {/* Sidebar panel */}
      <aside
        ref={asideRef}
        tabIndex={-1}
        aria-label="Moderator navigation"
        className={`
          fixed top-0 bottom-0 left-0 z-50 flex flex-col
          border-r border-white/5 bg-[#09152b]
          transition-[width,transform] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]
          w-[280px]
          lg:static lg:z-auto lg:bg-[#09152b]
          focus:outline-none
          ${open ? "translate-x-0" : "-translate-x-full"}
          lg:translate-x-0 lg:w-[80px]
          xl:w-[280px]
          ${className}
        `}
      >
        {/* Header / Brand */}
        <div className="flex h-[84px] shrink-0 items-center justify-between px-5 lg:justify-center lg:px-0 xl:justify-between xl:px-5">
          <Link
            to="/moderator"
            onClick={() => onNavigate?.("/moderator")}
            aria-label="Crownia Moderator Dashboard"
            className="flex items-center gap-3.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 focus-visible:ring-offset-[#09152b]"
          >
            <BrandMark />
            <span className="hidden xl:flex xl:flex-col">
              <span className="text-[15px] font-black tracking-wide text-white">
                SJR CROWNIA
              </span>
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-seller-gold">
                Moderator Portal
              </span>
            </span>
          </Link>

          {hasCloseHandler && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation"
              className="
                lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg
                text-slate-400 hover:bg-white/10 hover:text-white
                transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold
              "
            >
              <Icon path={ICONS.close} className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden py-2 px-4 custom-scrollbar">
          {/* User profile card */}
          <div
            className="
              mb-6 flex items-center gap-3 rounded-2xl
              bg-white/[0.03] p-3 ring-1 ring-white/5
              lg:justify-center lg:p-2 xl:justify-start xl:p-3
            "
          >
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-seller-gold text-seller-navy-deep font-black text-sm">
              {initials}
              <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-[#09152b]" />
            </div>
            <div className="hidden xl:flex xl:flex-col min-w-0 flex-1">
              <span className="truncate text-xs font-bold text-white flex items-center gap-1">
                {displayName || "Moderator"}{" "}
                <span className="text-seller-gold text-[10px]">✔</span>
              </span>
              <span className="truncate text-[10px] font-medium text-slate-400">
                {email}
              </span>
            </div>
            <Icon
              path={ICONS.chevronRight}
              className="hidden xl:block h-4 w-4 text-slate-500"
            />
          </div>

          {/* Groups */}
          {visibleGroups.length === 0 ? (
            <p className="px-2 text-xs text-slate-500 lg:hidden">
              No sections available.
            </p>
          ) : (
            visibleGroups.map((group, gi) => (
              <div key={group.label} className="mb-7 last:mb-0">
                {/* Group label — expanded mode only */}
                <div className="mb-3 hidden items-center gap-2 px-1 xl:flex">
                  <span className="h-px w-4 bg-seller-gold/50" />
                  <p className="text-[10px] font-black uppercase tracking-[0.15em] text-seller-gold">
                    {group.label}
                  </p>
                  <span className="h-px flex-1 bg-white/5" />
                </div>

                {/* Divider for rail mode */}
                <div className="mx-auto mb-3 h-px w-8 bg-white/10 lg:block xl:hidden" />

                {/* ✅ FIX: no wrapper <li> — NavItem renders its own. */}
                <ul className="space-y-1.5">
                  {group.items.map((item, ii) => (
                    <NavItem
                      key={item.to}
                      item={item}
                      activeRoute={activeRoute}
                      onNavigate={onNavigate}
                      animationDelay={`${gi * 60 + ii * 40}ms`}
                    />
                  ))}
                </ul>
              </div>
            ))
          )}
        </nav>

        {/* Footer */}
        <div className="shrink-0 p-4">
          {/* Account status — expanded mode only */}
          <div className="mb-3 hidden items-center justify-between rounded-xl bg-white/[0.03] px-3.5 py-2.5 ring-1 ring-white/5 xl:flex">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)] animate-[seller-status-pulse_2s_ease-in-out_infinite]" />
              <span className="text-xs font-semibold text-slate-300">
                Account Active
              </span>
            </div>
            <Icon path={ICONS.store} className="h-4 w-4 text-seller-gold" />
          </div>

          {/* Sign out */}
          <button
            type="button"
            onClick={logout}
            disabled={logoutLoading}
            aria-label="Sign out"
            className="
              group flex w-full items-center rounded-xl
              border border-white/5 bg-white/[0.03] px-3.5 py-3
              text-xs font-bold text-slate-400
              hover:border-white/10 hover:bg-white/[0.06] hover:text-white
              transition-all duration-300
              disabled:opacity-50 disabled:cursor-not-allowed
              justify-between
              lg:justify-center lg:px-0
              xl:justify-between xl:px-3.5
            "
          >
            <div className="flex items-center gap-3">
              <Icon
                path={ICONS.logout}
                className="h-[18px] w-[18px] shrink-0 transition-transform group-hover:-translate-x-0.5"
              />
              <span className="hidden xl:inline">
                {logoutLoading ? "Signing out..." : "Logout"}
              </span>
            </div>
            <Icon
              path={ICONS.chevronRight}
              className="hidden xl:block h-4 w-4 text-slate-500"
            />
          </button>
        </div>
      </aside>
    </>
  );
}