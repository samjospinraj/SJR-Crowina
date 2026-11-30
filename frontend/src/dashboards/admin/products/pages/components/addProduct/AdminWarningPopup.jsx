"use strict";

/* =========================================================
   SJR CROWNIA ADMIN
   WARNING POPUP
   ---------------------------------------------------------
   Reusable warning / confirmation dialog with admin colors.
========================================================= */

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { AdminIcon, cx, useAdminStyles } from "./AdminTheme";

/* =========================================================
   TONE REGISTRY
========================================================= */
const TONES = Object.freeze({
  warning: {
    ribbon: "from-amber-300 via-amber-500 to-amber-300",
    headerIcon: "bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-amber-500/25",
    chip: "border-amber-200 bg-amber-50 text-amber-700",
    primaryBtn: "bg-gradient-to-r from-amber-400 to-amber-600 text-slate-900 shadow-[0_10px_24px_-14px_rgba(245,158,11,.95)] hover:-translate-y-0.5",
    ring: "focus-visible:ring-amber-300",
    dot: "bg-amber-500",
    bullet: "bg-amber-400",
    icon: "!",
  },
  danger: {
    ribbon: "from-rose-300 via-rose-500 to-rose-300",
    headerIcon: "bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-rose-500/25",
    chip: "border-rose-200 bg-rose-50 text-rose-700",
    primaryBtn: "bg-rose-500 text-white shadow-md hover:bg-rose-600 hover:-translate-y-0.5",
    ring: "focus-visible:ring-rose-300",
    dot: "bg-rose-500",
    bullet: "bg-rose-400",
    icon: "!",
  },
  info: {
    ribbon: "from-sky-300 via-sky-500 to-sky-300",
    headerIcon: "bg-gradient-to-br from-sky-400 to-sky-600 text-white shadow-sky-500/25",
    chip: "border-sky-200 bg-sky-50 text-sky-700",
    primaryBtn: "bg-gradient-to-r from-sky-400 to-sky-600 text-white shadow-[0_10px_24px_-14px_rgba(56,189,248,.9)] hover:-translate-y-0.5",
    ring: "focus-visible:ring-sky-300",
    dot: "bg-sky-500",
    bullet: "bg-sky-400",
    icon: "i",
  },
  success: {
    ribbon: "from-emerald-300 via-emerald-500 to-emerald-300",
    headerIcon: "bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-emerald-500/25",
    chip: "border-emerald-200 bg-emerald-50 text-emerald-700",
    primaryBtn: "bg-gradient-to-r from-emerald-400 to-emerald-600 text-white shadow-[0_10px_24px_-14px_rgba(16,185,129,.9)] hover:-translate-y-0.5",
    ring: "focus-visible:ring-emerald-300",
    dot: "bg-emerald-500",
    bullet: "bg-emerald-400",
    icon: "✓",
  },
});

const FOCUSABLE =
  'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

function useFocusTrap(active, containerRef, returnFocusRef) {
  useEffect(() => {
    if (!active || typeof document === "undefined") return undefined;
    const container = containerRef.current;
    if (!container) return undefined;

    const previouslyFocused = document.activeElement;

    const timer = setTimeout(() => {
      const nodes = container.querySelectorAll(FOCUSABLE);
      const first = nodes[0];
      if (first) first.focus();
      else container.focus();
    }, 60);

    const onKeyDown = (event) => {
      if (event.key !== "Tab") return;
      const nodes = container.querySelectorAll(FOCUSABLE);
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    container.addEventListener("keydown", onKeyDown);

    return () => {
      clearTimeout(timer);
      container.removeEventListener("keydown", onKeyDown);
      const target = returnFocusRef?.current || previouslyFocused;
      if (target?.focus) target.focus();
    };
  }, [active, containerRef, returnFocusRef]);
}

/* =========================================================
   WARNING POPUP
========================================================= */
export default function AdminWarningPopup({
  open = false,
  onClose,
  onConfirm,
  tone = "warning",
  title,
  description,
  icon,
  items = [],
  bullets = [],
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  confirmDisabled = false,
  loading = false,
  dismissible = true,
  secondaryAction = null,
  checkbox = null,
  preventEnterConfirm = false,
  size = "md",
  footerNote,
}) {
  useAdminStyles();

  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localChecked, setLocalChecked] = useState(checkbox?.checked ?? false);

  const panelRef = useRef(null);
  const returnFocusRef = useRef(null);

  const cfg = TONES[tone] || TONES.warning;

  useEffect(() => {
    if (checkbox) setLocalChecked(checkbox.checked ?? false);
  }, [checkbox]);

  useEffect(() => {
    if (open) {
      returnFocusRef.current = document.activeElement;
    }
  }, [open]);

  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      return undefined;
    }
    if (!mounted) return undefined;
    setClosing(true);
    const t = setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, 220);
    return () => clearTimeout(t);
  }, [open, mounted]);

  useEffect(() => {
    if (!open || !dismissible || loading) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, dismissible, loading, onClose]);

  useEffect(() => {
    if (!open || preventEnterConfirm) return undefined;
    const onKey = (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        const tag = (document.activeElement?.tagName || "").toLowerCase();
        if (tag === "textarea" || tag === "input" || tag === "select") return;
        if (confirmDisabled || loading || busy) return;
        e.preventDefault();
        handleConfirm();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, preventEnterConfirm, confirmDisabled, loading, busy]);

  useEffect(() => {
    if (!open || typeof document === "undefined") return undefined;
    const prev = document.body.style.overflow;
    const prevPad = document.body.style.paddingRight;
    const scrollBar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollBar > 0) document.body.style.paddingRight = `${scrollBar}px`;
    return () => {
      document.body.style.overflow = prev;
      document.body.style.paddingRight = prevPad;
    };
  }, [open]);

  useFocusTrap(mounted && !closing, panelRef, returnFocusRef);

  const handleConfirm = useCallback(async () => {
    if (busy || loading || confirmDisabled) return;
    try {
      setBusy(true);
      if (checkbox && localChecked !== checkbox.checked) {
        checkbox.onChange?.(localChecked);
      }
      await onConfirm?.();
    } finally {
      setBusy(false);
    }
  }, [busy, loading, confirmDisabled, onConfirm, checkbox, localChecked]);

  const handleCancel = useCallback(() => {
    if (busy || loading) return;
    onClose?.();
  }, [busy, loading, onClose]);

  const handleBackdrop = useCallback(
    (e) => {
      if (e.target !== e.currentTarget) return;
      if (!dismissible) return;
      handleCancel();
    },
    [dismissible, handleCancel]
  );

  const sizeCls = useMemo(
    () =>
      ({
        sm: "sm:max-w-sm",
        md: "sm:max-w-md",
        lg: "sm:max-w-lg",
      }[size] || "sm:max-w-md"),
    [size]
  );

  if (!mounted) return null;

  const hasItems = Array.isArray(items) && items.length > 0;
  const hasBullets = Array.isArray(bullets) && bullets.length > 0;
  const showCancel = cancelLabel !== null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center p-2 sm:items-center sm:p-4"
      aria-hidden={!open}
      onClick={handleBackdrop}
    >
      <div
        className={cx(
          "absolute inset-0 bg-slate-950/55 backdrop-blur-sm",
          closing ? "admin-fade-in" : "admin-fade-in"
        )}
        aria-hidden="true"
      />

      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="wp-title"
        aria-describedby="wp-desc"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={cx(
          "relative flex w-full max-w-[calc(100vw-1rem)] flex-col overflow-hidden bg-white shadow-2xl outline-none",
          "rounded-[1.5rem] sm:rounded-[1.75rem]",
          "max-h-[94dvh] sm:max-h-[88dvh]",
          sizeCls,
          closing ? "admin-dock-in" : "admin-dock-in"
        )}
      >
        <span
          aria-hidden="true"
          className={cx(
            "pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r bg-[length:200%_100%] motion-safe:animate-[admin-ribbon_7s_ease-in-out_infinite]",
            cfg.ribbon
          )}
        />

        <div className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-slate-200 sm:hidden" />

        <div className="flex items-start gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
          <span
            aria-hidden="true"
            className={cx(
              "grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-lg font-black shadow-lg",
              cfg.headerIcon,
              tone === "danger" && "motion-safe:animate-pulse"
            )}
          >
            {icon ||
              (tone === "success" ? (
                <AdminIcon name="check" className="h-5 w-5" />
              ) : tone === "info" ? (
                <AdminIcon name="info" className="h-5 w-5" />
              ) : (
                <AdminIcon name="alert" className="h-5 w-5" />
              ))}
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p
                className={cx(
                  "text-[0.58rem] font-black uppercase tracking-[0.14em]",
                  cfg.chip.split(" ").slice(-1)[0]
                )}
              >
                {tone === "danger"
                  ? "Destructive"
                  : tone === "warning"
                  ? "Warning"
                  : tone === "info"
                  ? "Notice"
                  : "Success"}
              </p>

              {hasItems && (
                <span
                  className={cx(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.55rem] font-black uppercase tracking-wide",
                    cfg.chip
                  )}
                >
                  <span className={cx("h-1.5 w-1.5 rounded-full", cfg.dot)} />
                  {items.length} item{items.length === 1 ? "" : "s"}
                </span>
              )}
            </div>

            <h3
              id="wp-title"
              className="mt-1 text-[1rem] font-black tracking-tight text-slate-900 sm:text-[1.05rem]"
            >
              {title}
            </h3>
          </div>

          {dismissible && (
            <button
              type="button"
              onClick={handleCancel}
              disabled={busy || loading}
              aria-label="Close dialog"
              className={cx(
                "grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500 transition-all duration-200 hover:bg-slate-200 hover:text-slate-800 active:scale-90 disabled:opacity-60",
                "focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
                cfg.ring
              )}
            >
              <AdminIcon name="close" className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          {description && (
            <div
              id="wp-desc"
              className="text-[0.78rem] font-medium leading-relaxed text-slate-600"
            >
              {description}
            </div>
          )}

          {hasItems && (
            <ul
              role="list"
              className={cx("mt-3 space-y-1.5", hasBullets && "mt-3")}
            >
              {items.map((item, i) => (
                <li
                  key={`${item.label}-${i}`}
                  style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}
                  className={cx(
                    "admin-slide-in flex items-start gap-2.5 rounded-xl border px-3 py-2",
                    tone === "danger" || tone === "warning"
                      ? "border-rose-100 bg-rose-50/40"
                      : tone === "info"
                      ? "border-sky-100 bg-sky-50/40"
                      : "border-emerald-100 bg-emerald-50/40"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cx(
                      "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[0.6rem] font-black text-white",
                      tone === "danger" || tone === "warning"
                        ? "bg-rose-500"
                        : tone === "info"
                        ? "bg-sky-500"
                        : "bg-emerald-500"
                    )}
                  >
                    {item.icon || (tone === "success" ? "✓" : "!")}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p
                      className={cx(
                        "text-[0.78rem] font-black",
                        item.mono
                          ? "truncate font-mono text-[0.72rem] tracking-tight"
                          : "text-slate-900"
                      )}
                    >
                      {item.label}
                    </p>

                    {item.detail && (
                      <p className="mt-0.5 text-[0.68rem] font-medium leading-4 text-slate-500">
                        {item.detail}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {hasBullets && (
            <ul role="list" className="mt-3 space-y-1.5">
              {bullets.map((bullet, i) => (
                <li
                  key={`${bullet}-${i}`}
                  style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}
                  className="admin-slide-in flex items-start gap-2 text-[0.74rem] font-medium leading-5 text-slate-600"
                >
                  <span
                    aria-hidden="true"
                    className={cx(
                      "mt-2 h-1.5 w-1.5 shrink-0 rounded-full",
                      cfg.bullet
                    )}
                  />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          )}

          {checkbox && (
            <label className="mt-4 flex cursor-pointer select-none items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 transition hover:border-slate-300">
              <button
                type="button"
                role="checkbox"
                aria-checked={localChecked}
                onClick={() => setLocalChecked((v) => !v)}
                disabled={busy || loading}
                className={cx(
                  "grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition-all duration-200 focus:outline-none focus-visible:ring-4",
                  localChecked
                    ? "border-amber-500 bg-amber-500 text-white"
                    : "border-slate-300 bg-white hover:border-amber-400",
                  cfg.ring
                )}
              >
                {localChecked && <AdminIcon name="check" className="admin-pop h-3 w-3" />}
              </button>
              <span className="min-w-0 flex-1 text-[0.74rem] font-semibold leading-5 text-slate-700">
                {checkbox.label}
              </span>
            </label>
          )}

          {secondaryAction && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => {
                  secondaryAction.onClick?.();
                  onClose?.();
                }}
                disabled={busy || loading}
                className={cx(
                  "inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[0.7rem] font-black text-slate-600 transition-all duration-200 hover:bg-slate-50 active:scale-95 disabled:opacity-60",
                  "focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
                  cfg.ring
                )}
              >
                {secondaryAction.label}
              </button>
            </div>
          )}

          {footerNote && (
            <p className="mt-4 text-[0.66rem] font-medium leading-4 text-slate-400">
              {footerNote}
            </p>
          )}
        </div>

        <div className="shrink-0 border-t border-slate-100 bg-slate-50/80 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:py-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end">
            {showCancel && (
              <button
                type="button"
                onClick={handleCancel}
                disabled={busy || loading}
                className={cx(
                  "min-h-[46px] flex-1 rounded-xl border border-slate-200 bg-white text-[0.78rem] font-black text-slate-600 transition-all duration-200 hover:bg-slate-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none sm:px-5",
                  "focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
                  cfg.ring
                )}
              >
                {cancelLabel}
              </button>
            )}

            <button
              type="button"
              onClick={handleConfirm}
              disabled={confirmDisabled || loading || busy}
              className={cx(
                "min-h-[46px] flex-1 rounded-xl text-[0.78rem] font-black shadow-sm transition-all duration-200 active:scale-[0.98] sm:flex-none sm:px-5",
                "focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
                cfg.ring,
                cfg.primaryBtn,
                (confirmDisabled || loading || busy) &&
                  "cursor-not-allowed opacity-60 hover:translate-y-0"
              )}
            >
              {loading || busy ? (
                <span className="inline-flex items-center justify-center gap-2">
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  Working…
                </span>
              ) : (
                confirmLabel
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   HOOK — useAdminWarningPopup
========================================================= */
export function useAdminWarningPopup() {
  const [config, setConfig] = useState(null);
  const [open, setOpen] = useState(false);

  const show = useCallback((next) => {
    setConfig(next);
    setOpen(true);
  }, []);

  const hide = useCallback(() => {
    setOpen(false);
  }, []);

  const props = useMemo(
    () => ({
      ...(config || {}),
      open,
      onClose: () => {
        hide();
        config?.onClose?.();
      },
      onConfirm: async () => {
        try {
          await config?.onConfirm?.();
        } finally {
          hide();
        }
      },
    }),
    [config, open, hide]
  );

  return { show, hide, props, open };
}

/* =========================================================
   NAMED EXPORTS
========================================================= */
export { TONES as ADMIN_WARNING_TONES };