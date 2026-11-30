"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN — SELLERS PAGE
   FILE: src/dashboards/superAdmin/pages/SuperAdminSellersPage.jsx
========================================================= */

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import "bootstrap-icons/font/bootstrap-icons.css";

/* ---- Auth slice ---- */
import {
  selectCanManageSuperAdmins,
  selectSuperAdminHydrated,
  selectIsSuperAdminReady,
  logoutSuperAdmin,
} from "../../../../redux/super_admin/slices/superAdminAuthSlice";

/* ---- Seller slice ---- */
import {
  fetchSellers,
  approveSeller,
  rejectSeller,
  suspendSeller,
  reinstateSeller,
  activateSeller,
  deactivateSeller,
  bulkSellerAction,
  selectSellerList,
  selectSellerListMeta,
  selectSellerListLoading,
  selectSellerListLoaded,
  selectSellerError,
  selectSellerLastErrorStatus,
  selectSellerLastErrorCode,
  selectSellerMessage,
  selectSellersTotal,
  selectLastBulkResult,
  selectSellerMutationLoading,
  selectSellerBulkLoading,
  ALLOWED_STATUSES,
  ALLOWED_SORTS,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
} from "../../../../redux/super_admin/slices/superAdminSellerSlice";

/* ---- API client ---- */
import {
  ALLOWED_BULK_ACTIONS,
  MAX_BULK_IDS,
  MAX_REASON_LENGTH,
} from "../../../../api/super_admin/superAdminSellerApi";

/* =========================================================
   CONSTANTS
========================================================= */

const PAGE_SIZE_OPTIONS = Object.freeze([10, 20, 50, 100]);

const STATUS_LABEL = Object.freeze({
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  suspended: "Suspended",
  active: "Active",
  inactive: "Inactive",
  blocked: "Blocked",
});

const SORT_LABEL = Object.freeze({
  newest: "Newest first",
  oldest: "Oldest first",
  name_asc: "Name A → Z",
  name_desc: "Name Z → A",
  store_asc: "Store A → Z",
  store_desc: "Store Z → A",
  status_asc: "Status A → Z",
});

const ROW_ACTIONS = Object.freeze({
  approve: { from: ["pending", "active", "inactive"], label: "Approve", icon: "bi-check2", tone: "emerald" },
  reject: { from: ["pending", "active", "inactive"], label: "Reject", icon: "bi-x-lg", tone: "danger", needsReason: true },
  suspend: { from: ["pending", "active", "inactive"], label: "Suspend", icon: "bi-slash-circle", tone: "burgundy", needsReason: true },
  reinstate: { from: ["suspended"], label: "Reinstate", icon: "bi-arrow-counterclockwise", tone: "emerald" },
  activate: { from: null, label: "Force activate", icon: "bi-lightning-charge", tone: "emerald" },
  deactivate: { from: null, label: "Force deactivate", icon: "bi-power", tone: "neutral" },
});

/* =========================================================
   HELPERS
========================================================= */

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const safeString = (v) => (typeof v === "string" ? v : "");

const deriveInitials = (name, email) => {
  const source = String(name || email || "").trim();
  if (!source) return "SA";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
};

const displayName = (seller) => {
  if (!isPlainObject(seller)) return "Unnamed seller";
  const first = safeString(seller.firstName);
  const last = safeString(seller.lastName);
  if (first || last) return `${first} ${last}`.trim();
  return safeString(seller.storeName) || "Unnamed seller";
};

const formatRelative = (value) => {
  if (!value) return "—";
  const ms = typeof value === "number" ? value : Date.parse(value);
  if (!Number.isFinite(ms)) return "—";
  const diff = Date.now() - ms;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (diff < 30 * 86_400_000) return `${Math.floor(diff / 86_400_000)}d ago`;
  try {
    return new Date(ms).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  } catch { return "—"; }
};

const prefersReducedMotion = () => {
  try {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch { return false; }
};

/* =========================================================
   ERROR PRESENTATION
========================================================= */

const humanizeError = (error, status) => {
  if (status === 401) return { title: "Session expired", description: "Your session is no longer valid.", tone: "danger", retry: false };
  if (status === 403) return { title: "Not authorised", description: "You don't have permission to manage sellers.", tone: "danger", retry: false };
  if (status === 429) return { title: "Too many requests", description: "You've hit the rate limit. Wait a moment.", tone: "warning", retry: true };
  if (status === 404) return { title: "Seller not found", description: "That seller no longer exists.", tone: "danger", retry: false };
  if (status === 409) return { title: "State conflict", description: "That action isn't allowed from the current status.", tone: "warning", retry: true };
  return { title: "Couldn't load sellers", description: typeof error === "string" && error ? error : "Something went wrong while loading sellers.", tone: "danger", retry: true };
};

/* =========================================================
   PRIMITIVES
========================================================= */

const Icon = ({ name, className = "" }) => <i aria-hidden="true" className={`bi ${name} ${className}`.trim()} />;
const SkeletonLine = ({ className = "" }) => <div aria-hidden="true" className={`rounded-md seller-loading-shimmer ${className}`} />;

const StatusPill = ({ status }) => {
  const map = {
    active: "bg-seller-emerald-50 text-seller-emerald-700 border-seller-emerald-200",
    approved: "bg-seller-emerald-50 text-seller-emerald-700 border-seller-emerald-200",
    inactive: "bg-seller-gray-100 text-seller-gray-700 border-seller-gray-200",
    pending: "bg-seller-warning-50 text-seller-warning-700 border-seller-warning-200",
    rejected: "bg-seller-danger-50 text-seller-danger-700 border-seller-danger-200",
    suspended: "bg-seller-burgundy-50 text-seller-burgundy-700 border-seller-burgundy-200",
    blocked: "bg-seller-danger-50 text-seller-danger-700 border-seller-danger-200",
  };
  const key = String(status || "").toLowerCase();
  const cls = map[key] || "bg-seller-surface-muted text-seller-text-secondary border-seller-border";
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${cls}`}>
      {STATUS_LABEL[key] || status || "—"}
    </span>
  );
};

/* =========================================================
   MODALS / FILTER BAR / ROW / CARD / PAGINATION
========================================================= */

const ReasonModal = ({ open, title, description, label = "Reason", placeholder = "Explain briefly why…", required = true, maxLength = MAX_REASON_LENGTH, minLength = 3, confirmLabel = "Confirm", cancelLabel = "Cancel", busy = false, tone = "danger", initialValue = "", onConfirm, onClose }) => {
  const titleId = useId();
  const descId = useId();
  const inputRef = useRef(null);
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);

  const [value, setValue] = useState(initialValue);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) {
      setValue(initialValue);
      setTouched(false);
      return undefined;
    }
    previousFocusRef.current = document.activeElement;
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      window.clearTimeout(t);
      const prev = previousFocusRef.current;
      if (prev && typeof prev.focus === "function") prev.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape" && !busy) { e.preventDefault(); onClose(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const trimmed = value.trim();
  const isTooShort = trimmed.length < minLength;
  const error = touched && required && isTooShort ? `Please enter at least ${minLength} characters.` : null;

  const toneClasses = tone === "warning" ? "border-seller-warning-300 bg-seller-warning-50 text-seller-warning-900" : "border-seller-danger-300 bg-seller-danger-50 text-seller-danger-900";
  const confirmClasses = tone === "warning" ? "bg-seller-warning-600 hover:bg-seller-warning-700 text-white" : "bg-seller-danger-600 hover:bg-seller-danger-700 text-white";

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-seller-navy-deep/50 p-0 backdrop-blur-sm 2xs:items-center 2xs:p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={description ? descId : undefined} className="w-full max-w-md overflow-hidden rounded-t-2xl border border-seller-border bg-white shadow-[0_20px_60px_rgba(7,29,73,0.28)] animate-seller-sheet-up 2xs:rounded-2xl 2xs:animate-seller-modal-in">
        <div className={`border-b px-4 py-3 ${toneClasses}`}>
          <div className="flex items-start gap-2">
            <Icon name={tone === "warning" ? "bi-exclamation-triangle" : "bi-shield-exclamation"} className="mt-0.5 text-base" />
            <h2 id={titleId} className="text-sm font-black">{title}</h2>
          </div>
        </div>
        <div className="px-4 py-4">
          {description && <p id={descId} className="mb-3 text-xs text-seller-text-secondary">{description}</p>}
          <label htmlFor={`${titleId}-reason`} className="block text-[11px] font-bold uppercase tracking-wide text-seller-text-faint">{label} {required ? " *" : " (optional)"}</label>
          <textarea id={`${titleId}-reason`} ref={inputRef} value={value} onChange={(e) => setValue(e.target.value)} onBlur={() => setTouched(true)} rows={3} maxLength={maxLength} placeholder={placeholder} aria-invalid={error ? "true" : "false"} aria-describedby={error ? `${titleId}-err` : undefined} className="mt-1 w-full resize-none rounded-xl border border-seller-border bg-white px-3 py-2 text-sm text-seller-navy outline-none transition-colors focus:border-seller-navy focus:ring-1 focus:ring-seller-navy/40" />
          <div className="mt-1 flex items-center justify-between text-[10px]">
            <span id={`${titleId}-err`} className="text-seller-danger-600">{error || ""}</span>
            <span className="text-seller-text-faint">{value.length}/{maxLength}</span>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-seller-border bg-seller-surface-soft px-4 py-3">
          <button type="button" onClick={onClose} disabled={busy} className="inline-flex min-h-[40px] items-center rounded-lg border border-seller-border bg-white px-3 py-1.5 text-[12px] font-semibold text-seller-navy shadow-sm transition-all hover:bg-seller-surface-soft disabled:opacity-60">{cancelLabel}</button>
          <button type="button" onClick={() => { setTouched(true); if (required && isTooShort) return; onConfirm(trimmed); }} disabled={busy || (required && isTooShort)} className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold shadow-sm transition-all active:scale-[0.98] disabled:opacity-60 ${confirmClasses}`}>
            {busy ? <span aria-hidden="true" className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Icon name="bi-check2" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

const FilterBar = ({ query, onQueryChange, onReset, totalCount, canManage, onOpenBulk, selectedCount }) => {
  const searchId = useId();
  const statusId = useId();
  const sortId = useId();
  const sizeId = useId();

  return (
    <div className="seller-royal-card mb-4 p-3 sm:p-4">
      <fieldset className="min-w-0 border-0 p-0">
        <legend className="sr-only">Filter sellers</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-2">
            <label htmlFor={searchId} className="block text-[10px] font-bold uppercase tracking-[0.14em] text-seller-text-faint">Search</label>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-seller-text-faint"><Icon name="bi-search" /></span>
              <input id={searchId} type="search" value={query.q} onChange={(e) => onQueryChange({ q: e.target.value })} placeholder="Name, store, or email…" className="w-full rounded-xl border border-seller-border bg-seller-surface-soft py-2 pl-9 pr-9 text-sm text-seller-navy outline-none transition-all focus:border-seller-navy focus:bg-white focus:ring-1 focus:ring-seller-navy/40" />
              {query.q && (
                <button type="button" onClick={() => onQueryChange({ q: "" })} aria-label="Clear search" className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-seller-text-faint transition-colors hover:bg-seller-surface-muted hover:text-seller-navy"><Icon name="bi-x-lg" className="text-[10px]" /></button>
              )}
            </div>
          </div>
          <div>
            <label htmlFor={statusId} className="block text-[10px] font-bold uppercase tracking-[0.14em] text-seller-text-faint">Status</label>
            <select id={statusId} value={query.status || ""} onChange={(e) => onQueryChange({ status: e.target.value || "" })} className="mt-1 w-full rounded-xl border border-seller-border bg-white px-3 py-2 text-sm text-seller-navy outline-none transition-colors focus:border-seller-navy focus:ring-1 focus:ring-seller-navy/40">
              <option value="">All statuses</option>
              {ALLOWED_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s] || s}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={sortId} className="block text-[10px] font-bold uppercase tracking-[0.14em] text-seller-text-faint">Sort</label>
            <select id={sortId} value={query.sort} onChange={(e) => onQueryChange({ sort: e.target.value })} className="mt-1 w-full rounded-xl border border-seller-border bg-white px-3 py-2 text-sm text-seller-navy outline-none transition-colors focus:border-seller-navy focus:ring-1 focus:ring-seller-navy/40">
              {ALLOWED_SORTS.map((s) => <option key={s} value={s}>{SORT_LABEL[s] || s}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={sizeId} className="block text-[10px] font-bold uppercase tracking-[0.14em] text-seller-text-faint">Page size</label>
            <select id={sizeId} value={query.limit} onChange={(e) => onQueryChange({ limit: Number(e.target.value), page: 1 })} className="mt-1 w-full rounded-xl border border-seller-border bg-white px-3 py-2 text-sm text-seller-navy outline-none transition-colors focus:border-seller-navy focus:ring-1 focus:ring-seller-navy/40">
              {PAGE_SIZE_OPTIONS.map((n) => <option key={n} value={n}>{n} per page</option>)}
            </select>
          </div>
          <div className="flex items-end">
            <button type="button" onClick={onReset} className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-seller-border bg-white px-3 py-2 text-[12px] font-semibold text-seller-navy shadow-sm transition-all hover:border-seller-gold-400/60 hover:bg-seller-surface-soft"><Icon name="bi-arrow-counterclockwise" /> Reset</button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-seller-text-faint">
          <span>{typeof totalCount === "number" ? `${totalCount.toLocaleString()} seller${totalCount === 1 ? "" : "s"}` : "—"}</span>
          {canManage && selectedCount > 0 && (
            <button type="button" onClick={onOpenBulk} className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-seller-navy px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-sm transition-all hover:bg-seller-navy-hover active:scale-95"><Icon name="bi-lightning-charge" /> Bulk actions ({selectedCount})</button>
          )}
        </div>
      </fieldset>
    </div>
  );
};

/* --- Row actions menu --- */
const RowActionsMenu = ({ seller, canManage, onAction, setIsMenuOpen }) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => {
    if (setIsMenuOpen) setIsMenuOpen(open);
  }, [open, setIsMenuOpen]);

  const allowed = useMemo(() => {
    if (!canManage || !isPlainObject(seller)) return [];
    const status = String(seller.status || "").toLowerCase();
    return Object.entries(ROW_ACTIONS)
      .filter(([, cfg]) => !Array.isArray(cfg.from) || cfg.from.includes(status))
      .map(([id, cfg]) => ({ id, ...cfg }));
  }, [canManage, seller]);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus?.();
      }
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (allowed.length === 0) return null;

  return (
    <div className="relative inline-block text-left" ref={menuRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open ? "true" : "false"}
        aria-label={`Actions for ${displayName(seller)}`}
        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-seller-border bg-white text-seller-navy shadow-sm transition-all hover:border-seller-gold-400/60 hover:bg-seller-surface-soft active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60"
      >
        <Icon name="bi-three-dots-vertical" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Row actions"
          className="absolute right-0 z-[999] mt-1 w-52 origin-top-right overflow-hidden rounded-xl border border-seller-border bg-white py-1.5 shadow-[0_12px_40px_rgba(7,21,47,0.14)] ring-1 ring-black/5 animate-seller-pop-in"
        >
          <Link
            to={`/super-admin/sellers/${seller.id}`}
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 px-4 py-2.5 text-[13px] font-medium text-seller-navy transition-colors hover:bg-seller-surface-soft"
          >
            <Icon name="bi-eye" className="text-seller-text-faint" /> View details
          </Link>
          <div className="my-1.5 h-px bg-seller-border/60" />
          {allowed.map((action) => (
            <button
              key={action.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onAction(action.id, seller);
              }}
              className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13px] font-medium transition-colors hover:bg-seller-surface-soft focus:bg-seller-surface-soft focus:outline-none ${
                action.tone === "danger"
                  ? "text-seller-danger-600"
                  : action.tone === "burgundy"
                  ? "text-seller-burgundy-700"
                  : action.tone === "emerald"
                  ? "text-seller-emerald-700"
                  : "text-seller-text-secondary"
              }`}
            >
              <Icon name={action.icon} className="opacity-70" /> {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const SellerRow = ({ seller, selected, onToggleSelected, canManage, onAction, reduceMotion, index }) => {
  const name = displayName(seller);
  const initials = deriveInitials(name, seller?.email);
  const status = String(seller?.status || "").toLowerCase();
  const isPending = status === "pending";
  
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  return (
    <tr
      className={`group border-b border-seller-border/60 last:border-b-0 transition-colors hover:bg-seller-surface-soft/70 ${
        reduceMotion ? "" : "animate-seller-row-reveal"
      } ${isMenuOpen ? "relative z-50" : ""}`}
      style={!reduceMotion ? { animationDelay: `${index * 30}ms` } : undefined}
    >
      <td className="w-10 px-2 py-3 align-middle">
        <input type="checkbox" checked={selected} onChange={() => onToggleSelected(seller.id)} aria-label={`Select ${name}`} className="h-4 w-4 cursor-pointer rounded border-seller-border text-seller-navy focus:ring-seller-gold-300" />
      </td>
      <td className="px-2 py-3 align-middle">
        <div className="flex items-center gap-3">
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-seller-border bg-seller-surface-muted text-[11px] font-bold text-seller-navy">
            {initials}
            {seller?.mfaEnabled && (
              <span aria-label="MFA enabled" title="MFA enabled" className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-white bg-seller-emerald-500 text-[7px] text-white">
                <Icon name="bi-shield-fill-check" />
              </span>
            )}
          </div>
          <div className="min-w-0">
            <Link to={`/super-admin/sellers/${seller.id}`} className="block truncate text-sm font-semibold text-seller-navy hover:underline">
              {name}
            </Link>
            <div className="truncate text-[11px] text-seller-text-faint">{seller?.email || "—"}</div>
          </div>
        </div>
      </td>
      <td className="hidden px-2 py-3 align-middle sm:table-cell">
        <div className="truncate text-[12px] text-seller-text-secondary">{safeString(seller?.storeName) || "—"}</div>
      </td>
      <td className="px-2 py-3 align-middle">
        <StatusPill status={status} />
      </td>
      <td className="hidden px-2 py-3 align-middle text-[11px] text-seller-text-faint lg:table-cell">
        {formatRelative(seller?.createdAt)}
      </td>
      <td className="hidden px-2 py-3 align-middle text-[11px] text-seller-text-faint xl:table-cell">
        {formatRelative(seller?.lastLoginAt)}
      </td>
      <td className="px-2 py-3 align-middle text-right">
        <div className="flex items-center justify-end gap-1.5">
          {isPending && canManage && (
            <>
              <button type="button" onClick={() => onAction("approve", seller)} aria-label={`Approve ${name}`} title="Approve" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700 transition-all hover:bg-seller-emerald-100 active:scale-95">
                <Icon name="bi-check2" />
              </button>
              <button type="button" onClick={() => onAction("reject", seller)} aria-label={`Reject ${name}`} title="Reject" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-seller-danger-200 bg-seller-danger-50 text-seller-danger-700 transition-all hover:bg-seller-danger-100 active:scale-95">
                <Icon name="bi-x-lg" />
              </button>
            </>
          )}
          <RowActionsMenu seller={seller} canManage={canManage} onAction={onAction} setIsMenuOpen={setIsMenuOpen} />
        </div>
      </td>
    </tr>
  );
};

const SellerCard = ({ seller, selected, onToggleSelected, canManage, onAction, index, reduceMotion }) => {
  const name = displayName(seller);
  const initials = deriveInitials(name, seller?.email);
  
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  return (
    <li
      className={`seller-royal-card p-4 transition-all hover:border-seller-gold-400/50 ${
        reduceMotion ? "" : "animate-seller-card-in"
      } ${isMenuOpen ? "relative z-50" : ""}`}
      style={!reduceMotion ? { animationDelay: `${index * 40}ms` } : undefined}
    >
      <div className="flex items-start gap-3">
        <input type="checkbox" checked={selected} onChange={() => onToggleSelected(seller.id)} aria-label={`Select ${name}`} className="mt-1 h-4 w-4 cursor-pointer rounded border-seller-border text-seller-navy focus:ring-seller-gold-300" />
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-seller-border bg-seller-surface-muted text-[12px] font-bold text-seller-navy">{initials}</div>
        <div className="min-w-0 flex-1">
          <Link to={`/super-admin/sellers/${seller.id}`} className="block truncate text-sm font-bold text-seller-navy hover:underline">{name}</Link>
          <div className="truncate text-[11px] text-seller-text-faint">{seller?.storeName ? `${seller.storeName} · ` : ""}{seller?.email || "—"}</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <StatusPill status={seller?.status} />
            <span className="text-[10px] text-seller-text-faint">Joined {formatRelative(seller?.createdAt)}</span>
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-seller-border/60 pt-3">
        {String(seller?.status || "").toLowerCase() === "pending" && canManage && (
          <>
            <button type="button" onClick={() => onAction("approve", seller)} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-seller-emerald-200 bg-seller-emerald-50 px-3 text-[12px] font-semibold text-seller-emerald-700 transition-all hover:bg-seller-emerald-100 active:scale-[0.98]">
              <Icon name="bi-check2" /> Approve
            </button>
            <button type="button" onClick={() => onAction("reject", seller)} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-seller-danger-200 bg-seller-danger-50 px-3 text-[12px] font-semibold text-seller-danger-700 transition-all hover:bg-seller-danger-100 active:scale-[0.98]">
              <Icon name="bi-x-lg" /> Reject
            </button>
          </>
        )}
        <RowActionsMenu seller={seller} canManage={canManage} onAction={onAction} setIsMenuOpen={setIsMenuOpen} />
      </div>
    </li>
  );
};

const BulkActionModal = ({ open, selectedCount, busy, onClose, onRun }) => {
  const titleId = useId();
  const [action, setAction] = useState("approve");
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) {
      setAction("approve");
      setReason("");
      setTouched(false);
      return undefined;
    }
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape" && !busy) { e.preventDefault(); onClose(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const requiresReason = action === "reject" || action === "suspend";
  const trimmed = reason.trim();
  const reasonError = touched && requiresReason && trimmed.length < 3 ? "Please enter at least 3 characters." : null;

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-seller-navy-deep/50 p-0 backdrop-blur-sm 2xs:items-center 2xs:p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="w-full max-w-md overflow-hidden rounded-t-2xl border border-seller-border bg-white shadow-[0_20px_60px_rgba(7,29,73,0.28)] animate-seller-sheet-up 2xs:rounded-2xl 2xs:animate-seller-modal-in">
        <div className="border-b border-seller-border bg-seller-surface-soft px-4 py-3">
          <h2 id={titleId} className="text-sm font-black text-seller-navy">Bulk action on {selectedCount} seller{selectedCount === 1 ? "" : "s"}</h2>
          <p className="mt-0.5 text-[11px] text-seller-text-faint">Actions are recorded in the audit log. Some may be skipped if the current status doesn't allow the transition.</p>
        </div>
        <div className="px-4 py-4">
          <label htmlFor={`${titleId}-action`} className="block text-[11px] font-bold uppercase tracking-wide text-seller-text-faint">Action</label>
          <select id={`${titleId}-action`} value={action} onChange={(e) => setAction(e.target.value)} className="mt-1 w-full rounded-xl border border-seller-border bg-white px-3 py-2 text-sm text-seller-navy outline-none transition-colors focus:border-seller-navy focus:ring-1 focus:ring-seller-navy/40">
            {ALLOWED_BULK_ACTIONS.map((a) => <option key={a} value={a}>{ROW_ACTIONS[a]?.label || a}</option>)}
          </select>
          {requiresReason && (
            <>
              <label htmlFor={`${titleId}-reason`} className="mt-3 block text-[11px] font-bold uppercase tracking-wide text-seller-text-faint">Reason *</label>
              <textarea id={`${titleId}-reason`} ref={inputRef} rows={3} maxLength={MAX_REASON_LENGTH} value={reason} onChange={(e) => setReason(e.target.value)} onBlur={() => setTouched(true)} aria-invalid={reasonError ? "true" : "false"} placeholder="Explain briefly why…" className="mt-1 w-full resize-none rounded-xl border border-seller-border bg-white px-3 py-2 text-sm text-seller-navy outline-none transition-colors focus:border-seller-navy focus:ring-1 focus:ring-seller-navy/40" />
              <div className="mt-1 flex items-center justify-between text-[10px]">
                <span className="text-seller-danger-600">{reasonError || ""}</span>
                <span className="text-seller-text-faint">{reason.length}/{MAX_REASON_LENGTH}</span>
              </div>
            </>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-seller-border bg-seller-surface-soft px-4 py-3">
          <button type="button" onClick={onClose} disabled={busy} className="inline-flex min-h-[40px] items-center rounded-lg border border-seller-border bg-white px-3 py-1.5 text-[12px] font-semibold text-seller-navy shadow-sm transition-all hover:bg-seller-surface-soft disabled:opacity-60">Cancel</button>
          <button type="button" onClick={() => { setTouched(true); if (requiresReason && trimmed.length < 3) return; onRun({ action, reason: trimmed }); }} disabled={busy} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-seller-navy px-3 py-1.5 text-[12px] font-semibold text-white shadow-sm transition-all hover:bg-seller-navy-hover active:scale-[0.98] disabled:opacity-60">
            {busy ? <span aria-hidden="true" className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Icon name="bi-lightning-charge" />}
            Run on {selectedCount}
          </button>
        </div>
      </div>
    </div>
  );
};

const Pagination = ({ page, totalPages, onChange, busy }) => {
  if (!totalPages || totalPages <= 1) return null;

  const canPrev = page > 1;
  const canNext = page < totalPages;
  const go = (p) => { if (busy) return; onChange(p); };

  const pageWindow = useMemo(() => {
    const out = new Set();
    out.add(1);
    out.add(totalPages);
    for (let p = page - 1; p <= page + 1; p += 1) {
      if (p >= 1 && p <= totalPages) out.add(p);
    }
    const sorted = Array.from(out).sort((a, b) => a - b);
    const withGaps = [];
    let prev = 0;
    for (const n of sorted) {
      if (prev && n - prev > 1) withGaps.push("…");
      withGaps.push(n);
      prev = n;
    }
    return withGaps;
  }, [page, totalPages]);

  return (
    <nav aria-label="Pagination" className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-seller-border/60 pt-4 text-[12px]">
      <span className="text-seller-text-faint">Page <span className="font-semibold text-seller-navy">{page}</span> of <span className="font-semibold text-seller-navy">{totalPages}</span></span>
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => go(page - 1)} disabled={!canPrev || busy} aria-label="Previous page" className="inline-flex h-9 min-w-[36px] items-center justify-center rounded-lg border border-seller-border bg-white px-2 text-seller-navy shadow-sm transition-all hover:bg-seller-surface-soft disabled:cursor-not-allowed disabled:opacity-50"><Icon name="bi-chevron-left" /></button>
        {pageWindow.map((entry, idx) =>
          entry === "…" ? (
            <span key={`gap-${idx}`} className="px-1 text-seller-text-faint" aria-hidden="true">…</span>
          ) : (
            <button key={entry} type="button" onClick={() => go(entry)} disabled={busy} aria-current={entry === page ? "page" : undefined} aria-label={`Page ${entry}`} className={`inline-flex h-9 min-w-[36px] items-center justify-center rounded-lg border px-2 text-[12px] font-semibold shadow-sm transition-all ${entry === page ? "border-seller-navy bg-seller-navy text-white" : "border-seller-border bg-white text-seller-navy hover:bg-seller-surface-soft"}`}>{entry}</button>
          )
        )}
        <button type="button" onClick={() => go(page + 1)} disabled={!canNext || busy} aria-label="Next page" className="inline-flex h-9 min-w-[36px] items-center justify-center rounded-lg border border-seller-border bg-white px-2 text-seller-navy shadow-sm transition-all hover:bg-seller-surface-soft disabled:cursor-not-allowed disabled:opacity-50"><Icon name="bi-chevron-right" /></button>
      </div>
    </nav>
  );
};

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SuperAdminSellersPage = () => {
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();

  const hydrated = useSelector(selectSuperAdminHydrated);
  const isReady = useSelector(selectIsSuperAdminReady);
  const canManage = useSelector(selectCanManageSuperAdmins);

  const sellers = useSelector(selectSellerList);
  const listMeta = useSelector(selectSellerListMeta);
  const listLoading = useSelector(selectSellerListLoading);
  const listLoaded = useSelector(selectSellerListLoaded);
  const listError = useSelector(selectSellerError);
  const lastErrorStatus = useSelector(selectSellerLastErrorStatus);
  const lastErrorCode = useSelector(selectSellerLastErrorCode);
  const lastMessage = useSelector(selectSellerMessage);
  const totalSellers = useSelector(selectSellersTotal);
  const mutationLoading = useSelector(selectSellerMutationLoading);
  const bulkLoading = useSelector(selectSellerBulkLoading);

  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [pendingAction, setPendingAction] = useState(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const reduceMotion = useMemo(() => prefersReducedMotion(), []);
  const logoutDispatchedRef = useRef(false);

  const query = useMemo(() => {
    const page = Number(searchParams.get("page")) || 1;
    const limit = Number(searchParams.get("limit")) || DEFAULT_PAGE_SIZE;
    const rawStatus = searchParams.get("status");
    const status = rawStatus && ALLOWED_STATUSES.includes(rawStatus) ? rawStatus : "";
    const rawSort = searchParams.get("sort");
    const sort = rawSort && ALLOWED_SORTS.includes(rawSort) ? rawSort : "newest";
    const q = searchParams.get("q") || "";
    return {
      page: Number.isSafeInteger(page) && page > 0 ? page : 1,
      limit: Number.isSafeInteger(limit) && limit > 0 && limit <= MAX_PAGE_SIZE ? limit : DEFAULT_PAGE_SIZE,
      status,
      sort,
      q,
    };
  }, [searchParams]);

  const setQuery = useCallback(
    (patch, { replace = false } = {}) => {
      const next = new URLSearchParams(searchParams);
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined || value === null || value === "") next.delete(key);
        else next.set(key, String(value));
      }
      setSearchParams(next, { replace });
    },
    [searchParams, setSearchParams]
  );

  useEffect(() => {
    setSelectedIds(new Set());
  }, [query.page, query.limit, query.status, query.sort, query.q]);

  useEffect(() => {
    if (!isReady) return;
    dispatch(fetchSellers({ page: query.page, limit: query.limit, status: query.status || undefined, sort: query.sort, q: query.q || undefined }));
  }, [dispatch, isReady, query.page, query.limit, query.status, query.sort, query.q]);

  useEffect(() => {
    if (!hydrated) return;
    if (lastErrorStatus !== 401) return;
    if (logoutDispatchedRef.current) return;
    logoutDispatchedRef.current = true;
    try { Promise.resolve(dispatch(logoutSuperAdmin())).catch(() => {}); } catch {}
  }, [hydrated, lastErrorStatus, dispatch]);

  useEffect(() => {
    if (!lastMessage) return;
    setAnnouncement(lastMessage);
  }, [lastMessage]);

  const toggleSelected = useCallback((id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectableIds = useMemo(() => (Array.isArray(sellers) ? sellers.map((s) => s?.id).filter(Boolean) : []), [sellers]);
  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selectedIds.has(id));
  const someSelected = selectedIds.size > 0 && !allSelected;

  const toggleSelectAll = useCallback(() => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(selectableIds));
  }, [allSelected, selectableIds]);

  const runAction = useCallback(async (action, seller, reason = "") => {
    if (!seller?.id) return;
    try {
      if (action === "approve") await dispatch(approveSeller({ sellerId: seller.id })).unwrap();
      else if (action === "reject") await dispatch(rejectSeller({ sellerId: seller.id, reason })).unwrap();
      else if (action === "suspend") await dispatch(suspendSeller({ sellerId: seller.id, reason })).unwrap();
      else if (action === "reinstate") await dispatch(reinstateSeller({ sellerId: seller.id })).unwrap();
      else if (action === "activate") await dispatch(activateSeller({ sellerId: seller.id })).unwrap();
      else if (action === "deactivate") await dispatch(deactivateSeller({ sellerId: seller.id })).unwrap();
    } catch {}
  }, [dispatch]);

  const handleAction = useCallback((action, seller) => {
    const needsReason = action === "reject" || action === "suspend";
    if (needsReason) { setPendingAction({ action, seller }); return; }
    runAction(action, seller);
  }, [runAction]);

  const handleRunBulk = useCallback(async ({ action, reason }) => {
    try {
      await dispatch(bulkSellerAction({ action, ids: Array.from(selectedIds), reason: reason || undefined })).unwrap();
      setSelectedIds(new Set());
      setBulkOpen(false);
    } catch {}
  }, [dispatch, selectedIds]);

  const isInitialLoading = listLoading && !listLoaded;
  const hasError = !listLoading && Boolean(listError);
  const errorPresentation = hasError ? humanizeError(listError, lastErrorStatus) : null;
  const sellersList = Array.isArray(sellers) ? sellers : [];

  return (
    <div className="w-full max-w-none flex flex-col gap-4 animate-seller-fade-in pb-4">
      
      {/* HEADER with NEW SELLER button */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-black tracking-tight text-seller-navy sm:text-2xl">Sellers</h1>
          <p className="mt-1 text-[13px] text-seller-text-faint">Review registrations, moderate accounts, and manage the seller lifecycle.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/super-admin/sellers/new"
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-seller-navy px-4 py-2 text-[12px] font-bold text-white shadow-sm transition-all hover:bg-seller-navy-hover active:scale-[0.98] sm:flex-none"
          >
            <Icon name="bi-plus-lg" /> New Seller
          </Link>
          <button type="button" onClick={() => setMobileFiltersOpen((o) => !o)} aria-expanded={mobileFiltersOpen ? "true" : "false"} aria-controls="sellers-filter-panel" className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-seller-border bg-white px-3 py-2 text-[12px] font-semibold text-seller-navy shadow-sm transition-all hover:bg-seller-surface-soft active:scale-[0.98] lg:hidden sm:flex-none"><Icon name="bi-funnel" /> Filters</button>
          <Link to="/super-admin/dashboard" className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-seller-border bg-white px-3 py-2 text-[12px] font-semibold text-seller-navy shadow-sm transition-all hover:border-seller-gold-400/60 hover:bg-seller-surface-soft active:scale-[0.98] sm:flex-none"><Icon name="bi-arrow-left" /> Dashboard</Link>
        </div>
      </div>

      <div id="sellers-filter-panel" className={`${mobileFiltersOpen ? "block animate-seller-slide-down" : "hidden"} lg:block`}>
        <FilterBar
          query={query}
          totalCount={totalSellers}
          onQueryChange={(patch) => setQuery({ ...patch, page: 1 }, { replace: true })}
          onReset={() => setQuery({ page: 1, limit: DEFAULT_PAGE_SIZE, status: "", sort: "newest", q: "" }, { replace: true })}
          canManage={canManage}
          onOpenBulk={() => setBulkOpen(true)}
          selectedCount={selectedIds.size}
        />
      </div>

      <div role="status" aria-live="polite" className="sr-only">{announcement}</div>

      {hasError && errorPresentation && (
        <div className={`rounded-2xl border p-4 animate-seller-fade-in ${errorPresentation.tone === "warning" ? "border-seller-warning-200 bg-seller-warning-50" : "border-seller-danger-200 bg-seller-danger-50"}`}>
          <div className="flex items-start gap-2">
            <Icon name={errorPresentation.tone === "warning" ? "bi-exclamation-triangle" : "bi-shield-exclamation"} className="mt-0.5 text-base" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-seller-navy">{errorPresentation.title}</p>
              <p className="mt-0.5 text-xs text-seller-text-secondary">{errorPresentation.description}</p>
              {lastErrorCode && <p className="mt-1 text-[10px] font-mono text-seller-text-faint">{lastErrorCode}</p>}
            </div>
          </div>
          {errorPresentation.retry && (
            <button type="button" onClick={() => dispatch(fetchSellers({ page: query.page, limit: query.limit, status: query.status || undefined, sort: query.sort, q: query.q || undefined }))} className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-seller-border bg-white px-3 py-1.5 text-[11px] font-semibold text-seller-navy shadow-sm transition-all hover:bg-seller-surface-soft"><Icon name="bi-arrow-clockwise" /> Try again</button>
          )}
        </div>
      )}

      {isInitialLoading && !sellersList.length && (
        <div className="seller-royal-card overflow-hidden p-0">
          <div className="hidden md:block">
            <div className="grid grid-cols-6 gap-2 border-b border-seller-border/60 bg-seller-surface-soft/60 px-3 py-3">
              {Array.from({ length: 6 }).map((_, i) => <SkeletonLine key={i} className="h-3 w-full" />)}
            </div>
            <div className="divide-y divide-seller-border/60">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="grid grid-cols-6 items-center gap-2 px-3 py-3">
                  {Array.from({ length: 6 }).map((__, j) => <SkeletonLine key={j} className="h-4 w-full" />)}
                </div>
              ))}
            </div>
          </div>
          <ul className="divide-y divide-seller-border/60 md:hidden">
            {Array.from({ length: 4 }).map((_, i) => (
              <li key={i} className="flex items-center gap-3 p-3">
                <div className="h-10 w-10 rounded-full seller-loading-shimmer" />
                <div className="flex-1 space-y-1.5">
                  <SkeletonLine className="h-3 w-2/3" />
                  <SkeletonLine className="h-2.5 w-1/2" />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!isInitialLoading && !hasError && sellersList.length === 0 && (
        <div className="seller-royal-card flex flex-col items-center justify-center gap-3 px-4 py-16 text-center animate-seller-fade-in">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-seller-surface-muted text-seller-text-faint"><Icon name="bi-inboxes" className="text-3xl" /></div>
          <div>
            <p className="text-base font-bold text-seller-navy">No sellers match this view</p>
            <p className="mt-1 max-w-sm text-[13px] text-seller-text-faint">Adjust your filters or search term. New sellers will appear here as they register.</p>
          </div>
          <button type="button" onClick={() => setQuery({ page: 1, limit: DEFAULT_PAGE_SIZE, status: "", sort: "newest", q: "" }, { replace: true })} className="mt-2 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-seller-border bg-white px-4 py-2 text-[12px] font-semibold text-seller-navy shadow-sm transition-all hover:bg-seller-surface-soft"><Icon name="bi-arrow-counterclockwise" /> Clear filters</button>
        </div>
      )}

      {sellersList.length > 0 && (
        <>
          {/* DESKTOP TABLE VIEW */}
          <div className="seller-royal-card hidden overflow-visible p-0 md:block animate-seller-fade-in">
            <div className="flex items-center justify-between border-b border-seller-border bg-seller-surface-soft/80 px-4 py-2.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-seller-text-faint">Seller Directory</span>
              {/* Desktop New Seller Quick Action */}
              <Link
                to="/super-admin/sellers/new"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-seller-border bg-white px-2.5 text-[11px] font-semibold text-seller-navy shadow-sm transition-all hover:border-seller-gold-400/60 hover:bg-seller-surface-soft active:scale-95"
              >
                <Icon name="bi-plus-lg" /> Add New
              </Link>
            </div>
            <div className="w-full">
              <table className="w-full text-left text-[12px]">
                <caption className="sr-only">Sellers</caption>
                <thead className="border-b border-seller-border/60 text-[10px] font-bold uppercase tracking-[0.12em] text-seller-text-faint">
                  <tr>
                    <th scope="col" className="w-10 px-3 py-3">
                      <input type="checkbox" checked={allSelected} ref={(el) => { if (el) el.indeterminate = someSelected; }} onChange={toggleSelectAll} aria-label="Select all sellers on this page" className="h-4 w-4 cursor-pointer rounded border-seller-border text-seller-navy focus:ring-seller-gold-300" />
                    </th>
                    <th scope="col" className="px-3 py-3">Seller</th>
                    <th scope="col" className="hidden px-3 py-3 sm:table-cell">Store</th>
                    <th scope="col" className="px-3 py-3">Status</th>
                    <th scope="col" className="hidden px-3 py-3 lg:table-cell">Registered</th>
                    <th scope="col" className="hidden px-3 py-3 xl:table-cell">Last login</th>
                    <th scope="col" className="px-3 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sellersList.map((seller, i) => (
                    <SellerRow
                      key={seller.id}
                      seller={seller}
                      selected={selectedIds.has(seller.id)}
                      onToggleSelected={toggleSelected}
                      canManage={canManage}
                      onAction={handleAction}
                      reduceMotion={reduceMotion}
                      index={i}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* MOBILE CARD VIEW */}
          <div className="flex items-center justify-between md:hidden">
            <span className="text-[12px] font-bold text-seller-navy">Sellers Directory</span>
            <Link
              to="/super-admin/sellers/new"
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-seller-navy px-2.5 text-[11px] font-semibold text-white shadow-sm transition-all hover:bg-seller-navy-hover active:scale-95"
            >
              <Icon name="bi-plus-lg" /> New
            </Link>
          </div>
          <ul className="space-y-3 md:hidden">
            {sellersList.map((seller, i) => (
              <SellerCard
                key={seller.id}
                seller={seller}
                selected={selectedIds.has(seller.id)}
                onToggleSelected={toggleSelected}
                canManage={canManage}
                onAction={handleAction}
                index={i}
                reduceMotion={reduceMotion}
              />
            ))}
          </ul>

          <Pagination
            page={listMeta?.page || query.page}
            totalPages={listMeta?.totalPages || 1}
            onChange={(p) => setQuery({ page: p })}
            busy={listLoading}
          />
        </>
      )}

      <BulkActionModal open={bulkOpen} selectedCount={selectedIds.size} busy={bulkLoading} onClose={() => setBulkOpen(false)} onRun={handleRunBulk} />
      
      <ReasonModal
        open={Boolean(pendingAction)}
        title={pendingAction ? `${pendingAction.action === "reject" ? "Reject" : "Suspend"} seller` : ""}
        description={pendingAction ? `This will ${pendingAction.action === "reject" ? "reject" : "suspend"} ${displayName(pendingAction.seller)}. The reason is recorded in the audit log.` : ""}
        label="Reason"
        placeholder="Explain briefly why…"
        required
        tone={pendingAction?.action === "suspend" ? "warning" : "danger"}
        confirmLabel={pendingAction?.action === "reject" ? "Reject seller" : "Suspend seller"}
        busy={mutationLoading}
        onClose={() => setPendingAction(null)}
        onConfirm={(reason) => {
          if (!pendingAction) return;
          const { action, seller } = pendingAction;
          setPendingAction(null);
          runAction(action, seller, reason);
        }}
      />
    </div>
  );
};

export default SuperAdminSellersPage;