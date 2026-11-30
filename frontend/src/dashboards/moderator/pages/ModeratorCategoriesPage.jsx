// src/pages/moderator/categories/ModeratorCategoriesPage.jsx
"use strict";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";

import {
  fetchCategories,
  fetchDeletedCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  restoreCategory,
  performAdminAction,
  selectCategories,
  selectCategoriesStatus,
  selectCategoriesError,
  selectPagination,
  selectDeletedCategories,
  selectDeletedStatus,
  selectDeletedError,
  canMutateCategory,
  canPerformAdminAction,
  canViewDeletedCategories,
  isModeratorRole,
  clearCreateError,
  clearUpdateError,
  clearRemoveError,
  clearActionError,
} from "../../../redux/moderator/slices/moderatorCategorySlice.js";

import {
  hydrateModeratorAuth,
  selectIsModeratorAuthenticated,
  selectModerator,
  selectModeratorAuthStatus,
  selectModeratorHydrated,
  selectModeratorId,
  selectModeratorToken,
  selectModeratorUserId,
} from "../../../redux/moderator/slices/moderatorAuthSlice";

// 🔴 FIX: Corrected import path to match the actual file location
import moderatorCategoryApi from "../../../api/moderator/moderatorCategoryApi.js";

/* =========================================================
   ICONS
========================================================= */

const Ic = {
  ChevronDown: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <path d="M5 8l5 5 5-5" />
    </svg>
  ),
  ChevronRight: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <path d="M8 5l5 5-5 5" />
    </svg>
  ),
  ChevronLeft: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <path d="M12 5l-5 5 5 5" />
    </svg>
  ),
  Plus: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <path d="M10 4v12M4 10h12" />
    </svg>
  ),
  Edit: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <path d="M14.5 3.5l2 2L7 15H5v-2z" />
    </svg>
  ),
  Trash: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <path d="M3 5h14M8 3v2M12 3v2M6 5l1 11h6l1-11" />
    </svg>
  ),
  Lock: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <rect x="4" y="9" width="12" height="8" rx="1.5" />
      <path d="M7 9V6a3 3 0 016 0v3" />
    </svg>
  ),
  Unlock: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <rect x="4" y="9" width="12" height="8" rx="1.5" />
      <path d="M7 9V6a3 3 0 015.8-1" />
    </svg>
  ),
  Power: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <path d="M10 3v6" />
      <path d="M6 5.5a6 6 0 108 0" />
    </svg>
  ),
  Refresh: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <path d="M16 8a6 6 0 10-1.5 6" />
      <path d="M16 3v5h-5" />
    </svg>
  ),
  Search: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <circle cx="9" cy="9" r="5" />
      <path d="M13 13l4 4" />
    </svg>
  ),
  X: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <path d="M5 5l10 10M15 5L5 15" />
    </svg>
  ),
  Check: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.25"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <path d="M4 10l4 4 8-8" />
    </svg>
  ),
  Alert: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <path d="M10 3l8 14H2L10 3z" />
      <path d="M10 8v4M10 14h.01" />
    </svg>
  ),
  Folder: (p) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-5 h-5"}>
      <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
    </svg>
  ),
  Image: (p) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-5 h-5"}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="1.5" />
      <path d="M3 17l5-5 4 4 3-3 6 6" />
    </svg>
  ),
  Restore: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <path d="M4 10a6 6 0 116 6" />
      <path d="M4 5v5h5" />
    </svg>
  ),
  Shield: (p) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-6 h-6"}>
      <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  ),
  Tree: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <path d="M5 3v14M5 7h5M5 11h5M5 15h5" />
      <rect x="11" y="5" width="6" height="4" rx="1" />
      <rect x="11" y="9" width="6" height="4" rx="1" />
      <rect x="11" y="13" width="6" height="4" rx="1" />
    </svg>
  ),
  Table: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <rect x="3" y="4" width="14" height="12" rx="1.5" />
      <path d="M3 8h14M3 12h14M8 4v12M13 4v12" />
    </svg>
  ),
  Grid: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <rect x="3" y="3" width="6" height="6" rx="1" />
      <rect x="11" y="3" width="6" height="6" rx="1" />
      <rect x="3" y="11" width="6" height="6" rx="1" />
      <rect x="11" y="11" width="6" height="6" rx="1" />
    </svg>
  ),
  Layers: (p) => (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75"
      strokeLinecap="round" strokeLinejoin="round" className={p.className || "w-4 h-4"}>
      <path d="M10 3l7 4-7 4-7-4 7-4z" />
      <path d="M3 10l7 4 7-4" />
      <path d="M3 14l7 4 7-4" />
    </svg>
  ),
};

/* =========================================================
   CONSTANTS / HELPERS
========================================================= */

const STATUS = Object.freeze({
  IDLE: "idle",
  LOADING: "loading",
  SUCCEEDED: "succeeded",
  FAILED: "failed",
});

const PAST_TENSE = Object.freeze({
  lock: "locked",
  unlock: "unlocked",
  activate: "activated",
  deactivate: "deactivated",
  restore: "restored",
});

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];
const MODERATOR_LOGIN_PATH = "/moderator/login";

const LEVEL_TABS = [
  { id: "all", label: "All", short: "All" },
  { id: "root", label: "Categories", short: "Root" },
  { id: "sub", label: "Subcategories", short: "Sub" },
  { id: "subsub", label: "Sub-subcategories", short: "Sub-sub" },
];

/** API `level` → numeric depth. Accepts number or string. */
const readLevel = (item) => {
  const n = Number(item?.level);
  return Number.isFinite(n) ? n : 0;
};

const LEVEL_LABEL = {
  0: "Category",
  1: "Subcategory",
  2: "Sub-subcategory",
};

const levelDisplayLabel = (item) => {
  const lvl = readLevel(item);
  return LEVEL_LABEL[lvl] || `Level ${lvl}`;
};

const trim = (s) => (typeof s === "string" ? s.trim() : "");
const cx = (...xs) => xs.filter(Boolean).join(" ");

const formatDate = (value) => {
  if (!value) return "";
  try {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
};

function useActor() {
  const moderator = useSelector(selectModerator);
  const moderatorId = useSelector(selectModeratorId);
  const userId = useSelector(selectModeratorUserId);

  const id = moderator?.id || moderator?._id || moderatorId || userId || null;
  const role = moderator?.role || "";

  return useMemo(() => ({ id, role }), [id, role]);
}

/* ---------------------------------------------------------
   Flat → Tree
--------------------------------------------------------- */

function buildTreeFromFlat(items) {
  const list = Array.isArray(items) ? items : [];
  const byId = new Map();
  for (const it of list) {
    if (!it || !it.id) continue;
    byId.set(it.id, { ...it, subcategories: [] });
  }
  const roots = [];
  for (const it of list) {
    if (!it || !it.id) continue;
    const node = byId.get(it.id);
    if (it.parentId && byId.has(it.parentId)) {
      byId.get(it.parentId).subcategories.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

/* ---------------------------------------------------------
   Flat → Path map
--------------------------------------------------------- */

function buildPathMap(items) {
  const list = Array.isArray(items) ? items : [];
  const byId = new Map();
  for (const it of list) {
    if (it && it.id) byId.set(it.id, it);
  }
  const result = new Map();
  for (const it of list) {
    if (!it || !it.id) continue;
    const segments = [];
    let cur = it;
    const visited = new Set();
    let truncated = false;
    while (cur) {
      if (visited.has(cur.id)) {
        truncated = true;
        break;
      }
      visited.add(cur.id);
      segments.unshift(cur.name);
      if (!cur.parentId) break;
      const parent = byId.get(cur.parentId);
      if (!parent) {
        truncated = true;
        break;
      }
      cur = parent;
    }
    result.set(it.id, { segments, truncated });
  }
  return result;
}

const pathFromMap = (pathMap, item) => {
  const p = pathMap?.get?.(item?.id);
  if (!p) return { parentSegments: [], full: [item?.name].filter(Boolean), truncated: false };
  return {
    parentSegments: p.segments.slice(0, -1),
    full: p.segments,
    truncated: p.truncated,
  };
};

/* =========================================================
   FOCUS TRAP
========================================================= */

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function useFocusTrap(ref, active) {
  useEffect(() => {
    if (!active || !ref.current) return;
    const el = ref.current;
    const previouslyFocused = document.activeElement;

    const getFocusable = () =>
      Array.from(el.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
        (n) => n.offsetParent !== null || n === document.activeElement
      );

    const onKey = (e) => {
      if (e.key !== "Tab") return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        e.preventDefault();
        el.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    el.addEventListener("keydown", onKey);
    return () => {
      el.removeEventListener("keydown", onKey);
      if (previouslyFocused instanceof HTMLElement) {
        try {
          previouslyFocused.focus();
        } catch {
          /* ignore */
        }
      }
    };
  }, [ref, active]);
}

/* =========================================================
   TOASTS
========================================================= */

let _toastSeq = 0;

function useToast() {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const t = timersRef.current.get(id);
    if (t) {
      clearTimeout(t);
      timersRef.current.delete(id);
    }
  }, []);

  const addToast = useCallback(
    (type, message, durationMs = 4000) => {
      const id = ++_toastSeq;
      setToasts((prev) => [...prev, { id, type, message }]);
      timersRef.current.set(
        id,
        setTimeout(() => removeToast(id), durationMs)
      );
      return id;
    },
    [removeToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
    };
  }, []);

  return { toasts, addToast, removeToast };
}

const TOAST_STYLES = {
  success: "bg-seller-emerald-600 text-white",
  error: "bg-seller-burgundy-600 text-white",
  info: "bg-seller-navy text-white",
};

function ToastStack({ toasts, onDismiss }) {
  if (!toasts.length) return null;
  return (
    <div
      className="fixed bottom-4 right-4 z-toast flex max-w-[calc(100vw-2rem)] flex-col gap-2 seller-safe-bottom sm:bottom-6 sm:right-6 sm:max-w-sm"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cx(
            "animate-seller-fade-left flex items-start gap-3 rounded-seller-md px-4 py-3 shadow-seller-md",
            TOAST_STYLES[t.type] || TOAST_STYLES.info
          )}
        >
          <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/20">
            {t.type === "success" ? (
              <Ic.Check className="h-3 w-3" />
            ) : t.type === "error" ? (
              <Ic.Alert className="h-3 w-3" />
            ) : (
              <span className="text-[10px] font-bold">i</span>
            )}
          </span>
          <span className="flex-1 text-sm leading-snug">{t.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Dismiss"
            className="-mr-1 rounded p-1 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Ic.X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

/* =========================================================
   MODAL SHELL
========================================================= */

function Modal({ title, onClose, children, footer, size = "md", dismissible = true }) {
  const bodyRef = useRef(null);
  const panelRef = useRef(null);

  useFocusTrap(panelRef, true);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && dismissible) onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, dismissible]);

  useEffect(() => {
    const first = bodyRef.current?.querySelector(
      "input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]):not([data-close])"
    );
    first?.focus();
  }, []);

  const sizes = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl" };

  return (
    <div
      className="fixed inset-0 z-modal flex items-end justify-center bg-seller-navy/40 p-0 backdrop-blur-sm sm:items-center sm:p-4 animate-seller-fade-in"
      onMouseDown={(e) =>
        dismissible && e.target === e.currentTarget && onClose()
      }
    >
      <div
        ref={panelRef}
        className={cx(
          "animate-seller-modal-in flex w-full flex-col overflow-hidden rounded-t-seller-lg bg-seller-surface shadow-seller-modal sm:rounded-seller-lg",
          sizes[size]
        )}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ maxHeight: "92vh" }}
        tabIndex={-1}
      >
        <header className="flex items-center justify-between gap-3 border-b border-seller-border px-4 py-3 sm:px-6 sm:py-4">
          <h2 className="text-sm font-semibold text-seller-text sm:text-base">{title}</h2>
          {dismissible ? (
            <button
              type="button"
              data-close
              onClick={onClose}
              aria-label="Close"
              className="rounded-seller-sm p-1.5 text-seller-muted transition-colors hover:bg-seller-surface-hover hover:text-seller-text"
            >
              <Ic.X className="h-4 w-4" />
            </button>
          ) : null}
        </header>
        <div
          ref={bodyRef}
          className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5"
        >
          {children}
        </div>
        {footer ? (
          <footer className="flex flex-col-reverse gap-2 border-t border-seller-border bg-seller-surface-soft px-4 py-3 seller-safe-bottom sm:flex-row sm:justify-end sm:px-6 sm:py-4">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>
  );
}

/* =========================================================
   BUTTONS
========================================================= */

const btnBase =
  "inline-flex items-center justify-center gap-1.5 rounded-seller-sm border font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold/40 disabled:cursor-not-allowed disabled:opacity-50";

const btn = {
  sm: "px-2.5 py-1.5 text-xs sm:px-3 sm:py-1.5 sm:text-[13px] min-h-[34px]",
  md: "px-3 py-2 text-sm min-h-[40px] sm:px-4",
  primary: "border-seller-navy bg-seller-navy text-white hover:bg-seller-navy-hover",
  secondary:
    "border-seller-border bg-seller-surface text-seller-text hover:bg-seller-surface-hover",
  ghost:
    "border-transparent bg-transparent text-seller-muted hover:bg-seller-surface-hover hover:text-seller-text",
  danger:
    "border-seller-burgundy-500 bg-seller-burgundy-500 text-white hover:bg-seller-burgundy-600 hover:border-seller-burgundy-600",
  warning:
    "border-seller-warning-300 bg-seller-surface text-seller-warning-700 hover:bg-seller-warning-50",
  gold:
    "border-seller-gold bg-seller-gold text-seller-navy-deep hover:bg-seller-gold-light",
};

/* =========================================================
   ERROR DIALOG
========================================================= */

function ErrorDialog({ error, context, onClose, onRetry }) {
  const navigate = useNavigate();
  const isTokenMissing = error?.code === "MODERATOR_TOKEN_MISSING";

  const titleByContext = {
    create: "Couldn't create category",
    update: "Couldn't save changes",
    delete: "Couldn't delete category",
    action: "Action failed",
    restore: "Couldn't restore category",
    fetch: "Couldn't load categories",
  };
  const title = isTokenMissing
    ? "Session expired"
    : titleByContext[context] || "Something went wrong";

  const message = isTokenMissing
    ? "Your moderator session has ended. Please sign in again to continue."
    : error?.message || "An unexpected error occurred. Please try again.";

  const details = Array.isArray(error?.errors) ? error.errors : null;

  return (
    <Modal
      title={title}
      onClose={onClose}
      size="sm"
      footer={
        <>
          {isTokenMissing ? (
            <button
              type="button"
              onClick={() => navigate(MODERATOR_LOGIN_PATH)}
              className={cx(btnBase, btn.md, btn.primary)}
            >
              <Ic.Shield className="h-4 w-4" />
              Sign in again
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className={cx(btnBase, btn.md, btn.secondary)}
              >
                Close
              </button>
              {onRetry ? (
                <button
                  type="button"
                  onClick={onRetry}
                  className={cx(btnBase, btn.md, btn.primary)}
                >
                  <Ic.Refresh className="h-4 w-4" />
                  Try again
                </button>
              ) : null}
            </>
          )}
        </>
      }
    >
      <div className="flex items-start gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-seller-danger-100 text-seller-danger-600">
          <Ic.Alert className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-relaxed text-seller-text-secondary">
            {message}
          </p>
          {details && details.length > 0 ? (
            <ul className="mt-3 list-inside list-disc space-y-1 rounded-seller-sm border border-seller-danger-200 bg-seller-danger-50 px-3 py-2 text-xs text-seller-danger-700">
              {details.map((e, i) => (
                <li key={i}>{typeof e === "string" ? e : e.message}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

/* =========================================================
   CONFIRM DIALOG
========================================================= */

function ConfirmDialog({
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}) {
  return (
    <Modal
      title={title}
      onClose={busy ? () => {} : onCancel}
      size="sm"
      dismissible={!busy}
      footer={
        <>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className={cx(btnBase, btn.md, btn.secondary)}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={cx(btnBase, btn.md, danger ? btn.danger : btn.primary)}
          >
            {busy ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                Working…
              </>
            ) : (
              confirmLabel
            )}
          </button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-seller-text-secondary">{message}</p>
    </Modal>
  );
}

/* =========================================================
   CATEGORY FORM MODAL
========================================================= */

function CategoryFormModal({
  mode,
  initial,
  parentContext,
  busy,
  error,
  onClose,
  onSubmit,
}) {
  const isEdit = mode === "edit";

  const [name, setName] = useState(initial?.name || "");
  const [description, setDescription] = useState(initial?.description || "");
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(initial?.image || "");
  const [removeImage, setRemoveImage] = useState(false);
  const [imageError, setImageError] = useState("");
  const [touched, setTouched] = useState(false);

  const fileInputRef = useRef(null);
  const previewUrlRef = useRef(null);

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  const nameError =
    touched && trim(name).length < 2
      ? "Name must be at least 2 characters."
      : "";

  const onFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setImageError("Please select an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageError("Image must be under 5 MB.");
      return;
    }
    setImageError("");
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = URL.createObjectURL(file);
    setImageFile(file);
    setImagePreview(previewUrlRef.current);
    setRemoveImage(false);
  };

  const onRemoveImage = () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    setImageFile(null);
    setImagePreview("");
    setRemoveImage(Boolean(isEdit && initial?.image));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const submit = (e) => {
    e.preventDefault();
    setTouched(true);
    if (trim(name).length < 2 || busy) return;

    const payload = {
      name: trim(name),
      description: trim(description),
      isActive,
    };

    if (imageFile) payload.image = imageFile;
    else if (removeImage) payload.removeImage = true;
    else if (initial?.image) payload.imageUrl = initial.image;

    if (!isEdit && parentContext?.parentId) {
      payload.parentId = parentContext.parentId;
    }
    onSubmit(payload);
  };

  const title = isEdit
    ? `Edit "${initial?.name || "category"}"`
    : parentContext?.parentName
    ? `New subcategory under "${parentContext.parentName}"`
    : "New root category";

  const inputCls =
    "w-full rounded-seller-sm border border-seller-border bg-seller-surface px-3 py-2 text-sm text-seller-text placeholder-seller-text-faint transition-colors focus:border-seller-gold focus:outline-none focus:ring-2 focus:ring-seller-gold/25 disabled:opacity-60";

  return (
    <Modal
      title={title}
      onClose={busy ? () => {} : onClose}
      size="md"
      dismissible={!busy}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className={cx(btnBase, btn.md, btn.secondary)}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="mcat-form"
            disabled={busy}
            className={cx(btnBase, btn.md, btn.primary)}
          >
            {busy ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                Saving…
              </>
            ) : isEdit ? (
              "Save changes"
            ) : (
              "Create"
            )}
          </button>
        </>
      }
    >
      <form
        id="mcat-form"
        onSubmit={submit}
        noValidate
        className="animate-seller-form-reveal space-y-4"
      >
        {parentContext?.parentPath ? (
          <p className="rounded-seller-sm bg-seller-navy-soft px-3 py-2 text-xs text-seller-navy">
            <span className="font-semibold">Under:</span> {parentContext.parentPath}
          </p>
        ) : null}

        <div className="space-y-1.5">
          <label
            htmlFor="mcat-name"
            className="block text-xs font-semibold text-seller-text"
          >
            Name <span className="text-seller-burgundy-500">*</span>
          </label>
          <input
            id="mcat-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => setTouched(true)}
            disabled={busy}
            maxLength={120}
            autoComplete="off"
            className={cx(
              inputCls,
              nameError && "border-seller-danger-400 focus:ring-seller-danger-200"
            )}
            aria-invalid={Boolean(nameError)}
          />
          {nameError ? (
            <p className="animate-seller-shake text-xs font-medium text-seller-danger-600">
              {nameError}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="mcat-desc"
            className="block text-xs font-semibold text-seller-text"
          >
            Description
          </label>
          <textarea
            id="mcat-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={busy}
            maxLength={500}
            className={cx(inputCls, "resize-y")}
          />
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-semibold text-seller-text">Image</span>
          <div className="flex flex-wrap items-start gap-3">
            {imagePreview ? (
              <div className="relative">
                <img
                  src={imagePreview}
                  alt="Preview"
                  className="h-24 w-24 rounded-seller-sm border border-seller-border object-cover"
                />
                <button
                  type="button"
                  onClick={onRemoveImage}
                  disabled={busy}
                  aria-label="Remove image"
                  className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-seller-burgundy-500 text-white shadow-seller-sm transition-colors hover:bg-seller-burgundy-600"
                >
                  <Ic.X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div className="grid h-24 w-24 place-items-center rounded-seller-sm border border-dashed border-seller-border bg-seller-surface-soft text-seller-text-faint">
                <Ic.Image className="h-7 w-7" />
              </div>
            )}

            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <input
                ref={fileInputRef}
                id="mcat-image"
                type="file"
                accept="image/*"
                onChange={onFileChange}
                disabled={busy}
                className="sr-only"
              />
              <label
                htmlFor="mcat-image"
                className={cx(btnBase, btn.sm, btn.secondary, "w-fit cursor-pointer")}
              >
                <Ic.Image className="h-3.5 w-3.5" />
                {imageFile ? "Change image" : "Choose image"}
              </label>
              {imageFile ? (
                <span className="max-w-[200px] truncate text-xs text-seller-muted">
                  {imageFile.name}
                </span>
              ) : null}
              {imageError ? (
                <span className="animate-seller-shake text-xs font-medium text-seller-danger-600">
                  {imageError}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-seller-sm border border-seller-border bg-seller-surface-soft px-3 py-2.5">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            disabled={busy}
            className="h-4 w-4 rounded border-seller-border text-seller-navy focus:ring-seller-gold/40"
          />
          <span className="text-sm text-seller-text">Active</span>
        </label>

        {error ? (
          <div
            role="alert"
            className="animate-seller-shake rounded-seller-sm border border-seller-danger-200 bg-seller-danger-50 px-3 py-2.5 text-sm text-seller-danger-800"
          >
            {error.message || "Save failed."}
            {Array.isArray(error.errors) && error.errors.length > 0 ? (
              <ul className="mt-1.5 list-inside list-disc space-y-0.5 text-xs">
                {error.errors.map((e, i) => (
                  <li key={i}>{typeof e === "string" ? e : e.message}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </form>
    </Modal>
  );
}

/* =========================================================
   BADGES
========================================================= */

const BADGE_STYLES = {
  locked: "bg-seller-warning-100 text-seller-warning-800",
  inactive: "bg-seller-danger-100 text-seller-danger-800",
  usage: "bg-seller-info-100 text-seller-info-800",
  admin: "bg-seller-purple-100 text-seller-purple-800",
  active: "bg-seller-emerald-100 text-seller-emerald-800",
};

function Badge({ tone = "active", children }) {
  return (
    <span
      className={cx(
        "animate-seller-badge-pop inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold sm:text-[11px]",
        BADGE_STYLES[tone] || BADGE_STYLES.active
      )}
    >
      {children}
    </span>
  );
}

function LevelChip({ item }) {
  const label = levelDisplayLabel(item);
  const lvl = readLevel(item);
  const tone =
    lvl === 0
      ? "bg-seller-navy-soft text-seller-navy"
      : lvl === 1
      ? "bg-seller-gold-100 text-seller-gold-800"
      : "bg-seller-purple-100 text-seller-purple-800";
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
        tone
      )}
    >
      <Ic.Layers className="h-2.5 w-2.5" />
      {label}
    </span>
  );
}

function CategoryStatusBadges({ item }) {
  const isLocked = item.isLocked === true;
  const isActive = item.isActive !== false;
  const usage = Number(item.productUsageCount) || 0;
  return (
    <>
      {isLocked ? (
        <Badge tone="locked">
          <Ic.Lock className="h-2.5 w-2.5" /> Locked
        </Badge>
      ) : null}
      {!isActive ? <Badge tone="inactive">Inactive</Badge> : null}
      {usage > 0 ? (
        <Badge tone="usage">
          {usage} product{usage === 1 ? "" : "s"}
        </Badge>
      ) : null}
      {item.createdByRole === "admin" || item.createdByRole === "super_admin" ? (
        <Badge tone="admin">Admin</Badge>
      ) : null}
    </>
  );
}

/* =========================================================
   REUSABLE ACTIONS
========================================================= */

function CategoryActions({
  item,
  level,
  pathSegments,
  isAdminView,
  actor,
  onEdit,
  onDelete,
  onAction,
  onRestore,
  onAddChild,
  variant = "stacked",
}) {
  const isLocked = item.isLocked === true;
  const isActive = item.isActive !== false;
  const canEdit = canMutateCategory(item, actor);
  const canLock = canPerformAdminAction("lock", actor);
  const canUnlock = canPerformAdminAction("unlock", actor);
  const canActivate = canPerformAdminAction("activate", actor);
  const canDeactivate = canPerformAdminAction("deactivate", actor);
  const canRestoreIt = canPerformAdminAction("restore", actor);

  const iconOnly = variant === "icons";
  const stacked = variant === "stacked";
  const wrapCls =
    variant === "icons"
      ? "flex flex-nowrap items-center justify-end gap-1"
      : "flex flex-wrap items-center gap-1.5";

  const Label = ({ children, breakpoint = "xs" }) => {
    if (iconOnly) return <span className="sr-only">{children}</span>;
    if (stacked) {
      const bpClass =
        breakpoint === "md"
          ? "hidden md:inline"
          : breakpoint === "sm"
          ? "hidden sm:inline"
          : "hidden xs:inline";
      return <span className={bpClass}>{children}</span>;
    }
    return <span>{children}</span>;
  };

  if (isAdminView) {
    if (!canRestoreIt) return null;
    return (
      <div className={wrapCls}>
        <button
          type="button"
          onClick={() => onRestore(item)}
          title="Restore"
          aria-label={`Restore ${item.name}`}
          className={cx(btnBase, btn.sm, btn.primary)}
        >
          <Ic.Restore className="h-3.5 w-3.5" />
          {!iconOnly && <span>Restore</span>}
        </button>
      </div>
    );
  }

  return (
    <div className={wrapCls}>
      {canEdit ? (
        <button
          type="button"
          onClick={() => onEdit(item)}
          title="Edit"
          aria-label={`Edit ${item.name}`}
          className={cx(btnBase, btn.sm, btn.secondary)}
        >
          <Ic.Edit className="h-3.5 w-3.5" />
          <Label breakpoint="xs">Edit</Label>
        </button>
      ) : null}

      {level < 2 ? (
        <button
          type="button"
          onClick={() => onAddChild(item, pathSegments)}
          disabled={isLocked}
          title={isLocked ? "Cannot add children to a locked category" : "Add child"}
          aria-label={`Add child to ${item.name}`}
          className={cx(btnBase, btn.sm, btn.secondary)}
        >
          <Ic.Plus className="h-3.5 w-3.5" />
          <Label breakpoint="xs">Add</Label>
        </button>
      ) : null}

      {isLocked
        ? canUnlock && (
            <button
              type="button"
              onClick={() => onAction(item, "unlock")}
              title="Unlock"
              aria-label={`Unlock ${item.name}`}
              className={cx(btnBase, btn.sm, btn.secondary)}
            >
              <Ic.Unlock className="h-3.5 w-3.5" />
              <Label breakpoint="sm">Unlock</Label>
            </button>
          )
        : canLock && (
            <button
              type="button"
              onClick={() => onAction(item, "lock")}
              title="Lock"
              aria-label={`Lock ${item.name}`}
              className={cx(btnBase, btn.sm, btn.secondary)}
            >
              <Ic.Lock className="h-3.5 w-3.5" />
              <Label breakpoint="sm">Lock</Label>
            </button>
          )}

      {isActive
        ? canDeactivate && (
            <button
              type="button"
              onClick={() => onAction(item, "deactivate")}
              title="Deactivate"
              aria-label={`Deactivate ${item.name}`}
              className={cx(btnBase, btn.sm, btn.warning)}
            >
              <Ic.Power className="h-3.5 w-3.5" />
              <Label breakpoint="md">Deactivate</Label>
            </button>
          )
        : canActivate && (
            <button
              type="button"
              onClick={() => onAction(item, "activate")}
              title="Activate"
              aria-label={`Activate ${item.name}`}
              className={cx(btnBase, btn.sm, btn.secondary)}
            >
              <Ic.Power className="h-3.5 w-3.5" />
              <Label breakpoint="md">Activate</Label>
            </button>
          )}

      {canEdit ? (
        <button
          type="button"
          onClick={() => onDelete(item, pathSegments)}
          title="Delete"
          aria-label={`Delete ${item.name}`}
          className={cx(btnBase, btn.sm, btn.danger)}
        >
          <Ic.Trash className="h-3.5 w-3.5" />
          <Label breakpoint="xs">Delete</Label>
        </button>
      ) : null}
    </div>
  );
}

/* =========================================================
   TREE ROW
========================================================= */

function CategoryRow({
  item,
  level,
  parentPath,
  actor,
  isAdminView,
  onEdit,
  onDelete,
  onAction,
  onRestore,
  onAddChild,
}) {
  const [expanded, setExpanded] = useState(level < 1);

  const children = useMemo(
    () => (Array.isArray(item?.subcategories) ? item.subcategories : []),
    [item]
  );

  const hasChildren = children.length > 0;
  const path = useMemo(
    () => [...parentPath, item.name].filter(Boolean),
    [parentPath, item.name]
  );

  const indent = { paddingLeft: `${12 + level * 20}px` };

  return (
    <div
      className="animate-seller-row-reveal border-b border-seller-border-light last:border-b-0"
      data-level={level}
    >
      <div
        className={cx(
          "flex flex-col gap-3 py-3 pr-3 transition-colors sm:flex-row sm:items-start sm:gap-3",
          level === 0
            ? "bg-seller-surface hover:bg-seller-surface-hover"
            : "bg-seller-surface-soft hover:bg-seller-surface-hover"
        )}
        style={indent}
      >
        <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              aria-label={expanded ? "Collapse" : "Expand"}
              className="mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-seller-sm text-seller-muted transition-colors hover:bg-seller-border-light hover:text-seller-text"
            >
              {expanded ? (
                <Ic.ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <Ic.ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
          ) : (
            <span className="mt-1 h-6 w-6 shrink-0" aria-hidden="true" />
          )}

          {item.image ? (
            <img
              src={item.image}
              alt=""
              className="h-10 w-10 shrink-0 rounded-seller-sm border border-seller-border object-cover sm:h-11 sm:w-11"
            />
          ) : (
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-seller-sm border border-dashed border-seller-border bg-seller-surface text-seller-text-faint sm:h-11 sm:w-11">
              <Ic.Folder className="h-5 w-5" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="truncate text-sm font-semibold text-seller-text sm:text-[15px]">
                {item.name}
              </h3>
              <LevelChip item={item} />
              <CategoryStatusBadges item={item} />
            </div>

            {item.description ? (
              <p className="mt-0.5 line-clamp-2 text-xs text-seller-muted sm:text-[13px]">
                {item.description}
              </p>
            ) : null}

            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-seller-muted sm:text-xs">
              <span className="truncate" title={path.join(" / ")}>
                {path.join(" / ")}
              </span>
              {item.updatedAt ? (
                <span className="hidden sm:inline">
                  updated {formatDate(item.updatedAt)}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="pl-8 sm:shrink-0 sm:pl-0">
          <CategoryActions
            item={item}
            level={level}
            pathSegments={path}
            isAdminView={isAdminView}
            actor={actor}
            onEdit={onEdit}
            onDelete={onDelete}
            onAction={onAction}
            onRestore={onRestore}
            onAddChild={onAddChild}
            variant="stacked"
          />
        </div>
      </div>

      {expanded && hasChildren ? (
        <div className="animate-seller-fade-in border-l-2 border-seller-border-light bg-seller-surface ml-4 sm:ml-5">
          {children.map((child) => (
            <CategoryRow
              key={child.id}
              item={child}
              level={level + 1}
              parentPath={path}
              actor={actor}
              isAdminView={isAdminView}
              onEdit={onEdit}
              onDelete={onDelete}
              onAction={onAction}
              onRestore={onRestore}
              onAddChild={onAddChild}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* =========================================================
   TABLE VIEW
========================================================= */

function CategoryTableRow({
  item,
  index,
  pathInfo,
  isAdminView,
  actor,
  onEdit,
  onDelete,
  onAction,
  onRestore,
  onAddChild,
}) {
  const level = readLevel(item);
  const { full, parentSegments, truncated } = pathInfo;
  const parentDisplay =
    parentSegments.length > 0
      ? (truncated ? "… / " : "") + parentSegments.join(" / ")
      : truncated
      ? "…"
      : "—";

  return (
    <tr
      className="animate-seller-row-reveal border-b border-seller-border-light transition-colors hover:bg-seller-surface-hover last:border-b-0"
      style={{ animationDelay: `${Math.min(index, 10) * 35}ms` }}
    >
      <td className="py-3 pl-3 pr-3 sm:pl-4">
        <div
          className="flex items-center gap-2.5"
          style={{ paddingLeft: `${Math.min(level, 3) * 12}px` }}
        >
          {item.image ? (
            <img
              src={item.image}
              alt=""
              className="h-9 w-9 shrink-0 rounded-seller-sm border border-seller-border object-cover"
            />
          ) : (
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-seller-sm border border-dashed border-seller-border bg-seller-surface text-seller-text-faint">
              <Ic.Folder className="h-4 w-4" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-sm font-semibold text-seller-text">
                {item.name}
              </span>
              <CategoryStatusBadges item={item} />
            </div>
            {item.description ? (
              <p className="mt-0.5 line-clamp-1 text-[11.5px] text-seller-muted">
                {item.description}
              </p>
            ) : null}
          </div>
        </div>
      </td>

      <td className="hidden px-3 py-3 text-xs text-seller-muted md:table-cell">
        <span
          className="line-clamp-1 block max-w-[220px] truncate"
          title={full.join(" / ")}
        >
          {parentDisplay}
        </span>
      </td>

      <td className="px-3 py-3 text-xs">
        <LevelChip item={item} />
      </td>

      <td className="hidden px-3 py-3 text-xs text-seller-muted lg:table-cell">
        {Number(item.productUsageCount) > 0 ? (
          <span className="font-semibold text-seller-info-700">
            {Number(item.productUsageCount)}
          </span>
        ) : (
          <span className="text-seller-text-faint">—</span>
        )}
      </td>

      <td className="hidden px-3 py-3 text-xs text-seller-muted xl:table-cell">
        {item.updatedAt ? formatDate(item.updatedAt) : "—"}
      </td>

      <td className="px-3 py-3 sm:pr-4">
        <CategoryActions
          item={item}
          level={level}
          pathSegments={full}
          isAdminView={isAdminView}
          actor={actor}
          onEdit={onEdit}
          onDelete={onDelete}
          onAction={onAction}
          onRestore={onRestore}
          onAddChild={onAddChild}
          variant="icons"
        />
      </td>
    </tr>
  );
}

function CategoryTable({
  items,
  pathMap,
  isAdminView,
  actor,
  onEdit,
  onDelete,
  onAction,
  onRestore,
  onAddChild,
}) {
  return (
    <div className="animate-seller-content-reveal overflow-hidden rounded-seller-lg border border-seller-border bg-seller-surface shadow-seller-xs">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left">
          <thead className="bg-seller-surface-soft text-[11px] uppercase tracking-wide text-seller-muted">
            <tr>
              <th className="px-3 py-2.5 font-semibold sm:pl-4">Category</th>
              <th className="hidden px-3 py-2.5 font-semibold md:table-cell">Path</th>
              <th className="px-3 py-2.5 font-semibold">Level</th>
              <th className="hidden px-3 py-2.5 font-semibold lg:table-cell">Products</th>
              <th className="hidden px-3 py-2.5 font-semibold xl:table-cell">Updated</th>
              <th className="px-3 py-2.5 text-right font-semibold sm:pr-4">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, i) => (
              <CategoryTableRow
                key={item.id}
                item={item}
                index={i}
                pathInfo={pathFromMap(pathMap, item)}
                isAdminView={isAdminView}
                actor={actor}
                onEdit={onEdit}
                onDelete={onDelete}
                onAction={onAction}
                onRestore={onRestore}
                onAddChild={onAddChild}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* =========================================================
   CARD VIEW
========================================================= */

function CategoryCard({
  item,
  index,
  pathInfo,
  isAdminView,
  actor,
  onEdit,
  onDelete,
  onAction,
  onRestore,
  onAddChild,
}) {
  const level = readLevel(item);
  const { full, parentSegments, truncated } = pathInfo;
  const parentDisplay =
    parentSegments.length > 0
      ? (truncated ? "… / " : "") + parentSegments.join(" / ")
      : truncated
      ? "…"
      : "Root category";

  const usage = Number(item.productUsageCount) || 0;

  return (
    <article
      className="animate-seller-card-in group flex flex-col overflow-hidden rounded-seller-lg border border-seller-border bg-seller-surface shadow-seller-xs transition-all hover:-translate-y-0.5 hover:border-seller-gold/40 hover:shadow-seller-md"
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
    >
      <header className="flex items-start gap-3 px-4 pt-4">
        {item.image ? (
          <img
            src={item.image}
            alt=""
            className="h-12 w-12 shrink-0 rounded-seller-sm border border-seller-border object-cover"
          />
        ) : (
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-seller-sm border border-dashed border-seller-border bg-seller-surface-soft text-seller-text-faint">
            <Ic.Folder className="h-6 w-6" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="line-clamp-1 text-sm font-semibold text-seller-text">
              {item.name}
            </h3>
            <LevelChip item={item} />
          </div>
          <p
            className="mt-0.5 line-clamp-1 text-[11px] text-seller-muted"
            title={full.join(" / ")}
          >
            {parentDisplay}
          </p>
        </div>
      </header>

      <div className="flex-1 px-4 py-3">
        <div className="flex flex-wrap gap-1.5">
          <CategoryStatusBadges item={item} />
        </div>

        {item.description ? (
          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-seller-muted">
            {item.description}
          </p>
        ) : (
          <p className="mt-2 text-xs italic text-seller-text-faint">
            No description
          </p>
        )}

        <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-seller-muted">
          <span>
            <span className="font-semibold text-seller-text">{usage}</span>{" "}
            product{usage === 1 ? "" : "s"}
          </span>
          {item.updatedAt ? (
            <span className="truncate" title={formatDate(item.updatedAt)}>
              {formatDate(item.updatedAt)}
            </span>
          ) : null}
        </div>
      </div>

      <footer className="border-t border-seller-border-light bg-seller-surface-soft px-3 py-2.5">
        <CategoryActions
          item={item}
          level={level}
          pathSegments={full}
          isAdminView={isAdminView}
          actor={actor}
          onEdit={onEdit}
          onDelete={onDelete}
          onAction={onAction}
          onRestore={onRestore}
          onAddChild={onAddChild}
          variant="card"
        />
      </footer>
    </article>
  );
}

function CategoryGrid({
  items,
  pathMap,
  isAdminView,
  actor,
  onEdit,
  onDelete,
  onAction,
  onRestore,
  onAddChild,
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((item, i) => (
        <CategoryCard
          key={item.id}
          item={item}
          index={i}
          pathInfo={pathFromMap(pathMap, item)}
          isAdminView={isAdminView}
          actor={actor}
          onEdit={onEdit}
          onDelete={onDelete}
          onAction={onAction}
          onRestore={onRestore}
          onAddChild={onAddChild}
        />
      ))}
    </div>
  );
}

/* =========================================================
   TOGGLES / TABS
========================================================= */

const VIEW_MODES = [
  { id: "tree", label: "Tree", Icon: Ic.Tree },
  { id: "table", label: "Table", Icon: Ic.Table },
  { id: "cards", label: "Cards", Icon: Ic.Grid },
];

function ViewModeToggle({ value, onChange }) {
  return (
    <div
      className="inline-flex items-center gap-0.5 rounded-seller-sm border border-seller-border bg-seller-surface-soft p-0.5"
      role="group"
      aria-label="View mode"
    >
      {VIEW_MODES.map(({ id, label, Icon }) => {
        const active = value === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-pressed={active}
            title={label}
            className={cx(
              "inline-flex items-center gap-1.5 rounded-[6px] px-2 py-1.5 text-[11px] font-semibold transition-all sm:px-2.5 sm:text-xs",
              active
                ? "bg-seller-surface text-seller-navy shadow-seller-xs ring-1 ring-seller-border"
                : "text-seller-muted hover:text-seller-text"
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

function LevelTabs({ value, counts, onChange }) {
  return (
    <div
      className="flex items-center gap-1 overflow-x-auto no-scrollbar"
      role="tablist"
      aria-label="Category level"
    >
      {LEVEL_TABS.map(({ id, label, short }) => {
        const active = value === id;
        const count = counts?.[id] ?? 0;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(id)}
            title={`${label} (${count})`}
            className={cx(
              "inline-flex items-center gap-1.5 whitespace-nowrap rounded-seller-sm border px-2.5 py-1.5 text-[11px] font-semibold transition-colors sm:px-3 sm:text-xs",
              active
                ? "border-seller-navy bg-seller-navy text-white shadow-seller-xs"
                : "border-seller-border bg-seller-surface text-seller-muted hover:border-seller-gold/40 hover:text-seller-text"
            )}
          >
            <span className="hidden sm:inline">{label}</span>
            <span className="sm:hidden">{short}</span>
            <span
              className={cx(
                "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                active
                  ? "bg-white/20 text-white"
                  : "bg-seller-surface-muted text-seller-text-secondary"
              )}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Tab({ active, onClick, children }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cx(
        "-mb-px border-b-2 px-3 py-2 text-xs font-semibold transition-colors sm:px-4 sm:py-2.5 sm:text-sm",
        active
          ? "border-seller-gold text-seller-navy"
          : "border-transparent text-seller-muted hover:border-seller-border-medium hover:text-seller-text"
      )}
    >
      {children}
    </button>
  );
}

/* =========================================================
   STATE VIEWS
========================================================= */

function EmptyState({ title, description, action }) {
  return (
    <div className="animate-seller-fade-in flex flex-col items-center rounded-seller-lg border border-dashed border-seller-border bg-seller-surface-soft px-6 py-12 text-center">
      <div className="animate-seller-float mb-4 grid h-16 w-16 place-items-center rounded-full bg-seller-gold-100 text-seller-gold-700">
        <Ic.Folder className="h-8 w-8" />
      </div>
      <h3 className="text-base font-semibold text-seller-text">{title}</h3>
      {description ? (
        <p className="mt-1 max-w-sm text-sm text-seller-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

function LoadingState() {
  return (
    <div className="space-y-2">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="seller-loading-shimmer h-[68px] rounded-seller-md border border-seller-border"
          style={{ animationDelay: `${i * 80}ms` }}
        />
      ))}
    </div>
  );
}

function ErrorState({ error, onRetry }) {
  const isTokenMissing = error?.code === "MODERATOR_TOKEN_MISSING";
  return (
    <div
      role="alert"
      className="animate-seller-shake flex flex-col gap-3 rounded-seller-lg border border-seller-danger-200 bg-seller-danger-50 p-4 sm:flex-row sm:items-start sm:p-5"
    >
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-seller-danger-500 text-white">
        <Ic.Alert className="h-4 w-4" />
      </div>
      <div className="flex-1">
        <h3 className="text-sm font-semibold text-seller-danger-800">
          {isTokenMissing ? "Session expired" : "Failed to load categories"}
        </h3>
        <p className="mt-0.5 text-xs text-seller-danger-700">
          {isTokenMissing
            ? "Your session is no longer valid. Please sign in again."
            : error?.message || "Unknown error."}
        </p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className={cx(btnBase, btn.sm, btn.secondary, "mt-3")}
          >
            <Ic.Refresh className="h-3.5 w-3.5" />
            Try again
          </button>
        ) : null}
      </div>
    </div>
  );
}

function SignInRequired({ reason }) {
  const navigate = useNavigate();
  return (
    <div className="animate-seller-fade-in mx-auto max-w-md rounded-seller-lg border border-seller-border bg-seller-surface p-6 text-center shadow-seller-sm sm:p-8">
      <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-seller-gold-100 text-seller-gold-700">
        <Ic.Shield className="h-7 w-7" />
      </div>
      <h2 className="text-lg font-semibold text-seller-text">Sign in required</h2>
      <p className="mt-2 text-sm text-seller-muted">
        {reason || "You need to be signed in as a moderator to manage categories."}
      </p>
      <button
        type="button"
        onClick={() => navigate(MODERATOR_LOGIN_PATH)}
        className={cx(btnBase, btn.md, btn.primary, "mt-5")}
      >
        Go to sign in
      </button>
    </div>
  );
}

/* =========================================================
   MAIN PAGE
========================================================= */

export default function ModeratorCategoriesPage() {
  const dispatch = useDispatch();
  const actor = useActor();

  /* ---- auth ---- */
  const hydrated = useSelector(selectModeratorHydrated);
  const authenticated = useSelector(selectIsModeratorAuthenticated);
  const authStatus = useSelector(selectModeratorAuthStatus);
  const authToken = useSelector(selectModeratorToken);

  const [hydrating, setHydrating] = useState(false);
  const hydrateAttemptedRef = useRef(false);

  useEffect(() => {
    if (authToken) moderatorCategoryApi.setAuthToken(authToken);
    else moderatorCategoryApi.clearAuthToken();
  }, [authToken]);

  useEffect(() => {
    if (hydrated || hydrateAttemptedRef.current) return;
    hydrateAttemptedRef.current = true;
    setHydrating(true);
    Promise.resolve(dispatch(hydrateModeratorAuth()))
      .catch(() => {})
      .finally(() => setHydrating(false));
  }, [dispatch, hydrated]);

  const authResolved = hydrated || (hydrateAttemptedRef.current && !hydrating);
  const canQuery = authResolved && authenticated;

  /* ---- page state ---- */
  const [view, setView] = useState("active");           // active | deleted
  const [levelFilter, setLevelFilter] = useState("all"); // all | root | sub | subsub
  const [viewMode, setViewMode] = useState("tree");      // tree | table | cards

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  const [formModal, setFormModal] = useState(null);
  const [formError, setFormError] = useState(null);
  const [formSubmitting, setFormSubmitting] = useState(false);

  const [confirmAction, setConfirmAction] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [errorDialog, setErrorDialog] = useState(null);

  const { toasts, addToast, removeToast } = useToast();

  const showError = useCallback((error, context, retry = null) => {
    setErrorDialog({
      error: error || { message: "Unknown error." },
      context,
      retry,
    });
  }, []);

  const dismissError = useCallback(() => setErrorDialog(null), []);

  /* ---- selectors ---- */
  const categories = useSelector(selectCategories);
  const categoriesStatus = useSelector(selectCategoriesStatus);
  const categoriesError = useSelector(selectCategoriesError);
  const pagination = useSelector(selectPagination);

  const deletedCategories = useSelector(selectDeletedCategories);
  const deletedStatus = useSelector(selectDeletedStatus);
  const deletedError = useSelector(selectDeletedError);
  const deletedPagination = useSelector((s) => {
    const self = s.moderatorCategory ?? s;
    return self?.deleted?.pagination || null;
  });

  const canSeeDeleted = canViewDeletedCategories(actor);
  const isPrivileged = isModeratorRole(actor.role);

  /* Reset page when tab changes. */
  useEffect(() => {
    setPage(1);
  }, [view]);

  /* Reset level filter when switching Active/Deleted. */
  useEffect(() => {
    setLevelFilter("all");
  }, [view]);

  /* Tree view only meaningful on "all" — auto-fall-back. */
  useEffect(() => {
    if (levelFilter !== "all" && viewMode === "tree") {
      setViewMode("table");
    }
  }, [levelFilter, viewMode]);

  /* ---- fetch active ---- */
  useEffect(() => {
    if (view !== "active") return;
    if (!canQuery) return;
    dispatch(
      fetchCategories({
        page,
        limit,
        search: appliedSearch || undefined,
        status: statusFilter || undefined,
      })
    );
  }, [dispatch, view, page, limit, appliedSearch, statusFilter, canQuery]);

  /* ---- fetch deleted ---- */
  useEffect(() => {
    if (view !== "deleted" || !canSeeDeleted) return;
    if (!canQuery) return;
    dispatch(fetchDeletedCategories({ page, limit }));
  }, [dispatch, view, canSeeDeleted, page, limit, canQuery]);

  /* ---- guard ---- */
  useEffect(() => {
    if (view === "deleted" && !canSeeDeleted) setView("active");
  }, [view, canSeeDeleted]);

  /* ---- error hygiene ---- */
  useEffect(() => {
    if (!formModal) {
      dispatch(clearCreateError());
      dispatch(clearUpdateError());
    }
  }, [dispatch, formModal]);

  useEffect(() => {
    if (!confirmAction) {
      dispatch(clearRemoveError());
      dispatch(clearActionError());
    }
  }, [dispatch, confirmAction]);

  /* ---- handlers ---- */
  const applySearch = useCallback(() => {
    setAppliedSearch(trim(searchInput));
    setPage(1);
  }, [searchInput]);

  const clearSearch = useCallback(() => {
    setSearchInput("");
    setAppliedSearch("");
    setPage(1);
  }, []);

  const openCreateRoot = useCallback(() => {
    setFormError(null);
    setFormModal({ mode: "create", parentContext: null, initial: null });
  }, []);

  const openCreateChild = useCallback((parent, parentPath) => {
    setFormError(null);
    setFormModal({
      mode: "create",
      parentContext: {
        parentId: parent.id,
        parentName: parent.name,
        parentPath: [...(parentPath || [])].join(" / "),
      },
      initial: null,
    });
  }, []);

  const openEdit = useCallback((item) => {
    setFormError(null);
    setFormModal({ mode: "edit", initial: item, parentContext: null });
  }, []);

  const openDelete = useCallback((item, pathSegments) => {
    setConfirmAction({
      kind: "delete",
      target: item,
      path: [...(pathSegments || [])].join(" / "),
      title: "Delete category",
      message: `Delete "${item.name}"? Child categories will also be removed. This is a soft delete and can be undone by an admin.`,
      confirmLabel: "Delete",
      danger: true,
    });
  }, []);

  const openAction = useCallback((item, action) => {
    const messages = {
      unlock: {
        title: "Unlock category",
        message: `Unlock "${item.name}"? Only do this when no product references it.`,
        confirmLabel: "Unlock",
        danger: false,
      },
      lock: {
        title: "Lock category",
        message: `Lock "${item.name}"? Sellers will not be able to edit or extend it.`,
        confirmLabel: "Lock",
        danger: false,
      },
      deactivate: {
        title: "Deactivate category",
        message: `Deactivate "${item.name}"? It will no longer be selectable when creating products.`,
        confirmLabel: "Deactivate",
        danger: true,
      },
      activate: {
        title: "Activate category",
        message: `Activate "${item.name}"?`,
        confirmLabel: "Activate",
        danger: false,
      },
    };
    const cfg = messages[action];
    if (!cfg) return;
    setConfirmAction({ kind: "action", target: item, action, ...cfg });
  }, []);

  const openRestore = useCallback((item) => {
    setConfirmAction({
      kind: "restore",
      target: item,
      title: "Restore category",
      message: `Restore "${item.name}"? It will return to the active list.`,
      confirmLabel: "Restore",
      danger: false,
    });
  }, []);

  const submitForm = useCallback(
    async (payload) => {
      setFormSubmitting(true);
      setFormError(null);
      try {
        if (formModal.mode === "create") {
          await dispatch(createCategory(payload)).unwrap();
          addToast("success", "Category created.");
          if (view === "active") {
            dispatch(
              fetchCategories({
                page,
                limit,
                search: appliedSearch || undefined,
                status: statusFilter || undefined,
              })
            );
          }
        } else {
          await dispatch(
            updateCategory({ id: formModal.initial.id, payload })
          ).unwrap();
          addToast("success", "Category updated.");
        }
        setFormModal(null);
        setFormError(null);
      } catch (err) {
        setFormError(err || { message: "Save failed." });
        showError(err || { message: "Save failed." }, formModal?.mode);
      } finally {
        setFormSubmitting(false);
      }
    },
    [
      dispatch,
      formModal,
      addToast,
      view,
      page,
      limit,
      appliedSearch,
      statusFilter,
      showError,
    ]
  );

  const runConfirm = useCallback(async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    const { kind, target, action } = confirmAction;
    try {
      if (kind === "delete") {
        await dispatch(deleteCategory(target.id)).unwrap();
        addToast("success", `Deleted "${target.name}".`);
      } else if (kind === "action") {
        await dispatch(performAdminAction({ id: target.id, action })).unwrap();
        addToast("success", `Category ${PAST_TENSE[action] || "updated"}.`);
      } else if (kind === "restore") {
        await dispatch(restoreCategory(target.id)).unwrap();
        addToast("success", `Restored "${target.name}".`);
        dispatch(fetchDeletedCategories({ page, limit }));
      }
      setConfirmAction(null);
    } catch (err) {
      showError(err, kind);
    } finally {
      setConfirmBusy(false);
    }
  }, [dispatch, confirmAction, addToast, page, limit, showError]);

  const refresh = useCallback(() => {
    if (!canQuery) return;
    if (view === "active") {
      dispatch(
        fetchCategories({
          page,
          limit,
          search: appliedSearch || undefined,
          status: statusFilter || undefined,
        })
      );
    } else {
      dispatch(fetchDeletedCategories({ page, limit }));
    }
  }, [dispatch, view, page, limit, appliedSearch, statusFilter, canQuery]);

  const currentItems = view === "deleted" ? deletedCategories : categories;
  const currentStatus = view === "deleted" ? deletedStatus : categoriesStatus;
  const currentError = view === "deleted" ? deletedError : categoriesError;

  const effectivePagination =
    view === "deleted" ? deletedPagination : pagination;

  /* Robust pagination — server returns `count`, not `total`. */
  const paginationTotal =
    effectivePagination?.total ??
    effectivePagination?.count ??
    currentItems.length;
  const paginationLimit = effectivePagination?.limit ?? limit;
  const totalPages =
    effectivePagination?.totalPages ??
    Math.max(1, Math.ceil(paginationTotal / Math.max(1, paginationLimit)));

  const canCreateRoot = isPrivileged && view === "active";

  /* Tree built from flat items. */
  const treeRoots = useMemo(
    () => buildTreeFromFlat(currentItems),
    [currentItems]
  );

  /* Path map for table/cards display. */
  const pathMap = useMemo(
    () => buildPathMap(currentItems),
    [currentItems]
  );

  /* Level-filtered flat items. */
  const levelFilteredItems = useMemo(() => {
    if (levelFilter === "all") return currentItems;
    const target = { root: 0, sub: 1, subsub: 2 }[levelFilter];
    return currentItems.filter((it) => readLevel(it) === target);
  }, [currentItems, levelFilter]);

  /* Counts for the level tabs. */
  const levelCounts = useMemo(() => {
    const counts = { all: currentItems.length, root: 0, sub: 0, subsub: 0 };
    for (const it of currentItems) {
      const lvl = readLevel(it);
      if (lvl === 0) counts.root += 1;
      else if (lvl === 1) counts.sub += 1;
      else if (lvl === 2) counts.subsub += 1;
    }
    return counts;
  }, [currentItems]);

  const selectCls =
    "rounded-seller-sm border border-seller-border bg-seller-surface px-2.5 py-1.5 text-xs text-seller-text transition-colors focus:border-seller-gold focus:outline-none focus:ring-2 focus:ring-seller-gold/25";

  /* =========================================================
     RENDER
  ========================================================= */

  const renderMain = () => {
    if (!authResolved) return <LoadingState />;
    if (!authenticated) {
      return (
        <SignInRequired
          reason={
            authStatus === "unauthenticated"
              ? "Your moderator session has ended. Please sign in again."
              : undefined
          }
        />
      );
    }
    if (currentStatus === STATUS.LOADING && currentItems.length === 0) {
      return <LoadingState />;
    }
    if (currentStatus === STATUS.FAILED && currentItems.length === 0) {
      return <ErrorState error={currentError} onRetry={refresh} />;
    }
    if (currentItems.length === 0) {
      return (
        <EmptyState
          title={view === "deleted" ? "No deleted categories" : "No categories yet"}
          description={
            view === "deleted"
              ? "Soft-deleted categories will appear here."
              : "Create the first category to get started."
          }
          action={
            canCreateRoot ? (
              <button
                type="button"
                onClick={openCreateRoot}
                className={cx(btnBase, btn.md, btn.primary)}
              >
                <Ic.Plus className="h-4 w-4" />
                New root category
              </button>
            ) : null
          }
        />
      );
    }

    /* Empty result for this level filter */
    if (
      (viewMode === "table" || viewMode === "cards") &&
      levelFilteredItems.length === 0
    ) {
      return (
        <EmptyState
          title="Nothing here yet"
          description={
            levelFilter === "root"
              ? "No categories on this page."
              : levelFilter === "sub"
              ? "No subcategories on this page."
              : "No sub-subcategories on this page."
          }
          action={
            <button
              type="button"
              onClick={() => setLevelFilter("all")}
              className={cx(btnBase, btn.sm, btn.secondary)}
            >
              Show all
            </button>
          }
        />
      );
    }

    if (viewMode === "table") {
      return (
        <CategoryTable
          items={levelFilteredItems}
          pathMap={pathMap}
          isAdminView={view === "deleted"}
          actor={actor}
          onEdit={openEdit}
          onDelete={openDelete}
          onAction={openAction}
          onRestore={openRestore}
          onAddChild={openCreateChild}
        />
      );
    }

    if (viewMode === "cards") {
      return (
        <CategoryGrid
          items={levelFilteredItems}
          pathMap={pathMap}
          isAdminView={view === "deleted"}
          actor={actor}
          onEdit={openEdit}
          onDelete={openDelete}
          onAction={openAction}
          onRestore={openRestore}
          onAddChild={openCreateChild}
        />
      );
    }

    /* Default: tree — built from flat items via parentId. */
    return (
      <div className="overflow-hidden rounded-seller-lg border border-seller-border bg-seller-surface shadow-seller-xs">
        {treeRoots.map((item, i) => (
          <div key={item.id} style={{ animationDelay: `${i * 40}ms` }}>
            <CategoryRow
              item={item}
              level={0}
              parentPath={[]}
              actor={actor}
              isAdminView={view === "deleted"}
              onEdit={openEdit}
              onDelete={openDelete}
              onAction={openAction}
              onRestore={openRestore}
              onAddChild={openCreateChild}
            />
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-seller-cream">
      <div className="animate-seller-fade-in mx-auto w-full max-w-7xl px-3 py-4 sm:px-4 sm:py-6 md:px-6 md:py-8 lg:px-8">
        {/* HEADER */}
        <header
          className="animate-seller-fade-up mb-4 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between"
          style={{ animationDelay: "0ms" }}
        >
          <div className="min-w-0">
            <div className="seller-gold-line relative pt-4">
              <h1 className="text-xl font-bold tracking-tight text-seller-text sm:text-2xl lg:text-3xl">
                Categories
              </h1>
            </div>
            <p className="mt-1 max-w-2xl text-xs text-seller-muted sm:text-sm">
              Categories → Subcategories → Sub-subcategories. Locked categories are
              in use by products.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={refresh}
              disabled={!canQuery || currentStatus === STATUS.LOADING}
              className={cx(btnBase, btn.md, btn.secondary)}
              title="Refresh"
            >
              <Ic.Refresh
                className={cx(
                  "h-4 w-4 transition-transform",
                  currentStatus === STATUS.LOADING && "animate-spin"
                )}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            {canCreateRoot && canQuery ? (
              <button
                type="button"
                onClick={openCreateRoot}
                className={cx(btnBase, btn.md, btn.primary)}
              >
                <Ic.Plus className="h-4 w-4" />
                <span className="hidden sm:inline">New root category</span>
                <span className="sm:hidden">New root</span>
              </button>
            ) : null}
          </div>
        </header>

        {/* BANNER */}
        {!authenticated && authResolved ? (
          <div
            className="animate-seller-fade-up mb-4 flex items-start gap-2.5 rounded-seller-md border border-seller-warning-200 bg-seller-warning-50 px-3 py-2.5 text-xs text-seller-warning-800 sm:text-sm"
            role="status"
            style={{ animationDelay: "80ms" }}
          >
            <Ic.Alert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              You are not signed in as a moderator. Category actions are disabled
              until you sign in.
            </span>
          </div>
        ) : null}

        {/* PRIMARY TABS: Active / Deleted */}
        <div
          className="animate-seller-fade-up mb-4 flex items-center gap-1 border-b border-seller-border sm:mb-5"
          role="tablist"
          style={{ animationDelay: "120ms" }}
        >
          <Tab active={view === "active"} onClick={() => setView("active")}>
            Active
          </Tab>
          {canSeeDeleted && authenticated ? (
            <Tab active={view === "deleted"} onClick={() => setView("deleted")}>
              Deleted
            </Tab>
          ) : null}
        </div>

        {/* FILTERS */}
        {view === "active" && authenticated ? (
          <div
            className="animate-seller-fade-up mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3"
            style={{ animationDelay: "160ms" }}
          >
            <div className="relative flex-1 sm:min-w-[260px]">
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-seller-muted">
                <Ic.Search className="h-4 w-4" />
              </span>
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && applySearch()}
                placeholder="Search by name or description…"
                className="w-full rounded-seller-sm border border-seller-border bg-seller-surface py-2 pl-9 pr-3 text-sm text-seller-text placeholder-seller-text-faint transition-colors focus:border-seller-gold focus:outline-none focus:ring-2 focus:ring-seller-gold/25"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={applySearch}
                className={cx(btnBase, btn.sm, btn.primary, "flex-1 sm:flex-none")}
              >
                Search
              </button>
              {appliedSearch ? (
                <button
                  type="button"
                  onClick={clearSearch}
                  className={cx(btnBase, btn.sm, btn.ghost, "flex-1 sm:flex-none")}
                >
                  Clear
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-seller-muted">
                <span className="hidden sm:inline">Status</span>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className={selectCls}
                >
                  <option value="">Any</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="locked">Locked</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-xs text-seller-muted">
                <span className="hidden sm:inline">Per page</span>
                <select
                  value={limit}
                  onChange={(e) => {
                    setLimit(Number(e.target.value));
                    setPage(1);
                  }}
                  className={selectCls}
                >
                  {PAGE_SIZE_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        ) : null}

        {/* LEVEL TABS + VIEW TOGGLE */}
        {authenticated ? (
          <div
            className="animate-seller-fade-up mb-3 flex flex-col gap-2 rounded-seller-md border border-seller-border bg-seller-surface-soft p-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
            style={{ animationDelay: "180ms" }}
          >
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              <span className="hidden shrink-0 pl-1 text-[11px] font-semibold uppercase tracking-wide text-seller-text-faint sm:inline">
                Show
              </span>
              <LevelTabs
                value={levelFilter}
                counts={levelCounts}
                onChange={setLevelFilter}
              />
            </div>

            <div className="flex items-center justify-between gap-2 sm:justify-end">
              <span className="text-[11px] font-medium text-seller-muted">
                <strong className="text-seller-text">
                  {levelCounts[levelFilter] ?? 0}
                </strong>{" "}
                on page
              </span>
              <ViewModeToggle value={viewMode} onChange={setViewMode} />
            </div>
          </div>
        ) : null}

        {/* MAIN */}
        <main className="animate-seller-fade-up" style={{ animationDelay: "220ms" }}>
          {renderMain()}
        </main>

        {/* PAGINATION */}
        {authenticated && totalPages > 1 ? (
          <footer
            className="animate-seller-fade-up mt-4 flex flex-col items-center justify-between gap-3 rounded-seller-md border border-seller-border bg-seller-surface px-3 py-2.5 text-xs text-seller-muted sm:flex-row sm:text-sm"
            style={{ animationDelay: "260ms" }}
          >
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || currentStatus === STATUS.LOADING}
              className={cx(btnBase, btn.sm, btn.secondary)}
            >
              <Ic.ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <span className="text-center">
              Page <strong className="text-seller-text">{page}</strong> of{" "}
              <strong className="text-seller-text">{totalPages}</strong> ·{" "}
              {paginationTotal} categor{paginationTotal === 1 ? "y" : "ies"}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || currentStatus === STATUS.LOADING}
              className={cx(btnBase, btn.sm, btn.secondary)}
            >
              Next
              <Ic.ChevronRight className="h-3.5 w-3.5" />
            </button>
          </footer>
        ) : null}
      </div>

      <ToastStack toasts={toasts} onDismiss={removeToast} />

      {formModal ? (
        <CategoryFormModal
          mode={formModal.mode}
          initial={formModal.initial}
          parentContext={formModal.parentContext}
          busy={formSubmitting}
          error={formError}
          onClose={() => {
            if (formSubmitting) return;
            setFormModal(null);
            setFormError(null);
          }}
          onSubmit={submitForm}
        />
      ) : null}

      {confirmAction ? (
        <ConfirmDialog
          title={confirmAction.title}
          message={confirmAction.message}
          confirmLabel={confirmAction.confirmLabel}
          danger={confirmAction.danger}
          busy={confirmBusy}
          onConfirm={runConfirm}
          onCancel={() => {
            if (confirmBusy) return;
            setConfirmAction(null);
          }}
        />
      ) : null}

      {errorDialog ? (
        <ErrorDialog
          error={errorDialog.error}
          context={errorDialog.context}
          onClose={dismissError}
          onRetry={
            errorDialog.retry
              ? () => {
                  dismissError();
                  errorDialog.retry();
                }
              : null
          }
        />
      ) : null}
    </div>
  );
}