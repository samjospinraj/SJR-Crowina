"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN HEADER

   FILE:
   src/dashboards/admin/components/AdminHeader.jsx

   RESPONSIBILITIES
   ---------------------------------------------------------
   • Top navigation bar for the admin panel.
   • Mobile sidebar toggle.
   • Global search entry point.
   • Notifications dropdown.
   • Messages dropdown (optional, controlled by prop).
   • Admin identity + role badge + account menu.

   INTEGRATION
   ---------------------------------------------------------
   • Reads session via useAdmin() (AdminContext).
   • Emits `sjr:admin-sidebar-toggle` on the window when
     the hamburger is clicked — AdminLayout listens and
     opens/closes its drawer.
   • Uses useNotifications() (NotificationContext) for
     the notification center if available; falls back to
     local state otherwise.

   DESIGN
   ---------------------------------------------------------
   • Tailwind-only. No external CSS file.
   • Light mode only (matches global theme).
   • Uses seller-* design tokens defined in index.css.
   • Every animation is gated with `motion-reduce:`.

   ACCESSIBILITY
   ---------------------------------------------------------
   • All icon buttons have aria-label.
   • Dropdown triggers expose aria-expanded / aria-haspopup.
   • Escape closes any open menu.
   • Focus rings use a contrasting gold ring.
========================================================= */

import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useNavigate, useLocation } from "react-router-dom";

/* =========================================================
   ADMIN CONTEXT
========================================================= */

import { useAdminSafe } from "../../../contexts/admin/AdminContext";

/* =========================================================
   NOTIFICATIONS CONTEXT (optional)
========================================================= */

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
  /* notification context not available — header still works */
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

const SIDEBAR_TOGGLE_EVENT = "sjr:admin-sidebar-toggle";

const SEARCH_SHORTCUT_LABEL = (() => {
  try {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.platform === "string" &&
      /mac/i.test(navigator.platform)
    ) {
      return "⌘K";
    }
  } catch {
    /* ignore */
  }
  return "Ctrl K";
})();

/* =========================================================
   INLINE ICONS
   ---------------------------------------------------------
   No external icon font dependency. Consistent stroke
   weight, consistent sizing.
========================================================= */

function MenuIcon({ className = "h-5 w-5" }) {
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
      <path d="M3 6h18" />
      <path d="M3 12h18" />
      <path d="M3 18h18" />
    </svg>
  );
}

function SearchIcon({ className = "h-4 w-4" }) {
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
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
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

function MessageIcon({ className = "h-5 w-5" }) {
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

function ChevronDownIcon({ className = "h-4 w-4" }) {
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
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function UserIcon({ className = "h-4 w-4" }) {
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
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function SettingsIcon({ className = "h-4 w-4" }) {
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
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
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

function PlusIcon({ className = "h-4 w-4" }) {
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
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

function ShieldIcon({ className = "h-3 w-3" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
    </svg>
  );
}

/* =========================================================
   HOOK — CLICK OUTSIDE + ESCAPE
========================================================= */

function useDismissable(ref, isOpen, onDismiss) {
  useEffect(() => {
    if (!isOpen) return undefined;

    const handlePointer = (event) => {
      if (!ref.current) return;
      if (ref.current.contains(event.target)) return;
      onDismiss();
    };

    const handleKey = (event) => {
      if (event.key === "Escape") onDismiss();
    };

    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("touchstart", handlePointer, { passive: true });
    document.addEventListener("keydown", handleKey);

    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("touchstart", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [ref, isOpen, onDismiss]);
}

/* =========================================================
   SUBCOMPONENT — ICON BUTTON
========================================================= */

function IconButton({
  label,
  onClick,
  isActive = false,
  badgeCount = 0,
  children,
  ariaHasPopup,
  ariaExpanded,
}) {
  const hasBadge = badgeCount > 0;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-haspopup={ariaHasPopup}
      aria-expanded={ariaExpanded}
      className={[
        "relative inline-flex h-10 w-10 items-center justify-center rounded-xl",
        "transition-all duration-200",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
        isActive
          ? "bg-seller-navy-soft text-seller-navy"
          : "text-seller-text-secondary hover:bg-seller-surface-hover hover:text-seller-navy",
        "active:scale-[0.96] motion-reduce:active:scale-100",
      ].join(" ")}
    >
      {children}

      {hasBadge && (
        <span
          role="status"
          aria-label={`${badgeCount} unread`}
          className={[
            "absolute -right-0.5 -top-0.5 flex min-w-[18px] items-center justify-center",
            "rounded-full px-1 py-0.5 text-[10px] font-bold leading-none text-white",
            "bg-seller-danger-500 ring-2 ring-white",
            "animate-[seller-badge-pop_0.4s_cubic-bezier(0.34,1.56,0.64,1)_both]",
            "motion-reduce:animate-none",
          ].join(" ")}
        >
          {badgeCount > 99 ? "99+" : badgeCount}
        </span>
      )}
    </button>
  );
}

/* =========================================================
   SUBCOMPONENT — NOTIFICATIONS DROPDOWN
========================================================= */

function NotificationsDropdown({ onClose }) {
  const notifications = useNotificationsSafe();

  const items = useMemo(() => {
    const raw =
      notifications?.notifications ||
      notifications?.items ||
      [];

    return Array.isArray(raw) ? raw.slice(0, 6) : [];
  }, [notifications]);

  const unreadCount = useMemo(() => {
    if (typeof notifications?.unreadCount === "number") {
      return notifications.unreadCount;
    }
    return items.filter((n) => !n?.read).length;
  }, [notifications, items]);

  const handleMarkAllRead = () => {
    try {
      notifications?.markAllAsRead?.();
    } catch {
      /* ignore */
    }
  };

  const handleOpenAll = () => {
    onClose?.();
  };

  return (
    <div
      role="menu"
      aria-label="Notifications"
      className={[
        "absolute right-0 top-full z-50 mt-2 w-[340px] max-w-[calc(100vw-2rem)]",
        "rounded-2xl border border-seller-border bg-white shadow-[0_16px_44px_rgba(7,21,47,0.14)]",
        "overflow-hidden",
        "animate-[seller-fade-up_0.22s_cubic-bezier(0.22,1,0.36,1)_both]",
        "motion-reduce:animate-none",
      ].join(" ")}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-seller-border-light px-4 py-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-seller-text">
            Notifications
          </h3>
          {unreadCount > 0 && (
            <span className="rounded-full bg-seller-navy-soft px-2 py-0.5 text-[10px] font-bold text-seller-navy">
              {unreadCount} new
            </span>
          )}
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="text-xs font-semibold text-seller-gold-deep transition-colors hover:text-seller-gold-dark focus:outline-none focus-visible:rounded focus-visible:ring-2 focus-visible:ring-seller-gold"
          >
            Mark all read
          </button>
        )}
      </div>

      {/* List */}
      <div className="max-h-[360px] overflow-y-auto seller-scrollable">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-seller-surface-muted text-seller-text-light">
              <BellIcon className="h-5 w-5" />
            </span>
            <p className="text-sm font-medium text-seller-text-secondary">
              You&apos;re all caught up
            </p>
            <p className="text-xs text-seller-muted">
              New activity will show up here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-seller-border-light">
            {items.map((item, index) => {
              const key = item?.id ?? `notif-${index}`;
              const isUnread = !item?.read;

              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={handleOpenAll}
                    className={[
                      "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors",
                      "hover:bg-seller-surface-hover focus:outline-none focus-visible:bg-seller-surface-hover",
                      isUnread ? "bg-seller-gold-50/40" : "",
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                        isUnread
                          ? "bg-seller-gold-100 text-seller-gold-deep"
                          : "bg-seller-surface-muted text-seller-text-light",
                      ].join(" ")}
                      aria-hidden="true"
                    >
                      <BellIcon className="h-4 w-4" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <p
                        className={[
                          "truncate text-sm",
                          isUnread
                            ? "font-semibold text-seller-text"
                            : "font-medium text-seller-text-secondary",
                        ].join(" ")}
                      >
                        {item?.title || "Notification"}
                      </p>
                      {item?.message && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-seller-muted">
                          {item.message}
                        </p>
                      )}
                      {item?.time && (
                        <p className="mt-1 text-[11px] font-medium text-seller-text-faint">
                          {item.time}
                        </p>
                      )}
                    </div>

                    {isUnread && (
                      <span
                        className="mt-2 h-2 w-2 shrink-0 rounded-full bg-seller-gold"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-seller-border-light bg-seller-surface-soft px-4 py-2.5">
        <a
          href="/admin/notifications"
          onClick={handleOpenAll}
          className="block w-full text-center text-xs font-semibold text-seller-navy transition-colors hover:text-seller-navy-light focus:outline-none focus-visible:rounded focus-visible:ring-2 focus-visible:ring-seller-gold"
        >
          View all notifications
        </a>
      </div>
    </div>
  );
}

/* =========================================================
   SUBCOMPONENT — ACCOUNT MENU
========================================================= */

function AccountMenu({ admin, isSuperAdmin, onNavigate, onSignOut, onClose }) {
  const displayName =
    admin?.name ||
    admin?.fullName ||
    admin?.full_name ||
    admin?.email ||
    "Administrator";

  const displayEmail = admin?.email || "";
  const roleLabel = isSuperAdmin ? "Super Admin" : "Administrator";

  const menuItems = [
    {
      key: "profile",
      label: "Your profile",
      icon: <UserIcon />,
      onClick: () => {
        onNavigate?.("/admin/profile");
        onClose?.();
      },
    },
    {
      key: "settings",
      label: "Settings",
      icon: <SettingsIcon />,
      onClick: () => {
        onNavigate?.("/admin/settings");
        onClose?.();
      },
    },
  ];

  return (
    <div
      role="menu"
      aria-label="Account menu"
      className={[
        "absolute right-0 top-full z-50 mt-2 w-64",
        "rounded-2xl border border-seller-border bg-white shadow-[0_16px_44px_rgba(7,21,47,0.14)]",
        "overflow-hidden",
        "animate-[seller-fade-up_0.22s_cubic-bezier(0.22,1,0.36,1)_both]",
        "motion-reduce:animate-none",
      ].join(" ")}
    >
      {/* Identity */}
      <div className="border-b border-seller-border-light px-4 py-3">
        <p className="truncate text-sm font-semibold text-seller-text">
          {displayName}
        </p>
        {displayEmail && (
          <p className="truncate text-xs text-seller-muted">
            {displayEmail}
          </p>
        )}

        <div className="mt-2">
          <span
            className={[
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold",
              isSuperAdmin
                ? "bg-seller-gold-100 text-seller-gold-deep"
                : "bg-seller-navy-soft text-seller-navy",
            ].join(" ")}
          >
            {isSuperAdmin && <ShieldIcon className="h-3 w-3" />}
            {roleLabel}
          </span>
        </div>
      </div>

      {/* Items */}
      <div className="py-1.5">
        {menuItems.map((item) => (
          <button
            key={item.key}
            type="button"
            role="menuitem"
            onClick={item.onClick}
            className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-seller-text-secondary transition-colors hover:bg-seller-surface-hover focus:outline-none focus-visible:bg-seller-surface-hover"
          >
            <span className="text-seller-text-light">{item.icon}</span>
            <span className="font-medium">{item.label}</span>
          </button>
        ))}
      </div>

      {/* Sign out */}
      <div className="border-t border-seller-border-light py-1.5">
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onSignOut?.();
            onClose?.();
          }}
          className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-seller-danger-600 transition-colors hover:bg-seller-danger-50 focus:outline-none focus-visible:bg-seller-danger-50"
        >
          <LogoutIcon />
          <span className="font-medium">Sign out</span>
        </button>
      </div>
    </div>
  );
}

/* =========================================================
   SUBCOMPONENT — SKELETON (while admin context is loading)
========================================================= */

function HeaderSkeleton() {
  return (
    <div className="flex h-full w-full items-center gap-3 px-4 sm:px-6">
      <div className="h-10 w-10 animate-pulse rounded-xl bg-seller-surface-muted motion-reduce:animate-none" />
      <div className="hidden h-10 flex-1 max-w-md animate-pulse rounded-xl bg-seller-surface-muted sm:block motion-reduce:animate-none" />
      <div className="ml-auto flex items-center gap-2">
        <div className="h-10 w-10 animate-pulse rounded-xl bg-seller-surface-muted motion-reduce:animate-none" />
        <div className="h-10 w-10 animate-pulse rounded-xl bg-seller-surface-muted motion-reduce:animate-none" />
        <div className="h-10 w-24 animate-pulse rounded-xl bg-seller-surface-muted motion-reduce:animate-none" />
      </div>
    </div>
  );
}

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function AdminHeader({
  /* Optional props */
  messagesUnreadCount = 0,
  onSearch = null,
  onSidebarToggle = null,
  showQuickAction = true,
  quickActionLabel = "New product",
  quickActionHref = "/admin/products/new",
  onSignOut = null,
}) {
  const navigate = useNavigate();
  const location = useLocation();

  const adminCtx = useAdminSafe();

  const admin = adminCtx?.admin || null;
  const isSuperAdmin = Boolean(adminCtx?.isSuperAdmin);
  const authLoading = Boolean(adminCtx?.loading);
  const logout = adminCtx?.logout || null;

  /* ---------------------------------------------------------
     LOCAL UI STATE
  --------------------------------------------------------- */

  const [searchValue, setSearchValue] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [openMenu, setOpenMenu] = useState(null); // "notifications" | "account" | null

  const notificationsRef = useRef(null);
  const accountRef = useRef(null);
  const searchInputRef = useRef(null);

  /* ---------------------------------------------------------
     NOTIFICATIONS UNREAD COUNT
  --------------------------------------------------------- */

  const notifications = useNotificationsSafe();

  const notificationsUnread = useMemo(() => {
    if (typeof notifications?.unreadCount === "number") {
      return notifications.unreadCount;
    }
    const items =
      notifications?.notifications || notifications?.items || [];
    if (!Array.isArray(items)) return 0;
    return items.filter((n) => !n?.read).length;
  }, [notifications]);

  /* ---------------------------------------------------------
     DISMISS HANDLERS
  --------------------------------------------------------- */

  const closeMenus = useCallback(() => setOpenMenu(null), []);

  useDismissable(
    notificationsRef,
    openMenu === "notifications",
    closeMenus
  );

  useDismissable(
    accountRef,
    openMenu === "account",
    closeMenus
  );

  /* ---------------------------------------------------------
     SIDEBAR TOGGLE
  --------------------------------------------------------- */

  const handleSidebarToggle = useCallback(() => {
    /* Prefer the callback prop, fall back to a global event
       so AdminLayout can react without prop drilling. */
    try {
      onSidebarToggle?.();
    } catch {
      /* ignore */
    }

    if (typeof window !== "undefined") {
      try {
        window.dispatchEvent(new CustomEvent(SIDEBAR_TOGGLE_EVENT));
      } catch {
        /* ignore */
      }
    }
  }, [onSidebarToggle]);

  /* ---------------------------------------------------------
     SEARCH
  --------------------------------------------------------- */

  const handleSearchSubmit = useCallback(
    (event) => {
      event.preventDefault();
      const query = searchValue.trim();
      if (!query) return;

      if (typeof onSearch === "function") {
        onSearch(query);
        return;
      }

      navigate(`/admin/search?q=${encodeURIComponent(query)}`);
    },
    [searchValue, onSearch, navigate]
  );

  /* Global ⌘K / Ctrl+K to focus search */
  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const onKey = (event) => {
      const isK = event.key === "k" || event.key === "K";
      const isMeta = event.metaKey || event.ctrlKey;

      if (isK && isMeta) {
        event.preventDefault();
        searchInputRef.current?.focus?.();
        searchInputRef.current?.select?.();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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
     CLOSE MENUS ON ROUTE CHANGE
  --------------------------------------------------------- */

  useEffect(() => {
    setOpenMenu(null);
  }, [location.pathname]);

  /* ---------------------------------------------------------
     SKELETON WHILE ADMIN CONTEXT LOADS
  --------------------------------------------------------- */

  if (authLoading && !admin) {
    return (
      <div className="h-16 border-b border-seller-border-light bg-white/80 backdrop-blur">
        <HeaderSkeleton />
      </div>
    );
  }

  /* ---------------------------------------------------------
     RENDER
  --------------------------------------------------------- */

  return (
    <div className="flex h-16 w-full items-center gap-2 px-3 sm:px-5">
      {/* Mobile sidebar toggle */}
      <button
        type="button"
        onClick={handleSidebarToggle}
        aria-label="Toggle navigation menu"
        className={[
          "inline-flex h-10 w-10 items-center justify-center rounded-xl lg:hidden",
          "text-seller-text-secondary hover:bg-seller-surface-hover hover:text-seller-navy",
          "transition-colors duration-200",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
        ].join(" ")}
      >
        <MenuIcon />
      </button>

      {/* Brand (mobile only — the sidebar owns the brand on desktop) */}
      <div className="flex items-center gap-2 lg:hidden">
        <span
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-seller-gold via-seller-gold-light to-seller-gold-deep text-seller-navy-deep shadow-[0_4px_12px_rgba(212,175,55,0.25)]"
          aria-hidden="true"
        >
          <ShieldIcon className="h-4 w-4" />
        </span>
        <span className="text-sm font-extrabold tracking-[0.08em] text-seller-navy">
          SJR
        </span>
      </div>

      {/* Search */}
      <form
        onSubmit={handleSearchSubmit}
        role="search"
        className="ml-1 hidden min-w-0 flex-1 sm:block sm:max-w-md lg:ml-3"
      >
        <label className="sr-only" htmlFor="admin-search">
          Search
        </label>
        <div
          className={[
            "group relative flex items-center rounded-xl border bg-white",
            "transition-all duration-200",
            searchFocused
              ? "border-seller-gold shadow-[0_0_0_3px_rgba(212,175,55,0.18)]"
              : "border-seller-border-light hover:border-seller-border",
          ].join(" ")}
        >
          <span className="pointer-events-none absolute left-3 text-seller-text-light">
            <SearchIcon />
          </span>

          <input
            id="admin-search"
            ref={searchInputRef}
            type="search"
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            placeholder="Search sellers, products, orders…"
            autoComplete="off"
            className={[
              "h-10 w-full rounded-xl bg-transparent pl-10 pr-20",
              "text-sm text-seller-text placeholder:text-seller-text-faint",
              "outline-none focus:outline-none",
            ].join(" ")}
          />

          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 hidden items-center gap-1 text-[10px] font-semibold tracking-wide text-seller-text-faint sm:flex"
          >
            <kbd className="rounded border border-seller-border-light bg-seller-surface-soft px-1.5 py-0.5">
              {SEARCH_SHORTCUT_LABEL}
            </kbd>
          </span>
        </div>
      </form>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Right cluster */}
      <div className="flex items-center gap-1 sm:gap-2">
        {/* Quick action (desktop only) */}
        {showQuickAction && (
          <a
            href={quickActionHref}
            className={[
              "hidden items-center gap-1.5 rounded-xl px-3 py-2 md:inline-flex",
              "bg-seller-navy text-white text-sm font-semibold",
              "shadow-[0_4px_14px_rgba(7,29,73,0.18)]",
              "transition-all duration-200",
              "hover:-translate-y-px hover:bg-seller-navy-hover hover:shadow-[0_8px_20px_rgba(7,29,73,0.22)]",
              "active:translate-y-0",
              "focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
            ].join(" ")}
          >
            <PlusIcon />
            <span>{quickActionLabel}</span>
          </a>
        )}

        {/* Messages */}
        <IconButton
          label="Messages"
          onClick={() => navigate("/admin/chat")}
          badgeCount={messagesUnreadCount}
        >
          <MessageIcon />
        </IconButton>

        {/* Notifications */}
        <div ref={notificationsRef} className="relative">
          <IconButton
            label="Notifications"
            ariaHasPopup="menu"
            ariaExpanded={openMenu === "notifications"}
            isActive={openMenu === "notifications"}
            badgeCount={notificationsUnread}
            onClick={() =>
              setOpenMenu((current) =>
                current === "notifications" ? null : "notifications"
              )
            }
          >
            <BellIcon />
          </IconButton>

          {openMenu === "notifications" && (
            <NotificationsDropdown onClose={closeMenus} />
          )}
        </div>

        {/* Account */}
        <div ref={accountRef} className="relative">
          <button
            type="button"
            onClick={() =>
              setOpenMenu((current) =>
                current === "account" ? null : "account"
              )
            }
            aria-label="Open account menu"
            aria-haspopup="menu"
            aria-expanded={openMenu === "account"}
            className={[
              "ml-0.5 inline-flex items-center gap-2 rounded-xl p-1 pr-2 transition-all duration-200",
              "hover:bg-seller-surface-hover",
              "focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
              "active:scale-[0.98] motion-reduce:active:scale-100",
              openMenu === "account" ? "bg-seller-surface-hover" : "",
            ].join(" ")}
          >
            <span
              className={[
                "flex h-8 w-8 items-center justify-center overflow-hidden rounded-full",
                "bg-gradient-to-br from-seller-navy to-seller-navy-light",
                "text-xs font-bold text-white",
                "ring-2 ring-white",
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
                <span>
                  {(
                    admin?.name ||
                    admin?.email ||
                    "A"
                  )
                    .charAt(0)
                    .toUpperCase()}
                </span>
              )}
            </span>

            <span className="hidden items-center gap-1.5 lg:flex">
              <span className="max-w-[140px] truncate text-sm font-semibold text-seller-text">
                {admin?.name || admin?.email || "Admin"}
              </span>
              <span className="text-seller-text-light">
                <ChevronDownIcon
                  className={[
                    "h-3.5 w-3.5 transition-transform duration-200",
                    openMenu === "account" ? "rotate-180" : "",
                  ].join(" ")}
                />
              </span>
            </span>
          </button>

          {openMenu === "account" && (
            <AccountMenu
              admin={admin}
              isSuperAdmin={isSuperAdmin}
              onNavigate={navigate}
              onSignOut={handleSignOut}
              onClose={closeMenus}
            />
          )}
        </div>
      </div>
    </div>
  );
}