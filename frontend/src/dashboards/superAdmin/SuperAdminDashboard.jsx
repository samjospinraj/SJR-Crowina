import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import "bootstrap-icons/font/bootstrap-icons.css";
import { useSocket } from "../../contexts/socket/SocketProvider";
import SocketStatusBadge from "../../contexts/socket/SocketStatusBadge";

import {
  selectSuperAdminDisplayName,
  selectSuperAdminEmail,
  selectCanManageSuperAdmins,
  selectSuperAdminMfaEnabled,
  selectSuperAdminHydrated,
  selectIsSuperAdminReady,
  logoutSuperAdmin,
} from "../../redux/super_admin/slices/superAdminAuthSlice";

import {
  fetchSellers,
  selectSellerList,
  selectSellerListMeta,
  selectSellerListLoading,
  selectSellerListLoaded,
  selectSellerError,
  selectSellerLastErrorStatus,
  selectSellersTotal,
} from "../../redux/super_admin/slices/superAdminSellerSlice";

/* =========================================================
   CONSTANTS
========================================================= */

const QUEUE_LIMIT = 5;
const AUDIT_PREVIEW_LIMIT = 6;
const DEFAULT_PAGE_SIZE = 20;
const RELATIVE_TICK_MS = 30_000;

/* =========================================================
   HELPERS
========================================================= */

const deriveInitials = (name, email) => {
  const source = String(name || email || "").trim();
  if (!source) return "SA";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
};

const formatRelative = (ms) => {
  if (!ms || !Number.isFinite(ms)) return "—";
  const diff = Date.now() - ms;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
};

const toMillis = (v) => {
  if (!v) return null;
  if (typeof v === "number") return v;
  const n = Date.parse(v);
  return Number.isFinite(n) ? n : null;
};

const pickGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
};

const safeString = (v) => (typeof v === "string" ? v : "");

const prefersReducedMotion = () => {
  try {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

/* =========================================================
   SKELETON PRIMITIVES
========================================================= */

const SkeletonLine = ({ className = "" }) => (
  <div
    aria-hidden="true"
    className={`rounded-md seller-loading-shimmer ${className}`}
  />
);

const StatSkeleton = () => (
  <div
    className="seller-royal-card p-4 sm:p-5"
    role="status"
    aria-label="Loading metric"
  >
    <SkeletonLine className="h-3 w-20" />
    <SkeletonLine className="mt-3 h-7 w-28" />
    <SkeletonLine className="mt-3 h-3 w-16" />
  </div>
);

/* =========================================================
   SUB-COMPONENTS
========================================================= */

const Icon = ({ name, className = "" }) => (
  <i aria-hidden="true" className={`bi ${name} ${className}`.trim()} />
);

const StatCard = ({
  icon,
  label,
  value,
  hint,
  trend,
  accent = "navy",
  loading = false,
  to,
  delayMs = 0,
  reduceMotion = false,
}) => {
  const accentClasses =
    {
      navy: "from-seller-navy/10 to-seller-sapphire-200/40 text-seller-navy",
      gold: "from-seller-gold-200/60 to-seller-gold-100/30 text-seller-gold-700",
      emerald:
        "from-seller-emerald-200/50 to-seller-emerald-100/30 text-seller-emerald-700",
      burgundy:
        "from-seller-burgundy-200/40 to-seller-burgundy-100/30 text-seller-burgundy-700",
    }[accent] || "from-seller-navy/10 to-seller-sapphire-200/40 text-seller-navy";

  if (loading) return <StatSkeleton />;

  const displayValue = typeof value === "number" || !isNaN(Number(value))
    ? Number(value).toLocaleString()
    : value || "0";

  const body = (
    <div
      className={`seller-royal-card group relative overflow-hidden rounded-3xl p-4 sm:p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-seller-gold-400/50 hover:shadow-seller-md ${
        reduceMotion ? "" : "animate-seller-card-in"
      }`}
      style={
        !reduceMotion && delayMs ? { animationDelay: `${delayMs}ms` } : undefined
      }
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-gradient-to-br ${accentClasses} opacity-60 blur-2xl transition-opacity duration-300 group-hover:opacity-100`}
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-seller-text-faint">
            {label}
          </div>
          <div className="mt-1.5 text-2xl font-black leading-none text-seller-navy sm:text-3xl">
            {displayValue}
          </div>
          {hint && (
            <div className="mt-1.5 truncate text-[11px] text-seller-text-faint">
              {hint}
            </div>
          )}
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${accentClasses} shadow-sm`}
        >
          <Icon name={icon} className="text-base" />
        </div>
      </div>
      {trend && (
        <div className="relative mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-seller-emerald-700">
          <Icon
            name={trend.icon || "bi-arrow-up-right"}
            className="text-[10px]"
          />
          <span>{trend.label}</span>
        </div>
      )}
    </div>
  );

  if (to) {
    return (
      <Link
        to={to}
        className="block w-full rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60"
      >
        {body}
      </Link>
    );
  }
  return body;
};

const StatusPill = ({ status }) => {
  const map = {
    active: {
      label: "Active",
      cls: "bg-seller-emerald-50 text-seller-emerald-700 border-seller-emerald-200",
    },
    inactive: {
      label: "Inactive",
      cls: "bg-seller-gray-100 text-seller-gray-700 border-seller-gray-200",
    },
    pending: {
      label: "Pending",
      cls: "bg-seller-warning-50 text-seller-warning-700 border-seller-warning-200",
    },
    approved: {
      label: "Approved",
      cls: "bg-seller-emerald-50 text-seller-emerald-700 border-seller-emerald-200",
    },
    rejected: {
      label: "Rejected",
      cls: "bg-seller-danger-50 text-seller-danger-700 border-seller-danger-200",
    },
    suspended: {
      label: "Suspended",
      cls: "bg-seller-burgundy-50 text-seller-burgundy-700 border-seller-burgundy-200",
    },
    blocked: {
      label: "Blocked",
      cls: "bg-seller-danger-50 text-seller-danger-700 border-seller-danger-200",
    },
  };
  const cfg = map[String(status || "").toLowerCase()] || {
    label: status || "—",
    cls: "bg-seller-surface-muted text-seller-text-secondary border-seller-border",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
};

const SectionHeader = ({ id, title, subtitle, action }) => (
  <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
    <div className="min-w-0">
      <h2
        id={id}
        className="text-sm font-black tracking-tight text-seller-navy sm:text-base"
      >
        {title}
      </h2>
      {subtitle && (
        <p className="mt-0.5 text-[11px] text-seller-text-faint">{subtitle}</p>
      )}
    </div>
    {action}
  </div>
);

const SampleBadge = () => (
  <span
    role="img"
    aria-label="Sample data — placeholder, not live"
    title="Placeholder data — replace with live selectors"
    className="inline-flex items-center gap-1 rounded-full border border-seller-warning-200 bg-seller-warning-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-seller-warning-700"
  >
    <Icon name="bi-flask" />
    Sample
  </span>
);

const EmptyState = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-seller-border bg-seller-surface-soft px-4 py-10 text-center">
    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-seller-surface-muted text-seller-text-faint">
      <Icon name={icon} className="text-xl" />
    </div>
    <p className="text-sm font-semibold text-seller-navy">{title}</p>
    {description && (
      <p className="max-w-xs text-xs text-seller-text-faint">{description}</p>
    )}
    {action}
  </div>
);

const ErrorState = ({ title, description, onRetry, busy, extra }) => (
  <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-seller-danger-200 bg-seller-danger-50 px-4 py-10 text-center">
    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-seller-danger-100 text-seller-danger-700">
      <Icon name="bi-exclamation-triangle" className="text-xl" />
    </div>
    <p className="text-sm font-semibold text-seller-danger-800">{title}</p>
    {description && (
      <p className="max-w-sm text-xs text-seller-danger-700">{description}</p>
    )}
    <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={busy}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-seller-danger-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-seller-danger-700 transition-all hover:bg-seller-danger-50 active:scale-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-danger-300"
        >
          {busy ? (
            <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
          ) : (
            <Icon name="bi-arrow-clockwise" />
          )}
          Try again
        </button>
      )}
      {extra}
    </div>
  </div>
);

const SellerQueueRow = ({ seller, onAction, busy }) => {
  const firstName = safeString(seller?.firstName);
  const lastName = safeString(seller?.lastName);
  const name =
    firstName || lastName
      ? `${firstName} ${lastName}`.trim()
      : safeString(seller?.storeName) || "Unnamed seller";

  const initials = deriveInitials(name, seller?.email);
  const sellerId = seller?.id;
  const detailHref = sellerId ? `/super-admin/sellers/${sellerId}` : null;

  return (
    <li className="group flex flex-wrap items-center gap-3 rounded-xl border border-transparent px-2 py-2.5 transition-colors hover:border-seller-border hover:bg-seller-surface-soft">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-seller-border bg-seller-surface-muted text-[11px] font-bold text-seller-navy">
        {initials}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-semibold text-seller-navy">
            {name}
          </span>
          <StatusPill status={seller?.status} />
        </div>
        <div className="truncate text-[11px] text-seller-text-faint">
          {seller?.storeName ? `${seller.storeName} · ` : ""}
          {seller?.email || "—"}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {detailHref && (
          <Link
            to={detailHref}
            aria-label={`Review ${name}`}
            className="hidden min-h-[36px] items-center rounded-lg border border-seller-border bg-white px-2.5 py-1.5 text-[11px] font-semibold text-seller-navy shadow-sm transition-all hover:border-seller-gold-400/60 hover:bg-seller-surface-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60 smd:inline-flex"
          >
            Review
          </Link>
        )}
        <button
          type="button"
          onClick={() => onAction?.("approve", seller)}
          disabled={busy || !sellerId}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700 transition-all hover:bg-seller-emerald-100 active:scale-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-emerald-300"
          aria-label={`Review approval for ${name}`}
          title="Review approval"
        >
          <Icon name="bi-check2" />
        </button>
        <button
          type="button"
          onClick={() => onAction?.("reject", seller)}
          disabled={busy || !sellerId}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-seller-danger-200 bg-seller-danger-50 text-seller-danger-700 transition-all hover:bg-seller-danger-100 active:scale-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-danger-300"
          aria-label={`Review rejection for ${name}`}
          title="Review rejection"
        >
          <Icon name="bi-x-lg" />
        </button>
      </div>
    </li>
  );
};

const ActivityRow = ({ activity, nowMs }) => {
  const iconMap = {
    create: "bi-plus-circle",
    update: "bi-pencil-square",
    approve: "bi-check2-circle",
    reject: "bi-x-circle",
    suspend: "bi-slash-circle",
    login: "bi-box-arrow-in-right",
    rotate: "bi-key",
  };
  const accentMap = {
    approve: "bg-seller-emerald-50 text-seller-emerald-700",
    reject: "bg-seller-danger-50 text-seller-danger-700",
    suspend: "bg-seller-burgundy-50 text-seller-burgundy-700",
    create: "bg-seller-sapphire-50 text-seller-sapphire-700",
    update: "bg-seller-sapphire-50 text-seller-sapphire-700",
    login: "bg-seller-navy-soft text-seller-navy",
    rotate: "bg-seller-gold-100 text-seller-gold-800",
  };
  const icon = iconMap[activity?.type] || "bi-dot";
  const accent =
    accentMap[activity?.type] ||
    "bg-seller-surface-muted text-seller-text-secondary";
  void nowMs;

  return (
    <li className="flex items-start gap-3 py-2.5">
      <div
        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${accent}`}
      >
        <Icon name={icon} className="text-xs" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-seller-navy">
          {activity?.title || "Activity"}
        </p>
        {activity?.description && (
          <p className="mt-0.5 line-clamp-2 text-[11px] text-seller-text-faint">
            {activity.description}
          </p>
        )}
      </div>
      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-seller-text-faint">
        {formatRelative(activity?.at)}
      </span>
    </li>
  );
};

const AuditRow = ({ audit, nowMs }) => {
  const ok = audit?.success !== false;
  void nowMs;

  return (
    <li className="flex items-start gap-3 py-2.5">
      <div
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
          ok
            ? "bg-seller-emerald-50 text-seller-emerald-700"
            : "bg-seller-danger-50 text-seller-danger-700"
        }`}
      >
        <Icon
          name={ok ? "bi-check2" : "bi-exclamation-triangle"}
          className="text-[11px]"
        />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold text-seller-navy">
          {audit?.action || "Unknown action"}
        </p>
        <p className="truncate text-[11px] text-seller-text-faint">
          {audit?.super_admin_email || audit?.superAdminEmail || "system"}
          {audit?.target_type
            ? ` · ${audit.target_type}${
                audit.target_id ? ` #${audit.target_id}` : ""
              }`
            : ""}
        </p>
      </div>
      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-seller-text-faint">
        {formatRelative(toMillis(audit?.created_at))}
      </span>
    </li>
  );
};

const QuickAction = ({ icon, label, to, accent = "navy" }) => {
  const accentClasses =
    {
      navy: "border-seller-border bg-white text-seller-navy hover:border-seller-navy/40 hover:bg-seller-navy/[0.03]",
      gold: "border-seller-gold-200 bg-seller-gold-50/60 text-seller-gold-800 hover:border-seller-gold-400/60 hover:bg-seller-gold-50",
      emerald:
        "border-seller-emerald-200 bg-seller-emerald-50/60 text-seller-emerald-800 hover:border-seller-emerald-400/60 hover:bg-seller-emerald-50",
      burgundy:
        "border-seller-burgundy-200 bg-seller-burgundy-50/60 text-seller-burgundy-800 hover:border-seller-burgundy-400/60 hover:bg-seller-burgundy-50",
    }[accent] || "border-seller-border bg-white text-seller-navy";

  return (
    <Link
      to={to}
      className={`group flex min-h-[88px] flex-col items-start gap-2 rounded-2xl border p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-seller-sm active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60 sm:p-4 ${accentClasses}`}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/70 text-base shadow-sm">
        <Icon name={icon} />
      </span>
      <span className="text-xs font-bold sm:text-sm">{label}</span>
    </Link>
  );
};

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SuperAdminDashboard = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const displayName = useSelector(selectSuperAdminDisplayName);
  const email = useSelector(selectSuperAdminEmail);
  const superAdminSocket = useSocket();
  const canManage = useSelector(selectCanManageSuperAdmins);
  const mfaEnabled = useSelector(selectSuperAdminMfaEnabled);

  const authHydrated = useSelector(selectSuperAdminHydrated);
  const isAuthReady = useSelector(selectIsSuperAdminReady);

  const sellers = useSelector(selectSellerList);
  const listMeta = useSelector(selectSellerListMeta);
  const listLoading = useSelector(selectSellerListLoading);
  const listLoaded = useSelector(selectSellerListLoaded);
  const listError = useSelector(selectSellerError);
  const lastErrorStatus = useSelector(selectSellerLastErrorStatus);
  const totalSellers = useSelector(selectSellersTotal);

  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), RELATIVE_TICK_MS);
    return () => clearInterval(id);
  }, []);

  const [retryKey, setRetryKey] = useState(0);

  const attemptedKeyRef = useRef("");
  const logoutDispatchedRef = useRef(false);

  const reduceMotion = useMemo(() => prefersReducedMotion(), []);

  useEffect(() => {
    if (!authHydrated) return;
    if (lastErrorStatus !== 401) return;
    if (logoutDispatchedRef.current) return;

    logoutDispatchedRef.current = true;
    try {
      Promise.resolve(dispatch(logoutSuperAdmin())).catch(() => {});
    } catch {
      /* swallow */
    }
  }, [authHydrated, lastErrorStatus, dispatch]);

  useEffect(() => {
    if (!isAuthReady) return;
    if (listLoaded && retryKey === 0) return;

    const currentKey = `ready|${retryKey}`;
    if (attemptedKeyRef.current === currentKey) return;
    attemptedKeyRef.current = currentKey;

    dispatch(
      fetchSellers({
        page: 1,
        limit: DEFAULT_PAGE_SIZE,
        sort: "newest",
      })
    );
  }, [dispatch, isAuthReady, retryKey, listLoaded]);

  const handleRetry = useCallback(() => {
    attemptedKeyRef.current = "";
    setRetryKey((k) => k + 1);
  }, []);

  const recentSellers = useMemo(
    () => (Array.isArray(sellers) ? sellers.slice(0, QUEUE_LIMIT) : []),
    [sellers]
  );

  const pendingCount = useMemo(() => {
    if (!Array.isArray(sellers)) return 0;
    return sellers.filter(
      (s) => String(s?.status || "").toLowerCase() === "pending"
    ).length;
  }, [sellers]);

  const suspendedCount = useMemo(() => {
    if (!Array.isArray(sellers)) return 0;
    return sellers.filter(
      (s) => String(s?.status || "").toLowerCase() === "suspended"
    ).length;
  }, [sellers]);

  const activeCount = useMemo(() => {
    if (!Array.isArray(sellers)) return 0;
    return sellers.filter(
      (s) => String(s?.status || "").toLowerCase() === "active"
    ).length;
  }, [sellers]);

  const isInitialLoading = listLoading && !listLoaded && retryKey === 0;
  const isRetrying = listLoading && retryKey > 0 && !listLoaded;
  const hasError = !listLoading && !listLoaded && Boolean(listError);
  const isUnauthorized = hasError && lastErrorStatus === 401;

  const activity = useMemo(
    () => [
      {
        type: "approve",
        title: "Seller approved",
        description: "Lumen & Co. was approved and activated.",
        at: Date.now() - 12 * 60_000,
      },
      {
        type: "suspend",
        title: "Seller suspended",
        description: "Suspension applied pending KYC review.",
        at: Date.now() - 96 * 60_000,
      },
      {
        type: "rotate",
        title: "Recovery key rotated",
        description: "Account recovery key regenerated.",
        at: Date.now() - 5 * 3_600_000,
      },
      {
        type: "login",
        title: "Signed in",
        description: "New session from a recognised device.",
        at: Date.now() - 26 * 3_600_000,
      },
    ],
    []
  );

  const auditFeed = useMemo(
    () => [
      {
        action: "superadmin.seller.approve",
        super_admin_email: email || "you",
        target_type: "seller",
        target_id: "1",
        success: true,
        created_at: new Date(Date.now() - 8 * 60_000).toISOString(),
      },
      {
        action: "superadmin.seller.suspend",
        super_admin_email: email || "you",
        target_type: "seller",
        target_id: "2",
        success: true,
        created_at: new Date(Date.now() - 40 * 60_000).toISOString(),
      },
      {
        action: "superadmin.recovery.rotate",
        super_admin_email: email || "you",
        target_type: "super_admin",
        target_id: "self",
        success: true,
        created_at: new Date(Date.now() - 2 * 3_600_000).toISOString(),
      },
      {
        action: "superadmin.seller.reject",
        super_admin_email: "system@internal.local",
        target_type: "seller",
        target_id: "3",
        success: false,
        created_at: new Date(Date.now() - 4 * 3_600_000).toISOString(),
      },
      {
        action: "superadmin.seller.bulk",
        super_admin_email: email || "you",
        target_type: "seller",
        target_id: "bulk",
        success: true,
        created_at: new Date(Date.now() - 8 * 3_600_000).toISOString(),
      },
      {
        action: "superadmin.auth.login",
        super_admin_email: email || "you",
        target_type: null,
        target_id: null,
        success: true,
        created_at: new Date(Date.now() - 22 * 3_600_000).toISOString(),
      },
    ],
    [email]
  );

  const handleQueueAction = useCallback(
    (action, seller) => {
      if (!seller?.id) return;
      if (action === "approve") {
        navigate(`/super-admin/sellers/${seller.id}?action=approve`);
      } else if (action === "reject") {
        navigate(`/super-admin/sellers/${seller.id}?action=reject`);
      }
    },
    [navigate]
  );

  const initials = deriveInitials(displayName, email);
  const greeting = pickGreeting();
  const nowMs = Date.now();

  /* ✅ FIX: Removed the restricting background and let the layout handle padding. */
  return (
    <div className="w-full max-w-none flex flex-col gap-5 pb-4">
      
      {/* HERO */}
      <section
        className={`relative overflow-hidden rounded-3xl border border-seller-border bg-gradient-to-br from-white via-seller-ivory to-seller-champagne-50 p-4 shadow-seller-sm sm:p-6 ${
          reduceMotion ? "" : "animate-seller-fade-up"
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-seller-gold-200/40 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -left-10 h-52 w-52 rounded-full bg-seller-sapphire-200/30 blur-3xl"
        />

        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-seller-gold-400/40 bg-gradient-to-br from-seller-gold-500/25 to-seller-navy text-sm font-black text-seller-gold-100 shadow-seller-gold ${
                reduceMotion ? "" : "animate-seller-logo-glow"
              }`}
            >
              {initials}
              {mfaEnabled && (
                <span
                  role="img"
                  aria-label="MFA enabled"
                  title="MFA enabled"
                  className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-seller-emerald-500 text-[8px] text-white"
                >
                  <Icon name="bi-shield-fill-check" />
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-seller-text-faint">
                {greeting}
              </div>
              <h1 className="truncate text-lg font-black tracking-tight text-seller-navy sm:text-xl">
                {displayName || "Super Admin"}
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-seller-text-faint">
                <span className="truncate">{email || "—"}</span>
                {canManage && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-seller-gold-500/15 px-1.5 py-0.5 text-[9px] font-bold text-seller-gold-800">
                    <Icon name="bi-star-fill" className="text-[7px]" />
                    Can manage
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SocketStatusBadge
              role="Super Admin"
              connected={superAdminSocket.connected}
              connecting={superAdminSocket.connecting}
              error={superAdminSocket.error}
            />
            <Link
              to="/super-admin/sellers"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-seller-navy px-3 py-2 text-[12px] font-semibold text-white shadow-seller-button transition-all hover:bg-seller-navy-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60"
            >
              <Icon name="bi-shop-window" />
              Manage sellers
            </Link>
            <Link
              to="/super-admin/audit-log"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-seller-border bg-white px-3 py-2 text-[12px] font-semibold text-seller-navy shadow-sm transition-all hover:border-seller-gold-400/60 hover:bg-seller-surface-soft active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60"
            >
              <Icon name="bi-journal-text" />
              Audit log
            </Link>
          </div>
        </div>
      </section>

      {/* STATS */}
      <section aria-label="Overview metrics">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            icon="bi-shop-window"
            label="Total sellers"
            value={totalSellers ?? 0}
            hint={`${recentSellers.length} loaded in this view`}
            accent="navy"
            loading={isInitialLoading}
            to="/super-admin/sellers"
            delayMs={0}
            reduceMotion={reduceMotion}
          />
          <StatCard
            icon="bi-hourglass-split"
            label="Pending review"
            value={pendingCount}
            hint="On this page"
            accent="gold"
            loading={isInitialLoading}
            to="/super-admin/sellers?status=pending"
            delayMs={60}
            reduceMotion={reduceMotion}
          />
          <StatCard
            icon="bi-check2-circle"
            label="Active sellers"
            value={activeCount}
            hint="On this page"
            accent="emerald"
            loading={isInitialLoading}
            to="/super-admin/sellers?status=active"
            delayMs={120}
            reduceMotion={reduceMotion}
          />
          <StatCard
            icon="bi-slash-circle"
            label="Suspended"
            value={suspendedCount}
            hint="On this page"
            accent="burgundy"
            loading={isInitialLoading}
            to="/super-admin/sellers?status=suspended"
            delayMs={180}
            reduceMotion={reduceMotion}
          />
        </div>
      </section>

      {/* MAIN GRID */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section
          aria-labelledby="recent-sellers-title"
          aria-busy={isInitialLoading || isRetrying ? "true" : "false"}
          className={`seller-royal-card p-4 sm:p-5 lg:col-span-2 ${
            reduceMotion ? "" : "animate-seller-card-in"
          }`}
        >
          <SectionHeader
            id="recent-sellers-title"
            title="Recent sellers"
            subtitle="The newest accounts waiting on your review."
            action={
              <Link
                to="/super-admin/sellers"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-seller-border bg-white px-2.5 py-1.5 text-[11px] font-semibold text-seller-navy shadow-sm transition-all hover:border-seller-gold-400/60 hover:bg-seller-surface-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60"
              >
                View all{" "}
                <Icon name="bi-arrow-right" className="text-[10px]" />
              </Link>
            }
          />

          {isInitialLoading || isRetrying ? (
            <ul
              aria-hidden="true"
              className="space-y-2"
            >
              {Array.from({ length: QUEUE_LIMIT }).map((_, i) => (
                <li
                  key={i}
                  className="flex items-center gap-3 rounded-xl px-2 py-2.5"
                >
                  <div className="h-9 w-9 shrink-0 rounded-full seller-loading-shimmer" />
                  <div className="flex-1 space-y-1.5">
                    <SkeletonLine className="h-3 w-2/3" />
                    <SkeletonLine className="h-2.5 w-1/2" />
                  </div>
                  <SkeletonLine className="h-6 w-14" />
                </li>
              ))}
            </ul>
          ) : hasError ? (
            <ErrorState
              title={isUnauthorized ? "Session expired" : "Couldn’t load sellers"}
              description={
                isUnauthorized
                  ? "Your session is no longer valid."
                  : "Something went wrong while loading the recent sellers. Try again, or refresh the page."
              }
              onRetry={isUnauthorized ? undefined : handleRetry}
              busy={isRetrying}
              extra={
                isUnauthorized ? (
                  <Link
                    to="/super-admin/login"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-seller-navy px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition-all hover:bg-seller-navy-hover active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60"
                  >
                    <Icon name="bi-box-arrow-in-right" />
                    Sign in
                  </Link>
                ) : null
              }
            />
          ) : recentSellers.length === 0 ? (
            <EmptyState
              icon="bi-inboxes"
              title="No sellers yet"
              description="New sellers will appear here as they register."
            />
          ) : (
            <ul className="-mx-2 divide-y divide-seller-border/60">
              {recentSellers.map((seller) => (
                <SellerQueueRow
                  key={seller?.id}
                  seller={seller}
                  onAction={handleQueueAction}
                  busy={false}
                />
              ))}
            </ul>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-seller-border/60 pt-3 text-[11px] text-seller-text-faint">
            <span>
              Showing {recentSellers.length} of {totalSellers ?? 0} sellers
            </span>
            <span>
              Page {listMeta?.page || 1} of {listMeta?.totalPages || 1}
            </span>
          </div>
        </section>

        <section
          aria-labelledby="activity-title"
          className={`seller-royal-card p-4 sm:p-5 ${
            reduceMotion ? "" : "animate-seller-card-in"
          }`}
        >
          <SectionHeader
            id="activity-title"
            title={
              <span className="inline-flex items-center gap-2">
                Your activity <SampleBadge />
              </span>
            }
            subtitle="Latest actions you took."
          />

          {activity.length === 0 ? (
            <EmptyState
              icon="bi-activity"
              title="No activity yet"
              description="Your actions will appear here."
            />
          ) : (
            <ul className="divide-y divide-seller-border/60">
              {activity.map((a, i) => (
                <ActivityRow key={`${a.type}-${i}`} activity={a} nowMs={nowMs} />
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* LOWER GRID */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <section
          aria-labelledby="audit-title"
          className={`seller-royal-card p-4 sm:p-5 md:col-span-2 ${
            reduceMotion ? "" : "animate-seller-card-in"
          }`}
        >
          <SectionHeader
            id="audit-title"
            title={
              <span className="inline-flex items-center gap-2">
                Recent audit <SampleBadge />
              </span>
            }
            subtitle="Append-only trail of super-admin actions."
            action={
              <Link
                to="/super-admin/audit-log"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-seller-border bg-white px-2.5 py-1.5 text-[11px] font-semibold text-seller-navy shadow-sm transition-all hover:border-seller-gold-400/60 hover:bg-seller-surface-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60"
              >
                Full log{" "}
                <Icon name="bi-arrow-right" className="text-[10px]" />
              </Link>
            }
          />

          {auditFeed.length === 0 ? (
            <EmptyState
              icon="bi-journal"
              title="No audit entries"
              description="Actions will appear here once they happen."
            />
          ) : (
            <ul className="divide-y divide-seller-border/60">
              {auditFeed.slice(0, AUDIT_PREVIEW_LIMIT).map((a, i) => (
                <AuditRow key={`${a.action}-${i}`} audit={a} nowMs={nowMs} />
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="quick-actions-title"
          className={`seller-royal-card p-4 sm:p-5 ${
            reduceMotion ? "" : "animate-seller-card-in"
          }`}
        >
          <SectionHeader
            id="quick-actions-title"
            title="Quick actions"
            subtitle="Common governance shortcuts."
          />

          <div className="grid grid-cols-2 gap-2.5">
            <QuickAction
              icon="bi-graph-up-arrow"
              label="Analytics"
              to="/super-admin/analytics"
              accent="navy"
            />
            <QuickAction
              icon="bi-diagram-3"
              label="Categories"
              to="/super-admin/categories"
              accent="gold"
            />
            <QuickAction
              icon="bi-person-check"
              label="Review sellers"
              to="/super-admin/sellers?status=pending"
              accent="gold"
            />
            <QuickAction
              icon="bi-person-badge"
              label="Admins"
              to="/super-admin/admins"
              accent="navy"
            />
            <QuickAction
              icon="bi-person-check-fill"
              label="Moderators"
              to="/super-admin/moderators"
              accent="emerald"
            />
            {canManage && (
              <QuickAction
                icon="bi-shield-lock"
                label="Super Admins"
                to="/super-admin/super-admins"
                accent="burgundy"
              />
            )}
            <QuickAction
              icon="bi-key"
              label="Recovery keys"
              to="/super-admin/recovery-keys"
              accent="burgundy"
            />
            <QuickAction
              icon="bi-journal-text"
              label="Audit log"
              to="/super-admin/audit-log"
              accent="emerald"
            />
          </div>

          {canManage && (
            <div className="mt-3 rounded-xl border border-seller-gold-200 bg-seller-gold-50/50 p-3 text-[11px] text-seller-gold-900">
              <div className="flex items-start gap-2">
                <Icon
                  name="bi-info-circle-fill"
                  className="mt-0.5 text-seller-gold-700"
                />
                <span>
                  You have elevated permissions. Every action is recorded in
                  the audit log.
                </span>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default SuperAdminDashboard;