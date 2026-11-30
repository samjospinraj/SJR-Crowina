// src/layouts/super_admin/SuperAdminHeader.jsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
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

import { selectLastUpdatedAt } from "../../redux/super_admin/slices/superAdminSellerSlice";

const LOGO_SRC = "/images/sjr-crownia.png";
const SEARCH_DEBOUNCE_MS = 180;
const RELATIVE_TICK_MS = 30_000;
const MOBILE_BREAKPOINT = 1024;

const ROUTE_LABELS = Object.freeze({
  "/super-admin": "Home",
  "/super-admin/dashboard": "Dashboard",
  "/super-admin/analytics": "Analytics",
  "/super-admin/sellers": "Sellers",
  "/super-admin/admins": "Admins",
  "/super-admin/moderators": "Moderators",
  "/super-admin/super-admins": "Super Admins",
  "/super-admin/audit-log": "Audit Log",
  "/super-admin/recovery-keys": "Recovery Keys",
  "/super-admin/settings": "Settings",
  "/super-admin/profile": "Profile",
});

const deriveInitials = (name, email) => {
  const source = String(name || email || "").trim();
  if (!source) return "SA";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
};

const toTitleCase = (s) => String(s).replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const formatRelativeTime = (ms) => {
  if (!ms || !Number.isFinite(ms)) return null;
  const diff = Date.now() - ms;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
};

const useSafeSelector = (selector, fallback = null) =>
  useSelector((state) => {
    if (typeof selector !== "function") return fallback;
    try { return selector(state); } catch { return fallback; }
  });

const Icon = ({ name, className = "" }) => (
  <i aria-hidden="true" className={`bi ${name} ${className}`.trim()} />
);

const Breadcrumbs = ({ pathname }) => {
  const crumbs = useMemo(() => {
    const known = ROUTE_LABELS[pathname];
    if (known) {
      return [{ label: "Super Admin", to: "/super-admin" }, { label: known }];
    }
    const segments = pathname.split("/").filter(Boolean);
    const out = [];
    let acc = "";
    segments.forEach((seg, idx) => {
      acc += `/${seg}`;
      out.push({
        label: ROUTE_LABELS[acc] || toTitleCase(seg),
        to: idx === segments.length - 1 ? undefined : acc,
      });
    });
    return out;
  }, [pathname]);

  if (crumbs.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1 text-xs text-seller-text-faint lg:flex">
      {crumbs.map((c, i) => {
        const last = i === crumbs.length - 1;
        return (
          <span key={`${c.label}-${i}`} className="flex min-w-0 items-center gap-1">
            {c.to && !last ? (
              <Link to={c.to} className="truncate rounded px-1 py-0.5 transition-colors hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60">
                {c.label}
              </Link>
            ) : (
              <span aria-current={last ? "page" : undefined} className={`truncate px-1 py-0.5 ${last ? "font-semibold text-seller-navy" : ""}`}>
                {c.label}
              </span>
            )}
            {!last && <Icon name="bi-chevron-right" className="text-[10px] text-seller-text-faint/60" />}
          </span>
        );
      })}
    </nav>
  );
};

const SearchInput = ({ value, onChange, onSubmit, onClear, inputRef, busy, id, ariaLabel = "Search" }) => (
  <form onSubmit={onSubmit} role="search" aria-label={ariaLabel} className="relative flex w-full items-center">
    <span className="pointer-events-none absolute left-3 flex items-center text-seller-text-faint">
      {busy ? (
        <span aria-hidden="true" className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-seller-text-faint/40 border-t-seller-navy" />
      ) : (
        <Icon name="bi-search" />
      )}
    </span>
    <input
      id={id}
      ref={inputRef}
      type="search"
      placeholder="Search sellers, admins, audits…"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={ariaLabel}
      aria-busy={busy ? "true" : "false"}
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck="false"
      enterKeyHint="search"
      className="w-full appearance-none rounded-xl border border-seller-border bg-seller-surface-soft py-2 pl-9 pr-9 text-sm text-seller-navy placeholder:text-seller-text-faint outline-none transition-all focus:border-seller-navy focus:bg-white focus:ring-1 focus:ring-seller-navy/40 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:none"
    />
    {value && (
      <button
        type="button"
        onClick={onClear}
        aria-label="Clear search"
        className="absolute right-2 flex h-6 w-6 items-center justify-center rounded-md text-seller-text-faint transition-colors hover:bg-seller-surface-muted hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60"
      >
        <Icon name="bi-x-lg" className="text-[10px]" />
      </button>
    )}
  </form>
);

const NotificationBell = ({ unread = 0, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
    className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-seller-border bg-white text-seller-navy shadow-sm transition-all hover:border-seller-gold-400/50 hover:bg-seller-surface-soft active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60"
  >
    <Icon name="bi-bell" />
    {unread > 0 && (
      <span key={unread} aria-hidden="true" className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-seller-danger-500 px-1 text-[9px] font-bold text-white ring-2 ring-white animate-seller-badge-pop">
        {unread > 99 ? "99+" : unread}
      </span>
    )}
  </button>
);

const AccountMenu = ({ id, onClose, anchorRef, displayName, email, mfaEnabled, canManage, onLogout, loggingOut }) => {
  const menuRef = useRef(null);
  const itemRefs = useRef([]);

  const items = useMemo(() => {
    const base = [
      { id: "profile", label: "Profile", icon: "bi-person-circle", to: "/super-admin/profile" },
      { id: "settings", label: "Settings", icon: "bi-gear", to: "/super-admin/settings" },
    ];
    if (canManage) {
      base.push({ id: "recovery", label: "Recovery keys", icon: "bi-key", to: "/super-admin/recovery-keys" });
    }
    return base;
  }, [canManage]);

  const focusableCount = items.length + 1;

  useEffect(() => {
    itemRefs.current = [];
  }, [items]);

  useEffect(() => {
    const onPointer = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        if (anchorRef?.current && anchorRef.current.contains(e.target)) return;
        onClose();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [onClose, anchorRef]);

  useEffect(() => {
    const onKey = (e) => {
      const inMenu = menuRef.current?.contains(document.activeElement);
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        anchorRef?.current?.focus?.();
        return;
      }
      if (!inMenu) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const currentIndex = itemRefs.current.findIndex((el) => el === document.activeElement);
        let next;
        if (currentIndex === -1) {
          next = e.key === "ArrowDown" ? 0 : focusableCount - 1;
        } else if (e.key === "ArrowDown") {
          next = (currentIndex + 1) % focusableCount;
        } else {
          next = (currentIndex - 1 + focusableCount) % focusableCount;
        }
        itemRefs.current[next]?.focus?.();
        return;
      }
      if (e.key === "Home") {
        e.preventDefault();
        itemRefs.current[0]?.focus?.();
      } else if (e.key === "End") {
        e.preventDefault();
        itemRefs.current[focusableCount - 1]?.focus?.();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, anchorRef, focusableCount]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => itemRefs.current[0]?.focus?.());
    return () => cancelAnimationFrame(raf);
  }, []);

  const initials = deriveInitials(displayName, email);

  return (
    <div id={id} ref={menuRef} role="menu" aria-label="Account menu" className="absolute right-0 top-[calc(100%+8px)] z-50 w-[260px] max-w-[calc(100vw-1rem)] origin-top-right overflow-hidden rounded-2xl border border-seller-border bg-white shadow-[0_20px_60px_rgba(7,29,73,0.18)] animate-seller-pop-in">
      <div className="flex items-center gap-3 border-b border-seller-border bg-seller-surface-soft px-4 py-3">
        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-seller-gold-400/40 bg-gradient-to-br from-seller-gold-500/25 to-seller-navy text-sm font-bold text-seller-gold-100">
          {initials}
          {mfaEnabled && (
            <span role="img" aria-label="MFA enabled" className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-white bg-seller-emerald-500 text-[7px] text-white">
              <Icon name="bi-shield-fill-check" />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-bold text-seller-navy">{displayName || "Super Admin"}</div>
          <div className="truncate text-[11px] text-seller-text-faint">{email || "—"}</div>
        </div>
      </div>

      <div className="py-1">
        {items.map((item, idx) => (
          <Link key={item.id} to={item.to} role="menuitem" tabIndex={-1} ref={(el) => { itemRefs.current[idx] = el; }} onClick={onClose} className="flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-seller-text-secondary transition-colors hover:bg-seller-surface-soft hover:text-seller-navy focus:bg-seller-surface-soft focus:text-seller-navy focus:outline-none">
            <Icon name={item.icon} className="text-seller-text-faint" />
            <span>{item.label}</span>
          </Link>
        ))}

        <div className="my-1 h-px bg-seller-border" />

        <button type="button" role="menuitem" tabIndex={-1} ref={(el) => { itemRefs.current[items.length] = el; }} onClick={onLogout} disabled={loggingOut} aria-busy={loggingOut ? "true" : "false"} className="flex w-full items-center gap-3 px-4 py-2.5 text-sm font-semibold text-seller-danger-600 transition-colors hover:bg-seller-danger-50 focus:bg-seller-danger-50 focus:outline-none disabled:opacity-60">
          {loggingOut ? (
            <span aria-hidden="true" className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
          ) : (
            <Icon name="bi-box-arrow-right" />
          )}
          <span aria-live="polite">{loggingOut ? "Signing out…" : "Sign out"}</span>
        </button>
      </div>
    </div>
  );
};

const SuperAdminHeader = ({ onOpenSidebar = () => {}, notificationsCount = 0, onNotificationsClick = () => {}, onSearch = () => {}, showSearch = true, sticky = true }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  const displayName = useSelector(selectSuperAdminDisplayName);
  const email = useSelector(selectSuperAdminEmail);
  const canManage = useSelector(selectCanManageSuperAdmins);
  const mfaEnabled = useSelector(selectSuperAdminMfaEnabled);
  const lastUpdatedAt = useSafeSelector(selectLastUpdatedAt, null);
  const sliceLogoutLoading = useSelector(selectSuperAdminLogoutLoading);

  const [accountOpen, setAccountOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [searchBusy, setSearchBusy] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const isLoggingOut = loggingOut || sliceLogoutLoading;

  const [, setRelativeTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setRelativeTick((t) => t + 1), RELATIVE_TICK_MS);
    return () => clearInterval(id);
  }, []);

  const accountAnchorRef = useRef(null);
  const accountToggleRef = useRef(null);
  const searchRef = useRef(null);
  const mobileSearchRef = useRef(null);
  const mobileSearchToggleRef = useRef(null);
  const debounceRef = useRef(null);
  const onSearchRef = useRef(onSearch);
  const mountedRef = useRef(true);

  useEffect(() => { onSearchRef.current = onSearch; }, [onSearch]);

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
    if (typeof window === "undefined") return undefined;
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setAccountOpen(false);
    setMobileSearchOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!showSearch) return undefined;
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (isMobile) {
          setMobileSearchOpen(true);
          requestAnimationFrame(() => mobileSearchRef.current?.focus?.());
        } else {
          searchRef.current?.focus?.();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showSearch, isMobile]);

  useEffect(() => {
    if (!mobileSearchOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setMobileSearchOpen(false);
        mobileSearchToggleRef.current?.focus?.();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileSearchOpen]);

  useEffect(() => {
    if (!showSearch) return undefined;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      onSearchRef.current?.(searchValue.trim());
      if (mountedRef.current) setSearchBusy(false);
    }, SEARCH_DEBOUNCE_MS);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [searchValue, showSearch]);

  const handleSubmitSearch = useCallback(
    (e) => {
      e.preventDefault();
      if (debounceRef.current) clearTimeout(debounceRef.current);
      setSearchBusy(false);
      onSearchRef.current?.(searchValue.trim());
    },
    [searchValue]
  );

  const handleClearSearch = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setSearchValue("");
    setSearchBusy(false);
    onSearchRef.current?.("");
    if (isMobile) {
      mobileSearchRef.current?.focus?.();
    } else {
      searchRef.current?.focus?.();
    }
  }, [isMobile]);

  const handleToggleAccount = useCallback(() => { setAccountOpen((o) => !o); }, []);
  const handleCloseAccount = useCallback(() => { setAccountOpen(false); }, []);

  const handleLogout = useCallback(async () => {
    if (isLoggingOut) return;
    setLoggingOut(true);
    try {
      await dispatch(logoutSuperAdmin()).unwrap();
    } catch {}
    finally {
      if (mountedRef.current) {
        setLoggingOut(false);
        setAccountOpen(false);
        setMobileSearchOpen(false);
      }
      navigate("/super-admin/login", { replace: true });
    }
  }, [dispatch, isLoggingOut, navigate]);

  const openMobileSearch = useCallback(() => {
    setMobileSearchOpen(true);
    requestAnimationFrame(() => mobileSearchRef.current?.focus?.());
  }, []);

  const closeMobileSearch = useCallback(() => {
    setMobileSearchOpen(false);
    mobileSearchToggleRef.current?.focus?.();
  }, []);

  const relativeUpdated = formatRelativeTime(lastUpdatedAt);

  const headerClasses = [
    "relative z-40 flex w-full shrink-0 items-center justify-between gap-3 border-b border-seller-border",
    "bg-white/85 px-3 py-2.5 sm:px-4 sm:py-3 backdrop-blur-xl",
    "transition-shadow duration-200",
    sticky ? "sticky top-0" : "",
    scrolled
      ? "shadow-[0_6px_20px_rgba(7,21,47,0.08)]"
      : "shadow-[0_2px_12px_rgba(7,21,47,0.04)]",
  ].join(" ");

  return (
    <header className={headerClasses} role="banner">
      <button
        type="button"
        onClick={onOpenSidebar}
        aria-label="Open navigation"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-seller-border bg-white text-seller-navy shadow-sm transition-all hover:border-seller-gold-400/50 hover:bg-seller-surface-soft active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60 lg:hidden"
      >
        <Icon name="bi-list" className="text-lg" />
      </button>

      <div className="flex min-w-0 items-center gap-3">
        <Link to="/super-admin/dashboard" className="hidden shrink-0 items-center gap-2 rounded-lg px-1 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60 sm:flex">
          <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg border border-seller-gold-400/40 bg-gradient-to-br from-seller-gold-500/20 to-seller-navy text-[11px] font-black text-seller-gold-200">
            <img src={LOGO_SRC} alt="SJR Crownia Logo" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = "none"; e.currentTarget.nextSibling.style.display = "block"; }} />
            <span className="hidden">SJ</span>
          </span>
          <span className="hidden flex-col leading-none md:flex">
            <span className="text-[11px] font-black tracking-wide text-seller-navy">SJR CROWNIA</span>
            <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-seller-text-faint">Super Admin</span>
          </span>
        </Link>

        <span aria-hidden="true" className="hidden h-5 w-px bg-seller-border md:block" />
        <Breadcrumbs pathname={location.pathname} />
      </div>

      {showSearch && (
        <div className="hidden w-full max-w-[420px] shrink flex-1 items-center justify-end md:flex">
          <SearchInput
            id="super-admin-search-desktop"
            value={searchValue}
            onChange={(v) => { setSearchBusy(true); setSearchValue(v); }}
            onSubmit={handleSubmitSearch}
            onClear={handleClearSearch}
            inputRef={searchRef}
            busy={searchBusy}
            ariaLabel="Search super admin"
          />
        </div>
      )}

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {showSearch && (
          <button
            type="button"
            ref={mobileSearchToggleRef}
            onClick={openMobileSearch}
            aria-label="Open search"
            aria-expanded={mobileSearchOpen ? "true" : "false"}
            aria-controls="super-admin-mobile-search"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-seller-border bg-white text-seller-navy shadow-sm transition-all hover:bg-seller-surface-soft active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60 md:hidden"
          >
            <Icon name="bi-search" />
          </button>
        )}

        {relativeUpdated && !isMobile && (
          <span title={`Last updated ${relativeUpdated}`} className="hidden items-center gap-1 rounded-full border border-seller-border bg-seller-surface-soft px-2.5 py-1 text-[10px] font-semibold text-seller-text-faint lg:inline-flex">
            <Icon name="bi-arrow-repeat" className="text-[10px]" />
            {relativeUpdated}
          </span>
        )}

        <NotificationBell unread={notificationsCount} onClick={onNotificationsClick} />

        <div className="relative shrink-0" ref={accountAnchorRef}>
          <button
            type="button"
            ref={accountToggleRef}
            onClick={handleToggleAccount}
            aria-haspopup="menu"
            aria-expanded={accountOpen ? "true" : "false"}
            aria-controls="super-admin-account-menu"
            aria-label="Open account menu"
            className="flex h-10 items-center gap-2 rounded-xl border border-seller-border bg-white px-1.5 text-seller-navy shadow-sm transition-all hover:border-seller-gold-400/50 hover:bg-seller-surface-soft active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60 sm:px-2"
          >
            <div className="relative flex h-7 w-7 items-center justify-center rounded-full border border-seller-gold-400/40 bg-gradient-to-br from-seller-gold-500/25 to-seller-navy text-[10px] font-bold text-seller-gold-100">
              {deriveInitials(displayName, email)}
              {mfaEnabled && (
                <span role="img" aria-label="MFA enabled" className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-seller-emerald-500 ring-2 ring-white" />
              )}
            </div>
            <span className="hidden max-w-[100px] truncate text-xs font-semibold md:inline">
              {displayName || "Super Admin"}
            </span>
            <Icon name="bi-chevron-down" className={`hidden text-[10px] text-seller-text-faint transition-transform md:inline ${accountOpen ? "rotate-180" : ""}`} />
          </button>

          {accountOpen && (
            <AccountMenu
              id="super-admin-account-menu"
              onClose={handleCloseAccount}
              anchorRef={accountToggleRef}
              displayName={displayName}
              email={email}
              mfaEnabled={mfaEnabled}
              canManage={canManage}
              onLogout={handleLogout}
              loggingOut={isLoggingOut}
            />
          )}
        </div>
      </div>

      {showSearch && mobileSearchOpen && (
        <>
          <button type="button" aria-label="Close search" onClick={closeMobileSearch} className="fixed inset-0 z-30 cursor-default bg-transparent md:hidden" tabIndex={-1} />
          <div id="super-admin-mobile-search" role="search" aria-label="Search super admin" className="absolute left-0 right-0 top-full z-40 border-b border-seller-border bg-white/95 px-3 py-2 shadow-[0_8px_24px_rgba(7,21,47,0.06)] backdrop-blur-xl animate-seller-slide-down md:hidden">
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <SearchInput
                  id="super-admin-search-mobile"
                  value={searchValue}
                  onChange={(v) => { setSearchBusy(true); setSearchValue(v); }}
                  onSubmit={(e) => { handleSubmitSearch(e); closeMobileSearch(); }}
                  onClear={handleClearSearch}
                  inputRef={mobileSearchRef}
                  busy={searchBusy}
                  ariaLabel="Search super admin"
                />
              </div>
              <button type="button" onClick={closeMobileSearch} aria-label="Close search" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-seller-border bg-white text-seller-text-faint transition-colors hover:bg-seller-surface-soft hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60">
                <Icon name="bi-x-lg" className="text-xs" />
              </button>
            </div>
          </div>
        </>
      )}
    </header>
  );
};

export default SuperAdminHeader;