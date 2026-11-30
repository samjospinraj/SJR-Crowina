// src/layouts/super_admin/SuperAdminSidebar.jsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import "bootstrap-icons/font/bootstrap-icons.css";

import {
  selectSuperAdminDisplayName,
  selectSuperAdminEmail,
  selectCanManageSuperAdmins,
  selectSuperAdminMfaEnabled,
  selectSuperAdminLogoutLoading,
  logoutSuperAdmin,
} from "../../redux/super_admin/slices/superAdminAuthSlice";

const LOGO_SRC = "/images/sjr-crownia.png";
const MOBILE_BREAKPOINT = 1024;
const STORAGE_KEY_COLLAPSED = "sjr_crownia_super_admin_sidebar_collapsed";
const NAV_ID = "super-admin-sidebar-nav";

/* =========================================================
   NAVIGATION CONFIG
   ---------------------------------------------------------
   ✅ NEW: added a "Catalog" section with a Categories
   route so the SuperAdminCategoriesPage built in the
   previous round is reachable. Placed between Overview
   and Governance because it's core data management, not
   user/role management.
========================================================= */

const NAV_SECTIONS = Object.freeze(
  [
    {
      id: "overview",
      label: "Overview",
      items: [
        { id: "dashboard", label: "Dashboard", icon: "bi-speedometer2", to: "/super-admin/dashboard", end: true },
        { id: "analytics", label: "Analytics", icon: "bi-graph-up-arrow", to: "/super-admin/analytics" },
      ],
    },
    {
      id: "catalog",
      label: "Catalog",
      items: [
        /* 🆕 Categories page lives at src/pages/super_admin/SuperAdminCategoriesPage.jsx */
        { id: "categories", label: "Categories", icon: "bi-diagram-3", to: "/super-admin/categories" },
        { id: "products", label: "Products", icon: "bi-box-seam", to: "/super-admin/products" },
      ],
    },
    {
      id: "governance",
      label: "Governance",
      items: [
        { id: "sellers", label: "Sellers", icon: "bi-shop-window", to: "/super-admin/sellers" },
        { id: "admins", label: "Admins", icon: "bi-person-badge", to: "/super-admin/admins" },
        { id: "moderators", label: "Moderators", icon: "bi-person-check", to: "/super-admin/moderators" },
        { id: "super-admins", label: "Super Admins", icon: "bi-shield-lock", to: "/super-admin/super-admins", permission: "canManageSuperAdmins" },
      ],
    },
    {
      id: "operations",
      label: "Operations",
      items: [
        { id: "audit-log", label: "Audit Log", icon: "bi-journal-text", to: "/super-admin/audit-log" },
        { id: "recovery", label: "Recovery Keys", icon: "bi-key", to: "/super-admin/recovery-keys", permission: "canManageSuperAdmins" },
        { id: "backup", label: "Backup", icon: "bi-cloud-arrow-down", to: "/super-admin/backup", permission: "canManageSuperAdmins" },
      ],
    },
    {
      id: "access-control",
      label: "Access control",
      items: [
        { id: "roles", label: "Roles", icon: "bi-person-gear", to: "/super-admin/roles", permission: "canManageSuperAdmins" },
        { id: "permissions", label: "Permissions", icon: "bi-shield-check", to: "/super-admin/permissions", permission: "canManageSuperAdmins" },
        { id: "security", label: "Security", icon: "bi-shield-lock", to: "/super-admin/security", permission: "canManageSuperAdmins" },
      ],
    },
    {
      id: "system",
      label: "System",
      items: [
        { id: "system-health", label: "System health", icon: "bi-heart-pulse", to: "/super-admin/system-health" },
        { id: "setup", label: "Setup checklist", icon: "bi-list-check", to: "/super-admin/setup" },
        { id: "settings", label: "Platform settings", icon: "bi-gear", to: "/super-admin/settings" },
        { id: "profile", label: "Profile", icon: "bi-person-circle", to: "/super-admin/profile" },
      ],
    },
  ].map((section) =>
    Object.freeze({
      ...section,
      items: Object.freeze(section.items.map(Object.freeze)),
    })
  )
);

/* =========================================================
   STORAGE / HELPERS
========================================================= */

const readCollapsedPref = () => {
  try {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(STORAGE_KEY_COLLAPSED) === "1";
  } catch {
    return false;
  }
};

const writeCollapsedPref = (value) => {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(STORAGE_KEY_COLLAPSED, value ? "1" : "0");
  } catch {
    /* Local storage may be disabled by the browser. */
  }
};

const deriveInitials = (name, email) => {
  const source = String(name || email || "").trim();
  if (!source) return "SA";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
};

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "textarea:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

const Icon = ({ name, className = "" }) => (
  <i aria-hidden="true" className={`bi ${name} ${className}`.trim()} />
);

/* =========================================================
   SMALL COMPONENTS
========================================================= */

const SectionHeader = ({ label, collapsed }) => {
  if (collapsed) return null;
  return (
    <div className="select-none px-3 pb-1.5 pt-4 text-[10px] font-bold uppercase tracking-[0.14em] text-white/40">
      {label}
    </div>
  );
};

const NavItem = ({ item, collapsed, onNavigate, delayMs = 0, animate }) => {
  const baseClasses = [
    "group relative flex items-center gap-3 rounded-xl px-3 py-2.5",
    "text-sm font-medium text-white/75",
    "transition-all duration-200 ease-out",
    "hover:bg-white/[0.07] hover:text-white",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60 focus-visible:ring-offset-0",
    collapsed ? "justify-center px-0" : "",
  ].join(" ");

  const activeClasses = [
    "bg-gradient-to-r from-white/[0.14] to-white/[0.05]",
    "text-white",
    "shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]",
    "before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2",
    "before:h-6 before:w-[3px] before:rounded-r-full",
    "before:bg-gradient-to-b before:from-seller-gold-300 before:to-seller-gold-500",
  ].join(" ");

  const style = animate && delayMs ? { animationDelay: `${delayMs}ms` } : undefined;
  const entranceClass = animate ? "animate-seller-row-reveal" : "";

  return (
    <li className={entranceClass} style={style}>
      <NavLink
        to={item.to}
        end={item.end === true}
        onClick={onNavigate}
        className={({ isActive }) =>
          `${baseClasses} ${isActive ? activeClasses : ""}`
        }
      >
        <span className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.04] text-[14px] transition-colors group-hover:bg-white/[0.08]">
          <Icon name={item.icon} />
        </span>

        {!collapsed && <span className="flex-1 truncate">{item.label}</span>}

        {collapsed && (
          <span
            role="tooltip"
            className="pointer-events-none absolute left-full z-[100] ml-2 whitespace-nowrap rounded-lg border border-white/10 bg-seller-navy-deep/95 px-3 py-1.5 text-xs font-semibold text-white opacity-0 shadow-xl backdrop-blur-md transition-all duration-200 group-hover:translate-x-1 group-hover:opacity-100 group-focus-within:translate-x-1 group-focus-within:opacity-100"
          >
            {item.label}
            <span className="absolute -left-1 top-1/2 -translate-y-1/2 h-2 w-2 rotate-45 border-b border-l border-white/10 bg-seller-navy-deep/95" />
          </span>
        )}
      </NavLink>
    </li>
  );
};

const Brand = ({ collapsed }) => (
  <div className={`flex items-center gap-3 px-3 py-1 transition-all ${collapsed ? "justify-center px-0" : ""}`}>
    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-seller-gold-400/40 bg-gradient-to-br from-seller-gold-500/25 to-seller-navy-deep shadow-[0_6px_18px_rgba(212,175,55,0.20)] animate-seller-logo-glow">
      <img
        src={LOGO_SRC}
        alt="SJR Crownia Logo"
        className="h-full w-full object-cover"
        onError={(e) => {
          e.currentTarget.style.display = "none";
          e.currentTarget.nextSibling.style.display = "block";
        }}
      />
      <span className="hidden font-serif text-lg font-black tracking-tight text-seller-gold-200">
        SJ
      </span>
    </div>
    {!collapsed && (
      <div className="min-w-0">
        <div className="truncate text-sm font-black tracking-wide text-white">
          SJR CROWNIA
        </div>
        <div className="truncate text-[10px] font-semibold uppercase tracking-[0.18em] text-white/40">
          Super Admin
        </div>
      </div>
    )}
  </div>
);

const UserFooter = ({ collapsed, displayName, email, canManage, mfaEnabled, onLogout, loggingOut }) => {
  const initials = useMemo(() => deriveInitials(displayName, email), [displayName, email]);

  return (
    <div className={`border-t border-white/[0.06] p-3 ${collapsed ? "flex flex-col items-center gap-2" : ""}`}>
      <div className={`flex items-center gap-3 ${collapsed ? "justify-center" : ""}`}>
        <div
          title={collapsed ? displayName || email || "Super Admin" : undefined}
          className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-seller-gold-400/30 bg-gradient-to-br from-seller-gold-600/40 to-seller-navy-deep text-sm font-bold text-seller-gold-100"
        >
          {initials}
          {mfaEnabled && (
            <span
              aria-label="MFA enabled"
              title="MFA enabled"
              className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-seller-navy-deep bg-seller-emerald-500 text-[7px] text-white animate-seller-status-pulse"
            >
              <i aria-hidden="true" className="bi bi-shield-fill-check" />
            </span>
          )}
        </div>

        {!collapsed && (
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold text-white">
              {displayName || "Super Admin"}
            </div>
            <div className="truncate text-[10px] text-white/45">{email || "—"}</div>
            {canManage && (
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-seller-gold-500/15 px-1.5 py-0.5 text-[9px] font-bold text-seller-gold-200">
                <Icon name="bi-star-fill" className="text-[7px]" />
                Can manage
              </span>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onLogout}
        disabled={loggingOut}
        title={collapsed ? "Sign out" : undefined}
        aria-busy={loggingOut ? "true" : "false"}
        className={`mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs font-semibold text-white/75 transition-all hover:border-seller-danger-400/40 hover:bg-seller-danger-500/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60 disabled:opacity-60 ${
          collapsed ? "px-0 h-10 w-10 mx-auto" : ""
        }`}
      >
        {loggingOut ? (
          <span aria-hidden="true" className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
        ) : (
          <Icon name="bi-box-arrow-right" />
        )}
        {!collapsed && (
          <span aria-live="polite">
            {loggingOut ? "Signing out…" : "Sign out"}
          </span>
        )}
      </button>
    </div>
  );
};

/* =========================================================
   SIDEBAR
========================================================= */

const SuperAdminSidebar = ({ open = false, onClose = () => {}, onNavigate = () => {} }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  const displayName = useSelector(selectSuperAdminDisplayName);
  const email = useSelector(selectSuperAdminEmail);
  const canManageSuperAdmins = useSelector(selectCanManageSuperAdmins);
  const mfaEnabled = useSelector(selectSuperAdminMfaEnabled);

  const sliceLogoutLoading = useSelector(selectSuperAdminLogoutLoading);
  const [loggingOut, setLoggingOut] = useState(false);
  const isLoggingOut = loggingOut || sliceLogoutLoading;

  const [collapsed, setCollapsed] = useState(() => readCollapsedPref());

  const sidebarRef = useRef(null);
  const closeButtonRef = useRef(null);
  const previousFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const mountedRef = useRef(true);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth < MOBILE_BREAKPOINT;
  });

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onResize = () => setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    writeCollapsedPref(collapsed);
  }, [collapsed]);

  /* Auto-close drawer on route change (mobile). */
  useEffect(() => {
    if (isMobile && open) onCloseRef.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  /* Body scroll lock while drawer is open. */
  useEffect(() => {
    if (!isMobile || !open) return undefined;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = original; };
  }, [isMobile, open]);

  /* ---------------------------------------------------------
     🆕 Escape key closes the mobile drawer.
  --------------------------------------------------------- */
  useEffect(() => {
    if (!isMobile || !open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current?.();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isMobile, open]);

  /* ---------------------------------------------------------
     🆕 Focus management:
       • on open  → remember what was focused, focus the close button
       • on close → return focus to the remembered element
  --------------------------------------------------------- */
  useEffect(() => {
    if (!isMobile) return undefined;
    if (open) {
      previousFocusRef.current =
        typeof document !== "undefined" ? document.activeElement : null;
      // Defer so the drawer has actually rendered.
      const t = setTimeout(() => {
        if (closeButtonRef.current) closeButtonRef.current.focus();
      }, 0);
      return () => clearTimeout(t);
    }
    const prev = previousFocusRef.current;
    previousFocusRef.current = null;
    if (prev && typeof prev.focus === "function" && prev.isConnected !== false) {
      try { prev.focus(); } catch { /* ignore */ }
    }
    return undefined;
  }, [isMobile, open]);

  /* ---------------------------------------------------------
     🆕 Focus trap while drawer is open.
     Wraps Tab/Shift+Tab within focusable elements inside the drawer.
  --------------------------------------------------------- */
  useEffect(() => {
    if (!isMobile || !open) return undefined;
    const root = sidebarRef.current;
    if (!root) return undefined;

    const onKeyDown = (e) => {
      if (e.key !== "Tab") return;
      const nodes = Array.from(root.querySelectorAll(FOCUSABLE_SELECTOR))
        .filter((el) => !el.hasAttribute("disabled") && el.offsetParent !== null);
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement;

      if (e.shiftKey && (active === first || !root.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !root.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isMobile, open]);

  const visibleSections = useMemo(() => {
    return NAV_SECTIONS.map((section) => {
      const items = section.items.filter((item) => {
        if (item.permission === "canManageSuperAdmins") {
          return canManageSuperAdmins === true;
        }
        return true;
      });
      return { ...section, items };
    }).filter((section) => section.items.length > 0);
  }, [canManageSuperAdmins]);

  const handleToggleCollapse = useCallback(() => {
    setCollapsed((c) => !c);
  }, []);

  const handleNavigate = useCallback(() => {
    onNavigate();
    if (isMobile) onCloseRef.current?.();
  }, [isMobile, onNavigate]);

  const handleLogout = useCallback(async () => {
    if (isLoggingOut) return;
    setLoggingOut(true);
    try {
      await dispatch(logoutSuperAdmin()).unwrap();
    } catch {
      /* The local session is cleared by the rejected logout reducer. */
    }
    finally {
      if (mountedRef.current) setLoggingOut(false);
      navigate("/super-admin/login", { replace: true });
    }
  }, [dispatch, isLoggingOut, navigate]);

  const isCollapsedDesktop = collapsed && !isMobile;

  const asideBase = "flex flex-col bg-gradient-to-b from-seller-navy-deep via-seller-navy to-seller-navy-deep text-white shadow-[0_20px_60px_rgba(7,29,73,0.35)] border-r border-white/[0.06] transition-[width,transform] duration-300 ease-out motion-reduce:transition-none shrink-0";

  const desktopClasses = `hidden lg:flex ${isCollapsedDesktop ? "w-[76px]" : "w-[272px]"} h-full`;
  const mobileClasses = `fixed inset-y-0 left-0 z-[70] w-[280px] sm:w-[300px] h-full transform ${open ? "translate-x-0" : "-translate-x-full"} lg:hidden`;

  const body = (
    <>
      <div className="flex items-center justify-between px-2 pb-2 pt-4">
        <Brand collapsed={isCollapsedDesktop} />
        {!isMobile ? (
          <button
            type="button"
            onClick={handleToggleCollapse}
            aria-label={isCollapsedDesktop ? "Expand sidebar" : "Collapse sidebar"}
            /* 🆕 a11y: expose state + controlled region */
            aria-expanded={!isCollapsedDesktop}
            aria-controls={NAV_ID}
            className="ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60"
          >
            <Icon name={isCollapsedDesktop ? "bi-chevron-double-right" : "bi-chevron-double-left"} />
          </button>
        ) : (
          <button
            type="button"
            ref={closeButtonRef}
            onClick={() => onCloseRef.current?.()}
            aria-label="Close navigation"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60"
          >
            <Icon name="bi-x-lg" />
          </button>
        )}
      </div>

      <div className="mx-3 h-px bg-gradient-to-r from-transparent via-seller-gold-400/25 to-transparent" />

      <nav
        id={NAV_ID}
        aria-label="Super admin navigation"
        className="no-scrollbar flex-1 overflow-y-auto overflow-x-hidden px-2 pb-2"
      >
        {visibleSections.map((section, sectionIndex) => {
          const sectionDelayBase = Math.min(sectionIndex * 40, 160);
          return (
            <div key={section.id} className="mb-1">
              <SectionHeader label={section.label} collapsed={isCollapsedDesktop} />
              <ul className="space-y-1">
                {section.items.map((item, itemIndex) => (
                  <NavItem
                    key={item.id}
                    item={item}
                    collapsed={isCollapsedDesktop}
                    onNavigate={handleNavigate}
                    animate={isMobile && open}
                    delayMs={sectionDelayBase + Math.min(itemIndex * 30, 120)}
                  />
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      <UserFooter
        collapsed={isCollapsedDesktop}
        displayName={displayName}
        email={email}
        canManage={canManageSuperAdmins}
        mfaEnabled={mfaEnabled}
        onLogout={handleLogout}
        loggingOut={isLoggingOut}
      />
    </>
  );

  return (
    <>
      {/* Desktop rail — sticky, locks to viewport height inside the flex shell */}
      <aside className={`${asideBase} ${desktopClasses} sticky top-0`} aria-label="Super admin sidebar">
        {body}
      </aside>

      {/* Mobile overlay */}
      <div
        aria-hidden="true"
        onClick={() => onCloseRef.current?.()}
        className={`fixed inset-0 z-[60] bg-seller-navy-deep/60 backdrop-blur-sm transition-opacity duration-300 lg:hidden ${
          open ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      {/* Mobile drawer stays inert until it is opened. */}
      <aside
        ref={sidebarRef}
        role="dialog"
        aria-modal={open ? "true" : undefined}
        aria-label="Super admin navigation"
        aria-hidden={!open}
        inert={!open}
        className={`${asideBase} ${mobileClasses}`}
      >
        {body}
      </aside>
    </>
  );
};

export default SuperAdminSidebar;