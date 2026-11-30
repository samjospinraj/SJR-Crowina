"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN HEADER

   FILE:
   src/dashboards/admin/components/AdminHeader.jsx

   COMPANION:
   src/dashboards/admin/components/AdminSidebar.jsx

   BREAKPOINT CONTRACT (from src/index.css @theme)
   ---------------------------------------------------------
     2xs  320px
     xs   360px
     sm   375px
     smd  480px
     md   640px
     lg   768px   ← "tablet" territory
     xl   1024px  ← true desktop: sidebar locks in
     2xl  1280px
     3xl  1536px
     4xl  1920px
     5xl  2560px

   RESPONSIBILITIES
   ---------------------------------------------------------
   • Sticky royal header for the admin console
   • Mobile menu toggle (drives AdminSidebar drawer)
   • Desktop rail toggle (collapses AdminSidebar to 76px)
   • Desktop search + mobile search overlay (Ctrl/⌘ + K)
   • Breadcrumb trail (from AdminLayoutContext)
   • Notifications / messages / profile shortcuts
   • Reads admin identity from AdminContext with safe
     fallbacks so the header never renders blank
   • Full keyboard + screen-reader support
   • Respects prefers-reduced-motion

   PROPS (all optional)
   ---------------------------------------------------------
     title              string   → page title
     breadcrumb         array    → [{ label, to? }]
     sidebarOpen        boolean  → drawer open state
     onMenuClick        function → opens drawer
     onCloseSidebar     function → closes drawer
     collapsed          boolean  → desktop rail state
     onToggleCollapsed  function → toggles rail

   CONTRACT WITH AdminContext
   ---------------------------------------------------------
   Reads:
     admin, adminName, role, roles, isSuperAdmin
   Never navigates on its own — all links go through
   useNavigate with app routes (/admin/*).
========================================================= */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useNavigate } from "react-router-dom";

import { useAdmin } from "../../contexts/admin/AdminContext";

/* =========================================================
   CONSTANTS
========================================================= */

const MOBILE_BREAKPOINT = 640;

const LOGO_SRC = "/images/sjr-crownia.png";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

/* =========================================================
   SAFE HELPERS
========================================================= */

const getSafeCount = (value, fallback = 0) => {
  const number = Number(value);
  if (Number.isFinite(number) && number > 0) return number;
  return fallback;
};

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

/**
 * Rejects the specific corrupted fragments that arise from a
 * bad firstName/lastName split, plus 1-char results.
 */
const isSuspectFragment = (s) => {
  if (!s || typeof s !== "string") return true;
  const t = s.trim().toLowerCase();
  if (!t || t.length < 2) return true;
  if (t === "sa" || t === "as") return true;
  return false;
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
   BRAND LOGO (with graceful fallback)
========================================================= */

function BrandLogo({ size = "md", animate = false }) {
  const [failed, setFailed] = useState(false);

  const boxClass =
    size === "lg" ? "h-10 w-10 xl:h-11 xl:w-11" : "h-9 w-9";

  const padClass = size === "lg" ? "p-1 xl:p-1.5" : "p-1";

  return (
    <div
      className={`
        relative ${boxClass} flex shrink-0
        items-center justify-center overflow-hidden
        rounded-xl border border-seller-gold/45
        bg-gradient-to-br from-white via-seller-gold-50 to-seller-gold-100
        shadow-[0_5px_16px_rgba(212,175,55,0.14)]
        transition-all duration-300
        ${animate ? "motion-safe:animate-seller-logo motion-reduce:animate-none" : ""}
      `}
    >
      <div
        aria-hidden="true"
        className="
          absolute inset-0 rounded-xl
          bg-gradient-to-br from-seller-gold/10 via-transparent to-seller-navy/5
        "
      />

      {failed ? (
        <span
          aria-hidden="true"
          className="
            relative text-[10px] font-black uppercase
            tracking-[0.05em] text-seller-gold-deep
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
          className={`relative h-full w-full object-contain ${padClass}`}
        />
      )}
    </div>
  );
}

/* =========================================================
   BREADCRUMB TRAIL
   ========================================================= */

function BreadcrumbTrail({ items }) {
  if (!Array.isArray(items) || items.length === 0) return null;

  return (
    <nav
      aria-label="Breadcrumb"
      className="
        mt-0.5 flex min-w-0 items-center gap-1
        text-[10px] font-medium text-seller-text-light
      "
    >
      {items.map((crumb, index) => {
        const isLast = index === items.length - 1;
        const label = safeString(crumb?.label, "");
        if (!label) return null;

        return (
          <React.Fragment key={`${label}-${index}`}>
            {index > 0 && (
              <i
                className="bi bi-chevron-right shrink-0 text-[8px] opacity-50"
                aria-hidden="true"
              />
            )}

            {crumb?.to && !isLast ? (
              <a
                href={crumb.to}
                className="
                  truncate transition-colors
                  hover:text-seller-navy
                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-seller-gold/40
                  focus-visible:ring-offset-1
                  rounded
                "
              >
                {label}
              </a>
            ) : (
              <span
                className={
                  isLast
                    ? "truncate font-semibold text-seller-navy"
                    : "truncate"
                }
                aria-current={isLast ? "page" : undefined}
              >
                {label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

/* =========================================================
   ADMIN HEADER
========================================================= */

export default function AdminHeader({
  title = "",
  breadcrumb = [],
  sidebarOpen = false,
  onMenuClick,
  onCloseSidebar,
  collapsed = false,
  onToggleCollapsed,
}) {
  const navigate = useNavigate();

  const adminCtx = useAdmin();
  const admin = adminCtx?.admin || null;
  const isSuperAdmin = Boolean(adminCtx?.isSuperAdmin);
  const roles = Array.isArray(adminCtx?.roles) ? adminCtx.roles : [];

  /* -------------------------------------------------------
     STATE
  ------------------------------------------------------- */

  const [searchValue, setSearchValue] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth < MOBILE_BREAKPOINT;
  });
  const [mounted, setMounted] = useState(false);

  /* -------------------------------------------------------
     REFS
  ------------------------------------------------------- */

  const desktopSearchInputRef = useRef(null);
  const mobileSearchInputRef = useRef(null);
  const mobileDialogRef = useRef(null);
  const previousActiveElementRef = useRef(null);
  const bodyOverflowRef = useRef("");

  /* -------------------------------------------------------
     MOUNT FLAG
  ------------------------------------------------------- */

  useEffect(() => {
    setMounted(true);
  }, []);

  /* -------------------------------------------------------
     ADMIN DATA
     -------------------------------------------------------
     Priority for `adminName`:
       1. adminCtx.adminName         ← pre-cleaned by context
       2. admin.adminName / admin_name
       3. admin.fullName / full_name
       4. admin.name
       5. firstName + lastName (both must pass validation)
       6. firstName alone (if valid)
       7. lastName alone (if valid)
       8. email local-part
       9. "Administrator"
  ------------------------------------------------------- */

  const adminName = useMemo(() => {
    const fromContext = firstNonEmptyString(
      adminCtx?.adminName,
      admin?.adminName,
      admin?.admin_name
    );
    if (fromContext) return fromContext;

    const explicit = firstNonEmptyString(
      admin?.fullName,
      admin?.full_name,
      admin?.name
    );
    if (explicit) return explicit;

    const first =
      typeof admin?.firstName === "string"
        ? admin.firstName.trim()
        : typeof admin?.first_name === "string"
        ? admin.first_name.trim()
        : "";

    const last =
      typeof admin?.lastName === "string"
        ? admin.lastName.trim()
        : typeof admin?.last_name === "string"
        ? admin.last_name.trim()
        : "";

    const firstOk = !isSuspectFragment(first);
    const lastOk = !isSuspectFragment(last);

    if (firstOk && lastOk) {
      const combined = `${first} ${last}`.replace(/\s+/g, " ").trim();
      if (combined.toLowerCase() !== "sa as") return combined;
    }

    if (firstOk) return first;
    if (lastOk) return last;

    const email = firstNonEmptyString(admin?.email);
    if (email) {
      const local = email.split("@")[0];
      if (local && local.length >= 2) return local;
    }

    return "Administrator";
  }, [admin, adminCtx?.adminName]);

  const roleLabel = useMemo(() => {
    if (isSuperAdmin) return "Super Admin";
    const primary = adminCtx?.role || roles[0];
    return humanizeRole(primary || "Admin");
  }, [adminCtx?.role, roles, isSuperAdmin]);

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

  const verified = useMemo(() => {
    if (!admin) return true;
    const v = admin.verified ?? admin.isVerified ?? admin.is_verified;
    return v === undefined ? true : Boolean(v);
  }, [admin]);

  const notificationCount = useMemo(
    () =>
      getSafeCount(
        admin?.notificationCount ?? admin?.unreadNotifications,
        0
      ),
    [admin]
  );

  const messageCount = useMemo(
    () =>
      getSafeCount(
        admin?.messageCount ?? admin?.unreadMessages,
        0
      ),
    [admin]
  );

  const adminInitial = useMemo(
    () => getInitial(adminName),
    [adminName]
  );

  /* -------------------------------------------------------
     DEVICE DETECTION
  ------------------------------------------------------- */

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const mediaQuery = window.matchMedia(
      `(max-width: ${MOBILE_BREAKPOINT - 1}px)`
    );

    const updateMobileState = (event) => {
      setIsMobile(event.matches);
    };

    setIsMobile(mediaQuery.matches);

    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", updateMobileState);
    } else {
      mediaQuery.addListener(updateMobileState);
    }

    return () => {
      if (typeof mediaQuery.removeEventListener === "function") {
        mediaQuery.removeEventListener("change", updateMobileState);
      } else {
        mediaQuery.removeListener(updateMobileState);
      }
    };
  }, []);

  /* -------------------------------------------------------
     OPEN / CLOSE SEARCH
  ------------------------------------------------------- */

  const openSearch = useCallback(() => {
    if (typeof window === "undefined") return;

    if (isMobile) {
      previousActiveElementRef.current = document.activeElement;
      setSearchOpen(true);

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          mobileSearchInputRef.current?.focus();
        });
      });
      return;
    }

    window.requestAnimationFrame(() => {
      desktopSearchInputRef.current?.focus();
    });
  }, [isMobile]);

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchValue("");

    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        const prev = previousActiveElementRef.current;
        if (
          prev &&
          typeof prev.focus === "function" &&
          document.contains(prev)
        ) {
          prev.focus();
        }
        previousActiveElementRef.current = null;
      });
    }
  }, []);

  const clearSearch = useCallback(() => {
    setSearchValue("");

    if (typeof window === "undefined") return;

    window.requestAnimationFrame(() => {
      if (isMobile) {
        mobileSearchInputRef.current?.focus();
      } else {
        desktopSearchInputRef.current?.focus();
      }
    });
  }, [isMobile]);

  /* -------------------------------------------------------
     SEARCH SUBMIT
  ------------------------------------------------------- */

  const handleSearchSubmit = useCallback(
    (event) => {
      event.preventDefault();

      const query = searchValue.trim();
      if (!query) return;

      setSearchOpen(false);
      setSearchValue("");

      navigate(`/admin/search?q=${encodeURIComponent(query)}`);
    },
    [navigate, searchValue]
  );

  /* -------------------------------------------------------
     KEYBOARD SHORTCUT (Ctrl/⌘ + K)
  ------------------------------------------------------- */

  useEffect(() => {
    const handleKeyDown = (event) => {
      const isShortcut =
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k";
      if (!isShortcut) return;
      event.preventDefault();
      openSearch();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [openSearch]);

  /* -------------------------------------------------------
     ESCAPE
  ------------------------------------------------------- */

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;

      if (searchOpen) {
        closeSearch();
        return;
      }

      desktopSearchInputRef.current?.blur();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [searchOpen, closeSearch]);

  /* -------------------------------------------------------
     MOBILE BODY SCROLL LOCK
  ------------------------------------------------------- */

  useEffect(() => {
    if (typeof document === "undefined") return undefined;

    if (searchOpen && isMobile) {
      bodyOverflowRef.current = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = bodyOverflowRef.current || "";
    }

    return () => {
      document.body.style.overflow = bodyOverflowRef.current || "";
    };
  }, [searchOpen, isMobile]);

  /* -------------------------------------------------------
     MOBILE FOCUS TRAP
  ------------------------------------------------------- */

  useEffect(() => {
    if (!searchOpen || !isMobile) return undefined;

    const handleTab = (event) => {
      if (event.key !== "Tab") return;

      const container = mobileDialogRef.current;
      if (!container) return;

      const focusable = Array.from(
        container.querySelectorAll(FOCUSABLE_SELECTOR)
      ).filter((el) => !el.hasAttribute("disabled"));

      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
        return;
      }

      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleTab);
    return () => window.removeEventListener("keydown", handleTab);
  }, [searchOpen, isMobile]);

  /* -------------------------------------------------------
     CLOSE SEARCH AFTER RESIZE TO DESKTOP
  ------------------------------------------------------- */

  useEffect(() => {
    if (!isMobile && searchOpen) {
      setSearchOpen(false);
    }
  }, [isMobile, searchOpen]);

  /* -------------------------------------------------------
     MENU / RAIL TOGGLES
  ------------------------------------------------------- */

  const handleMenuToggle = useCallback(() => {
    if (sidebarOpen) {
      onCloseSidebar?.();
    } else {
      onMenuClick?.();
    }
  }, [sidebarOpen, onCloseSidebar, onMenuClick]);

  const handleRailToggle = useCallback(() => {
    onToggleCollapsed?.();
  }, [onToggleCollapsed]);

  /* -------------------------------------------------------
     PLATFORM SHORTCUT LABEL
  ------------------------------------------------------- */

  const shortcutKey = useMemo(() => {
    if (
      typeof navigator !== "undefined" &&
      /Mac|iPhone|iPad|iPod/i.test(navigator.platform || "")
    ) {
      return "⌘";
    }
    return "Ctrl";
  }, []);

  /* -------------------------------------------------------
     NAV HELPERS
  ------------------------------------------------------- */

  const goToNotifications = useCallback(() => {
    navigate("/admin/notifications");
  }, [navigate]);

  const goToMessages = useCallback(() => {
    navigate("/admin/messages");
  }, [navigate]);

  const goToProfile = useCallback(() => {
    navigate("/admin/profile");
  }, [navigate]);

  const goToAdminHome = useCallback(() => {
    navigate("/admin/dashboard");
  }, [navigate]);

  /* -------------------------------------------------------
     DERIVED TITLE
  ------------------------------------------------------- */

  const displayTitle = safeString(title, "");

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <>
      {/* =====================================================
          MAIN HEADER
      ===================================================== */}

      <header
        className="
          sticky top-0 z-40 w-full
          border-b border-seller-border
          bg-white/95
          shadow-[0_5px_24px_rgba(7,21,47,0.07)]
          backdrop-blur-2xl
          motion-safe:animate-seller-slide-down
          motion-reduce:animate-none
        "
      >
        {/* TOP ROYAL LINE */}
        <div
          aria-hidden="true"
          className="
            absolute inset-x-0 top-0 h-[2px] overflow-hidden
            bg-gradient-to-r from-transparent via-seller-gold to-transparent
          "
        >
          <div
            className="
              h-full w-1/3
              bg-gradient-to-r from-transparent via-white/80 to-transparent
              motion-safe:animate-seller-image-shine
              motion-reduce:animate-none
            "
          />
        </div>

        {/* HEADER INNER */}
        <div
          className="
            relative mx-auto flex h-[64px] w-full max-w-[2200px]
            items-center gap-1.5 px-2.5
            min-[360px]:gap-2 min-[360px]:px-3
            min-[400px]:gap-2.5 min-[400px]:px-4
            md:h-[68px] md:gap-3 md:px-5
            xl:gap-3 xl:px-8
            2xl:px-12 3xl:px-16 4xl:px-20 5xl:px-24
          "
        >
          {/* =================================================
              LEFT BRAND AREA
          ================================================= */}

          <div className="flex min-w-0 shrink-0 items-center gap-2 xl:gap-2.5">
            {/* MOBILE MENU BUTTON */}
            <button
              type="button"
              onClick={handleMenuToggle}
              aria-label={
                sidebarOpen
                  ? "Close admin navigation"
                  : "Open admin navigation"
              }
              aria-expanded={sidebarOpen}
              aria-controls="admin-sidebar"
              className="
                flex h-9 w-9 shrink-0 items-center justify-center
                rounded-xl border border-seller-border
                bg-white text-seller-navy shadow-sm
                transition-all duration-200
                hover:border-seller-gold/60
                hover:bg-seller-gold-50
                hover:text-seller-gold-deep
                hover:shadow-seller-gold
                active:scale-95
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-seller-gold
                focus-visible:ring-offset-2
                xl:hidden
                motion-reduce:transition-none
                motion-reduce:active:scale-100
              "
            >
              <i
                className={
                  sidebarOpen
                    ? "bi bi-x-lg text-sm"
                    : "bi bi-list text-lg"
                }
                aria-hidden="true"
              />
            </button>

            {/* DESKTOP RAIL TOGGLE */}
            <button
              type="button"
              onClick={handleRailToggle}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-pressed={collapsed}
              className="
                hidden xl:flex h-9 w-9 shrink-0
                items-center justify-center
                rounded-xl border border-seller-border
                bg-white text-seller-text-light shadow-sm
                transition-all duration-200
                hover:border-seller-gold/60
                hover:bg-seller-gold-50
                hover:text-seller-gold-deep
                active:scale-95
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-seller-gold
                focus-visible:ring-offset-2
                motion-reduce:transition-none
                motion-reduce:active:scale-100
              "
            >
              <i
                className={`bi ${
                  collapsed ? "bi-chevron-right" : "bi-chevron-left"
                } text-sm`}
                aria-hidden="true"
              />
            </button>

            {/* COMPACT BRAND (below xl) */}
            <button
              type="button"
              onClick={goToAdminHome}
              aria-label="Go to admin dashboard"
              className="
                flex items-center gap-2 rounded-xl px-0.5 py-0.5
                transition-all duration-200
                active:scale-95
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-seller-gold
                focus-visible:ring-offset-2
                xl:hidden
                motion-reduce:transition-none
                motion-reduce:active:scale-100
              "
            >
              <BrandLogo size="md" animate />

              <div className="hidden min-w-0 min-[380px]:block">
                <p
                  className="
                    m-0 text-[9px] font-black uppercase
                    tracking-[0.14em] leading-none text-seller-navy
                  "
                >
                  SJR
                </p>
                <p
                  className="
                    m-0 mt-0.5 text-[8px] font-bold uppercase
                    tracking-[0.12em] leading-none text-seller-gold-deep
                  "
                >
                  Admin
                </p>
              </div>
            </button>

            {/* FULL DESKTOP BRAND + TITLE (xl+) */}
            <button
              type="button"
              onClick={goToAdminHome}
              aria-label="Go to admin dashboard"
              className="
                group hidden items-center gap-2.5 rounded-xl
                px-1.5 py-1 xl:flex
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-seller-gold
                focus-visible:ring-offset-2
                motion-reduce:transition-none
              "
            >
              <BrandLogo size="lg" />

              <div className="min-w-0 text-left">
                <div className="flex items-center gap-1.5">
                  <p
                    className="
                      m-0 truncate text-xs font-black uppercase
                      tracking-[0.13em] text-seller-navy
                    "
                  >
                    SJR CROWNIA
                  </p>
                  <span
                    className="
                      rounded-full border border-seller-gold/30
                      bg-seller-gold-50 px-1.5 py-0.5
                      text-[7px] font-black uppercase
                      tracking-[0.08em] text-seller-gold-deep
                    "
                  >
                    Admin
                  </span>
                </div>

                <BreadcrumbTrail items={breadcrumb} />

                {(!breadcrumb || breadcrumb.length === 0) &&
                  displayTitle && (
                    <p
                      className="
                        m-0 mt-0.5 text-[12px] font-semibold text-seller-muted
                      "
                    >
                      {displayTitle}
                    </p>
                  )}
              </div>
            </button>
          </div>

          {/* =================================================
              DESKTOP SEARCH (md+)
          ================================================= */}

          <form
            role="search"
            onSubmit={handleSearchSubmit}
            className="hidden min-w-0 flex-1 md:block"
          >
            <div
              className="
                relative mx-auto w-full
                md:max-w-[260px]
                lg:max-w-[320px]
                xl:max-w-[380px]
                2xl:max-w-[460px]
                3xl:max-w-[560px]
                4xl:max-w-[680px]
              "
            >
              <div
                aria-hidden="true"
                className="
                  pointer-events-none absolute left-3.5 top-1/2 z-10
                  flex -translate-y-1/2 items-center justify-center
                  text-seller-muted
                "
              >
                <i className="bi bi-search text-sm" />
              </div>

              <input
                ref={desktopSearchInputRef}
                type="search"
                value={searchValue}
                onChange={(event) => setSearchValue(event.target.value)}
                placeholder="Search sellers, products, orders..."
                aria-label="Search admin console"
                autoComplete="off"
                spellCheck="false"
                enterKeyHint="search"
                className="
                  h-10 w-full rounded-xl border border-seller-border
                  bg-seller-surface-soft pl-10 pr-10
                  text-sm text-seller-text shadow-sm outline-none
                  transition-all duration-200
                  placeholder:text-seller-muted/65
                  hover:border-seller-border-medium hover:bg-white
                  focus:border-seller-gold focus:bg-white
                  focus:ring-4 focus:ring-seller-gold/10
                  focus:shadow-seller-gold
                  xl:pr-20
                  motion-reduce:transition-none
                "
              />

              {searchValue && (
                <button
                  type="button"
                  onClick={clearSearch}
                  aria-label="Clear search"
                  tabIndex={-1}
                  className="
                    absolute right-2 top-1/2 flex h-7 w-7
                    -translate-y-1/2 items-center justify-center
                    rounded-lg text-seller-muted
                    transition-all duration-200
                    hover:bg-seller-gold-50 hover:text-seller-navy
                    active:scale-90
                    focus-visible:outline-none
                    focus-visible:ring-2
                    focus-visible:ring-seller-gold
                    xl:right-11
                    motion-reduce:transition-none
                    motion-reduce:active:scale-100
                  "
                >
                  <i className="bi bi-x text-base" aria-hidden="true" />
                </button>
              )}

              <span
                aria-hidden="true"
                className="
                  absolute right-2 top-1/2 hidden -translate-y-1/2
                  items-center rounded-md border border-seller-border
                  bg-white px-1.5 py-0.5
                  text-[9px] font-bold text-seller-muted
                  shadow-sm xl:flex
                "
              >
                {shortcutKey} K
              </span>
            </div>
          </form>

          {/* FLEX SPACER */}
          <div className="min-w-0 flex-1" />

          {/* =================================================
              HEADER ACTIONS
          ================================================= */}

          <div
            className="
              flex shrink-0 items-center gap-1
              min-[360px]:gap-1.5
              min-[400px]:gap-2
            "
          >
            {/* MOBILE SEARCH BUTTON */}
            <button
              type="button"
              onClick={openSearch}
              aria-label="Open search"
              aria-haspopup="dialog"
              className="
                flex h-9 w-9 shrink-0 items-center justify-center
                rounded-xl border border-seller-border
                bg-white text-seller-navy shadow-sm
                transition-all duration-200
                hover:border-seller-gold/60
                hover:bg-seller-gold-50
                hover:text-seller-gold-deep
                hover:shadow-seller-gold
                active:scale-95
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-seller-gold
                focus-visible:ring-offset-2
                md:hidden
                motion-reduce:transition-none
                motion-reduce:active:scale-100
              "
            >
              <i className="bi bi-search text-sm" aria-hidden="true" />
            </button>

            {/* NOTIFICATIONS */}
            <button
              type="button"
              onClick={goToNotifications}
              aria-label={
                notificationCount > 0
                  ? `${notificationCount} unread notifications`
                  : "Notifications"
              }
              className="
                group relative flex h-9 w-9 shrink-0
                items-center justify-center
                rounded-xl border border-seller-border
                bg-white text-seller-navy shadow-sm
                transition-all duration-200
                hover:border-seller-gold/60
                hover:bg-seller-gold-50
                hover:text-seller-gold-deep
                hover:shadow-seller-gold
                active:scale-95
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-seller-gold
                focus-visible:ring-offset-2
                motion-reduce:transition-none
                motion-reduce:active:scale-100
              "
            >
              <i
                className="
                  bi bi-bell text-sm
                  transition-transform duration-200
                  group-hover:scale-110
                  motion-reduce:transition-none
                "
                aria-hidden="true"
              />

              {notificationCount > 0 && (
                <span
                  className="
                    absolute -right-1 -top-1 flex min-h-[17px] min-w-[17px]
                    items-center justify-center rounded-full
                    border-2 border-white bg-seller-gold px-1
                    text-[8px] font-black leading-none text-seller-navy
                    shadow-seller-gold
                    motion-safe:animate-seller-badge-pop
                    motion-reduce:animate-none
                  "
                >
                  {notificationCount > 99 ? "99+" : notificationCount}
                </span>
              )}
            </button>

            {/* MESSAGES (md+) */}
            <button
              type="button"
              onClick={goToMessages}
              aria-label={
                messageCount > 0
                  ? `${messageCount} unread messages`
                  : "Messages"
              }
              className="
                group relative hidden h-9 w-9 shrink-0
                items-center justify-center
                rounded-xl border border-seller-border
                bg-white text-seller-navy shadow-sm
                transition-all duration-200
                hover:border-seller-gold/60
                hover:bg-seller-gold-50
                hover:text-seller-gold-deep
                hover:shadow-seller-gold
                active:scale-95
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-seller-gold
                focus-visible:ring-offset-2
                md:flex
                motion-reduce:transition-none
                motion-reduce:active:scale-100
              "
            >
              <i
                className="
                  bi bi-chat-dots text-sm
                  transition-transform duration-200
                  group-hover:scale-110
                  motion-reduce:transition-none
                "
                aria-hidden="true"
              />

              {messageCount > 0 && (
                <span
                  className="
                    absolute -right-1 -top-1 flex min-h-[17px] min-w-[17px]
                    items-center justify-center rounded-full
                    border-2 border-white bg-seller-navy px-1
                    text-[8px] font-black leading-none text-white
                    shadow-sm
                    motion-safe:animate-seller-badge-pop
                    motion-reduce:animate-none
                  "
                >
                  {messageCount > 99 ? "99+" : messageCount}
                </span>
              )}
            </button>

            {/* PROFILE */}
            <button
              type="button"
              onClick={goToProfile}
              aria-label={`Open profile for ${adminName}`}
              className="
                group ml-0.5 flex min-w-0 items-center gap-1.5
                rounded-xl p-1
                transition-all duration-200
                hover:bg-seller-gold-50
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-seller-gold
                focus-visible:ring-offset-2
                xl:gap-2
                motion-reduce:transition-none
              "
            >
              {/* AVATAR */}
              <div
                className="
                  relative h-9 w-9 shrink-0 overflow-visible rounded-full
                  transition-all duration-300
                  xl:h-10 xl:w-10
                  motion-reduce:transition-none
                "
              >
                <div
                  className="
                    relative h-full w-full overflow-hidden rounded-full
                    border-2 border-seller-gold/50
                    bg-gradient-to-br from-seller-navy to-seller-navy-light
                    shadow-[0_5px_18px_rgba(7,29,73,0.16)]
                    transition-all duration-300
                    group-hover:border-seller-gold
                    group-hover:shadow-seller-gold
                    motion-reduce:transition-none
                  "
                >
                  {profileImage && mounted ? (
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
                        bg-gradient-to-br from-seller-navy to-seller-navy-light
                        text-xs font-black text-seller-gold
                      "
                    >
                      {adminInitial}
                    </div>
                  )}
                </div>

                {verified && (
                  <span
                    className="
                      pointer-events-none absolute -bottom-0.5 -right-0.5
                      flex h-3.5 w-3.5 items-center justify-center
                      rounded-full border-2 border-white bg-seller-gold
                      shadow-sm
                    "
                    title="Verified admin"
                    aria-label="Verified admin"
                  >
                    <i
                      className="bi bi-check text-[7px] font-black text-seller-navy"
                      aria-hidden="true"
                    />
                  </span>
                )}
              </div>

              {/* PROFILE INFO — xl+ only */}
              <div
                className="
                  hidden min-w-0 max-w-[160px] text-left xl:block
                  2xl:max-w-[200px]
                  3xl:max-w-[220px]
                "
              >
                <div className="flex min-w-0 items-center gap-1">
                  <p
                    className="
                      m-0 min-w-0 truncate text-xs font-black text-seller-text
                    "
                  >
                    {adminName}
                  </p>

                  {verified && (
                    <i
                      className="
                        bi bi-patch-check-fill shrink-0
                        text-[10px] text-seller-gold-deep
                      "
                      aria-hidden="true"
                    />
                  )}
                </div>

                <p
                  className="
                    m-0 mt-0.5 truncate text-[9px] font-medium text-seller-muted
                  "
                >
                  {adminEmail || roleLabel}
                </p>
              </div>

              {/* CHEVRON — xl+ only */}
              <i
                className="
                  bi bi-chevron-down hidden text-[9px] text-seller-muted
                  transition-all duration-200
                  group-hover:translate-y-0.5
                  group-hover:text-seller-navy
                  xl:block
                  motion-reduce:transition-none
                "
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {/* BOTTOM GOLD ACCENT */}
        <div
          aria-hidden="true"
          className="
            h-px w-full
            bg-gradient-to-r from-transparent via-seller-gold/30 to-transparent
          "
        />
      </header>

      {/* =====================================================
          MOBILE SEARCH OVERLAY
      ===================================================== */}

      {searchOpen && isMobile && (
        <div
          ref={mobileDialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Admin search"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeSearch();
            }
          }}
          className="
            fixed inset-0 z-[100]
            flex items-start justify-center
            bg-seller-navy-deep/55
            px-2.5 pt-2.5
            min-[360px]:px-3 min-[360px]:pt-3
            min-[400px]:px-4 min-[400px]:pt-4
            backdrop-blur-md
            motion-safe:animate-seller-fade-in
            motion-reduce:animate-none
          "
        >
          <div
            className="
              w-full max-w-[600px] overflow-hidden rounded-2xl
              border border-seller-gold/35 bg-white shadow-seller-modal
              motion-safe:animate-seller-modal-in
              motion-reduce:animate-none
            "
          >
            {/* MOBILE SEARCH HEADER */}
            <div
              className="
                relative flex items-center gap-2
                border-b border-seller-border-light
                bg-gradient-to-r from-seller-cream via-white to-seller-gold-50
                px-3 py-3
                min-[360px]:px-4
              "
            >
              <div
                aria-hidden="true"
                className="
                  absolute inset-x-0 top-0 h-0.5
                  bg-gradient-to-r from-transparent via-seller-gold to-transparent
                "
              />

              <div
                aria-hidden="true"
                className="
                  flex h-9 w-9 shrink-0 items-center justify-center
                  rounded-xl border border-seller-gold/25
                  bg-seller-gold-50 text-seller-gold-deep shadow-sm
                "
              >
                <i className="bi bi-search" />
              </div>

              <div className="min-w-0 flex-1">
                <p className="m-0 text-xs font-black text-seller-navy">
                  Search Admin Console
                </p>
                <p className="m-0 mt-0.5 truncate text-[10px] text-seller-muted">
                  Sellers, products, orders and audit logs
                </p>
              </div>

              <button
                type="button"
                onClick={closeSearch}
                aria-label="Close search"
                className="
                  flex h-9 w-9 shrink-0 items-center justify-center
                  rounded-xl text-seller-muted
                  transition-all duration-200
                  hover:bg-seller-surface-muted hover:text-seller-navy
                  active:scale-95
                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-seller-gold
                  motion-reduce:transition-none
                  motion-reduce:active:scale-100
                "
              >
                <i className="bi bi-x-lg text-sm" aria-hidden="true" />
              </button>
            </div>

            {/* MOBILE SEARCH FORM */}
            <form
              role="search"
              onSubmit={handleSearchSubmit}
              className="p-3 min-[360px]:p-4"
            >
              <div className="relative">
                <div
                  aria-hidden="true"
                  className="
                    pointer-events-none absolute left-4 top-1/2
                    -translate-y-1/2 text-seller-muted
                  "
                >
                  <i className="bi bi-search" />
                </div>

                <input
                  ref={mobileSearchInputRef}
                  type="search"
                  value={searchValue}
                  onChange={(event) => setSearchValue(event.target.value)}
                  placeholder="Search..."
                  aria-label="Search admin console"
                  autoComplete="off"
                  spellCheck="false"
                  enterKeyHint="search"
                  className="
                    h-12 w-full rounded-xl border border-seller-border
                    bg-seller-surface-soft pl-11 pr-12
                    text-base text-seller-text outline-none
                    transition-all duration-200
                    placeholder:text-seller-muted/65
                    focus:border-seller-gold focus:bg-white
                    focus:ring-4 focus:ring-seller-gold/10
                    focus:shadow-seller-gold
                    motion-reduce:transition-none
                  "
                />

                {searchValue && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label="Clear search"
                    tabIndex={-1}
                    className="
                      absolute right-2 top-1/2 flex h-8 w-8
                      -translate-y-1/2 items-center justify-center
                      rounded-lg text-seller-muted
                      transition-all duration-200
                      hover:bg-seller-gold-50 hover:text-seller-navy
                      active:scale-90
                      focus-visible:outline-none
                      focus-visible:ring-2
                      focus-visible:ring-seller-gold
                      motion-reduce:transition-none
                      motion-reduce:active:scale-100
                    "
                  >
                    <i className="bi bi-x" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* SEARCH BUTTONS */}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={closeSearch}
                  className="
                    flex min-h-[44px] items-center justify-center
                    rounded-xl border border-seller-border bg-white px-3
                    text-sm font-bold text-seller-text-secondary
                    transition-all duration-200
                    hover:border-seller-border-medium
                    hover:bg-seller-surface-muted
                    active:scale-[0.98]
                    focus-visible:outline-none
                    focus-visible:ring-2
                    focus-visible:ring-seller-gold
                    motion-reduce:transition-none
                    motion-reduce:active:scale-100
                  "
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={!searchValue.trim()}
                  className="
                    relative flex min-h-[44px] items-center
                    justify-center gap-2 overflow-hidden
                    rounded-xl border border-seller-gold/45
                    bg-gradient-to-r from-seller-gold to-seller-gold-light
                    px-3 text-sm font-black text-seller-navy
                    shadow-seller-gold
                    transition-all duration-200
                    hover:from-seller-gold-light hover:to-seller-gold
                    hover:shadow-seller-gold-lg
                    active:scale-[0.98]
                    disabled:cursor-not-allowed
                    disabled:opacity-45
                    disabled:shadow-none
                    focus-visible:outline-none
                    focus-visible:ring-2
                    focus-visible:ring-seller-gold
                    focus-visible:ring-offset-2
                    motion-reduce:transition-none
                    motion-reduce:active:scale-100
                  "
                >
                  <span
                    aria-hidden="true"
                    className="
                      pointer-events-none absolute inset-y-0 left-0 w-1/3
                      -translate-x-[150%]
                      bg-gradient-to-r from-transparent via-white/45 to-transparent
                      motion-safe:animate-seller-button-shine
                      motion-reduce:animate-none
                    "
                  />
                  <i className="bi bi-search relative" aria-hidden="true" />
                  <span className="relative">Search</span>
                </button>
              </div>
            </form>

            {/* MOBILE SEARCH FOOTER */}
            <div
              className="
                border-t border-seller-border-light
                bg-seller-surface-soft px-3 py-2.5
                min-[360px]:px-4
              "
            >
              <div
                className="
                  flex items-center justify-center gap-1.5
                  text-[9px] font-semibold text-seller-muted
                "
              >
                <i
                  className="bi bi-shield-check text-seller-gold-deep"
                  aria-hidden="true"
                />
                Secure Admin Search
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

AdminHeader.displayName = "AdminHeader";