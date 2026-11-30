"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN — SELLER DETAIL PAGE
   FILE: src/dashboards/superAdmin/pages/SuperAdminSellerDetailPage.jsx
========================================================= */

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import "bootstrap-icons/font/bootstrap-icons.css";

/* ---- Auth slice ---- */
import {
  selectCanManageSuperAdmins,
  selectSuperAdminEmail,
  selectSuperAdminDisplayName,
  selectSuperAdminHydrated,
  selectIsSuperAdminReady,
  logoutSuperAdmin,
} from "../../../redux/super_admin/slices/superAdminAuthSlice";

/* ---- Seller slice ---- */
import {
  fetchSellerById,
  approveSeller,
  rejectSeller,
  suspendSeller,
  reinstateSeller,
  activateSeller,
  deactivateSeller,
  selectCurrentSeller,
  selectCurrentSellerId,
  selectSellerDetailLoading,
  selectSellerMutationLoading,
  selectSellerError,
  selectSellerLastErrorStatus,
  selectSellerLastErrorCode,
  selectSellerMessage,
} from "../../../redux/super_admin/slices/superAdminSellerSlice";

/* ---- API constants ---- */
import { MAX_REASON_LENGTH } from "../../../api/super_admin/superAdminSellerApi";

/* =========================================================
   CONSTANTS
========================================================= */

const STATUS_LABEL = Object.freeze({
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  suspended: "Suspended",
  active: "Active",
  inactive: "Inactive",
  blocked: "Blocked",
});

const ROW_ACTIONS = Object.freeze({
  approve: {
    from: ["pending", "active", "inactive"],
    label: "Approve seller",
    description: "Moves the seller to active and clears any prior rejection metadata.",
    icon: "bi-check2-circle",
    tone: "emerald",
    confirm: "Approve",
  },
  reject: {
    from: ["pending", "active", "inactive"],
    label: "Reject seller",
    description: "Marks the seller as rejected. Requires a reason.",
    icon: "bi-x-circle",
    tone: "danger",
    needsReason: true,
    confirm: "Reject",
  },
  suspend: {
    from: ["pending", "active", "inactive"],
    label: "Suspend seller",
    description: "Suspends access pending review. Requires a reason.",
    icon: "bi-slash-circle",
    tone: "burgundy",
    needsReason: true,
    confirm: "Suspend",
  },
  reinstate: {
    from: ["suspended"],
    label: "Reinstate seller",
    description: "Lifts the suspension and restores active access.",
    icon: "bi-arrow-counterclockwise",
    tone: "emerald",
    confirm: "Reinstate",
  },
  activate: {
    from: null,
    label: "Force activate",
    description: "Force-sets the seller to active regardless of current status.",
    icon: "bi-lightning-charge",
    tone: "gold",
    confirm: "Activate",
  },
  deactivate: {
    from: null,
    label: "Force deactivate",
    description: "Force-sets the seller to inactive without setting suspension metadata.",
    icon: "bi-power",
    tone: "neutral",
    confirm: "Deactivate",
  },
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
  if (!isPlainObject(seller)) return "Unknown seller";
  const first = safeString(seller.firstName);
  const last = safeString(seller.lastName);
  if (first || last) return `${first} ${last}`.trim();
  return safeString(seller.storeName) || "Unnamed seller";
};

const formatDateTime = (value) => {
  if (!value) return "—";
  const ms = typeof value === "number" ? value : Date.parse(value);
  if (!Number.isFinite(ms)) return "—";
  try {
    return new Date(ms).toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch { return "—"; }
};

const prefersReducedMotion = () => {
  try {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch { return false; }
};

const normalizeErrorForDisplay = (error, status) => {
  if (status === 401) return { title: "Session expired", description: "Your session is no longer valid.", tone: "danger", retry: false };
  if (status === 403) return { title: "Not authorised", description: "You don't have permission to manage this seller.", tone: "danger", retry: false };
  if (status === 404) return { title: "Seller not found", description: "That seller no longer exists, or the link is stale.", tone: "warning", retry: false };
  if (status === 409) return { title: "State conflict", description: "That action isn't allowed from the current status.", tone: "warning", retry: true };
  if (status === 429) return { title: "Too many requests", description: "Wait a moment and try again.", tone: "warning", retry: true };
  return { title: "Something went wrong", description: typeof error === "string" && error ? error : "Try again, or refresh the page.", tone: "danger", retry: true };
};

/* =========================================================
   PRIMITIVES
========================================================= */

const Icon = ({ name, className = "" }) => <i aria-hidden="true" className={`bi ${name} ${className}`.trim()} />;
const SkeletonLine = ({ className = "" }) => <div aria-hidden="true" className={`rounded-md seller-loading-shimmer ${className}`} />;

const StatusPill = ({ status }) => {
  const map = {
    active: "bg-seller-emerald-50 text-seller-emerald-700 border-seller-emerald-200 shadow-[0_2px_8px_rgba(16,185,129,0.12)]",
    approved: "bg-seller-emerald-50 text-seller-emerald-700 border-seller-emerald-200 shadow-[0_2px_8px_rgba(16,185,129,0.12)]",
    inactive: "bg-seller-gray-100 text-seller-gray-700 border-seller-gray-200",
    pending: "bg-seller-warning-50 text-seller-warning-700 border-seller-warning-200 shadow-[0_2px_8px_rgba(245,158,11,0.12)]",
    rejected: "bg-seller-danger-50 text-seller-danger-700 border-seller-danger-200",
    suspended: "bg-seller-burgundy-50 text-seller-burgundy-700 border-seller-burgundy-200",
    blocked: "bg-seller-danger-50 text-seller-danger-700 border-seller-danger-200",
  };
  const key = String(status || "").toLowerCase();
  const cls = map[key] || "bg-seller-surface-muted text-seller-text-secondary border-seller-border";
  return (
    <span role="status" aria-label={`Status: ${STATUS_LABEL[key] || status || "unknown"}`} className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${cls}`}>
      {STATUS_LABEL[key] || status || "—"}
    </span>
  );
};

const Badge = ({ children, tone = "neutral", icon }) => {
  const map = {
    neutral: "border-seller-border bg-seller-surface-soft text-seller-text-secondary",
    emerald: "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700",
    gold: "border-seller-gold-200 bg-seller-gold-50 text-seller-gold-800",
    danger: "border-seller-danger-200 bg-seller-danger-50 text-seller-danger-700",
    burgundy: "border-seller-burgundy-200 bg-seller-burgundy-50 text-seller-burgundy-700",
    sapphire: "border-seller-sapphire-200 bg-seller-sapphire-50 text-seller-sapphire-700",
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${map[tone] || map.neutral}`}>
      {icon && <Icon name={icon} className="text-[11px]" />}
      {children}
    </span>
  );
};

/* =========================================================
   MODAL
========================================================= */

const ActionModal = ({ open, title, description, label = "Reason", placeholder = "Explain briefly why…", required = true, maxLength = MAX_REASON_LENGTH, minLength = 3, confirmLabel = "Confirm", tone = "danger", busy = false, onConfirm, onClose }) => {
  const titleId = useId();
  const inputRef = useRef(null);
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);

  const [value, setValue] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) {
      setValue("");
      setTouched(false);
      return undefined;
    }
    previousFocusRef.current = document.activeElement;
    const t = window.setTimeout(() => {
      if (required) inputRef.current?.focus();
      else dialogRef.current?.querySelector("button")?.focus();
    }, 20);
    return () => {
      window.clearTimeout(t);
      const prev = previousFocusRef.current;
      if (prev && typeof prev.focus === "function") prev.focus();
    };
  }, [open, required]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape" && !busy) {
        e.preventDefault();
        onClose();
      }
      if (e.key !== "Tab") return;
      const root = dialogRef.current;
      if (!root) return;
      const focusables = root.querySelectorAll('button:not([disabled]), [href], textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last.focus(); }
      } else if (document.activeElement === last) {
        e.preventDefault(); first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const trimmed = value.trim();
  const isTooShort = trimmed.length < minLength;
  const error = touched && required && isTooShort ? `Please enter at least ${minLength} characters.` : null;

  const confirmClasses =
    tone === "warning" || tone === "burgundy"
      ? "bg-seller-warning-600 hover:bg-seller-warning-700 text-white shadow-seller-warning/20"
      : tone === "emerald"
      ? "bg-seller-emerald-600 hover:bg-seller-emerald-700 text-white shadow-seller-emerald/20"
      : tone === "gold"
      ? "bg-seller-gold-500 text-seller-navy hover:bg-seller-gold-600 shadow-seller-gold/20"
      : "bg-seller-danger-600 hover:bg-seller-danger-700 text-white shadow-seller-danger/20";

  const headerClasses =
    tone === "warning" || tone === "burgundy"
      ? "border-seller-warning-300 bg-seller-warning-50 text-seller-warning-900"
      : tone === "emerald"
      ? "border-seller-emerald-300 bg-seller-emerald-50 text-seller-emerald-900"
      : tone === "gold"
      ? "border-seller-gold-300 bg-seller-gold-50 text-seller-gold-900"
      : "border-seller-danger-300 bg-seller-danger-50 text-seller-danger-900";

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-seller-navy-deep/50 p-0 backdrop-blur-sm 2xs:items-center 2xs:p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className="w-full max-w-md overflow-hidden rounded-t-2xl border border-seller-border bg-white shadow-[0_20px_60px_rgba(7,29,73,0.28)] animate-seller-sheet-up 2xs:rounded-2xl 2xs:animate-seller-modal-in">
        <div className={`border-b px-4 py-3.5 ${headerClasses}`}>
          <h2 id={titleId} className="text-sm font-black flex items-center gap-2">
            <Icon name={tone === "danger" ? "bi-exclamation-triangle" : "bi-info-circle"} />
            {title}
          </h2>
        </div>
        <div className="px-4 py-5">
          {description && <p className="mb-4 text-[13px] text-seller-text-secondary leading-relaxed">{description}</p>}
          {required && (
            <>
              <label htmlFor={`${titleId}-reason`} className="block text-[11px] font-bold uppercase tracking-wide text-seller-text-faint mb-1.5">{label} *</label>
              <textarea id={`${titleId}-reason`} ref={inputRef} rows={3} maxLength={maxLength} value={value} onChange={(e) => setValue(e.target.value)} onBlur={() => setTouched(true)} placeholder={placeholder} aria-invalid={error ? "true" : "false"} className="w-full resize-none rounded-xl border border-seller-border bg-white px-3 py-2.5 text-sm text-seller-navy outline-none transition-colors focus:border-seller-navy focus:ring-1 focus:ring-seller-navy/40" />
              <div className="mt-1.5 flex items-center justify-between text-[10px]">
                <span className="text-seller-danger-600 font-medium">{error || ""}</span>
                <span className="text-seller-text-faint font-medium">{value.length}/{maxLength}</span>
              </div>
            </>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-seller-border bg-seller-surface-soft px-4 py-3">
          <button type="button" onClick={onClose} disabled={busy} className="inline-flex min-h-[40px] items-center rounded-xl border border-seller-border bg-white px-4 py-1.5 text-[12px] font-semibold text-seller-navy shadow-sm transition-all hover:bg-seller-surface-soft disabled:opacity-60">Cancel</button>
          <button type="button" onClick={() => { setTouched(true); if (required && isTooShort) return; onConfirm(trimmed); }} disabled={busy || (required && isTooShort)} className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-[12px] font-semibold shadow-sm transition-all active:scale-[0.98] disabled:opacity-60 ${confirmClasses}`}>
            {busy ? <span aria-hidden="true" className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Icon name="bi-check2" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

/* =========================================================
   SUB-VIEWS
========================================================= */

const ProfileCard = ({ seller, status, reduceMotion, goBack }) => {
  const name = displayName(seller);
  const initials = deriveInitials(name, seller?.email);
  const mfaEnabled = seller?.mfaEnabled === true;

  return (
    <section aria-labelledby="seller-profile-title" className={`seller-royal-card relative overflow-hidden p-5 sm:p-6 ${reduceMotion ? "" : "animate-seller-card-in"}`}>
      {/* Decorative gradient blob */}
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-seller-gold-200/30 blur-3xl" />
      
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-seller-gold-400/40 bg-gradient-to-br from-seller-gold-500/25 to-seller-navy text-lg font-black text-seller-gold-100 shadow-seller-gold">
            {initials}
            {mfaEnabled && (
              <span aria-label="MFA enabled" title="MFA enabled" className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-seller-emerald-500 text-[9px] text-white">
                <Icon name="bi-shield-fill-check" />
              </span>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 id="seller-profile-title" className="truncate text-xl font-black tracking-tight text-seller-navy sm:text-2xl">{name}</h1>
              <StatusPill status={status} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-seller-text-secondary">
              <span className="inline-flex items-center gap-1.5"><Icon name="bi-envelope" className="text-seller-text-faint" />{seller?.email || "—"}</span>
              {seller?.phone && <span className="inline-flex items-center gap-1.5"><Icon name="bi-telephone" className="text-seller-text-faint" />{seller.phone}</span>}
            </div>
            {seller?.storeName && (
              <div className="mt-1.5 flex items-center gap-1.5 text-[13px] font-medium text-seller-text-secondary">
                <Icon name="bi-shop" className="text-seller-text-faint" />
                {seller.storeName}
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {seller?.emailVerified && <Badge tone="emerald" icon="bi-patch-check">Email verified</Badge>}
              {seller?.phoneVerified && <Badge tone="emerald" icon="bi-phone">Phone verified</Badge>}
              {seller?.telegramVerified && <Badge tone="sapphire" icon="bi-telegram">Telegram linked</Badge>}
              {seller?.verificationMethod && <Badge tone="neutral" icon="bi-shield-check">{String(seller.verificationMethod)}</Badge>}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:shrink-0">
          <button type="button" onClick={goBack} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-seller-border bg-white px-4 py-2 text-[12px] font-semibold text-seller-navy shadow-sm transition-all hover:border-seller-gold-400/60 hover:bg-seller-surface-soft active:scale-[0.98]">
            <Icon name="bi-arrow-left" /> All sellers
          </button>
        </div>
      </div>
    </section>
  );
};

const Timeline = ({ seller, reduceMotion }) => {
  const events = useMemo(() => {
    if (!isPlainObject(seller)) return [];
    const out = [];
    if (seller.createdAt) out.push({ type: "created", label: "Account created", at: seller.createdAt, tone: "sapphire", icon: "bi-person-plus" });
    if (seller.verifiedAt) out.push({ type: "verified", label: "Identity verified", at: seller.verifiedAt, tone: "emerald", icon: "bi-patch-check" });
    if (seller.approvedAt) out.push({ type: "approved", label: "Approved", at: seller.approvedAt, actor: seller.approvedBy, tone: "emerald", icon: "bi-check2-circle" });
    if (seller.rejectedAt) out.push({ type: "rejected", label: "Rejected", at: seller.rejectedAt, actor: seller.rejectedBy, reason: seller.rejectionReason, tone: "danger", icon: "bi-x-circle" });
    if (seller.suspendedAt) out.push({ type: "suspended", label: "Suspended", at: seller.suspendedAt, actor: seller.suspendedBy, reason: seller.suspensionReason, tone: "burgundy", icon: "bi-slash-circle" });
    if (seller.reactivatedAt) out.push({ type: "reactivated", label: "Reactivated", at: seller.reactivatedAt, actor: seller.reactivatedBy, tone: "emerald", icon: "bi-arrow-counterclockwise" });
    if (seller.lastLoginAt) out.push({ type: "login", label: "Last sign-in", at: seller.lastLoginAt, tone: "neutral", icon: "bi-box-arrow-in-right" });
    return out.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  }, [seller]);

  const toneClasses = {
    emerald: "bg-seller-emerald-50 text-seller-emerald-700 border-seller-emerald-200",
    danger: "bg-seller-danger-50 text-seller-danger-700 border-seller-danger-200",
    burgundy: "bg-seller-burgundy-50 text-seller-burgundy-700 border-seller-burgundy-200",
    sapphire: "bg-seller-sapphire-50 text-seller-sapphire-700 border-seller-sapphire-200",
    neutral: "bg-seller-surface-muted text-seller-text-secondary border-seller-border",
  };

  return (
    <section aria-labelledby="seller-timeline-title" className={`seller-royal-card p-5 sm:p-6 ${reduceMotion ? "" : "animate-seller-card-in"}`}>
      <div className="mb-4">
        <h2 id="seller-timeline-title" className="text-base font-black tracking-tight text-seller-navy">Lifecycle</h2>
        <p className="mt-0.5 text-[12px] text-seller-text-faint">Chronological history of this seller's account.</p>
      </div>
      {events.length === 0 ? (
        <div className="rounded-xl border border-dashed border-seller-border bg-seller-surface-soft px-4 py-10 text-center">
          <p className="text-sm text-seller-text-faint">No lifecycle events yet.</p>
        </div>
      ) : (
        <ol className="relative border-l-2 border-seller-border/50 ml-2.5 pl-6 space-y-6">
          {events.map((event, idx) => (
            <li key={`${event.type}-${idx}`} className="relative">
              <span className={`absolute -left-[35px] flex h-6 w-6 items-center justify-center rounded-full border-2 border-white shadow-sm ${toneClasses[event.tone] || toneClasses.neutral}`}>
                <Icon name={event.icon} className="text-[10px]" />
              </span>
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <span className="text-sm font-bold text-seller-navy">{event.label}</span>
                  <span className="text-[11px] font-semibold text-seller-text-faint">{formatDateTime(event.at)}</span>
                </div>
                {event.actor && <div className="text-[11px] text-seller-text-faint">by user #{event.actor}</div>}
                {event.reason && (
                  <div className="mt-2 rounded-lg border border-seller-border bg-seller-surface-soft px-3 py-2 text-[12px] text-seller-text-secondary">
                    <span className="font-semibold text-seller-navy">Reason:</span> {event.reason}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};

const MetadataGrid = ({ seller, reduceMotion }) => {
  const rows = useMemo(() => {
    if (!isPlainObject(seller)) return [];
    return [
      { label: "Seller id", value: seller.id },
      { label: "Role", value: seller.role },
      { label: "Status", value: STATUS_LABEL[String(seller.status)] || seller.status },
      { label: "Verification", value: seller.verificationMethod },
      { label: "Telegram chat id", value: seller.telegramChatId },
      { label: "Created", value: formatDateTime(seller.createdAt) },
      { label: "Updated", value: formatDateTime(seller.updatedAt) },
      { label: "Approved", value: formatDateTime(seller.approvedAt) },
      { label: "Rejected", value: formatDateTime(seller.rejectedAt) },
      { label: "Suspended", value: formatDateTime(seller.suspendedAt) },
      { label: "Reactivated", value: formatDateTime(seller.reactivatedAt) },
      { label: "Last login", value: formatDateTime(seller.lastLoginAt) },
    ].filter((r) => r.value !== null && r.value !== undefined && r.value !== "");
  }, [seller]);

  return (
    <section aria-labelledby="seller-meta-title" className={`seller-royal-card p-5 sm:p-6 ${reduceMotion ? "" : "animate-seller-card-in"}`}>
      <div className="mb-4">
        <h2 id="seller-meta-title" className="text-base font-black tracking-tight text-seller-navy">Details</h2>
        <p className="mt-0.5 text-[12px] text-seller-text-faint">Metadata recorded on the seller's account.</p>
      </div>
      
      <dl className="flex flex-col">
        {rows.map((row, idx) => (
          <div key={row.label} className={`flex items-start justify-between gap-4 py-3 ${idx !== rows.length - 1 ? "border-b border-seller-border/60" : ""}`}>
            <dt className="text-[11px] font-bold uppercase tracking-wider text-seller-text-faint">{row.label}</dt>
            <dd className="max-w-[60%] truncate text-right text-[13px] font-semibold text-seller-navy">{String(row.value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

const ActionPanel = ({ seller, canManage, busy, onRequestAction, reduceMotion }) => {
  const status = String(seller?.status || "").toLowerCase();

  const available = useMemo(() => {
    if (!canManage) return [];
    return Object.entries(ROW_ACTIONS)
      .filter(([, cfg]) => !Array.isArray(cfg.from) || cfg.from.includes(status))
      .map(([id, cfg]) => ({ id, ...cfg }));
  }, [canManage, status]);

  if (!canManage) {
    return (
      <section className="seller-royal-card p-5 sm:p-6">
        <div className="flex items-start gap-3 text-[13px] text-seller-text-secondary">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-seller-surface-muted text-seller-text-faint">
            <Icon name="bi-lock" />
          </div>
          <p className="leading-relaxed">You don't have permission to moderate this seller. Ask a super admin with elevated access.</p>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="seller-actions-title" className={`seller-royal-card p-5 sm:p-6 ${reduceMotion ? "" : "animate-seller-card-in"}`}>
      <div className="mb-4">
        <h2 id="seller-actions-title" className="text-base font-black tracking-tight text-seller-navy">Actions</h2>
        <p className="mt-0.5 text-[12px] text-seller-text-faint">Available transitions from <span className="font-semibold text-seller-navy">{STATUS_LABEL[status] || status}</span>.</p>
      </div>
      
      {available.length === 0 ? (
        <div className="rounded-xl border border-dashed border-seller-border bg-seller-surface-soft px-4 py-8 text-center text-[13px] text-seller-text-faint">No actions available from this state.</div>
      ) : (
        <fieldset className="border-0 p-0">
          <legend className="sr-only">Seller actions</legend>
          <div className="grid grid-cols-1 gap-2.5 2xs:grid-cols-2">
            {available.map((action) => {
              const toneClasses =
                action.tone === "danger"
                  ? "border-seller-danger-200 bg-seller-danger-50 text-seller-danger-700 hover:bg-seller-danger-100 hover:border-seller-danger-300 shadow-seller-danger/10"
                  : action.tone === "burgundy"
                  ? "border-seller-burgundy-200 bg-seller-burgundy-50 text-seller-burgundy-700 hover:bg-seller-burgundy-100 hover:border-seller-burgundy-300 shadow-seller-burgundy/10"
                  : action.tone === "emerald"
                  ? "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700 hover:bg-seller-emerald-100 hover:border-seller-emerald-300 shadow-seller-emerald/10"
                  : action.tone === "gold"
                  ? "border-seller-gold-200 bg-seller-gold-50 text-seller-gold-800 hover:bg-seller-gold-100 hover:border-seller-gold-300 shadow-seller-gold/10"
                  : "border-seller-border bg-white text-seller-navy hover:bg-seller-surface-soft shadow-sm";

              return (
                <button key={action.id} type="button" onClick={() => onRequestAction(action.id)} disabled={busy} className={`flex min-h-[48px] items-center gap-3 rounded-xl border px-4 py-2.5 text-left text-[13px] font-bold shadow-sm transition-all active:scale-[0.98] disabled:opacity-60 ${toneClasses}`}>
                  <Icon name={action.icon} className="text-lg opacity-80" />
                  <span className="flex-1">{action.confirm}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
    </section>
  );
};

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SuperAdminSellerDetailPage = () => {
  const dispatch = useDispatch();
  const params = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const sellerId = params.id;
  const tail = params["*"] || "";

  const hydrated = useSelector(selectSuperAdminHydrated);
  const isReady = useSelector(selectIsSuperAdminReady);
  const canManage = useSelector(selectCanManageSuperAdmins);
  const currentActorEmail = useSelector(selectSuperAdminEmail);
  const currentActorName = useSelector(selectSuperAdminDisplayName);

  const currentSeller = useSelector(selectCurrentSeller);
  const currentSellerId = useSelector(selectCurrentSellerId);
  const detailLoading = useSelector(selectSellerDetailLoading);
  const mutationLoading = useSelector(selectSellerMutationLoading);
  const lastError = useSelector(selectSellerError);
  const lastErrorStatus = useSelector(selectSellerLastErrorStatus);
  const lastErrorCode = useSelector(selectSellerLastErrorCode);
  const lastMessage = useSelector(selectSellerMessage);

  const [pendingAction, setPendingAction] = useState(null);
  const [announcement, setAnnouncement] = useState("");
  const reduceMotion = useMemo(() => prefersReducedMotion(), []);
  const logoutDispatchedRef = useRef(false);

  useEffect(() => {
    if (!isReady) return;
    if (!sellerId) return;
    if (currentSellerId && String(currentSellerId) === String(sellerId)) return;
    dispatch(fetchSellerById({ id: sellerId }));
  }, [dispatch, isReady, sellerId, currentSellerId]);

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

  const handleRequestAction = useCallback((actionId) => setPendingAction(actionId), []);

  const runAction = useCallback(
    async (actionId, reason = "") => {
      if (!sellerId) return;
      try {
        if (actionId === "approve") await dispatch(approveSeller({ sellerId })).unwrap();
        else if (actionId === "reject") await dispatch(rejectSeller({ sellerId, reason })).unwrap();
        else if (actionId === "suspend") await dispatch(suspendSeller({ sellerId, reason })).unwrap();
        else if (actionId === "reinstate") await dispatch(reinstateSeller({ sellerId })).unwrap();
        else if (actionId === "activate") await dispatch(activateSeller({ sellerId })).unwrap();
        else if (actionId === "deactivate") await dispatch(deactivateSeller({ sellerId })).unwrap();
        dispatch(fetchSellerById({ id: sellerId }));
      } catch {}
    },
    [dispatch, sellerId]
  );

  const returnTo = useMemo(() => {
    const raw = new URLSearchParams(location.search).get("returnTo");
    if (raw && raw.startsWith("/super-admin/sellers")) return raw;
    const stateFrom = location.state?.from;
    if (stateFrom && typeof stateFrom === "object" && "pathname" in stateFrom) {
      const sp = new URLSearchParams(stateFrom.search || "");
      const str = sp.toString();
      return `/super-admin/sellers${str ? `?${str}` : ""}`;
    }
    return "/super-admin/sellers";
  }, [location.search, location.state]);

  const goBack = useCallback(() => navigate(returnTo), [navigate, returnTo]);

  const isLoading = detailLoading && !currentSeller;
  const matchesCurrentSeller = currentSeller && String(currentSeller.id) === String(sellerId);
  const seller = matchesCurrentSeller ? currentSeller : null;
  const errorPresentation = lastError && !isLoading ? normalizeErrorForDisplay(lastError, lastErrorStatus) : null;

  if (isLoading) return <DetailSkeleton />;

  if (errorPresentation) {
    return (
      <div className="seller-royal-card mx-auto max-w-lg p-8 text-center animate-seller-fade-in">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-seller-danger-50 text-seller-danger-700">
          <Icon name="bi-exclamation-triangle" className="text-2xl" />
        </div>
        <h1 className="mt-4 text-lg font-black text-seller-navy">{errorPresentation.title}</h1>
        <p className="mt-2 text-sm text-seller-text-faint">{errorPresentation.description}</p>
        {lastErrorCode && <p className="mt-1 font-mono text-[11px] text-seller-text-faint">{lastErrorCode}</p>}
        <div className="mt-5 flex items-center justify-center gap-3">
          <button type="button" onClick={goBack} className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-seller-border bg-white px-4 py-2 text-[13px] font-semibold text-seller-navy shadow-sm transition-all hover:bg-seller-surface-soft"><Icon name="bi-arrow-left" /> Back</button>
          {errorPresentation.retry && <button type="button" onClick={() => dispatch(fetchSellerById({ id: sellerId }))} className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-seller-navy px-4 py-2 text-[13px] font-semibold text-white shadow-sm transition-all hover:bg-seller-navy-hover"><Icon name="bi-arrow-clockwise" /> Try again</button>}
        </div>
      </div>
    );
  }

  if (!seller) {
    return (
      <div className="seller-royal-card mx-auto max-w-lg p-8 text-center animate-seller-fade-in">
        <h1 className="text-lg font-black text-seller-navy">Seller not available</h1>
        <p className="mt-2 text-sm text-seller-text-faint">We couldn't find a seller with that id.</p>
        <button type="button" onClick={goBack} className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-seller-border bg-white px-4 py-2 text-[13px] font-semibold text-seller-navy shadow-sm transition-all hover:bg-seller-surface-soft"><Icon name="bi-arrow-left" /> All sellers</button>
      </div>
    );
  }

  const status = String(seller.status || "").toLowerCase();
  const pendingCfg = pendingAction ? ROW_ACTIONS[pendingAction] : null;

  return (
    <div className="w-full max-w-none flex flex-col gap-5 animate-seller-fade-in pb-6">
      {/* Breadcrumb - Styled elegantly */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[12px] font-medium text-seller-text-faint">
        <button type="button" onClick={goBack} className="rounded px-1 py-0.5 hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60">Sellers</button>
        <Icon name="bi-chevron-right" className="text-[10px]" />
        <span aria-current="page" className="truncate px-1 py-0.5 text-seller-navy">{displayName(seller)}</span>
        {tail && (
          <>
            <Icon name="bi-chevron-right" className="text-[10px]" />
            <span className="truncate px-1 py-0.5 capitalize">{tail.split("/").filter(Boolean).join(" / ")}</span>
          </>
        )}
      </nav>

      <div role="status" aria-live="polite" className="sr-only">{announcement}</div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-5 lg:col-span-2">
          <ProfileCard seller={seller} status={status} reduceMotion={reduceMotion} goBack={goBack} />
          <Timeline seller={seller} reduceMotion={reduceMotion} />
        </div>
        <div className="flex flex-col gap-5">
          <ActionPanel seller={seller} canManage={canManage} busy={mutationLoading} onRequestAction={handleRequestAction} reduceMotion={reduceMotion} />
          <MetadataGrid seller={seller} reduceMotion={reduceMotion} />
        </div>
      </div>

      <ActionModal
        open={Boolean(pendingAction)}
        title={pendingCfg ? `${pendingCfg.confirm} ${displayName(seller)}` : ""}
        description={pendingCfg?.description || ""}
        label="Reason"
        required={Boolean(pendingCfg?.needsReason)}
        tone={pendingCfg?.tone === "warning" || pendingCfg?.tone === "burgundy" ? "warning" : pendingCfg?.tone === "emerald" ? "emerald" : pendingCfg?.tone === "gold" ? "gold" : "danger"}
        confirmLabel={pendingCfg?.confirm || "Confirm"}
        busy={mutationLoading}
        onClose={() => setPendingAction(null)}
        onConfirm={(reason) => {
          const id = pendingAction;
          setPendingAction(null);
          if (id) runAction(id, reason);
        }}
      />
    </div>
  );
};

const DetailSkeleton = () => (
  <div role="status" aria-live="polite" aria-label="Loading seller" className="grid grid-cols-1 gap-5 lg:grid-cols-3 animate-seller-fade-in">
    <div className="seller-royal-card p-5 lg:col-span-2">
      <div className="flex items-center gap-4">
        <div className="h-16 w-16 rounded-2xl seller-loading-shimmer" />
        <div className="flex-1 space-y-3">
          <SkeletonLine className="h-5 w-1/3" />
          <SkeletonLine className="h-4 w-2/3" />
          <SkeletonLine className="h-3 w-1/2" />
        </div>
      </div>
      <div className="mt-6 space-y-3">
        {Array.from({ length: 4 }).map((_, i) => <SkeletonLine key={i} className="h-4 w-full" />)}
      </div>
    </div>
    <div className="flex flex-col gap-5">
      <div className="seller-royal-card p-5">
        <SkeletonLine className="h-4 w-1/3" />
        <div className="mt-4 grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, i) => <SkeletonLine key={i} className="h-12 w-full rounded-xl" />)}
        </div>
      </div>
      <div className="seller-royal-card p-5">
        <SkeletonLine className="h-4 w-1/3" />
        <div className="mt-4 space-y-4">
          {Array.from({ length: 6 }).map((_, i) => <SkeletonLine key={i} className="h-4 w-full" />)}
        </div>
      </div>
    </div>
  </div>
);

export default SuperAdminSellerDetailPage;