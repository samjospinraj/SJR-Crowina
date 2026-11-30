"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN SIDEBAR

   FILE:
   src/dashboards/admin/components/AdminSidebar.jsx

   RESPONSIBILITIES
   ---------------------------------------------------------
   • Primary + secondary admin navigation.
   • Role-aware visibility (super-admin-only items).
   • Permission-aware visibility (per-item `permission`).
   • Active route highlighting.
   • Desktop collapse to icon-only mode (persisted).
   • Mobile drawer mode (slide-in from the left).
   • Footer with admin identity + sign out.
   • Badge counts for notifications and messages.

   INTEGRATION
   ---------------------------------------------------------
   • Reads session via useAdminSafe() (AdminContext).
   • Reads unread counts via useNotificationsSafe().
   • Accepts onNavigate prop so a mobile drawer can close
     itself when a link is clicked.
   • Accepts collapsed prop for controlled mode; falls
     back to internal state when uncontrolled.

   DESIGN
   ---------------------------------------------------------
   • Tailwind-only. No external CSS file.
   • Light mode only.
   • Uses seller-* design tokens from index.css.
   • Every animation gated with `motion-reduce:`.

   ACCESSIBILITY
   ---------------------------------------------------------
   • <nav aria-label="Admin primary navigation">
   • aria-current="page" on the active link
   • aria-expanded on collapsible groups
   • Focus rings on every interactive element
========================================================= */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { NavLink, useLocation, useNavigate } from "react-router-dom";

/* =========================================================
   CONTEXTS
========================================================= */

import { useAdminSafe } from "../../../contexts/admin/AdminContext";

/* Optional notification context — safe when missing. */
let useNotificationsSafe = () => null;

try {
  /* eslint-disable-next-line global-require */
  const notificationsModule = require("../../../contexts/NotificationContext");
  if (typeof notificationsModule?.useNotifications === "function") {
    useNotificationsSafe = () => {
      try {
        return notificationsModule.useNotifications();
      } catch {
        return null;
      }
    };
  } else if (
    typeof notificationsModule?.useNotificationContext === "function"
  ) {
    useNotificationsSafe = () => {
      try {
        return notificationsModule.useNotificationContext();
      } catch {
        return null;
      }
    };
  }
} catch {
  /* notification context not available — sidebar still works */
}

/* =========================================================
   ENVIRONMENT
========================================================= */

const IS_DEV = (() => {
  try {
    if (
      typeof import.meta !== "undefined" &&
      import.meta &&
      import.meta.env
    ) {
      if (typeof import.meta.env.DEV === "boolean") {
        return import.meta.env.DEV;
      }
      if (typeof import.meta.env.MODE === "string") {
        return import.meta.env.MODE !== "production";
      }
    }
  } catch {
    /* ignore */
  }
  try {
    if (
      typeof process !== "undefined" &&
      process &&
      process.env &&
      typeof process.env.NODE_ENV === "string"
    ) {
      return process.env.NODE_ENV !== "production";
    }
  } catch {
    /* ignore */
  }
  return false;
})();

/* =========================================================
   CONSTANTS
========================================================= */

const COLLAPSE_STORAGE_KEY = "sjr_crownia_admin_sidebar_collapsed";

/* =========================================================
   INLINE ICONS
   ---------------------------------------------------------
   Consistent 20x20 stroke-2 icons. No external dependency.
========================================================= */

function CrownIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M5 16 3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5Zm14 3c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1v-1h14v1Z" />
    </svg>
  );
}

function DashboardIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="3" width="7" height="9" rx="1" />
      <rect x="14" y="3" width="7" height="5" rx="1" />
      <rect x="14" y="12" width="7" height="9" rx="1" />
      <rect x="3" y="16" width="7" height="5" rx="1" />
    </svg>
  );
}

function SellersIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2" />
      <circle cx="10" cy="7" r="4" />
      <path d="M21 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function ProductsIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
    </svg>
  );
}

function CategoriesIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  );
}

function OrdersIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
      <path d="M3 6h18" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </svg>
  );
}

function PaymentsIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20" />
    </svg>
  );
}

function AnalyticsIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3 3v18h18" />
      <path d="m7 15 4-4 3 3 5-6" />
    </svg>
  );
}

function ChatIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function BellIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

function SupportIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <path d="M12 17h.01" />
    </svg>
  );
}

function SettingsIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
    </svg>
  );
}

function ActivityIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
    </svg>
  );
}

function ShieldIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
    </svg>
  );
}

function ChevronLeftIcon({ className = "h-4 w-4" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

function ChevronRightIcon({ className = "h-4 w-4" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

function LogoutIcon({ className = "h-4 w-4" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

/* =========================================================
   NAVIGATION DEFINITION
   ---------------------------------------------------------
   Each item:
     { key, label, to, icon, end?, superAdminOnly?, permission?, badgeKey? }
========================================================= */

const PRIMARY_NAV = Object.freeze([
  {
    key: "dashboard",
    label: "Dashboard",
    to: "/admin/dashboard",
    icon: DashboardIcon,
    end: true,
  },
  {
    key: "sellers",
    label: "Sellers",
    to: "/admin/sellers",
    icon: SellersIcon,
    permission: "sellers.view",
  },
  {
    key: "products",
    label: "Products",
    to: "/admin/products",
    icon: ProductsIcon,
    permission: "products.view",
  },
  {
    key: "categories",
    label: "Categories",
    to: "/admin/categories",
    icon: CategoriesIcon,
    permission: "categories.view",
  },
  {
    key: "orders",
    label: "Orders",
    to: "/admin/orders",
    icon: OrdersIcon,
    permission: "orders.view",
  },
  {
    key: "payments",
    label: "Payments",
    to: "/admin/payments",
    icon: PaymentsIcon,
    permission: "payments.view",
  },
  {
    key: "analytics",
    label: "Analytics",
    to: "/admin/analytics",
    icon: AnalyticsIcon,
    permission: "analytics.view",
  },
]);

const SECONDARY_NAV = Object.freeze([
  {
    key: "chat",
    label: "Messages",
    to: "/admin/chat",
    icon: ChatIcon,
    badgeKey: "messages",
  },
  {
    key: "notifications",
    label: "Notifications",
    to: "/admin/notifications",
    icon: BellIcon,
    badgeKey: "notifications",
  },
  {
    key: "support",
    label: "Support",
    to: "/admin/support",
    icon: SupportIcon,
  },
]);

const SYSTEM_NAV = Object.freeze([
  {
    key: "settings",
    label: "Settings",
    to: "/admin/settings",
    icon: SettingsIcon,
    permission: "settings.view",
  },
  {
    key: "activity",
    label: "Activity log",
    to: "/admin/activity",
    icon: ActivityIcon,
    permission: "activity.view",
  },
  {
    key: "roles",
    label: "Roles & Permissions",
    to: "/admin/roles",
    icon: ShieldIcon,
    superAdminOnly: true,
  },
]);

/* =========================================================
   HOOK — PERSIST COLLAPSED STATE
========================================================= */

function usePersistedCollapse(controlledCollapsed) {
  const isControlled = typeof controlledCollapsed === "boolean";

  const [internalCollapsed, setInternalCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(COLLAPSE_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  const collapsed = isControlled ? controlledCollapsed : internalCollapsed;

  const setCollapsed = useCallback(
    (next) => {
      const value = typeof next === "function" ? next(collapsed) : next;

      if (!isControlled) {
        setInternalCollapsed(value);
      }

      try {
        window.localStorage.setItem(
          COLLAPSE_STORAGE_KEY,
          value ? "true" : "false"
        );
      } catch {
        /* ignore */
      }
    },
    [collapsed, isControlled]
  );

  return [collapsed, setCollapsed];
}

/* =========================================================
   SUBCOMPONENT — BADGE
========================================================= */

function NavBadge({ count, collapsed = false }) {
  if (!count || count <= 0) return null;

  const label = count > 99 ? "99+" : String(count);

  if (collapsed) {
    return (
      <span
        aria-hidden="true"
        className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-seller-danger-500 ring-2 ring-white"
      />
    );
  }

  return (
    <span
      role="status"
      aria-label={`${count} unread`}
      className={[
        "ml-auto inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5",
        "bg-seller-danger-500 text-[10px] font-bold leading-none text-white",
        "animate-[seller-badge-pop_0.4s_cubic-bezier(0.34,1.56,0.64,1)_both]",
        "motion-reduce:animate-none",
      ].join(" ")}
    >
      {label}
    </span>
  );
}

/* =========================================================
   SUBCOMPONENT — NAV ITEM
========================================================= */

function NavItem({
  item,
  collapsed = false,
  badgeCount = 0,
  onNavigate,
}) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={() => onNavigate?.()}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        [
          "group relative flex items-center gap-3 rounded-xl px-3 py-2.5",
          "text-sm font-medium transition-all duration-200",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
          "active:scale-[0.99] motion-reduce:active:scale-100",
          collapsed ? "justify-center px-2" : "",
          isActive
            ? "bg-seller-navy text-white shadow-[0_6px_18px_rgba(7,29,73,0.18)]"
            : "text-seller-text-secondary hover:bg-seller-surface-hover hover:text-seller-navy",
        ].join(" ")
      }
    >
      {({ isActive }) => (
        <>
          {/* Gold accent bar on active */}
          {isActive && !collapsed && (
            <span
              aria-hidden="true"
              className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r-full bg-seller-gold"
            />
          )}

          <span
            className={[
              "relative flex h-5 w-5 shrink-0 items-center justify-center",
              isActive ? "text-seller-gold" : "text-seller-text-light group-hover:text-seller-navy",
            ].join(" ")}
          >
            <Icon className="h-5 w-5" />
            {collapsed && badgeCount > 0 && (
              <NavBadge count={badgeCount} collapsed />
            )}
          </span>

          {!collapsed && (
            <>
              <span className="truncate">{item.label}</span>
              <NavBadge count={badgeCount} />
            </>
          )}
        </>
      )}
    </NavLink>
  );
}

/* =========================================================
   SUBCOMPONENT — SECTION
========================================================= */

function NavSection({ label, items, collapsed, badgeCounts, onNavigate }) {
  if (!items || items.length === 0) return null;

  return (
    <div className="px-3">
      {!collapsed && label ? (
        <p className="px-3 pb-1.5 pt-3 text-[10px] font-bold uppercase tracking-[0.14em] text-seller-text-faint">
          {label}
        </p>
      ) : (
        !collapsed && <div className="h-3" />
      )}

      {collapsed && (
        <div className="mx-auto my-3 h-px w-6 bg-seller-border-light" aria-hidden="true" />
      )}

      <nav
        aria-label={label || "Navigation"}
        className="flex flex-col gap-1"
      >
        {items.map((item) => (
          <NavItem
            key={item.key}
            item={item}
            collapsed={collapsed}
            badgeCount={badgeCounts?.[item.badgeKey] || 0}
            onNavigate={onNavigate}
          />
        ))}
      </nav>
    </div>
  );
}

/* =========================================================
   SUBCOMPONENT — FOOTER (ADMIN IDENTITY)
========================================================= */

function SidebarFooter({
  admin,
  isSuperAdmin,
  collapsed = false,
  onSignOut,
}) {
  const displayName =
    admin?.name ||
    admin?.fullName ||
    admin?.full_name ||
    admin?.email ||
    "Administrator";

  const initial = String(displayName).trim().charAt(0).toUpperCase() || "A";

  return (
    <div className="border-t border-seller-border-light p-3">
      <div
        className={[
          "flex items-center gap-3 rounded-xl p-2 transition-colors",
          "hover:bg-seller-surface-hover",
          collapsed ? "justify-center" : "",
        ].join(" ")}
      >
        <span
          className={[
            "flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full",
            "bg-gradient-to-br from-seller-navy to-seller-navy-light",
            "text-xs font-bold text-white ring-2 ring-white",
          ].join(" ")}
          aria-hidden="true"
        >
          {admin?.avatar || admin?.profileImage ? (
            <img
              src={admin.avatar || admin.profileImage}
              alt=""
              className="h-full w-full object-cover"
              onError={(event) => {
                event.currentTarget.style.display = "none";
              }}
            />
          ) : (
            initial
          )}
        </span>

        {!collapsed && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-seller-text">
              {displayName}
            </p>
            <p
              className={[
                "truncate text-[11px] font-semibold",
                isSuperAdmin
                  ? "text-seller-gold-deep"
                  : "text-seller-text-light",
              ].join(" ")}
            >
              {isSuperAdmin ? "Super Admin" : "Administrator"}
            </p>
          </div>
        )}

        {!collapsed && (
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            title="Sign out"
            className={[
              "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
              "text-seller-text-light transition-colors",
              "hover:bg-seller-danger-50 hover:text-seller-danger-600",
              "focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
            ].join(" ")}
          >
            <LogoutIcon />
          </button>
        )}
      </div>

      {collapsed && (
        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign out"
          title="Sign out"
          className={[
            "mt-1 flex w-full items-center justify-center rounded-xl p-2",
            "text-seller-text-light transition-colors",
            "hover:bg-seller-danger-50 hover:text-seller-danger-600",
            "focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
          ].join(" ")}
        >
          <LogoutIcon />
        </button>
      )}
    </div>
  );
}

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function AdminSidebar({
  /* Controlled collapse — omit to use internal state */
  collapsed: controlledCollapsed,
  onCollapseChange,

  /* Mobile drawer — when true, the caller controls visibility */
  isMobile = false,

  /* Close the mobile drawer when a link is clicked */
  onNavigate = null,

  /* Sign-out handler — falls back to AdminContext.logout */
  onSignOut = null,
}) {
  const navigate = useNavigate();
  const location = useLocation();

  const adminCtx = useAdminSafe();

  const admin = adminCtx?.admin || null;
  const isSuperAdmin = Boolean(adminCtx?.isSuperAdmin);
  const hasPermission = adminCtx?.hasPermission;
  const logout = adminCtx?.logout || null;
  const authLoading = Boolean(adminCtx?.loading);

  /* ---------------------------------------------------------
     COLLAPSE STATE
  --------------------------------------------------------- */

  const [collapsed, setCollapsed] = usePersistedCollapse(
    controlledCollapsed
  );

  const handleToggleCollapse = useCallback(() => {
    setCollapsed((current) => {
      const next = !current;
      try {
        onCollapseChange?.(next);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, [setCollapsed, onCollapseChange]);

  /* ---------------------------------------------------------
     BADGE COUNTS
  --------------------------------------------------------- */

  const notifications = useNotificationsSafe();

  const notificationsCount = useMemo(() => {
    if (typeof notifications?.unreadCount === "number") {
      return notifications.unreadCount;
    }
    const items =
      notifications?.notifications || notifications?.items || [];
    if (!Array.isArray(items)) return 0;
    return items.filter((n) => !n?.read).length;
  }, [notifications]);

  const badgeCounts = useMemo(
    () => ({
      notifications: notificationsCount,
      messages: 0, // wire to chat context when available
    }),
    [notificationsCount]
  );

  /* ---------------------------------------------------------
     PERMISSION FILTER
  --------------------------------------------------------- */

  const canSeeItem = useCallback(
    (item) => {
      if (!item) return false;

      /* Super-admin-only */
      if (item.superAdminOnly && !isSuperAdmin) return false;

      /* Permission-gated */
      if (item.permission) {
        /* Super admins bypass permission checks. */
        if (isSuperAdmin) return true;

        if (typeof hasPermission !== "function") {
          /* If the context doesn't provide hasPermission, fall
             back to showing the item so admins aren't locked
             out of their own dashboard. */
          return true;
        }

        return Boolean(hasPermission(item.permission));
      }

      return true;
    },
    [isSuperAdmin, hasPermission]
  );

  const primaryItems = useMemo(
    () => PRIMARY_NAV.filter(canSeeItem),
    [canSeeItem]
  );

  const secondaryItems = useMemo(
    () => SECONDARY_NAV.filter(canSeeItem),
    [canSeeItem]
  );

  const systemItems = useMemo(
    () => SYSTEM_NAV.filter(canSeeItem),
    [canSeeItem]
  );

  /* ---------------------------------------------------------
     SIGN OUT
  --------------------------------------------------------- */

  const handleSignOut = useCallback(async () => {
    try {
      if (typeof onSignOut === "function") {
        await onSignOut();
      }
    } catch {
      /* ignore — fall through to local cleanup */
    }

    try {
      await logout?.();
    } catch {
      /* ignore */
    }

    navigate("/admin/login", { replace: true });
  }, [onSignOut, logout, navigate]);

  /* ---------------------------------------------------------
     FOCUS MANAGEMENT — arrow keys between nav items
  --------------------------------------------------------- */

  const navRootRef = useRef(null);

  useEffect(() => {
    if (!navRootRef.current) return undefined;

    const root = navRootRef.current;

    const handleKeyDown = (event) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;

      const focusables = root.querySelectorAll("a[href]");
      if (!focusables.length) return;

      const index = Array.prototype.indexOf.call(
        focusables,
        document.activeElement
      );

      if (index === -1) return;

      event.preventDefault();

      const nextIndex =
        event.key === "ArrowDown"
          ? (index + 1) % focusables.length
          : (index - 1 + focusables.length) % focusables.length;

      focusables[nextIndex]?.focus?.();
    };

    root.addEventListener("keydown", handleKeyDown);
    return () => root.removeEventListener("keydown", handleKeyDown);
  }, []);

  /* ---------------------------------------------------------
     RENDER
  --------------------------------------------------------- */

  const width = collapsed ? "w-[76px]" : "w-72";

  return (
    <aside
      ref={navRootRef}
      aria-label="Admin sidebar"
      className={[
        "flex h-full min-h-0 flex-col",
        "bg-white",
        isMobile
          ? "w-72 max-w-[85vw]" /* mobile drawer keeps full width */
          : `${width} transition-[width] duration-300 ease-out motion-reduce:transition-none`,
      ].join(" ")}
    >
      {/* ===================================================
          BRAND + COLLAPSE TOGGLE
      =================================================== */}

      <div
        className={[
          "flex h-16 shrink-0 items-center gap-3 border-b border-seller-border-light",
          collapsed ? "justify-center px-2" : "px-4",
        ].join(" ")}
      >
        <span
          className={[
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
            "bg-gradient-to-br from-seller-gold via-seller-gold-light to-seller-gold-deep",
            "text-seller-navy-deep shadow-[0_6px_16px_rgba(212,175,55,0.28)]",
          ].join(" ")}
          aria-hidden="true"
        >
          <CrownIcon className="h-5 w-5" />
        </span>

        {!collapsed && (
          <div className="flex min-w-0 flex-col leading-none">
            <strong className="text-sm font-extrabold tracking-[0.14em] text-seller-navy">
              SJR
            </strong>
            <span className="text-[10px] font-semibold tracking-[0.22em] text-seller-gold-deep">
              CROWNIA
            </span>
          </div>
        )}

        {!isMobile && (
          <button
            type="button"
            onClick={handleToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={[
              "ml-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
              "text-seller-text-light transition-colors",
              "hover:bg-seller-surface-hover hover:text-seller-navy",
              "focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
              collapsed ? "absolute left-[calc(76px-1rem)] top-3" : "",
            ].join(" ")}
          >
            {collapsed ? <ChevronRightIcon /> : <ChevronLeftIcon />}
          </button>
        )}
      </div>

      {/* ===================================================
          NAVIGATION
      =================================================== */}

      <div className="seller-scrollable flex-1 overflow-y-auto py-2">
        {authLoading && !admin ? (
          <SidebarSkeleton collapsed={collapsed} />
        ) : (
          <>
            <NavSection
              label="Main"
              items={primaryItems}
              collapsed={collapsed}
              badgeCounts={badgeCounts}
              onNavigate={onNavigate}
            />

            <NavSection
              label="Communication"
              items={secondaryItems}
              collapsed={collapsed}
              badgeCounts={badgeCounts}
              onNavigate={onNavigate}
            />

            <NavSection
              label="System"
              items={systemItems}
              collapsed={collapsed}
              badgeCounts={badgeCounts}
              onNavigate={onNavigate}
            />

            {/* Dev-only: log hidden items so missing permissions
                are easy to debug. */}
            {IS_DEV && (
              <HiddenItemsDebug
                all={[...PRIMARY_NAV, ...SECONDARY_NAV, ...SYSTEM_NAV]}
                visible={new Set([
                  ...primaryItems,
                  ...secondaryItems,
                  ...systemItems,
                ])}
                collapsed={collapsed}
              />
            )}
          </>
        )}
      </div>

      {/* ===================================================
          FOOTER
      =================================================== */}

      <SidebarFooter
        admin={admin}
        isSuperAdmin={isSuperAdmin}
        collapsed={collapsed}
        onSignOut={handleSignOut}
      />
    </aside>
  );
}

AdminSidebar.displayName = "AdminSidebar";

/* =========================================================
   SUBCOMPONENT — SKELETON
========================================================= */

function SidebarSkeleton({ collapsed = false }) {
  const items = collapsed ? 6 : 8;

  return (
    <div className="px-3">
      {Array.from({ length: items }).map((_, i) => (
        <div
          key={i}
          className={[
            "mb-1 flex items-center gap-3 rounded-xl px-3 py-2.5",
            collapsed ? "justify-center px-2" : "",
          ].join(" ")}
        >
          <div className="h-5 w-5 shrink-0 animate-pulse rounded bg-seller-surface-muted motion-reduce:animate-none" />
          {!collapsed && (
            <div className="h-4 flex-1 animate-pulse rounded bg-seller-surface-muted motion-reduce:animate-none" />
          )}
        </div>
      ))}
    </div>
  );
}

/* =========================================================
   SUBCOMPONENT — DEV-ONLY HIDDEN ITEMS DEBUG
========================================================= */

function HiddenItemsDebug({ all, visible, collapsed }) {
  if (collapsed) return null;

  const hidden = all.filter((item) => !visible.has(item));
  if (hidden.length === 0) return null;

  return (
    <div className="mx-3 mt-4 rounded-xl border border-dashed border-seller-border bg-seller-surface-soft p-2.5">
      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-seller-text-faint">
        Hidden (permissions)
      </p>
      <ul className="space-y-0.5">
        {hidden.map((item) => (
          <li
            key={item.key}
            className="truncate text-[11px] text-seller-text-light"
          >
            · {item.label}
          </li>
        ))}
      </ul>
    </div>
  );
}