"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN SIDEBAR

   FILE:
   src/dashboards/admin/components/AdminSidebar.jsx

   COMPANION:
   src/dashboards/admin/components/AdminHeader.jsx

   VISUAL REFERENCE
   ---------------------------------------------------------
   Dark royal navy theme — matches the seller sidebar:
     • bg-seller-navy-deep background with soft gold glow
     • White/gold text on translucent pills
     • Navy active pill with gold icon + gold left indicator
     • Muted gold section headings (OVERVIEW, MODERATION,
       CUSTOMERS, OPERATIONS)
     • Gold-rimmed admin avatar
     • Gold "role badge" chip above Logout

   RESPONSIBILITIES
   ---------------------------------------------------------
   • Permanent pane on desktop (xl+)
   • Collapsible rail on desktop (icon-only, 76px)
   • Drawer on tablet / mobile (below xl)
   • Role-aware sections:
       - any admin     → Overview, Moderation, Customers
       - super_admin   → + Operations (Audit Logs, Settings)
   • Admin identity card with verified badge
   • Logout wired to AdminContext
   • Route-change auto-close (below xl)
   • ESC to close
   • Body scroll lock (mobile variant only)
   • Focus-visible rings, reduced-motion support

   PROPS (all optional)
   ---------------------------------------------------------
     collapsed         boolean  → desktop rail mode
     onToggleCollapsed function → toggles rail mode
     onNavigate        function → called when a link is
                                  clicked (drawer closes)
     variant           string   → "desktop" | "mobile"

   CONTRACT WITH AdminContext
   ---------------------------------------------------------
   Reads:
     admin, adminName, role, roles, isSuperAdmin, logout

   Writes:
     logout() — clears session

   BREAKPOINTS (src/index.css @theme)
   ---------------------------------------------------------
     lg   768px   ← AdminLayout boundary
     xl   1024px  ← wide desktop
========================================================= */

import React, {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  NavLink,
  useLocation,
} from "react-router-dom";

import {
  useAdmin,
} from "../../contexts/admin/AdminContext";

/* =========================================================
   CONSTANTS
========================================================= */

/* Match AdminLayout's persistent-pane boundary. */
const DESKTOP_BREAKPOINT = 1024;

const LOGO_SRC = "/images/sjr-crownia.png";

/* =========================================================
   NAVIGATION SECTIONS
   ---------------------------------------------------------
   Section titles render as muted gold headings:
       OVERVIEW
       MODERATION
       CUSTOMERS      ← new
       OPERATIONS
========================================================= */

/* =========================================================
   NAVIGATION SECTIONS
   ---------------------------------------------------------
   Section headings render as muted gold:
       OVERVIEW
       MODERATION
       CUSTOMERS
       COMMUNICATION     ← new
       OPERATIONS

   Role gating:
     • No `roles` array / empty → visible to any admin
     • `roles: ["admin", "super_admin"]` → visible to both
     • `roles: ["super_admin"]` → super admin only

   New in this revision:
     • COMMUNICATION section
         - Chat        → /admin/chat
         - Messages    → /admin/messages
         - Notifications → /admin/notifications
     • MODERATION → + Staff
     • OPERATIONS → + Roles & Permissions
========================================================= */

const NAVIGATION_SECTIONS = [
  {
    section: "Overview",
    items: [
      {
        label: "Dashboard",
        path: "/admin/dashboard",
        icon: "bi-grid-1x2",
        end: true,
      },
    ],
  },

  {
    section: "Moderation",
    items: [
      {
        label: "Sellers",
        path: "/admin/sellers",
        icon: "bi-shop",
        roles: ["admin", "super_admin"],
        permission: "sellers.view",
      },
      {
        label: "Products",
        path: "/admin/products",
        icon: "bi-box-seam",
        roles: ["admin", "super_admin"],
        permission: "products.view",
      },
      {
        label: "Categories",
        path: "/admin/categories",
        icon: "bi-diagram-3",
        roles: ["admin", "super_admin"],
        permission: "categories.view",
      },
      {
        label: "Staff",
        path: "/admin/staff",
        icon: "bi-person-badge",
        roles: ["admin", "super_admin"],
      },
    ],
  },

  {
    section: "Customers",
    items: [
      {
        label: "Customers",
        path: "/admin/customers",
        icon: "bi-people",
        roles: ["admin", "super_admin"],
      },
      {
        label: "Reviews",
        path: "/admin/reviews",
        icon: "bi-star",
        roles: ["admin", "super_admin"],
      },
      {
        label: "Support",
        path: "/admin/support",
        icon: "bi-headset",
        roles: ["admin", "super_admin"],
      },
    ],
  },

  {
    section: "Communication",
    items: [
      {
        label: "Chat",
        path: "/admin/chat",
        icon: "bi-chat-dots",
        roles: ["admin", "super_admin"],
      },
      {
        label: "Messages",
        path: "/admin/messages",
        icon: "bi-envelope",
        roles: ["admin", "super_admin"],
      },
      {
        label: "Notifications",
        path: "/admin/notifications",
        icon: "bi-bell",
        roles: ["admin", "super_admin"],
      },
    ],
  },

  {
    section: "Operations",
    items: [
      {
        label: "Audit Logs",
        path: "/admin/audit-logs",
        icon: "bi-journal-text",
        roles: ["super_admin"],
      },
      {
        label: "Roles & Permissions",
        path: "/admin/roles",
        icon: "bi-shield-check",
        roles: ["super_admin"],
      },
      {
        label: "Settings",
        path: "/admin/settings",
        icon: "bi-gear",
        roles: ["super_admin"],
        permission: "settings.view",
      },
    ],
  },
];

/* =========================================================
   SAFE HELPERS
========================================================= */

const safeString = (value, fallback = "") => {
  if (value === null || value === undefined) return fallback;
  const str = String(value).trim();
  return str || fallback;
};

const getInitial = (value) => {
  const str = safeString(value, "A");
  return str.charAt(0).toUpperCase();
};

const firstNonEmptyString = (...candidates) => {
  for (const c of candidates) {
    if (typeof c === "string") {
      const trimmed = c.trim();
      if (trimmed) return trimmed;
    }
  }
  return "";
};

const isSuspectFragment = (s) => {
  if (!s || typeof s !== "string") return true;
  const t = s.trim().toLowerCase();
  if (!t || t.length < 2) return true;
  if (t === "sa" || t === "as") return true;
  return false;
};

const deriveAdminName = (admin) => {
  if (!admin || typeof admin !== "object") return "";

  const explicit = firstNonEmptyString(
    admin.adminName,
    admin.admin_name,
    admin.fullName,
    admin.full_name,
    admin.name
  );
  if (explicit) return explicit;

  const first =
    typeof admin.firstName === "string"
      ? admin.firstName
      : typeof admin.first_name === "string"
      ? admin.first_name
      : "";

  const last =
    typeof admin.lastName === "string"
      ? admin.lastName
      : typeof admin.last_name === "string"
      ? admin.last_name
      : "";

  const firstOk = !isSuspectFragment(first);
  const lastOk = !isSuspectFragment(last);

  if (firstOk && lastOk) {
    const combined = `${first.trim()} ${last.trim()}`
      .replace(/\s+/g, " ")
      .trim();
    if (combined.toLowerCase() !== "sa as") return combined;
  }

  if (firstOk) return first.trim();
  if (lastOk) return last.trim();

  const email = firstNonEmptyString(admin.email);
  if (email) {
    const local = email.split("@")[0];
    if (local && local.length >= 2) return local;
  }

  return "";
};

const humanizeRole = (role) => {
  const s = safeString(role, "Admin");
  return s
    .split(/[_\-\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
};

/* =========================================================
   BRAND LOGO (gold-ringed on dark background)
========================================================= */

function BrandLogo({ size = "md" }) {
  const [failed, setFailed] = useState(false);

  const sizeClass = size === "sm" ? "h-9 w-9" : "h-11 w-11";

  return (
    <div
      className={`
        relative ${sizeClass} shrink-0
        flex items-center justify-center overflow-hidden
        rounded-xl border border-seller-gold/45
        bg-white shadow-[0_5px_18px_rgba(212,175,55,0.28)]
        transition-transform duration-300
        hover:scale-[1.03]
        motion-reduce:transition-none
        motion-reduce:hover:scale-100
      `}
    >
      <div
        aria-hidden="true"
        className="
          absolute inset-0 rounded-xl
          bg-gradient-to-br from-seller-gold/15 via-transparent to-seller-navy/10
        "
      />

      {failed ? (
        <span
          aria-hidden="true"
          className="
            relative text-[11px] font-black tracking-tight
            text-seller-navy
          "
        >
          SJR
        </span>
      ) : (
        <img
          src={LOGO_SRC}
          alt=""
          loading="eager"
          decoding="async"
          draggable={false}
          onError={() => setFailed(true)}
          className="relative h-full w-full object-contain p-1"
        />
      )}
    </div>
  );
}

/* =========================================================
   RAIL TOGGLE (desktop only)
========================================================= */

function RailToggle({ collapsed, onToggle }) {
  if (typeof onToggle !== "function") return null;

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      aria-pressed={collapsed}
      className="
        hidden xl:flex h-9 w-9 shrink-0 items-center justify-center
        rounded-xl border border-white/[0.10]
        bg-white/[0.05] text-white/60
        transition-all duration-200
        hover:border-seller-gold/40
        hover:bg-seller-gold/10
        hover:text-seller-gold-light
        focus-visible:outline-none
        focus-visible:ring-2
        focus-visible:ring-seller-gold/70
        motion-reduce:transition-none
      "
    >
      <i
        className={`bi ${
          collapsed ? "bi-chevron-double-right" : "bi-chevron-double-left"
        } text-xs`}
        aria-hidden="true"
      />
    </button>
  );
}

/* =========================================================
   SIDEBAR
========================================================= */

export default function AdminSidebar({
  collapsed = false,
  onToggleCollapsed,
  onNavigate,
  variant = "desktop",
}) {
  const location = useLocation();

  const adminCtx = useAdmin();
  const admin = adminCtx?.admin || null;
  const logoutAdmin = adminCtx?.logout;
  const isSuperAdmin = Boolean(adminCtx?.isSuperAdmin);
  const roles = Array.isArray(adminCtx?.roles) ? adminCtx.roles : [];
  const hasPermission = adminCtx?.hasPermission;

  const roleLabel = useMemo(() => {
    if (isSuperAdmin) return "Super Admin";
    const primary = adminCtx?.role || roles[0];
    return humanizeRole(primary || "Admin");
  }, [adminCtx?.role, roles, isSuperAdmin]);

  /* ---------------------------------------------------
     ADMIN DATA
  --------------------------------------------------- */

  const adminName = useMemo(() => {
    const fromContext = firstNonEmptyString(
      adminCtx?.adminName,
      admin?.adminName,
      admin?.admin_name
    );
    if (fromContext) return fromContext;

    const derived = deriveAdminName(admin);
    if (derived) return derived;

    return "Administrator";
  }, [admin, adminCtx?.adminName]);

  const adminEmail = useMemo(
    () => firstNonEmptyString(admin?.email),
    [admin]
  );

  const profileImage = useMemo(
    () =>
      firstNonEmptyString(
        admin?.avatar,
        admin?.profileImage,
        admin?.profile_image,
        admin?.image
      ),
    [admin]
  );

  const adminInitial = useMemo(
    () => getInitial(adminName),
    [adminName]
  );

  const verified = useMemo(() => {
    if (!admin) return true;
    const v = admin.verified ?? admin.isVerified ?? admin.is_verified;
    return v === undefined ? true : Boolean(v);
  }, [admin]);

  /* ---------------------------------------------------
     ROLE-AWARE NAVIGATION
  --------------------------------------------------- */

  const visibleSections = useMemo(() => {
    const normalizedRoles = new Set(
      roles.length ? roles : isSuperAdmin ? ["super_admin"] : ["admin"]
    );

    return NAVIGATION_SECTIONS.map((section) => {
      const items = section.items.filter((item) => {
        if (
          Array.isArray(item.roles) &&
          item.roles.length > 0 &&
          !item.roles.some((r) => normalizedRoles.has(r))
        ) {
          return false;
        }

        if (
          item.permission &&
          !isSuperAdmin &&
          (typeof hasPermission !== "function" ||
            !hasPermission(item.permission))
        ) {
          return false;
        }

        return true;
      });
      return { ...section, items };
    }).filter((section) => section.items.length > 0);
  }, [roles, isSuperAdmin, hasPermission]);

  /* ---------------------------------------------------
     ACTIVE ROUTE
  --------------------------------------------------- */

  const currentPath = useMemo(
    () => location.pathname,
    [location.pathname]
  );

  /* ---------------------------------------------------
     CLOSE ON ROUTE CHANGE (below xl only)
  --------------------------------------------------- */

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof onNavigate !== "function"
    ) {
      return;
    }

    if (window.innerWidth < DESKTOP_BREAKPOINT) {
      onNavigate();
    }
  }, [currentPath, location.search, onNavigate]);

  /* ---------------------------------------------------
     ESC TO CLOSE (mobile only)
  --------------------------------------------------- */

  useEffect(() => {
    if (variant !== "mobile") return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") onNavigate?.();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [variant, onNavigate]);

  /* ---------------------------------------------------
     BODY SCROLL LOCK (mobile only)
  --------------------------------------------------- */

  useEffect(() => {
    if (typeof document === "undefined" || variant !== "mobile") {
      return undefined;
    }

    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = prev;
    };
  }, [variant]);

  /* ---------------------------------------------------
     LOGOUT
  --------------------------------------------------- */

  const handleLogout = async () => {
    try {
      await logoutAdmin?.();
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error("SJR CROWNIA admin logout error:", error);
    }
  };

  /* ---------------------------------------------------
     NAV ITEM
  --------------------------------------------------- */

  const isRail = collapsed && variant === "desktop";

  const renderNavItem = (item) => (
    <NavLink
      key={item.path}
      to={item.path}
      end={item.end}
      title={isRail ? item.label : undefined}
      onClick={() => {
        if (
          typeof window !== "undefined" &&
          window.innerWidth < DESKTOP_BREAKPOINT
        ) {
          onNavigate?.();
        }
      }}
      className={({ isActive }) => `
        group relative flex w-full items-center gap-3
        overflow-hidden rounded-xl
        px-3 py-2.5 min-h-[46px]
        text-sm font-semibold
        transition-all duration-200 ease-out
        focus-visible:outline-none
        focus-visible:ring-2
        focus-visible:ring-seller-gold/70
        focus-visible:ring-offset-0
        motion-reduce:transition-none
        ${isRail ? "justify-center px-2" : ""}
        ${
          isActive
            ? "bg-white/[0.105] text-white shadow-[0_8px_24px_rgba(0,0,0,0.18)]"
            : "text-white/65 hover:bg-white/[0.065] hover:text-white"
        }
      `}
    >
      {/* Active background glow */}
      <span
        aria-hidden="true"
        className="
          pointer-events-none absolute inset-y-0 right-0 w-20
          bg-gradient-to-l from-seller-gold/[0.06] to-transparent
          opacity-0 transition-opacity duration-300
          group-aria-[current=page]:opacity-100
          motion-reduce:transition-none
        "
      />

      {/* Active gold left indicator */}
      <span
        aria-hidden="true"
        className="
          absolute left-0 top-1/2 h-7 w-[3px]
          -translate-y-1/2 rounded-r-full
          bg-seller-gold
          shadow-[0_0_12px_rgba(212,175,55,0.65)]
          opacity-0 transition-opacity duration-300
          group-aria-[current=page]:opacity-100
          motion-reduce:transition-none
        "
      />

      {/* Icon */}
      <span
        className="
          relative z-10 flex h-9 w-9 shrink-0
          items-center justify-center rounded-lg
          bg-white/[0.055] text-white/55
          transition-all duration-200
          group-hover:bg-white/[0.10]
          group-hover:text-seller-gold-light
          group-hover:scale-[1.04]
          group-aria-[current=page]:bg-seller-gold
          group-aria-[current=page]:text-seller-navy
          group-aria-[current=page]:shadow-seller-gold
          group-aria-[current=page]:scale-100
          motion-reduce:transition-none
        "
      >
        <i
          className={`bi ${item.icon} text-[1rem]`}
          aria-hidden="true"
        />
      </span>

      {/* Label */}
      {!isRail && (
        <span className="relative z-10 min-w-0 flex-1 truncate tracking-[-0.01em]">
          {item.label}
        </span>
      )}

      {/* Chevron */}
      {!isRail && (
        <i
          className="
            bi bi-chevron-right relative z-10 shrink-0
            text-[0.58rem] text-white/20
            transition-all duration-200
            group-hover:translate-x-0.5
            group-hover:text-white/45
            motion-reduce:transition-none
          "
          aria-hidden="true"
        />
      )}

      {/* Hover shine */}
      <span
        aria-hidden="true"
        className="
          pointer-events-none absolute inset-y-0 -left-20 w-16
          skew-x-[-18deg]
          bg-gradient-to-r from-transparent via-white/[0.08] to-transparent
          opacity-0 transition-all duration-500
          group-hover:left-[110%] group-hover:opacity-100
          motion-reduce:hidden
        "
      />
    </NavLink>
  );

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <>
      {/* =====================================================
          MOBILE BACKDROP (<xl only)
      ===================================================== */}

      {variant === "mobile" && (
        <div
          aria-hidden="true"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              onNavigate?.();
            }
          }}
          className="
            fixed inset-0 z-40
            bg-seller-navy-deep/55 backdrop-blur-[3px]
            xl:hidden
          "
        />
      )}

      {/* =====================================================
          SIDEBAR — DARK ROYAL NAVY
      ===================================================== */}

      <aside
        aria-label="Admin navigation"
        className={`
          relative flex h-full min-h-0 flex-col
          overflow-hidden
          ${isRail ? "w-[76px]" : "w-[280px]"}
          border-r border-white/[0.10]
          bg-seller-navy-deep text-white
          transition-[width] duration-300 ease-out
          motion-reduce:transition-none
        `}
      >
        {/* BACKGROUND DECORATION */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div
            className="
              absolute -right-20 -top-20 h-56 w-56
              rounded-full bg-seller-gold/[0.08] blur-3xl
              motion-safe:animate-seller-bg-pulse
              motion-reduce:animate-none
            "
          />
          <div
            className="
              absolute -bottom-24 -left-24 h-64 w-64
              rounded-full bg-seller-navy-light/[0.35] blur-3xl
            "
          />
          <div
            className="
              absolute inset-0
              bg-[linear-gradient(rgba(255,255,255,0.018)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.018)_1px,transparent_1px)]
              bg-[size:32px_32px] opacity-30
            "
          />
        </div>

        {/* CONTENT LAYER */}
        <div className="relative z-10 flex min-h-0 flex-1 flex-col">
          {/* =================================================
              BRAND ROW
          ================================================= */}

          <div
            className={`
              relative shrink-0 border-b border-white/[0.09]
              ${isRail ? "px-2 py-4" : "px-3 py-3.5 min-[375px]:px-4 min-[375px]:py-4 sm:px-5"}
            `}
          >
            <div
              className={`
                flex items-center gap-3
                ${isRail ? "justify-center" : ""}
              `}
            >
              <BrandLogo size={isRail ? "sm" : "md"} />

              {!isRail && (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="m-0 truncate text-sm font-black tracking-[0.13em] text-white">
                      SJR CROWNIA
                    </p>

                    <div className="mt-1 flex items-center gap-1.5">
                      <span
                        className="
                          h-1.5 w-1.5 shrink-0 rounded-full
                          bg-seller-gold
                          shadow-[0_0_8px_rgba(212,175,55,0.65)]
                          motion-safe:animate-seller-status-pulse
                          motion-reduce:animate-none
                        "
                      />
                      <p
                        className="
                          m-0 truncate text-[9px] font-bold
                          uppercase tracking-[0.15em]
                          text-seller-gold-light/75
                        "
                      >
                        Admin Console
                      </p>
                    </div>
                  </div>

                  <RailToggle
                    collapsed={collapsed}
                    onToggle={onToggleCollapsed}
                  />

                  {variant === "mobile" && (
                    <button
                      type="button"
                      onClick={onNavigate}
                      aria-label="Close admin navigation"
                      className="
                        flex h-9 w-9 shrink-0 items-center justify-center
                        rounded-xl border border-white/[0.10]
                        bg-white/[0.05] text-white/65
                        transition-all duration-200
                        hover:border-seller-gold/30
                        hover:bg-seller-gold/10
                        hover:text-seller-gold-light
                        active:scale-95
                        focus-visible:outline-none
                        focus-visible:ring-2
                        focus-visible:ring-seller-gold/70
                        motion-reduce:transition-none
                        motion-reduce:active:scale-100
                      "
                    >
                      <i className="bi bi-x-lg text-sm" aria-hidden="true" />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* =================================================
              ADMIN IDENTITY CARD
          ================================================= */}

          <div
            className={`
              shrink-0 border-b border-white/[0.09]
              p-3 min-[375px]:p-4
              ${isRail ? "px-2" : ""}
            `}
          >
            <div
              className={`
                group relative flex items-center gap-3 overflow-hidden
                rounded-2xl border border-white/[0.09]
                bg-white/[0.045] p-3
                transition-all duration-300
                hover:border-seller-gold/25
                hover:bg-white/[0.06]
                motion-reduce:transition-none
                ${isRail ? "justify-center p-2" : ""}
              `}
            >
              {!isRail && (
                <div
                  aria-hidden="true"
                  className="
                    pointer-events-none absolute -right-8 -top-8
                    h-20 w-20 rounded-full bg-seller-gold/[0.07]
                    blur-2xl opacity-0
                    transition-opacity duration-300
                    group-hover:opacity-100
                    motion-reduce:transition-none
                  "
                />
              )}

              {/* Avatar */}
              <div
                className="
                  relative h-10 w-10 shrink-0 overflow-hidden
                  rounded-full border-2 border-seller-gold/50
                  bg-white
                  shadow-[0_5px_16px_rgba(0,0,0,0.25)]
                  transition-all duration-300
                  group-hover:border-seller-gold
                  group-hover:shadow-seller-gold
                  motion-reduce:transition-none
                "
              >
                {profileImage ? (
                  <img
                    src={profileImage}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    onError={(event) => {
                      event.currentTarget.style.display = "none";
                    }}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="
                      flex h-full w-full items-center justify-center
                      bg-gradient-to-br from-seller-gold to-seller-gold-light
                      text-sm font-black text-seller-navy
                    "
                  >
                    {adminInitial}
                  </div>
                )}

                <span
                  aria-hidden="true"
                  className="
                    absolute bottom-0 right-0 h-2.5 w-2.5
                    rounded-full border-2 border-seller-navy-deep
                    bg-seller-success-500
                    motion-safe:animate-seller-status-pulse
                    motion-reduce:animate-none
                  "
                  title="Signed in"
                />
              </div>

              {/* Admin info */}
              {!isRail && (
                <div className="relative min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <p className="m-0 min-w-0 truncate text-xs font-bold text-white">
                      {adminName}
                    </p>
                    {verified && (
                      <i
                        className="
                          bi bi-patch-check-fill shrink-0
                          text-[11px] text-seller-gold
                        "
                        title="Verified admin"
                        aria-label="Verified admin"
                      />
                    )}
                  </div>

                  <p className="m-0 mt-0.5 truncate text-[10px] text-white/45">
                    {adminEmail || roleLabel}
                  </p>
                </div>
              )}

              {!isRail && (
                <i
                  className="
                    bi bi-chevron-right shrink-0
                    text-[9px] text-white/20
                    transition-all duration-200
                    group-hover:translate-x-0.5
                    group-hover:text-seller-gold
                    motion-reduce:transition-none
                  "
                  aria-hidden="true"
                />
              )}
            </div>
          </div>

          {/* =================================================
              NAVIGATION
          ================================================= */}

          <nav
            aria-label="Admin console sections"
            className={`
              min-h-0 flex-1 overflow-y-auto overscroll-contain
              ${isRail ? "px-2 py-4" : "px-2.5 py-4 min-[375px]:px-3 sm:py-5"}
              [scrollbar-width:thin]
              [scrollbar-color:rgba(212,175,55,.45)_transparent]
            `}
          >
            {visibleSections.map((section, sectionIndex) => (
              <div
                key={section.section}
                className={
                  sectionIndex === visibleSections.length - 1
                    ? "mb-1"
                    : "mb-5"
                }
              >
                {/* Section heading (gold, uppercase, tracked) */}
                {!isRail && (
                  <div className="mb-2 flex items-center gap-2 px-3">
                    <span
                      aria-hidden="true"
                      className="h-px w-4 shrink-0 bg-seller-gold/40"
                    />
                    <span
                      className="
                        truncate text-[9px] font-black
                        uppercase tracking-[0.18em]
                        text-seller-gold-light/55
                      "
                    >
                      {section.section}
                    </span>
                    <span
                      aria-hidden="true"
                      className="h-px min-w-0 flex-1 bg-white/[0.05]"
                    />
                  </div>
                )}

                {isRail && sectionIndex > 0 && (
                  <div
                    aria-hidden="true"
                    className="mx-auto mb-2 h-px w-6 bg-white/[0.08]"
                  />
                )}

                {/* Items */}
                <div className="space-y-1">
                  {section.items.map(renderNavItem)}
                </div>
              </div>
            ))}
          </nav>

          {/* =================================================
              BOTTOM AREA
          ================================================= */}

          <div
            className={`
              shrink-0 border-t border-white/[0.09]
              ${isRail ? "px-2 py-3" : "p-3 min-[375px]:p-4"}
            `}
          >
            {/* Role badge */}
            {!isRail && (
              <div
                className="
                  mb-3 flex items-center justify-between
                  rounded-xl border border-seller-gold/15
                  bg-seller-gold/[0.055]
                  px-3 py-2.5
                "
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="
                      h-2 w-2 shrink-0 rounded-full
                      bg-seller-success-500
                      shadow-[0_0_8px_rgba(34,197,94,0.45)]
                      motion-safe:animate-seller-status-pulse
                      motion-reduce:animate-none
                    "
                  />
                  <span className="truncate text-[10px] font-semibold text-white/70">
                    {roleLabel}
                  </span>
                </div>
                <i
                  className="
                    bi bi-shield-check shrink-0
                    text-xs text-seller-gold
                  "
                  aria-hidden="true"
                />
              </div>
            )}

            {/* Logout */}
            <button
              type="button"
              onClick={handleLogout}
              title={isRail ? "Logout" : undefined}
              className={`
                group flex min-h-[44px] w-full items-center gap-3
                rounded-xl border border-white/[0.09]
                bg-white/[0.035] px-3 py-2.5
                text-left text-sm font-semibold text-white/65
                transition-all duration-200
                hover:border-red-400/25
                hover:bg-red-400/[0.08]
                hover:text-red-300
                active:scale-[0.99]
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-red-300/50
                motion-reduce:transition-none
                motion-reduce:active:scale-100
                ${isRail ? "justify-center px-2" : ""}
              `}
            >
              <span
                className="
                  flex h-9 w-9 shrink-0 items-center justify-center
                  rounded-lg bg-white/[0.055] text-white/55
                  transition-all duration-200
                  group-hover:bg-red-400/10
                  group-hover:text-red-300
                  motion-reduce:transition-none
                "
              >
                <i
                  className="bi bi-box-arrow-right text-base"
                  aria-hidden="true"
                />
              </span>

              {!isRail && (
                <>
                  <span className="truncate">Logout</span>
                  <i
                    className="
                      bi bi-arrow-right ml-auto text-xs text-white/20
                      transition-all duration-200
                      group-hover:translate-x-0.5
                      group-hover:text-red-300
                      motion-reduce:transition-none
                    "
                    aria-hidden="true"
                  />
                </>
              )}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

AdminSidebar.displayName = "AdminSidebar";