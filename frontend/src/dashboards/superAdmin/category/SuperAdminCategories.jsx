/* ============================================================================
 * SJR CROWNIA — SUPER ADMIN CATEGORIES PAGE
 * File: src/pages/super_admin/SuperAdminCategoriesPage.jsx
 *
 * FIXES IN THIS REVISION (round 6)
 * ---------------------------------------------------------------------------
 * • 🔴 FIX (env): API root now matches superAdminCategoryApi.js exactly —
 *   VITE_SUPER_ADMIN_API_BASE_URL → VITE_API_BASE_URL → http://localhost:5000/api,
 *   with VITE_SUPER_ADMIN_MOUNT (default "/super-admin"). Images resolve against
 *   the server origin (API root with a trailing "/api" stripped) so the "/uploads"
 *   static path keeps working.
 *
 * • 🔴 FIX (auth token): getAuthToken() probes "sjr_crownia_super_admin_token"
 *   first — the same key the API client uses — then the legacy keys.
 *
 * • 🔴 FIX (multipart UX): new uploadState { loading, error } state. The upload
 *   path now shows a spinner on the submit button, blocks double-submit, blocks
 *   ESC-close, and persists the failure inside the modal (not just a toast).
 *
 * • 🔴 FIX (ESC during upload): the ESC handler now respects uploadState.loading.
 *
 * • 🔴 FIX (stale image error): onTypeImageUrl clears errors.imageUrl.
 *
 * • 🟡 FIX (tree image): CategoryTreeNode <img> hides itself onError.
 *
 * • 🟡 FIX (unused import): removed reorderCategoriesWithRollback.
 *
 * • 🟢 FIX (effect deps): showToast added to toast-effect dependency arrays.
 *
 * ⚠️ SLICE WORKAROUND STILL REQUIRED
 * ---------------------------------------------------------------------------
 * The redux thunk in superAdminCategorySlice is still flattening FormData
 * via Object.fromEntries(), which strips File objects (image becomes "{}").
 * Until the slice is fixed to pass FormData straight to axios, this page
 * bypasses the thunk for multipart submissions via Axios.
 * ==========================================================================*/

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useDispatch, useSelector } from "react-redux";
import { axiosRequest } from "../../../lib/axiosRequest.js";

import {
  fetchCategories,
  createCategory,
  updateCategory,
  removeCategory,
  restoreCategory,
  unlockCategory,
  activateCategory,
  deactivateCategory,
  hardDeleteCategory,
  setFilters,
  resetFilters,
  setPage,
  setLimit,
  clearError,
  selectCategories,
  selectListMeta,
  selectFilters,
  selectListStatus,
  selectListError,
  selectCategoryStats,
  selectIsListLoading,
  selectIsAnyMutationLoading,
  selectMutationsState,
} from "../../../redux/super_admin/slices/superAdminCategorySlice";

/* ============================================================================
 * CONFIG & UTILITIES
 * ==========================================================================*/

/* ---- Env resolution — mirrors superAdminCategoryApi.js ------------------- */
const _ENV =
  (typeof import.meta !== "undefined" && import.meta.env) || {};

const SERVER_ORIGIN = String(
  _ENV.VITE_API_BASE_URL || "http://localhost:5000"
)
  .replace(/\/+$/, "")
  .replace(/\/api$/i, "");

const API_BASE = String(
  (_ENV.VITE_SUPER_ADMIN_API_BASE_URL &&
    String(_ENV.VITE_SUPER_ADMIN_API_BASE_URL)) ||
    (_ENV.VITE_API_BASE_URL &&
      `${String(_ENV.VITE_API_BASE_URL).replace(/\/+$/, "")}${
        /\/api$/i.test(String(_ENV.VITE_API_BASE_URL)) ? "" : "/api"
      }`) ||
    "http://localhost:5000/api"
).replace(/\/+$/, "");

const API_MOUNT = String(
  (_ENV.VITE_SUPER_ADMIN_MOUNT && String(_ENV.VITE_SUPER_ADMIN_MOUNT)) ||
    "/super-admin"
).replace(/^\/+|\/+$/g, "");

const CATEGORIES_ENDPOINT = `${API_BASE}/${API_MOUNT}/categories`;

/** Resolves a backend image path into a full URL */
function getImageUrl(path) {
  if (!path) return null;
  if (
    path.startsWith("http://") ||
    path.startsWith("https://") ||
    path.startsWith("blob:")
  )
    return path;
  return `${SERVER_ORIGIN}${path.startsWith("/") ? "" : "/"}${path}`;
}

/**
 * Best-effort lookup of the bearer token.
 * Mirrors defaultGetAuthToken() in superAdminCategoryApi.js — the first key
 * is the one the API client writes; the rest are legacy fallbacks.
 */
function getAuthToken() {
  if (typeof window === "undefined") return null;

  const keys = [
    "sjr_crownia_super_admin_token",
    "superAdminToken",
    "super_admin_token",
    "superAdminAccessToken",
    "accessToken",
    "access_token",
    "authToken",
    "jwt",
    "token",
  ];

  for (const key of keys) {
    try {
      const ls = window.localStorage.getItem(key);
      if (ls) return ls;
      const ss = window.sessionStorage.getItem(key);
      if (ss) return ss;
    } catch {
      /* storage may throw in private mode; keep probing */
    }
  }
  return null;
}

const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "locked", label: "Locked" },
  { value: "deleted", label: "Deleted" },
];

const SORT_OPTIONS = [
  { value: "order:asc", label: "Manual order ↑" },
  { value: "order:desc", label: "Manual order ↓" },
  { value: "name:asc", label: "Name A → Z" },
  { value: "name:desc", label: "Name Z → A" },
  { value: "createdAt:desc", label: "Newest first" },
  { value: "updatedAt:desc", label: "Recently updated" },
];

const PAGE_SIZES = [10, 20, 50, 100];
const HARD_DELETE_PHRASE = "DELETE";
const MAX_REASON_LEN = 500;

/* Client-side upload guards — mirror CATEGORY_IMAGE_CONFIG defaults. */
const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const cx = (...parts) => parts.filter(Boolean).join(" ");

function getInitials(name) {
  if (!name) return "?";
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function slugify(str) {
  return String(str || "")
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function formatRelativeTime(value) {
  if (!value) return "—";
  const t = new Date(value).getTime();
  if (!Number.isFinite(t)) return "—";
  const diff = Date.now() - t;
  if (diff < 0) return "—";
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

function categoryIsActive(cat) {
  if (!cat) return false;
  if (cat.isActive === true) return true;
  if (cat.isActive === false) return false;
  return cat.status === "active";
}

function categoryIsLocked(cat) {
  if (!cat) return false;
  return cat.isLocked === true || Boolean(cat.lockedAt);
}

/**
 * Client-side mirror of the backend file filter + size limit.
 * Returns null when the file is acceptable, or an error string otherwise.
 */
function validateImageFile(file) {
  if (!file) return "No file selected.";
  if (typeof File !== "undefined" && !(file instanceof File)) {
    return "Invalid file selection.";
  }

  const type = String(file.type || "").toLowerCase();
  if (!ALLOWED_IMAGE_MIMES.has(type)) {
    return "Only JPG, JPEG, PNG, WEBP and GIF images are allowed.";
  }

  const size =
    typeof file.size === "number" && file.size >= 0 ? file.size : null;
  if (size !== null && size > MAX_UPLOAD_SIZE_BYTES) {
    const mb = Math.round(MAX_UPLOAD_SIZE_BYTES / (1024 * 1024));
    return `Image must not exceed ${mb} MB.`;
  }

  return null;
}

/** Builds a flattened tree array with depth for indented dropdowns */
function buildTreeOptions(categories, excludeId = null) {
  const map = new Map();
  const roots = [];

  const validCats = categories.filter(
    (c) => c && !c.deleted_at && String(c.id) !== String(excludeId)
  );

  validCats.forEach((cat) => {
    map.set(String(cat.id), { ...cat, children: [], depth: 0 });
  });

  validCats.forEach((cat) => {
    const node = map.get(String(cat.id));
    if (cat.parentId && map.has(String(cat.parentId))) {
      map.get(String(cat.parentId)).children.push(node);
    } else {
      roots.push(node);
    }
  });

  const flat = [];
  const traverse = (nodes, depth = 0) => {
    nodes.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    nodes.forEach((n) => {
      n.depth = depth;
      flat.push(n);
      traverse(n.children, depth + 1);
    });
  };

  traverse(roots);
  return flat;
}

/* ============================================================================
 * ICONS
 * ==========================================================================*/

const Icon = ({ path, className = "", strokeWidth = 2 }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {path}
  </svg>
);

const Icons = {
  Plus: (p) => (
    <Icon
      {...p}
      path={
        <>
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </>
      }
    />
  ),
  Search: (p) => (
    <Icon
      {...p}
      path={
        <>
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </>
      }
    />
  ),
  Refresh: (p) => (
    <Icon
      {...p}
      path={
        <>
          <path d="M21 12a9 9 0 0 1-9 9 9 9 0 0 1-9-9 9 9 0 0 1 9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
          <path d="M21 3v5h-5" />
        </>
      }
    />
  ),
  Filter: (p) => (
    <Icon {...p} path={<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />} />
  ),
  Edit: (p) => (
    <Icon
      {...p}
      path={
        <>
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
        </>
      }
    />
  ),
  Trash: (p) => (
    <Icon
      {...p}
      path={
        <>
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
          <line x1="10" y1="11" x2="10" y2="17" />
          <line x1="14" y1="11" x2="14" y2="17" />
        </>
      }
    />
  ),
  More: (p) => (
    <Icon
      {...p}
      path={
        <>
          <circle cx="12" cy="5" r="1.5" />
          <circle cx="12" cy="12" r="1.5" />
          <circle cx="12" cy="19" r="1.5" />
        </>
      }
    />
  ),
  X: (p) => (
    <Icon
      {...p}
      path={
        <>
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </>
      }
    />
  ),
  Alert: (p) => (
    <Icon
      {...p}
      path={
        <>
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </>
      }
    />
  ),
  Power: (p) => (
    <Icon
      {...p}
      path={
        <>
          <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
          <line x1="12" y1="2" x2="12" y2="12" />
        </>
      }
    />
  ),
  Undo: (p) => (
    <Icon
      {...p}
      path={
        <>
          <path d="M3 7v6h6" />
          <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
        </>
      }
    />
  ),
  Lock: (p) => (
    <Icon
      {...p}
      path={
        <>
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </>
      }
    />
  ),
  Unlock: (p) => (
    <Icon
      {...p}
      path={
        <>
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 9.9-1" />
        </>
      }
    />
  ),
  ChevronUp: (p) => <Icon {...p} path={<polyline points="18 15 12 9 6 15" />} />,
  ChevronDown: (p) => <Icon {...p} path={<polyline points="6 9 12 15 18 9" />} />,
  ChevronRight: (p) => <Icon {...p} path={<polyline points="9 18 15 12 9 6" />} />,
  Spinner: ({ className = "" }) => (
    <svg
      className={cx("animate-spin", className)}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-90"
        fill="currentColor"
        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
      />
    </svg>
  ),
  Folder: (p) => (
    <Icon {...p} path={<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />} />
  ),
  Layers: (p) => (
    <Icon
      {...p}
      path={
        <>
          <polygon points="12 2 2 7 12 12 22 7 12 2" />
          <polyline points="2 17 12 22 22 17" />
          <polyline points="2 12 12 17 22 12" />
        </>
      }
    />
  ),
  CheckCircle: (p) => (
    <Icon
      {...p}
      path={
        <>
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </>
      }
    />
  ),
  XCircle: (p) => (
    <Icon
      {...p}
      path={
        <>
          <circle cx="12" cy="12" r="10" />
          <line x1="15" y1="9" x2="9" y2="15" />
          <line x1="9" y1="9" x2="15" y2="15" />
        </>
      }
    />
  ),
  Pause: (p) => (
    <Icon
      {...p}
      path={
        <>
          <rect x="6" y="4" width="4" height="16" />
          <rect x="14" y="4" width="4" height="16" />
        </>
      }
    />
  ),
  Info: (p) => (
    <Icon
      {...p}
      path={
        <>
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="16" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12.01" y2="8" />
        </>
      }
    />
  ),
  Image: (p) => (
    <Icon
      {...p}
      path={
        <>
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <polyline points="21 15 16 10 5 21" />
        </>
      }
    />
  ),
  List: (p) => (
    <Icon
      {...p}
      path={
        <>
          <line x1="8" y1="6" x2="21" y2="6" />
          <line x1="8" y1="12" x2="21" y2="12" />
          <line x1="8" y1="18" x2="21" y2="18" />
          <line x1="3" y1="6" x2="3.01" y2="6" />
          <line x1="3" y1="12" x2="3.01" y2="12" />
          <line x1="3" y1="18" x2="3.01" y2="18" />
        </>
      }
    />
  ),
  Network: (p) => (
    <Icon
      {...p}
      path={
        <>
          <rect x="16" y="16" width="6" height="6" rx="1" />
          <rect x="2" y="16" width="6" height="6" rx="1" />
          <rect x="9" y="2" width="6" height="6" rx="1" />
          <path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3" />
          <path d="M12 12V8" />
        </>
      }
    />
  ),
  Upload: (p) => (
    <Icon
      {...p}
      path={
        <>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </>
      }
    />
  ),
};

/* ============================================================================
 * TOAST SYSTEM
 * ==========================================================================*/

function useToasts() {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    const t = timers.current.get(id);
    if (t) clearTimeout(t);
    timers.current.delete(id);
    setToasts((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const show = useCallback(
    (payload) => {
      const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const entry = {
        id,
        kind: "info",
        ttl: 4200,
        title: "",
        message: "",
        ...payload,
      };
      setToasts((prev) => [...prev.slice(-2), entry]);
      if (entry.ttl > 0) {
        const handle = setTimeout(() => dismiss(id), entry.ttl);
        timers.current.set(id, handle);
      }
    },
    [dismiss]
  );

  useEffect(
    () => () => {
      for (const h of timers.current.values()) clearTimeout(h);
      timers.current.clear();
    },
    []
  );

  return { toasts, show, dismiss };
}

const TOAST_TONES = {
  success: {
    bg: "bg-seller-emerald-50",
    ring: "ring-seller-emerald-500/30",
    text: "text-seller-emerald-800",
    bar: "bg-seller-emerald-500",
    icon: <Icons.CheckCircle className="h-5 w-5" />,
  },
  error: {
    bg: "bg-seller-danger-50",
    ring: "ring-seller-danger-500/30",
    text: "text-seller-danger-800",
    bar: "bg-seller-danger-500",
    icon: <Icons.XCircle className="h-5 w-5" />,
  },
  warning: {
    bg: "bg-seller-warning-50",
    ring: "ring-seller-warning-500/30",
    text: "text-seller-warning-800",
    bar: "bg-seller-warning-500",
    icon: <Icons.Alert className="h-5 w-5" />,
  },
  info: {
    bg: "bg-seller-sapphire-50",
    ring: "ring-seller-sapphire-500/30",
    text: "text-seller-sapphire-800",
    bar: "bg-seller-sapphire-500",
    icon: <Icons.Info className="h-5 w-5" />,
  },
};

function ToastItem({ toast, onDismiss }) {
  const tone = TOAST_TONES[toast.kind] || TOAST_TONES.info;
  return (
    <div
      role="status"
      className={cx(
        "pointer-events-auto relative overflow-hidden rounded-seller-md p-3 ring-1 shadow-seller-lg animate-seller-alert",
        tone.bg,
        tone.text,
        tone.ring
      )}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 shrink-0">{tone.icon}</span>
        <div className="min-w-0 flex-1">
          {toast.title && (
            <p className="text-sm font-bold leading-tight">{toast.title}</p>
          )}
          {toast.message && (
            <p className="mt-0.5 break-words text-xs leading-snug opacity-90">
              {toast.message}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 rounded-md p-1 hover:bg-black/5"
        >
          <Icons.X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function ToastStack({ toasts, onDismiss }) {
  if (!toasts.length) return null;
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-3 z-[1000] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:max-w-sm"
    >
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDismiss={() => onDismiss(t.id)} />
      ))}
    </div>
  );
}

/* ============================================================================
 * UI COMPONENTS
 * ==========================================================================*/

function StatusBadge({ category }) {
  if (!category) return null;
  const isDeleted = Boolean(category.deleted_at);
  const isLocked = categoryIsLocked(category);
  const isActive = categoryIsActive(category);

  const config = isDeleted
    ? { tone: "danger", label: "Deleted", icon: <Icons.Trash className="h-3 w-3" /> }
    : isLocked
    ? { tone: "warning", label: "Locked", icon: <Icons.Lock className="h-3 w-3" /> }
    : isActive
    ? { tone: "success", label: "Active", icon: <Icons.CheckCircle className="h-3 w-3" /> }
    : { tone: "muted", label: "Inactive", icon: <Icons.Pause className="h-3 w-3" /> };

  const toneClasses = {
    success: "bg-seller-emerald-50 text-seller-emerald-700 ring-seller-emerald-500/20",
    danger: "bg-seller-danger-50 text-seller-danger-700 ring-seller-danger-500/20",
    warning: "bg-seller-warning-50 text-seller-warning-700 ring-seller-warning-500/20",
    muted: "bg-seller-gray-100 text-seller-gray-700 ring-seller-gray-400/20",
  }[config.tone];

  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset animate-seller-badge-pop",
        toneClasses
      )}
    >
      {config.icon} {config.label}
    </span>
  );
}

function LevelBadge({ level, levelLabel }) {
  const tone =
    level === 0
      ? "bg-seller-navy-soft text-seller-navy"
      : level === 1
      ? "bg-seller-sapphire-50 text-seller-sapphire-700"
      : "bg-seller-gray-100 text-seller-gray-600";
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
        tone
      )}
    >
      {levelLabel || `Level ${level}`}
    </span>
  );
}

function StatCard({ label, value, icon, accent, delay = 0 }) {
  const accents =
    {
      navy: "bg-seller-navy text-seller-gold",
      gold: "bg-seller-gold text-seller-navy-deep",
      emerald: "bg-seller-emerald-500 text-white",
      danger: "bg-seller-danger-500 text-white",
      sapphire: "bg-seller-sapphire-500 text-white",
    }[accent] || "bg-seller-navy text-seller-gold";

  return (
    <div
      className="seller-royal-card flex items-center gap-3 p-3 sm:p-4 animate-seller-card-in"
      style={{ animationDelay: `${delay}ms` }}
    >
      <span
        className={cx(
          "grid h-10 w-10 shrink-0 place-items-center rounded-xl shadow-seller-sm sm:h-11 sm:w-11",
          accents
        )}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-seller-muted">
          {label}
        </p>
        <p className="text-lg font-extrabold leading-tight text-seller-navy sm:text-xl">
          {value}
        </p>
      </div>
    </div>
  );
}

/* ============================================================================
 * MODAL SHELL
 * ==========================================================================*/

function ModalShell({
  open,
  onClose,
  labelledBy,
  busy = false,
  width = "max-w-xl",
  children,
}) {
  useEffect(() => {
    if (!open) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[999] flex items-center justify-center bg-seller-navy-deep/70 p-4 backdrop-blur-sm sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
    >
      <div
        className={cx(
          "relative flex w-full flex-col overflow-hidden bg-seller-white shadow-seller-modal rounded-2xl max-h-[90vh] animate-seller-modal-in",
          width
        )}
      >
        {children}
      </div>
    </div>
  );
}

function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "navy",
  loading = false,
  error = null,
  onCancel,
  onConfirm,
}) {
  if (!open) return null;
  const btn =
    variant === "danger"
      ? "seller-burgundy-button"
      : variant === "gold"
      ? "seller-gold-button"
      : "seller-royal-button";

  return (
    <ModalShell
      open={open}
      onClose={onCancel}
      labelledBy="confirm-title"
      busy={loading}
    >
      <div className="flex items-start gap-3 border-b border-seller-border p-4 sm:p-5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-seller-danger-50 text-seller-danger-600">
          <Icons.Alert className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 id="confirm-title" className="text-base font-bold text-seller-navy">
            {title}
          </h3>
          {message && (
            <p className="mt-1 text-sm leading-relaxed text-seller-text-secondary">
              {message}
            </p>
          )}
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="border-b border-seller-border bg-seller-danger-50 px-4 py-2 text-xs font-medium text-seller-danger-700 sm:px-5"
        >
          {error}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 bg-seller-surface-soft p-4 sm:flex-row sm:justify-end sm:p-5">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="inline-flex h-11 items-center justify-center rounded-xl border border-seller-border bg-seller-white px-4 text-sm font-semibold text-seller-text-secondary hover:bg-seller-surface-hover disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className={cx(
            "inline-flex h-11 items-center justify-center gap-2 px-4 text-sm font-bold disabled:opacity-50",
            btn
          )}
        >
          {loading && <Icons.Spinner className="h-4 w-4" />} {confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}

function HardDeleteDialog({ open, category, loading, error, onCancel, onConfirm }) {
  const [typed, setTyped] = useState("");
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    if (open) {
      setTyped("");
      setReason("");
      setLocalError("");
    }
  }, [open]);

  if (!open || !category) return null;

  const submit = () => {
    setLocalError("");
    if (typed.trim() !== HARD_DELETE_PHRASE) {
      setLocalError(`Type ${HARD_DELETE_PHRASE} to confirm.`);
      return;
    }
    const trimmed = reason.trim();
    if (trimmed.length < 1) {
      setLocalError("A reason is required.");
      return;
    }
    if (trimmed.length > MAX_REASON_LEN) {
      setLocalError(`Reason must be at most ${MAX_REASON_LEN} characters.`);
      return;
    }
    onConfirm({ reason: trimmed });
  };

  const canSubmit =
    typed.trim() === HARD_DELETE_PHRASE &&
    reason.trim().length >= 1 &&
    !loading;

  return (
    <ModalShell open={open} onClose={onCancel} labelledBy="hd-title" busy={loading}>
      <div className="flex items-start gap-3 border-b border-seller-danger-200 bg-seller-danger-50 p-4 sm:p-5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-seller-danger-600 text-white">
          <Icons.Alert className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 id="hd-title" className="text-base font-bold text-seller-danger-800">
            Permanently delete this category?
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-seller-danger-700">
            <strong className="break-words">{category.name}</strong> will be
            removed forever. This action cannot be undone.
          </p>
        </div>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-seller-muted">
            Type{" "}
            <span className="font-mono text-seller-danger-700">
              {HARD_DELETE_PHRASE}
            </span>{" "}
            to confirm
          </label>
          <input
            type="text"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            disabled={loading}
            autoFocus
            spellCheck={false}
            autoComplete="off"
            className="h-11 w-full rounded-xl border border-seller-border bg-seller-white px-3 font-mono text-sm text-seller-text outline-none focus:border-seller-danger-400 focus:ring-2 focus:ring-seller-danger-200 disabled:opacity-60"
            placeholder={HARD_DELETE_PHRASE}
          />
        </div>
        <div>
          <label className="mb-1.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-seller-muted">
            <span>
              Reason <span className="text-seller-danger-600">*</span>
            </span>
            <span className="text-[10px] font-normal text-seller-text-light tabular-nums">
              {reason.length}/{MAX_REASON_LEN}
            </span>
          </label>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={loading}
            rows={3}
            maxLength={MAX_REASON_LEN}
            className="w-full resize-none rounded-xl border border-seller-border bg-seller-white p-3 text-sm text-seller-text outline-none focus:border-seller-danger-400 focus:ring-2 focus:ring-seller-danger-200 disabled:opacity-60"
            placeholder="Why is this being hard-deleted? (required for audit)"
          />
        </div>
        {(error || localError) && (
          <p
            role="alert"
            className="rounded-xl bg-seller-danger-50 px-3 py-2 text-xs font-medium text-seller-danger-700 animate-seller-alert"
          >
            {localError || error}
          </p>
        )}
      </div>
      <div className="flex flex-col-reverse gap-2 border-t border-seller-border bg-seller-surface-soft p-4 sm:flex-row sm:justify-end sm:p-5">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="inline-flex h-11 items-center justify-center rounded-xl border border-seller-border bg-seller-white px-4 text-sm font-semibold text-seller-text-secondary hover:bg-seller-surface-hover disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={!canSubmit}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-seller-danger-600 px-4 text-sm font-bold text-white shadow-seller-sm transition hover:bg-seller-danger-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {loading && <Icons.Spinner className="h-4 w-4" />} Delete forever
        </button>
      </div>
    </ModalShell>
  );
}

/* ============================================================================
 * SEARCHABLE TREE SELECT COMPONENT
 * ==========================================================================*/

function SearchableTreeSelect({
  options,
  value,
  onChange,
  disabled,
  placeholder = "Select...",
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapperRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedOption = options.find((o) => String(o.id) === String(value));

  const filteredOptions = query
    ? options.filter((o) =>
        o.name.toLowerCase().includes(query.toLowerCase())
      )
    : options;

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        onClick={() => !disabled && setOpen(!open)}
        disabled={disabled}
        className={cx(
          "flex h-11 w-full items-center justify-between rounded-xl border bg-seller-white px-3 text-sm outline-none transition focus:ring-2 disabled:opacity-60",
          open
            ? "border-seller-gold-500 ring-2 ring-seller-gold-200"
            : "border-seller-border focus:border-seller-gold-500 focus:ring-seller-gold-200"
        )}
      >
        <span className={cx("truncate", !selectedOption && "text-seller-muted")}>
          {selectedOption ? selectedOption.name : "None (root)"}
        </span>
        <Icons.ChevronDown
          className={cx(
            "h-4 w-4 text-seller-muted transition-transform",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-xl border border-seller-border bg-seller-white shadow-seller-lg animate-seller-pop-in">
          <div className="border-b border-seller-border p-2">
            <div className="relative">
              <Icons.Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-seller-muted" />
              <input
                type="text"
                placeholder="Search categories..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-9 w-full rounded-lg border border-seller-border bg-seller-surface-soft pl-9 pr-3 text-sm outline-none focus:border-seller-gold-500 focus:ring-1 focus:ring-seller-gold-500"
                autoFocus
              />
            </div>
          </div>
          <ul className="max-h-60 overflow-auto p-1">
            <li
              onClick={() => {
                onChange("");
                setOpen(false);
                setQuery("");
              }}
              className={cx(
                "cursor-pointer rounded-lg p-2 text-sm transition hover:bg-seller-surface-hover",
                !value && "bg-seller-sapphire-50 font-medium text-seller-sapphire-700"
              )}
            >
              None (root)
            </li>

            {filteredOptions.map((opt) => (
              <li
                key={opt.id}
                onClick={() => {
                  onChange(String(opt.id));
                  setOpen(false);
                  setQuery("");
                }}
                className={cx(
                  "cursor-pointer rounded-lg p-2 text-sm transition hover:bg-seller-surface-hover",
                  String(opt.id) === String(value) &&
                    "bg-seller-sapphire-50 font-medium text-seller-sapphire-700"
                )}
                style={{ paddingLeft: `${(opt.depth || 0) * 16 + 8}px` }}
              >
                {opt.depth > 0 ? "└ " : ""} {opt.name}
              </li>
            ))}

            {filteredOptions.length === 0 && (
              <li className="p-3 text-center text-sm text-seller-muted">
                No categories found.
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * CATEGORY FORM MODAL
 * ==========================================================================*/

const EMPTY_FORM = {
  name: "",
  description: "",
  parentId: "",
  imageUrl: "",
  isActive: true,
  _file: null,
};

function CategoryFormModal({
  open,
  mode,
  initial,
  categories,
  loading,
  error,
  onClose,
  onSubmit,
}) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const blobUrlRef = useRef(null);

  /* Revoke the previous blob URL exactly once, on every transition that
     drops or replaces it. */
  const revokeBlob = useCallback(() => {
    if (blobUrlRef.current) {
      try {
        URL.revokeObjectURL(blobUrlRef.current);
      } catch {
        /* revoke never throws in practice; defensive */
      }
      blobUrlRef.current = null;
    }
  }, []);

  /* Reset form + release any blob URL whenever the modal opens, closes,
     or switches category. */
  useEffect(() => {
    if (!open) {
      revokeBlob();
      return;
    }
    if (mode === "edit" && initial) {
      setForm({
        name: initial.name || "",
        description: initial.description || "",
        parentId: initial.parentId != null ? String(initial.parentId) : "",
        imageUrl: initial.image || "",
        isActive: initial.isActive !== false,
        _file: null,
      });
    } else {
      setForm({ ...EMPTY_FORM });
    }
    setErrors({});
    revokeBlob();
  }, [open, mode, initial, revokeBlob]);

  /* Component unmount → release the blob. */
  useEffect(() => () => revokeBlob(), [revokeBlob]);

  if (!open) return null;

  const parentOptions = buildTreeOptions(categories, initial?.id);

  const validate = () => {
    const next = {};
    const name = form.name.trim();
    if (name.length < 2) next.name = "Name must be at least 2 characters.";
    else if (name.length > 150)
      next.name = "Name must be at most 150 characters.";
    if (form.description && form.description.trim().length > 2000)
      next.description = "Description must be at most 2000 characters.";
    if (
      form.imageUrl &&
      !form.imageUrl.startsWith("blob:") &&
      form.imageUrl.trim().length > 500
    )
      next.imageUrl = "Image URL must be at most 500 characters.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const clearImageError = () => {
    setErrors((prev) => {
      if (!prev.imageUrl) return prev;
      const next = { ...prev };
      delete next.imageUrl;
      return next;
    });
  };

  const onPickFile = (file) => {
    if (!file) return;

    const err = validateImageFile(file);
    if (err) {
      setErrors((prev) => ({ ...prev, imageUrl: err }));
      return;
    }

    clearImageError();
    revokeBlob();

    const url = URL.createObjectURL(file);
    blobUrlRef.current = url;

    setForm((f) => ({ ...f, imageUrl: url, _file: file }));
  };

  const onTypeImageUrl = (value) => {
    if (blobUrlRef.current) revokeBlob();
    setForm((f) => ({ ...f, imageUrl: value, _file: null }));
    /* FIX: clear any stale "bad file" error when the user switches
       from the file picker to a URL. */
    clearImageError();
  };

  const onClearImage = () => {
    if (blobUrlRef.current) revokeBlob();
    setForm((f) => ({ ...f, imageUrl: "", _file: null }));
    clearImageError();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (loading) return;
    if (!validate()) return;

    const hasFile = Boolean(form._file);
    const rawImageUrl = form.imageUrl.trim();
    const isBlobPreview = rawImageUrl.startsWith("blob:");

    /* Multipart path — send File bytes straight through.
       Every supported field is appended; multer's req.body on the
       backend converts "" → null at the validator boundary. */
    if (hasFile) {
      const fd = new FormData();
      fd.append("name", form.name.trim());
      fd.append("description", form.description.trim());
      fd.append("parentId", form.parentId || "");
      fd.append("isActive", form.isActive ? "true" : "false");
      fd.append("image", form._file, form._file.name || "category.webp");
      onSubmit(fd);
      return;
    }

    /* JSON path — URL-only create, URL-only edit, or
       edit-without-image-change. null clears the field. */
    const payloadImage = !rawImageUrl || isBlobPreview ? null : rawImageUrl;

    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      image: payloadImage,
      parentId: form.parentId === "" ? null : form.parentId,
      isActive: Boolean(form.isActive),
    };
    onSubmit(payload);
  };

  const title = mode === "edit" ? "Edit category" : "Create category";
  const canSubmit = !loading && form.name.trim().length >= 2;
  const hasLocalFile = Boolean(form._file);

  return (
    <ModalShell open={open} onClose={onClose} labelledBy="form-title" busy={loading}>
      <form
        onSubmit={handleSubmit}
        className="flex min-h-0 flex-1 flex-col"
        aria-busy={loading}
      >
        <div className="flex items-start justify-between gap-3 border-b border-seller-border p-4 sm:p-5">
          <div className="min-w-0">
            <h3
              id="form-title"
              className="text-base font-bold text-seller-navy sm:text-lg"
            >
              {title}
            </h3>
            <p className="mt-0.5 text-xs text-seller-muted">
              {mode === "edit"
                ? "Update the fields below and save."
                : "Fill in the details to add a new category."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-seller-muted hover:bg-seller-surface-hover disabled:opacity-50"
            aria-label="Close"
          >
            <Icons.X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-seller-danger-200 bg-seller-danger-50 px-3 py-2.5 text-xs font-medium text-seller-danger-700 animate-seller-alert"
            >
              <Icons.Alert className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-words">{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="cat-name"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-seller-muted"
            >
              Name <span className="text-seller-danger-600">*</span>
            </label>
            <input
              id="cat-name"
              type="text"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              disabled={loading}
              autoFocus
              autoComplete="off"
              maxLength={150}
              placeholder="e.g. Fine Watches"
              aria-invalid={Boolean(errors.name)}
              className={cx(
                "h-11 w-full rounded-xl border bg-seller-white px-3 text-sm text-seller-text outline-none focus:ring-2 disabled:opacity-60",
                errors.name
                  ? "border-seller-danger-400 focus:ring-seller-danger-200"
                  : "border-seller-border focus:border-seller-gold-500 focus:ring-seller-gold-200"
              )}
            />
            {errors.name && (
              <p className="mt-1 text-[11px] font-medium text-seller-danger-600">
                {errors.name}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="cat-desc"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-seller-muted"
            >
              Description
            </label>
            <textarea
              id="cat-desc"
              value={form.description}
              onChange={(e) =>
                setForm((f) => ({ ...f, description: e.target.value }))
              }
              disabled={loading}
              rows={2}
              maxLength={2000}
              placeholder="Short description (optional)"
              className={cx(
                "w-full resize-none rounded-xl border bg-seller-white p-3 text-sm text-seller-text outline-none focus:ring-2 disabled:opacity-60",
                errors.description
                  ? "border-seller-danger-400 focus:ring-seller-danger-200"
                  : "border-seller-border focus:border-seller-gold-500 focus:ring-seller-gold-200"
              )}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-seller-muted">
                Parent category
              </label>
              <SearchableTreeSelect
                options={parentOptions}
                value={form.parentId}
                onChange={(val) => setForm((f) => ({ ...f, parentId: val }))}
                disabled={loading}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-seller-muted">
                Status
              </label>
              <label className="flex h-11 cursor-pointer items-center justify-between rounded-xl border border-seller-border bg-seller-white px-3">
                <span
                  className={cx(
                    "text-sm font-medium",
                    form.isActive ? "text-seller-emerald-700" : "text-seller-muted"
                  )}
                >
                  {form.isActive ? "Active" : "Inactive"}
                </span>
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, isActive: e.target.checked }))
                  }
                  disabled={loading}
                  className="peer sr-only"
                />
                <span className="relative inline-block h-6 w-11 rounded-full bg-seller-gray-300 transition peer-checked:bg-seller-emerald-500 peer-disabled:opacity-50">
                  <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
                </span>
              </label>
            </div>
          </div>

          {/* IMAGE FIELD — file upload OR URL */}
          <div className="rounded-xl border border-seller-border bg-seller-surface-soft p-4">
            <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-seller-navy">
              Image
            </label>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <label
                className={cx(
                  "flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 text-sm font-semibold transition",
                  hasLocalFile
                    ? "border-seller-emerald-500 bg-seller-emerald-50 text-seller-emerald-700"
                    : "border-seller-border bg-seller-white text-seller-navy hover:bg-seller-surface-hover",
                  loading && "pointer-events-none opacity-60"
                )}
              >
                <Icons.Upload className="h-4 w-4" />
                <span>{hasLocalFile ? "File selected" : "Choose file"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    onPickFile(file);
                    e.target.value = "";
                  }}
                  disabled={loading}
                />
              </label>

              <span className="text-sm font-bold text-seller-muted sm:mx-1">OR</span>

              <div className="relative flex-1">
                <Icons.Image className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-seller-muted" />
                <input
                  type="text"
                  value={form.imageUrl.startsWith("blob:") ? "" : form.imageUrl}
                  onChange={(e) => onTypeImageUrl(e.target.value)}
                  disabled={loading}
                  placeholder="Paste an image URL"
                  className={cx(
                    "h-11 w-full rounded-xl border bg-white pl-9 pr-10 text-sm text-seller-text outline-none focus:ring-2 disabled:opacity-60",
                    errors.imageUrl
                      ? "border-seller-danger-400 focus:ring-seller-danger-200"
                      : "border-seller-border focus:border-seller-gold-500 focus:ring-seller-gold-200"
                  )}
                />
                {(form.imageUrl || form._file) && (
                  <button
                    type="button"
                    onClick={onClearImage}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-seller-muted hover:bg-seller-border hover:text-seller-danger-500"
                    title="Clear image"
                  >
                    <Icons.X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {errors.imageUrl && (
              <p className="mt-2 text-[11px] font-medium text-seller-danger-600">
                {errors.imageUrl}
              </p>
            )}

            {hasLocalFile ? (
              <p className="mt-2 text-[10px] text-seller-muted">
                The file will be uploaded when you save.
              </p>
            ) : (
              <p className="mt-2 text-[10px] text-seller-muted">
                Paste a full HTTP(S) URL or a root-relative path such as{" "}
                <code className="rounded bg-seller-surface-muted px-1">
                  /uploads/categories/…
                </code>
                .
              </p>
            )}

            {form.imageUrl && !errors.imageUrl && (
              <div className="mt-3 flex items-center gap-3 rounded-lg border border-seller-border bg-white p-3 shadow-sm">
                <div className="h-16 w-16 overflow-hidden rounded-lg bg-seller-surface-soft ring-1 ring-seller-border flex items-center justify-center shrink-0">
                  <img
                    src={getImageUrl(form.imageUrl)}
                    alt="Preview"
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      e.currentTarget.src =
                        "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='%23a5a9b1' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3' y='3' width='18' height='18' rx='2' ry='2'%3E%3C/rect%3E%3Ccircle cx='8.5' cy='8.5' r='1.5'%3E%3C/circle%3E%3Cpolyline points='21 15 16 10 5 21'%3E%3C/polyline%3E%3C/svg%3E";
                      e.currentTarget.classList.add("p-4");
                    }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    className={cx(
                      "text-[11px] font-bold flex items-center gap-1",
                      "text-seller-emerald-600"
                    )}
                  >
                    <Icons.CheckCircle className="h-3 w-3" />
                    {hasLocalFile ? "Ready to upload" : "Image Loaded"}
                  </p>
                  <p className="truncate text-[10px] text-seller-muted mt-0.5">
                    {form._file?.name
                      ? form._file.name
                      : getImageUrl(form.imageUrl)}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-seller-border bg-seller-surface-soft p-4 sm:flex-row sm:justify-end sm:p-5">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="inline-flex h-11 items-center justify-center rounded-xl border border-seller-border bg-seller-white px-4 text-sm font-semibold text-seller-text-secondary hover:bg-seller-surface-hover disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="seller-royal-button h-11 gap-2 px-4 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading && <Icons.Spinner className="h-4 w-4" />}
            {mode === "edit" ? "Save changes" : "Create category"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ============================================================================
 * ACTION MENU
 * ==========================================================================*/

function ActionMenu({ items }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const toggleMenu = () => {
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const menuWidth = 192;
      let left = rect.right - menuWidth;
      if (left < 10) left = 10;
      setCoords({ top: rect.bottom + 4, left });
    }
    setOpen(!open);
  };

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (
        buttonRef.current &&
        !buttonRef.current.contains(e.target) &&
        menuRef.current &&
        !menuRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!items.length) return null;

  return (
    <div className="relative inline-block">
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleMenu}
        className="grid h-9 w-9 place-items-center rounded-lg text-seller-text-secondary transition hover:bg-seller-surface-hover"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="More actions"
      >
        <Icons.More className="h-4 w-4" />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ top: coords.top, left: coords.left }}
            className="fixed z-[9999] w-48 origin-top-right overflow-hidden rounded-xl border border-seller-border bg-seller-white shadow-seller-lg animate-seller-pop-in"
          >
            {items.map((item, i) => (
              <button
                key={i}
                role="menuitem"
                type="button"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  if (!item.disabled) item.onClick();
                }}
                className={cx(
                  "flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition",
                  item.disabled
                    ? "cursor-not-allowed opacity-40"
                    : item.danger
                    ? "text-seller-danger-600 hover:bg-seller-danger-50"
                    : "text-seller-text hover:bg-seller-surface-hover"
                )}
              >
                {item.icon && <span className="shrink-0">{item.icon}</span>}
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}

/* ============================================================================
 * CARD & ROW COMPONENTS
 * ==========================================================================*/

function CategoryTableRow({
  category,
  index,
  fullPath,
  onEdit,
  onDelete,
  onRestore,
  onToggleActive,
  onHardDelete,
  onUnlock,
}) {
  const isDeleted = Boolean(category.deleted_at);
  const isLocked = categoryIsLocked(category);
  const isActive = categoryIsActive(category);

  const menu = [];
  if (!isDeleted) {
    menu.push({
      label: isActive ? "Deactivate" : "Activate",
      icon: <Icons.Power className="h-4 w-4" />,
      onClick: () => onToggleActive(category),
    });
    if (isLocked)
      menu.push({
        label: "Unlock",
        icon: <Icons.Unlock className="h-4 w-4" />,
        onClick: () => onUnlock(category),
      });
    menu.push({
      label: "Soft delete",
      icon: <Icons.Trash className="h-4 w-4" />,
      danger: true,
      onClick: () => onDelete(category),
    });
  } else {
    menu.push({
      label: "Restore",
      icon: <Icons.Undo className="h-4 w-4" />,
      onClick: () => onRestore(category),
    });
  }
  menu.push({
    label: "Hard delete",
    icon: <Icons.Alert className="h-4 w-4" />,
    danger: true,
    onClick: () => onHardDelete(category),
  });

  return (
    <tr
      className="group border-b border-seller-border-light transition-colors hover:bg-seller-surface-soft animate-seller-row-reveal"
      style={{ animationDelay: `${Math.min(index, 20) * 35}ms` }}
    >
      <td className="px-3 py-3 text-xs font-mono text-seller-muted tabular-nums sm:px-4">
        {category.order ?? index}
      </td>
      <td className="px-3 py-3 sm:px-4">
        <div className="flex items-center gap-3">
          <span
            className={cx(
              "grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full text-xs font-bold",
              isDeleted
                ? "bg-seller-danger-50 text-seller-danger-700"
                : "bg-seller-navy text-seller-gold"
            )}
          >
            {category.image ? (
              <img
                src={getImageUrl(category.image)}
                alt=""
                className="h-full w-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            ) : (
              getInitials(category.name)
            )}
          </span>
          <div className="min-w-0">
            <p
              className={cx(
                "truncate text-sm font-semibold",
                isDeleted ? "text-seller-muted line-through" : "text-seller-text"
              )}
            >
              {category.name}
            </p>
            <div className="mt-0.5 flex items-center gap-2">
              <p className="truncate text-[11px] text-seller-muted">
                /{slugify(category.name)}
              </p>
              <LevelBadge
                level={category.level}
                levelLabel={category.levelLabel}
              />
            </div>
          </div>
        </div>
      </td>
      <td className="hidden px-3 py-3 sm:px-4 md:table-cell">
        <StatusBadge category={category} />
      </td>
      <td className="hidden px-3 py-3 text-xs text-seller-muted sm:px-4 lg:table-cell">
        {category.parentId ? (
          <span className="truncate block max-w-[200px]" title={fullPath}>
            {fullPath}
          </span>
        ) : (
          <span className="text-seller-text-secondary">Root</span>
        )}
      </td>
      <td className="hidden px-3 py-3 text-xs text-seller-muted tabular-nums sm:px-4 lg:table-cell">
        {formatRelativeTime(category.updated_at || category.created_at)}
      </td>
      <td className="px-3 py-3 text-right sm:px-4">
        <div className="flex items-center justify-end gap-1">
          {!isDeleted && (
            <button
              type="button"
              onClick={() => onEdit(category)}
              className="grid h-9 w-9 place-items-center rounded-lg text-seller-text-secondary transition hover:bg-seller-surface-hover hover:text-seller-navy"
              aria-label={`Edit ${category.name}`}
              title="Edit"
            >
              <Icons.Edit className="h-4 w-4" />
            </button>
          )}
          <ActionMenu items={menu} />
        </div>
      </td>
    </tr>
  );
}

function CategoryCard({
  category,
  index,
  fullPath,
  onEdit,
  onDelete,
  onRestore,
  onToggleActive,
  onHardDelete,
  onUnlock,
}) {
  const isDeleted = Boolean(category.deleted_at);
  const isLocked = categoryIsLocked(category);
  const isActive = categoryIsActive(category);

  const menu = [];
  if (!isDeleted) {
    menu.push({
      label: isActive ? "Deactivate" : "Activate",
      icon: <Icons.Power className="h-4 w-4" />,
      onClick: () => onToggleActive(category),
    });
    if (isLocked)
      menu.push({
        label: "Unlock",
        icon: <Icons.Unlock className="h-4 w-4" />,
        onClick: () => onUnlock(category),
      });
    menu.push({
      label: "Soft delete",
      icon: <Icons.Trash className="h-4 w-4" />,
      danger: true,
      onClick: () => onDelete(category),
    });
  } else {
    menu.push({
      label: "Restore",
      icon: <Icons.Undo className="h-4 w-4" />,
      onClick: () => onRestore(category),
    });
  }
  menu.push({
    label: "Hard delete",
    icon: <Icons.Alert className="h-4 w-4" />,
    danger: true,
    onClick: () => onHardDelete(category),
  });

  return (
    <div
      className="seller-royal-card flex items-start gap-3 p-3 animate-seller-card-in relative"
      style={{ animationDelay: `${Math.min(index, 12) * 45}ms` }}
    >
      <span
        className={cx(
          "grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full text-sm font-bold",
          isDeleted
            ? "bg-seller-danger-50 text-seller-danger-700"
            : "bg-seller-navy text-seller-gold"
        )}
      >
        {category.image ? (
          <img
            src={getImageUrl(category.image)}
            alt=""
            className="h-full w-full object-cover"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        ) : (
          getInitials(category.name)
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p
              className={cx(
                "truncate text-sm font-bold",
                isDeleted ? "text-seller-muted line-through" : "text-seller-text"
              )}
            >
              {category.name}
            </p>
            <div className="mt-0.5 flex items-center gap-2">
              <p className="truncate text-[11px] text-seller-muted">
                /{slugify(category.name)}
              </p>
              <LevelBadge
                level={category.level}
                levelLabel={category.levelLabel}
              />
            </div>
          </div>
          <ActionMenu items={menu} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <StatusBadge category={category} />
          {category.parentId && (
            <span className="text-[11px] text-seller-muted truncate max-w-[150px]">
              · {fullPath}
            </span>
          )}
          <span className="text-[11px] text-seller-muted">
            · Order {category.order ?? index}
          </span>
        </div>
        {!isDeleted && (
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => onEdit(category)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-seller-sapphire-600 hover:underline"
            >
              <Icons.Edit className="h-3 w-3" /> Edit
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * PAGINATION & EMPTY STATES
 * ==========================================================================*/

function Pagination({ meta, onPageChange, onLimitChange }) {
  const { page, limit, total, totalPages } = meta;
  if (!total) return null;
  const pages = Math.max(1, totalPages || Math.ceil(total / limit) || 1);

  const windowArr = useMemo(() => {
    const out = [];
    const radius = 1;
    const from = Math.max(1, page - radius);
    const to = Math.min(pages, page + radius);
    for (let i = from; i <= to; i += 1) out.push(i);
    return out;
  }, [page, pages]);

  return (
    <div className="flex flex-col gap-3 border-t border-seller-border bg-seller-surface-soft/50 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
      <div className="flex items-center justify-between gap-2 text-xs text-seller-muted sm:justify-start">
        <span>
          <strong className="text-seller-navy">{total.toLocaleString()}</strong>{" "}
          total
        </span>
        <span className="hidden sm:inline">·</span>
        <span className="hidden sm:inline">Page</span>
        <select
          value={limit}
          onChange={(e) => onLimitChange(Number(e.target.value))}
          className="ml-1 h-8 rounded-lg border border-seller-border bg-seller-white px-2 text-xs text-seller-text outline-none focus:border-seller-gold-500 focus:ring-2 focus:ring-seller-gold-200"
        >
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n} / page
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center justify-center gap-1 sm:justify-end">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="grid h-9 w-9 place-items-center rounded-lg text-seller-text-secondary hover:bg-seller-surface-hover disabled:opacity-30"
          aria-label="Previous page"
        >
          <Icons.ChevronRight className="h-4 w-4 rotate-180" />
        </button>
        {windowArr[0] > 1 && (
          <>
            <button
              type="button"
              onClick={() => onPageChange(1)}
              className="hidden h-9 min-w-9 items-center justify-center rounded-lg px-2 text-xs font-semibold text-seller-text-secondary hover:bg-seller-surface-hover sm:inline-flex"
            >
              1
            </button>
            {windowArr[0] > 2 && (
              <span className="px-1 text-seller-muted">…</span>
            )}
          </>
        )}
        {windowArr.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onPageChange(n)}
            className={cx(
              "inline-flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-xs font-semibold transition",
              n === page
                ? "bg-seller-navy text-white shadow-seller-sm"
                : "text-seller-text-secondary hover:bg-seller-surface-hover"
            )}
            aria-current={n === page ? "page" : undefined}
          >
            {n}
          </button>
        ))}
        {windowArr[windowArr.length - 1] < pages && (
          <>
            {windowArr[windowArr.length - 1] < pages - 1 && (
              <span className="px-1 text-seller-muted">…</span>
            )}
            <button
              type="button"
              onClick={() => onPageChange(pages)}
              className="hidden h-9 min-w-9 items-center justify-center rounded-lg px-2 text-xs font-semibold text-seller-text-secondary hover:bg-seller-surface-hover sm:inline-flex"
            >
              {pages}
            </button>
          </>
        )}
        <button
          type="button"
          disabled={page >= pages}
          onClick={() => onPageChange(page + 1)}
          className="grid h-9 w-9 place-items-center rounded-lg text-seller-text-secondary hover:bg-seller-surface-hover disabled:opacity-30"
          aria-label="Next page"
        >
          <Icons.ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function EmptyState({ hasFilters, onCreate, onReset }) {
  return (
    <div className="flex flex-col items-center gap-4 px-6 py-16 text-center animate-seller-fade-up">
      <span className="grid h-20 w-20 place-items-center rounded-full bg-seller-gold-soft/40 text-seller-gold-700 ring-4 ring-seller-gold-soft/40 animate-seller-pulse-soft">
        <Icons.Layers className="h-9 w-9" />
      </span>
      <div>
        <h3 className="text-lg font-bold text-seller-navy">
          {hasFilters
            ? "No categories match your filters"
            : "No categories yet"}
        </h3>
        <p className="mt-1 max-w-md text-sm text-seller-muted">
          {hasFilters
            ? "Try clearing your filters to see all categories."
            : "Create your first category to start organizing products."}
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        {hasFilters && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-seller-border bg-seller-white px-4 text-sm font-semibold text-seller-text-secondary hover:bg-seller-surface-hover"
          >
            <Icons.Refresh className="h-4 w-4" /> Clear filters
          </button>
        )}
        <button
          type="button"
          onClick={onCreate}
          className="seller-gold-button h-10 gap-2 px-4"
        >
          <Icons.Plus className="h-4 w-4" /> Create category
        </button>
      </div>
    </div>
  );
}

function SkeletonRow() {
  return (
    <div className="flex items-center gap-3 border-b border-seller-border-light px-3 py-3 last:border-none sm:px-4">
      <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-seller-surface-muted" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="h-3 w-2/3 animate-pulse rounded bg-seller-surface-muted" />
        <div className="h-2.5 w-1/3 animate-pulse rounded bg-seller-surface-muted" />
      </div>
      <div className="hidden h-6 w-16 animate-pulse rounded-full bg-seller-surface-muted sm:block" />
    </div>
  );
}

/* ============================================================================
 * TREE VIEW NODE
 * ==========================================================================*/

function CategoryTreeNode({
  category,
  level,
  children,
  fullPathLookup,
  onEdit,
  onDelete,
  onRestore,
  onToggleActive,
  onHardDelete,
  onUnlock,
}) {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = children && children.length > 0;
  const isDeleted = Boolean(category.deleted_at);
  const isLocked = categoryIsLocked(category);
  const isActive = categoryIsActive(category);

  const menu = [];
  if (!isDeleted) {
    menu.push({
      label: isActive ? "Deactivate" : "Activate",
      icon: <Icons.Power className="h-4 w-4" />,
      onClick: () => onToggleActive(category),
    });
    if (isLocked)
      menu.push({
        label: "Unlock",
        icon: <Icons.Unlock className="h-4 w-4" />,
        onClick: () => onUnlock(category),
      });
    menu.push({
      label: "Soft delete",
      icon: <Icons.Trash className="h-4 w-4" />,
      danger: true,
      onClick: () => onDelete(category),
    });
  } else {
    menu.push({
      label: "Restore",
      icon: <Icons.Undo className="h-4 w-4" />,
      onClick: () => onRestore(category),
    });
  }
  menu.push({
    label: "Hard delete",
    icon: <Icons.Alert className="h-4 w-4" />,
    danger: true,
    onClick: () => onHardDelete(category),
  });

  return (
    <div className="flex flex-col">
      <div
        className={cx(
          "group flex items-center justify-between border-b border-seller-border-light p-2 sm:px-4 hover:bg-seller-surface-soft transition-colors",
          isDeleted && "opacity-60"
        )}
        style={{ paddingLeft: `${Math.max(0.5, level * 1.5 + 0.5)}rem` }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className={cx(
              "grid h-6 w-6 shrink-0 place-items-center rounded text-seller-muted hover:bg-seller-border",
              !hasChildren && "invisible"
            )}
          >
            {expanded ? (
              <Icons.ChevronDown className="h-4 w-4" />
            ) : (
              <Icons.ChevronRight className="h-4 w-4" />
            )}
          </button>

          <span
            className={cx(
              "grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-lg text-xs font-bold ring-1 ring-seller-border",
              isDeleted
                ? "bg-seller-danger-50 text-seller-danger-700"
                : "bg-seller-white text-seller-navy"
            )}
          >
            {category.image ? (
              <img
                src={getImageUrl(category.image)}
                alt=""
                className="h-full w-full object-cover"
                onError={(e) => {
                  /* FIX: hide broken image so the initials never show
                     as a broken icon in the tree. */
                  e.currentTarget.style.display = "none";
                }}
              />
            ) : (
              getInitials(category.name)
            )}
          </span>

          <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <p
                className={cx(
                  "truncate text-sm font-semibold",
                  isDeleted
                    ? "text-seller-muted line-through"
                    : "text-seller-text"
                )}
              >
                {category.name}
              </p>
              <LevelBadge
                level={category.level}
                levelLabel={category.levelLabel}
              />
            </div>
            <div className="flex items-center gap-2 text-[11px] text-seller-muted">
              <StatusBadge category={category} />
              {category.parentId && (
                <span className="hidden sm:inline truncate max-w-[200px]">
                  · Path: {fullPathLookup.get(String(category.id))}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0 ml-2">
          {!isDeleted && (
            <button
              type="button"
              onClick={() => onEdit(category)}
              className="grid h-8 w-8 place-items-center rounded-lg text-seller-text-secondary hover:bg-seller-border"
            >
              <Icons.Edit className="h-4 w-4" />
            </button>
          )}
          <ActionMenu items={menu} />
        </div>
      </div>

      {expanded && hasChildren && (
        <div className="flex flex-col border-l-2 border-seller-border-light ml-4 sm:ml-6">
          {children.map((child) => (
            <CategoryTreeNode
              key={child.category.id}
              category={child.category}
              level={level + 1}
              children={child.children}
              fullPathLookup={fullPathLookup}
              onEdit={onEdit}
              onDelete={onDelete}
              onRestore={onRestore}
              onToggleActive={onToggleActive}
              onUnlock={onUnlock}
              onHardDelete={onHardDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * MAIN PAGE COMPONENT
 * ==========================================================================*/

export default function SuperAdminCategoriesPage() {
  const dispatch = useDispatch();

  const categories = useSelector(selectCategories);
  const listMeta = useSelector(selectListMeta);
  const filters = useSelector(selectFilters);
  const listStatus = useSelector(selectListStatus);
  const listError = useSelector(selectListError);
  const stats = useSelector(selectCategoryStats);
  const isListLoading = useSelector(selectIsListLoading);
  const isAnyMutating = useSelector(selectIsAnyMutationLoading);
  const mutations = useSelector(selectMutationsState);

  const [searchInput, setSearchInput] = useState(filters.search || "");
  const [showFilters, setShowFilters] = useState(false);
  const [viewMode, setViewMode] = useState("table");

  const [formModal, setFormModal] = useState({
    open: false,
    mode: "create",
    category: null,
  });
  const [confirmModal, setConfirmModal] = useState({
    open: false,
    kind: null,
    category: null,
  });
  const [hardDeleteModal, setHardDeleteModal] = useState({
    open: false,
    category: null,
  });

  /* 🔴 NEW: local state for multipart upload (bypasses redux thunk). */
  const [uploadState, setUploadState] = useState({
    loading: false,
    error: null,
  });

  const toasts = useToasts();
  const showToast = toasts.show;

  const buildParams = useCallback(
    () => ({
      page: listMeta.page,
      limit: listMeta.limit,
      ...(filters.search ? { search: filters.search } : {}),
      ...(filters.status && filters.status !== "all"
        ? { status: filters.status }
        : {}),
      ...(filters.parentId != null
        ? { parentId: filters.parentId === "root" ? "null" : filters.parentId }
        : {}),
      sortBy: filters.sortBy || "order",
      sortOrder: filters.sortOrder || "asc",
      ...(filters.includeDeleted ? { includeDeleted: true } : {}),
    }),
    [listMeta.page, listMeta.limit, filters]
  );

  useEffect(() => {
    dispatch(fetchCategories({ params: buildParams() }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    dispatch,
    listMeta.page,
    listMeta.limit,
    filters.search,
    filters.status,
    filters.parentId,
    filters.sortBy,
    filters.sortOrder,
    filters.includeDeleted,
  ]);

  useEffect(() => {
    if (searchInput === filters.search) return;
    const t = setTimeout(() => dispatch(setFilters({ search: searchInput })), 300);
    return () => clearTimeout(t);
  }, [searchInput, filters.search, dispatch]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (
        hardDeleteModal.open &&
        mutations.hardDelete?.status !== "loading"
      ) {
        setHardDeleteModal({ open: false, category: null });
        return;
      }
      if (confirmModal.open && !isAnyMutating) {
        setConfirmModal({ open: false, kind: null, category: null });
        return;
      }
      if (
        formModal.open &&
        !uploadState.loading &&
        mutations.create?.status !== "loading" &&
        mutations.update?.status !== "loading"
      ) {
        /* 🔴 route through closeForm so uploadState is reset too */
        setFormModal({ open: false, mode: "create", category: null });
        setUploadState({ loading: false, error: null });
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [
    hardDeleteModal.open,
    confirmModal.open,
    formModal.open,
    mutations,
    isAnyMutating,
    uploadState.loading,
  ]);

  useEffect(() => {
    if (mutations.create?.status === "succeeded")
      showToast({ kind: "success", title: "Category created" });
    if (mutations.update?.status === "succeeded")
      showToast({ kind: "success", title: "Category updated" });
    if (mutations.remove?.status === "succeeded")
      showToast({ kind: "success", title: "Category moved to trash" });
    if (mutations.restore?.status === "succeeded")
      showToast({ kind: "success", title: "Category restored" });
    if (mutations.activate?.status === "succeeded")
      showToast({ kind: "success", title: "Category activated" });
    if (mutations.deactivate?.status === "succeeded")
      showToast({ kind: "success", title: "Category deactivated" });
    if (mutations.unlock?.status === "succeeded")
      showToast({ kind: "success", title: "Category unlocked" });
    if (mutations.hardDelete?.status === "succeeded")
      showToast({ kind: "success", title: "Category permanently deleted" });
  }, [
    mutations.create?.status,
    mutations.update?.status,
    mutations.remove?.status,
    mutations.restore?.status,
    mutations.activate?.status,
    mutations.deactivate?.status,
    mutations.unlock?.status,
    mutations.hardDelete?.status,
    showToast,
  ]);

  useEffect(() => {
    const map = [
      ["create", "Could not create category"],
      ["update", "Could not update category"],
      ["remove", "Could not delete category"],
      ["restore", "Could not restore category"],
      ["activate", "Could not activate category"],
      ["deactivate", "Could not deactivate category"],
      ["unlock", "Could not unlock category"],
      ["hardDelete", "Could not hard-delete category"],
      ["reorder", "Could not save reorder"],
    ];
    for (const [key, title] of map) {
      const m = mutations[key];
      if (m?.status === "failed" && m.error) {
        showToast({
          kind: "error",
          title,
          message: m.error.message || "",
          code: m.error.code || "",
        });
      }
    }
  }, [
    mutations.create?.status,
    mutations.update?.status,
    mutations.remove?.status,
    mutations.restore?.status,
    mutations.activate?.status,
    mutations.deactivate?.status,
    mutations.unlock?.status,
    mutations.hardDelete?.status,
    mutations.reorder?.status,
    showToast,
  ]);

  const openCreate = useCallback(() => {
    dispatch(clearError());
    setUploadState({ loading: false, error: null });
    setFormModal({ open: true, mode: "create", category: null });
  }, [dispatch]);

  const openEdit = useCallback(
    (category) => {
      dispatch(clearError());
      setUploadState({ loading: false, error: null });
      setFormModal({ open: true, mode: "edit", category });
    },
    [dispatch]
  );

  const closeForm = useCallback(() => {
    setFormModal({ open: false, mode: "create", category: null });
    setUploadState({ loading: false, error: null });
  }, []);

  /**
   * Send the payload to the backend.
   *
   * • FormData (file upload) → Axios directly, bypassing the
   *   redux thunk. The slice flattens FormData via Object.fromEntries(),
   *   which discards File objects and produces `image: {}` on the
   *   server. Bypassing the thunk guarantees the multipart body
   *   reaches the API intact.
   *
   * • Plain object (URL-only) → redux thunk as before, so the store's
   *   mutation states stay consistent.
   */
  const handleFormSubmit = useCallback(
    async (payload) => {
      /* ---------------- Multipart path ---------------- */
      if (typeof FormData !== "undefined" && payload instanceof FormData) {
        setUploadState({ loading: true, error: null });
        try {
          const isCreate = formModal.mode === "create";
          if (!isCreate && !formModal.category?.id) {
            throw { message: "Missing category id.", code: "MISSING_ID" };
          }
          const url = isCreate
            ? CATEGORIES_ENDPOINT
            : `${CATEGORIES_ENDPOINT}/${encodeURIComponent(
                formModal.category.id
              )}`;
          const method = isCreate ? "POST" : "PATCH";

          const headers = { Accept: "application/json" };
          const token = getAuthToken();
          if (token) headers["Authorization"] = `Bearer ${token}`;

          const response = await axiosRequest(url, {
            method,
            headers,
            body: payload,
            credentials: "include",
          });

          const data = await response.json().catch(() => null);

          if (!response.ok) {
            throw {
              message:
                (data && data.message) ||
                `Upload failed with status ${response.status}`,
              code: (data && data.code) || "UPLOAD_FAILED",
              status: response.status,
            };
          }

          /* Refresh the list — the redux thunk would have done this
             internally, but we bypassed it. */
          dispatch(fetchCategories({ params: buildParams() }));

          showToast({
            kind: "success",
            title: isCreate ? "Category created" : "Category updated",
          });

          await new Promise((r) => setTimeout(r, 450));
          closeForm();
        } catch (e) {
          const message = e?.message || "Upload failed";
          setUploadState({ loading: false, error: message });
          showToast({
            kind: "error",
            title: "Could not save category",
            message,
            code: e?.code || "",
          });
        }
        return;
      }

      /* ---------------- JSON path (redux) ---------------- */
      try {
        if (formModal.mode === "create") {
          await dispatch(createCategory(payload)).unwrap();
        } else if (formModal.category?.id) {
          await dispatch(
            updateCategory({ id: formModal.category.id, payload })
          ).unwrap();
        } else {
          return;
        }
        await new Promise((r) => setTimeout(r, 450));
        closeForm();
      } catch {
        /* already surfaced via mutations.*.error */
      }
    },
    [dispatch, formModal, closeForm, buildParams, showToast]
  );

  const handleRefresh = useCallback(() => {
    dispatch(fetchCategories({ params: buildParams() }));
  }, [dispatch, buildParams]);

  const handleResetFilters = useCallback(() => {
    setSearchInput("");
    dispatch(resetFilters());
    dispatch(clearError());
  }, [dispatch]);

  const askDelete = useCallback(
    (category) => {
      dispatch(clearError());
      setConfirmModal({ open: true, kind: "remove", category });
    },
    [dispatch]
  );

  const askToggleActive = useCallback(
    (category) => {
      dispatch(clearError());
      if (categoryIsActive(category)) {
        setConfirmModal({ open: true, kind: "deactivate", category });
      } else {
        dispatch(activateCategory(category.id))
          .unwrap()
          .catch(() => {});
      }
    },
    [dispatch]
  );

  const handleRestore = useCallback(
    (category) => {
      dispatch(clearError());
      dispatch(restoreCategory(category.id)).unwrap().catch(() => {});
    },
    [dispatch]
  );

  const handleUnlock = useCallback(
    (category) => {
      dispatch(clearError());
      dispatch(unlockCategory(category.id)).unwrap().catch(() => {});
    },
    [dispatch]
  );

  const confirmSubmit = useCallback(async () => {
    const { kind, category } = confirmModal;
    if (!category) return;
    try {
      if (kind === "remove") {
        await dispatch(removeCategory(category.id)).unwrap();
      } else if (kind === "deactivate") {
        await dispatch(deactivateCategory(category.id)).unwrap();
      }
      setConfirmModal({ open: false, kind: null, category: null });
    } catch {
      /* surfaced via mutations.*.error */
    }
  }, [dispatch, confirmModal]);

  const openHardDelete = useCallback(
    (category) => {
      dispatch(clearError());
      setHardDeleteModal({ open: true, category });
    },
    [dispatch]
  );

  const handleHardDelete = useCallback(
    async (payload) => {
      const { category } = hardDeleteModal;
      if (!category) return;
      try {
        await dispatch(hardDeleteCategory({ id: category.id, payload })).unwrap();
        setHardDeleteModal({ open: false, category: null });
      } catch {
        /* surfaced via mutations.hardDelete.error */
      }
    },
    [dispatch, hardDeleteModal]
  );

  const fullPathLookup = useMemo(() => {
    const m = new Map();
    const getPath = (cat) => {
      let path = cat.name;
      let current = cat;
      const seen = new Set();
      while (current.parentId && !seen.has(current.id)) {
        seen.add(current.id);
        const parent = categories.find(
          (c) => String(c.id) === String(current.parentId)
        );
        if (!parent) break;
        path = `${parent.name} > ${path}`;
        current = parent;
      }
      return path;
    };
    for (const c of categories) {
      m.set(String(c.id), getPath(c));
    }
    return m;
  }, [categories]);

  const treeData = useMemo(() => {
    const map = new Map();
    const roots = [];

    for (const cat of categories) {
      map.set(cat.id, { category: cat, children: [] });
    }

    for (const cat of categories) {
      const node = map.get(cat.id);
      if (cat.parentId && map.has(cat.parentId)) {
        map.get(cat.parentId).children.push(node);
      } else {
        roots.push(node);
      }
    }

    const sortNodes = (nodes) => {
      nodes.sort(
        (a, b) => (a.category.order ?? 0) - (b.category.order ?? 0)
      );
      for (const node of nodes) sortNodes(node.children);
    };
    sortNodes(roots);

    return roots;
  }, [categories]);

  const activeFilterCount =
    (filters.search ? 1 : 0) +
    (filters.status && filters.status !== "all" ? 1 : 0) +
    (filters.parentId != null ? 1 : 0) +
    (filters.includeDeleted ? 1 : 0);
  const isEmpty = !isListLoading && categories.length === 0;

  const confirmError =
    (confirmModal.kind === "remove" && mutations.remove?.error?.message) ||
    (confirmModal.kind === "deactivate" &&
      mutations.deactivate?.error?.message) ||
    null;
  const confirmLoading =
    (confirmModal.kind === "remove" &&
      mutations.remove?.status === "loading") ||
    (confirmModal.kind === "deactivate" &&
      mutations.deactivate?.status === "loading");

  /* 🔴 form loading / error combine redux state + uploadState */
  const formLoading =
    (formModal.mode === "create" && mutations.create?.status === "loading") ||
    (formModal.mode === "edit" && mutations.update?.status === "loading") ||
    uploadState.loading;

  const formError =
    (formModal.mode === "create" && mutations.create?.error?.message) ||
    (formModal.mode === "edit" && mutations.update?.error?.message) ||
    uploadState.error ||
    null;

  const hdError = mutations.hardDelete?.error?.message || null;
  const hdLoading = mutations.hardDelete?.status === "loading";

  return (
    <div className="min-h-screen bg-seller-cream animate-seller-fade-in">
      <div className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-5 sm:py-6 lg:px-8">
        <header className="mb-4 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-seller-gold-700">
              <Icons.Folder className="h-3.5 w-3.5" />
              <span>Super Admin</span>
              <span className="text-seller-border-dark">/</span>
              <span className="text-seller-muted">Catalog</span>
            </div>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-seller-navy sm:text-3xl">
              Categories
            </h1>
            <p className="mt-0.5 text-sm text-seller-muted">
              Organize products into a hierarchical catalog.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isListLoading}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-seller-border bg-seller-white px-3 text-sm font-semibold text-seller-text-secondary transition hover:bg-seller-surface-hover disabled:opacity-50 sm:px-4"
              title="Refresh"
            >
              <Icons.Refresh
                className={cx("h-4 w-4", isListLoading && "animate-spin")}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="seller-royal-button h-10 gap-2 px-3 sm:px-4"
            >
              <Icons.Plus className="h-4 w-4" />
              <span className="hidden sm:inline">New category</span>
              <span className="sm:hidden">New</span>
            </button>
          </div>
        </header>

        <div className="mb-4 grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
          <StatCard
            label="Total"
            value={listMeta.total ?? stats.total ?? 0}
            icon={<Icons.Layers className="h-5 w-5" />}
            accent="navy"
            delay={0}
          />
          <StatCard
            label="Active"
            value={stats.active ?? 0}
            icon={<Icons.CheckCircle className="h-5 w-5" />}
            accent="emerald"
            delay={60}
          />
          <StatCard
            label="Inactive"
            value={stats.inactive ?? 0}
            icon={<Icons.Pause className="h-5 w-5" />}
            accent="gold"
            delay={120}
          />
          <StatCard
            label="Deleted"
            value={stats.deleted ?? 0}
            icon={<Icons.Trash className="h-5 w-5" />}
            accent="danger"
            delay={180}
          />
        </div>

        <div className="seller-royal-card mb-3 p-3 sm:p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Icons.Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-seller-muted" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search categories…"
                className="h-10 w-full rounded-xl border border-seller-border bg-seller-white pl-9 pr-3 text-sm text-seller-text outline-none focus:border-seller-gold-500 focus:ring-2 focus:ring-seller-gold-200"
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden sm:flex items-center rounded-xl border border-seller-border bg-seller-white p-1">
                <button
                  onClick={() => setViewMode("table")}
                  className={cx(
                    "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition",
                    viewMode === "table"
                      ? "bg-seller-navy text-white shadow-sm"
                      : "text-seller-text-secondary hover:bg-seller-surface-hover"
                  )}
                >
                  <Icons.List className="h-3.5 w-3.5" /> Table
                </button>
                <button
                  onClick={() => setViewMode("tree")}
                  className={cx(
                    "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition",
                    viewMode === "tree"
                      ? "bg-seller-navy text-white shadow-sm"
                      : "text-seller-text-secondary hover:bg-seller-surface-hover"
                  )}
                >
                  <Icons.Network className="h-3.5 w-3.5" /> Tree
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                className={cx(
                  "inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition sm:hidden",
                  activeFilterCount > 0
                    ? "border-seller-gold-500 bg-seller-gold-50 text-seller-gold-800"
                    : "border-seller-border bg-seller-white text-seller-text-secondary hover:bg-seller-surface-hover"
                )}
              >
                <Icons.Filter className="h-4 w-4" /> Filters
                {activeFilterCount > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-seller-gold-500 px-1 text-[10px] font-bold text-white">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              <div className="hidden items-center gap-2 sm:flex">
                <select
                  value={filters.status}
                  onChange={(e) =>
                    dispatch(setFilters({ status: e.target.value }))
                  }
                  className="h-10 rounded-xl border border-seller-border bg-seller-white px-3 text-sm text-seller-text outline-none focus:border-seller-gold-500 focus:ring-2 focus:ring-seller-gold-200"
                >
                  {STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <select
                  value={`${filters.sortBy || "order"}:${
                    filters.sortOrder || "asc"
                  }`}
                  onChange={(e) => {
                    const [sortBy, sortOrder] = e.target.value.split(":");
                    dispatch(setFilters({ sortBy, sortOrder }));
                  }}
                  className="h-10 rounded-xl border border-seller-border bg-seller-white px-3 text-sm text-seller-text outline-none focus:border-seller-gold-500 focus:ring-2 focus:ring-seller-gold-200"
                >
                  {SORT_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex h-10 items-center gap-1 rounded-xl border border-seller-border bg-seller-white px-3 text-xs font-semibold text-seller-muted hover:bg-seller-surface-hover"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          {showFilters && (
            <div className="mt-3 grid gap-2 border-t border-seller-border-light pt-3 sm:hidden">
              <select
                value={filters.status}
                onChange={(e) =>
                  dispatch(setFilters({ status: e.target.value }))
                }
                className="h-10 rounded-xl border border-seller-border bg-seller-white px-3 text-sm text-seller-text outline-none focus:border-seller-gold-500 focus:ring-2 focus:ring-seller-gold-200"
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <select
                value={`${filters.sortBy || "order"}:${
                  filters.sortOrder || "asc"
                }`}
                onChange={(e) => {
                  const [sortBy, sortOrder] = e.target.value.split(":");
                  dispatch(setFilters({ sortBy, sortOrder }));
                }}
                className="h-10 rounded-xl border border-seller-border bg-seller-white px-3 text-sm text-seller-text outline-none focus:border-seller-gold-500 focus:ring-2 focus:ring-seller-gold-200"
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-seller-border bg-seller-white px-3 text-xs font-semibold text-seller-muted hover:bg-seller-surface-hover"
                >
                  Clear all filters
                </button>
              )}
            </div>
          )}
        </div>

        {listStatus === "failed" && listError && (
          <div className="mb-3 flex items-start gap-3 rounded-xl border border-seller-danger-200 bg-seller-danger-50 p-3 text-seller-danger-700 animate-seller-alert">
            <Icons.Alert className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {listError.message || "Failed to load categories."}
              </p>
              {listError.code && (
                <p className="mt-0.5 text-[11px] opacity-80">
                  Code: {listError.code}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              className="shrink-0 rounded-md bg-seller-danger-600 px-3 py-1 text-xs font-semibold text-white hover:bg-seller-danger-700"
            >
              Retry
            </button>
          </div>
        )}

        <div className="seller-royal-card overflow-visible min-h-[400px]">
          {isListLoading && categories.length === 0 && (
            <div>
              {Array.from({ length: 6 }).map((_, i) => (
                <SkeletonRow key={i} />
              ))}
            </div>
          )}
          {isEmpty && (
            <EmptyState
              hasFilters={activeFilterCount > 0}
              onCreate={openCreate}
              onReset={handleResetFilters}
            />
          )}

          {!isEmpty && categories.length > 0 && viewMode === "table" && (
            <>
              <div className="hidden md:block">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead className="bg-seller-surface-muted/60">
                      <tr className="text-[11px] uppercase tracking-wider text-seller-muted">
                        <th className="w-16 px-3 py-2.5 font-semibold sm:px-4">
                          Order
                        </th>
                        <th className="px-3 py-2.5 font-semibold sm:px-4">
                          Category
                        </th>
                        <th className="w-28 px-3 py-2.5 font-semibold sm:px-4">
                          Status
                        </th>
                        <th className="hidden w-48 px-3 py-2.5 font-semibold sm:px-4 lg:table-cell">
                          Path
                        </th>
                        <th className="hidden w-32 px-3 py-2.5 font-semibold sm:px-4 lg:table-cell">
                          Updated
                        </th>
                        <th className="w-24 px-3 py-2.5 text-right font-semibold sm:px-4">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {categories.map((cat, idx) => (
                        <CategoryTableRow
                          key={cat.id}
                          category={cat}
                          index={idx}
                          fullPath={
                            cat.parentId
                              ? fullPathLookup.get(String(cat.id))
                              : null
                          }
                          onEdit={openEdit}
                          onDelete={askDelete}
                          onRestore={handleRestore}
                          onToggleActive={askToggleActive}
                          onUnlock={handleUnlock}
                          onHardDelete={openHardDelete}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-2 p-3 md:hidden">
                {categories.map((cat, idx) => (
                  <CategoryCard
                    key={cat.id}
                    category={cat}
                    index={idx}
                    fullPath={
                      cat.parentId ? fullPathLookup.get(String(cat.id)) : null
                    }
                    onEdit={openEdit}
                    onDelete={askDelete}
                    onRestore={handleRestore}
                    onToggleActive={askToggleActive}
                    onUnlock={handleUnlock}
                    onHardDelete={openHardDelete}
                  />
                ))}
              </div>
            </>
          )}

          {!isEmpty && categories.length > 0 && viewMode === "tree" && (
            <div className="p-2 sm:p-4">
              {treeData.map((node) => (
                <CategoryTreeNode
                  key={node.category.id}
                  category={node.category}
                  level={0}
                  children={node.children}
                  fullPathLookup={fullPathLookup}
                  onEdit={openEdit}
                  onDelete={askDelete}
                  onRestore={handleRestore}
                  onToggleActive={askToggleActive}
                  onUnlock={handleUnlock}
                  onHardDelete={openHardDelete}
                />
              ))}
            </div>
          )}

          {!isEmpty && categories.length > 0 && (
            <Pagination
              meta={listMeta}
              onPageChange={(p) => dispatch(setPage(p))}
              onLimitChange={(n) => dispatch(setLimit(n))}
            />
          )}
        </div>
        <div className="h-24 md:h-6" />
      </div>

      <button
        type="button"
        onClick={openCreate}
        className="fixed bottom-5 right-5 z-40 grid h-14 w-14 place-items-center rounded-full bg-seller-gold text-seller-navy-deep shadow-seller-gold-lg transition hover:scale-105 active:scale-95 md:hidden animate-seller-pop-in"
        aria-label="Create category"
      >
        <Icons.Plus className="h-6 w-6" strokeWidth={2.5} />
      </button>

      <CategoryFormModal
        open={formModal.open}
        mode={formModal.mode}
        initial={formModal.category}
        categories={categories}
        loading={formLoading}
        error={formError}
        onClose={closeForm}
        onSubmit={handleFormSubmit}
      />

      <ConfirmDialog
        open={confirmModal.open}
        title={
          confirmModal.kind === "remove"
            ? "Soft-delete this category?"
            : "Deactivate this category?"
        }
        message={
          confirmModal.kind === "remove"
            ? `"${confirmModal.category?.name}" will be moved to trash. You can restore it later.`
            : `"${confirmModal.category?.name}" will be hidden from the storefront.`
        }
        confirmLabel={confirmModal.kind === "remove" ? "Move to trash" : "Deactivate"}
        variant="danger"
        loading={Boolean(confirmLoading)}
        error={confirmError}
        onCancel={() => setConfirmModal({ open: false, kind: null, category: null })}
        onConfirm={confirmSubmit}
      />

      <HardDeleteDialog
        open={hardDeleteModal.open}
        category={hardDeleteModal.category}
        loading={hdLoading}
        error={hdError}
        onCancel={() => setHardDeleteModal({ open: false, category: null })}
        onConfirm={handleHardDelete}
      />

      <ToastStack toasts={toasts.toasts} onDismiss={toasts.dismiss} />
    </div>
  );
}