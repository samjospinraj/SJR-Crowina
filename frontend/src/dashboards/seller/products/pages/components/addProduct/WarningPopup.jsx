import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/* =========================================================
   SJR CROWNIA
   WARNING POPUP
   ---------------------------------------------------------
   A reusable warning / confirmation dialog used across the
   seller product form.

   USE CASES
     • Duplicate SKU warnings
     • Unsaved-changes prompts
     • Delete / clear confirmations
     • Validation blockers
     • Resubmission warnings
     • Success acknowledgments

   TONES
     warning  → amber  (needs attention, not destructive)
     danger   → rose   (destructive, irreversible)
     info     → sky    (neutral notification)
     success  → emerald (positive confirmation)

   FEATURES
     • Body list of items (e.g. duplicate SKU codes)
     • Optional bullet points / detail rows
     • Confirm + cancel actions
     • Optional checkbox (e.g. "Don't ask again")
     • ESC to cancel, Enter to confirm
     • Focus trap + return focus
     • Sticky footer with safe-area padding on mobile
     • Bottom sheet on mobile, centered dialog on desktop
     • Full reduced-motion support

   DESIGN
     • Light mode only
     • GPU-friendly motion
     • Reduced-motion aware
========================================================= */

/* =========================================================
   TONE REGISTRY
========================================================= */
const TONES = Object.freeze({
  warning: {
    ribbon: "from-amber-300 via-amber-500 to-amber-300",
    headerIcon:
      "bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-amber-500/25",
    chip: "border-amber-200 bg-amber-50 text-amber-700",
    primaryBtn:
      "bg-gradient-to-r from-amber-400 to-amber-600 text-slate-900 shadow-[0_10px_24px_-14px_rgba(245,158,11,.95)] hover:-translate-y-0.5",
    ring: "focus-visible:ring-amber-300",
    dot: "bg-amber-500",
    bullet: "bg-amber-400",
    icon: "!",
  },
  danger: {
    ribbon: "from-rose-300 via-rose-500 to-rose-300",
    headerIcon:
      "bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-rose-500/25",
    chip: "border-rose-200 bg-rose-50 text-rose-700",
    primaryBtn:
      "bg-rose-500 text-white shadow-md hover:bg-rose-600 hover:-translate-y-0.5",
    ring: "focus-visible:ring-rose-300",
    dot: "bg-rose-500",
    bullet: "bg-rose-400",
    icon: "!",
  },
  info: {
    ribbon: "from-sky-300 via-sky-500 to-sky-300",
    headerIcon:
      "bg-gradient-to-br from-sky-400 to-sky-600 text-white shadow-sky-500/25",
    chip: "border-sky-200 bg-sky-50 text-sky-700",
    primaryBtn:
      "bg-gradient-to-r from-sky-400 to-sky-600 text-white shadow-[0_10px_24px_-14px_rgba(56,189,248,.9)] hover:-translate-y-0.5",
    ring: "focus-visible:ring-sky-300",
    dot: "bg-sky-500",
    bullet: "bg-sky-400",
    icon: "i",
  },
  success: {
    ribbon: "from-emerald-300 via-emerald-500 to-emerald-300",
    headerIcon:
      "bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-emerald-500/25",
    chip: "border-emerald-200 bg-emerald-50 text-emerald-700",
    primaryBtn:
      "bg-gradient-to-r from-emerald-400 to-emerald-600 text-white shadow-[0_10px_24px_-14px_rgba(16,185,129,.9)] hover:-translate-y-0.5",
    ring: "focus-visible:ring-emerald-300",
    dot: "bg-emerald-500",
    bullet: "bg-emerald-400",
    icon: "✓",
  },
});

/* =========================================================
   MOTION CSS
========================================================= */
const MOTION_CSS = `
@media (prefers-reduced-motion: reduce){
  *,*::before,*::after{
    animation-duration:.01ms!important;
    animation-iteration-count:1!important;
    transition-duration:.01ms!important;
  }
}
@keyframes wp-backdrop{from{opacity:0}to{opacity:1}}
@keyframes wp-backdrop-out{from{opacity:1}to{opacity:0}}
@keyframes wp-sheet-up{from{opacity:0;transform:translate3d(0,100%,0)}to{opacity:1;transform:translate3d(0,0,0)}}
@keyframes wp-sheet-down{from{opacity:1;transform:translate3d(0,0,0)}to{opacity:0;transform:translate3d(0,100%,0)}}
@keyframes wp-dialog{from{opacity:0;transform:scale(.94) translate3d(0,8px,0)}to{opacity:1;transform:scale(1) translate3d(0,0,0)}}
@keyframes wp-dialog-out{from{opacity:1;transform:scale(1) translate3d(0,0,0)}to{opacity:0;transform:scale(.96) translate3d(0,6px,0)}}
@keyframes wp-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.05)}100%{opacity:1;transform:scale(1)}}
@keyframes wp-slide-in{from{opacity:0;transform:translate3d(0,6px,0)}to{opacity:1;transform:translate3d(0,0,0)}}
@keyframes wp-ribbon{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes wp-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
@keyframes wp-pulse{0%,100%{box-shadow:0 0 0 0 rgba(220,38,38,.35)}50%{box-shadow:0 0 0 8px rgba(220,38,38,0)}}
.wp-backdrop{animation:wp-backdrop .22s ease-out both}
.wp-backdrop-out{animation:wp-backdrop-out .18s ease-in both}
.wp-sheet-up{animation:wp-sheet-up .32s cubic-bezier(.22,1,.36,1) both}
.wp-sheet-down{animation:wp-sheet-down .22s ease-in both}
.wp-dialog{animation:wp-dialog .28s cubic-bezier(.22,1,.36,1) both}
.wp-dialog-out{animation:wp-dialog-out .18s ease-in both}
.wp-pop{animation:wp-pop .25s cubic-bezier(.16,1,.3,1) both}
.wp-slide-in{animation:wp-slide-in .3s cubic-bezier(.16,1,.3,1) both}
.wp-pulse{animation:wp-pulse 1.8s ease-in-out infinite}
`;

const STYLE_ID = "sjr-warning-popup-v1";
let styleInjected = false;

function usePopupStyles() {
  useEffect(() => {
    if (styleInjected || typeof document === "undefined") return undefined;
    if (document.getElementById(STYLE_ID)) {
      styleInjected = true;
      return undefined;
    }
    const el = document.createElement("style");
    el.id = STYLE_ID;
    el.textContent = MOTION_CSS;
    document.head.appendChild(el);
    styleInjected = true;
    return undefined;
  }, []);
}

/* =========================================================
   UTILITIES
========================================================= */
const cx = (...a) => a.filter(Boolean).join(" ");

const FOCUSABLE =
  'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

/* =========================================================
   ICONS
========================================================= */
const IconAlert = (p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path
      fillRule="evenodd"
      d="M12 2.5a1.25 1.25 0 011.06.6l9.25 16.5A1.25 1.25 0 0121.25 21.5H2.75A1.25 1.25 0 011.69 19.6l9.25-16.5A1.25 1.25 0 0112 2.5zM12 8a1 1 0 00-1 1v5a1 1 0 102 0V9a1 1 0 00-1-1zm0 10a1.25 1.25 0 100-2.5 1.25 1.25 0 000 2.5z"
      clipRule="evenodd"
    />
  </svg>
);

const IconClose = (p) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    aria-hidden="true"
    {...p}
  >
    <path d="M6 6l8 8M14 6l-8 8" />
  </svg>
);

const IconCheck = (p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path
      fillRule="evenodd"
      d="M16.7 5.3a1 1 0 010 1.4l-7.5 7.5a1 1 0 01-1.4 0l-3.5-3.5a1 1 0 011.4-1.4l2.8 2.8 6.8-6.8a1 1 0 011.4 0z"
      clipRule="evenodd"
    />
  </svg>
);

const IconInfo = (p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path
      fillRule="evenodd"
      d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 4a1.25 1.25 0 110 2.5A1.25 1.25 0 0112 6zm-1 5a1 1 0 112 0v6a1 1 0 11-2 0v-6z"
      clipRule="evenodd"
    />
  </svg>
);

/* =========================================================
   USE FOCUS TRAP
========================================================= */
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
export default function WarningPopup({
  open = false,
  onClose,
  onConfirm,
  tone = "warning",
  title,
  description,
  icon,
  items = [],
  onItemClick,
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
  usePopupStyles();

  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localChecked, setLocalChecked] = useState(
    checkbox?.checked ?? false
  );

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, preventEnterConfirm, confirmDisabled, loading, busy]);

  useEffect(() => {
    if (!open || typeof document === "undefined") return undefined;
    const prev = document.body.style.overflow;
    const prevPad = document.body.style.paddingRight;
    const scrollBar =
      window.innerWidth - document.documentElement.clientWidth;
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
          closing ? "wp-backdrop-out" : "wp-backdrop"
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
          closing
            ? "wp-sheet-down sm:wp-dialog-out"
            : "wp-sheet-up sm:wp-dialog"
        )}
      >
        <span
          aria-hidden="true"
          className={cx(
            "pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r bg-[length:200%_100%] motion-safe:animate-[wp-ribbon_7s_ease-in-out_infinite]",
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
              tone === "danger" && "wp-pulse"
            )}
          >
            {icon ||
              (tone === "success" ? (
                <IconCheck className="h-5 w-5" />
              ) : tone === "info" ? (
                <IconInfo className="h-5 w-5" />
              ) : (
                <IconAlert className="h-5 w-5" />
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
              <IconClose className="h-3.5 w-3.5" />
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
              {items.map((item, i) => {
                const content = (
                  <>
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
                    <span className="min-w-0 flex-1">
                      <span
                        className={cx(
                          "block text-[0.78rem] font-black",
                          item.mono
                            ? "truncate font-mono text-[0.72rem] tracking-tight"
                            : "text-slate-900"
                        )}
                      >
                        {item.label}
                      </span>
                      {item.detail && (
                        <span className="mt-0.5 block text-[0.68rem] font-medium leading-4 text-slate-500">
                          {item.detail}
                        </span>
                      )}
                    </span>
                  </>
                );

                return (
                  <li
                    key={`${item.label}-${i}`}
                    style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}
                    className={cx(
                      "wp-slide-in rounded-xl border",
                      tone === "danger" || tone === "warning"
                        ? "border-rose-100 bg-rose-50/40"
                        : tone === "info"
                        ? "border-sky-100 bg-sky-50/40"
                        : "border-emerald-100 bg-emerald-50/40"
                    )}
                  >
                    {onItemClick && item.path ? (
                      <button
                        type="button"
                        onClick={() => onItemClick(item, i)}
                        aria-label={`Go to ${item.label}`}
                        className={cx(
                          "flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left",
                          "focus:outline-none focus-visible:ring-2 focus-visible:ring-inset",
                          cfg.ring
                        )}
                      >
                        {content}
                      </button>
                    ) : (
                      <div className="flex items-start gap-2.5 px-3 py-2">
                        {content}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {hasBullets && (
            <ul role="list" className="mt-3 space-y-1.5">
              {bullets.map((bullet, i) => (
                <li
                  key={`${bullet}-${i}`}
                  style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}
                  className="wp-slide-in flex items-start gap-2 text-[0.74rem] font-medium leading-5 text-slate-600"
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
                    ? "border-seller-gold-500 bg-seller-gold-500 text-white"
                    : "border-slate-300 bg-white hover:border-seller-gold-400",
                  cfg.ring
                )}
              >
                {localChecked && <IconCheck className="wp-pop h-3 w-3" />}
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
   HOOK — useWarningPopup
========================================================= */
export function useWarningPopup() {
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
export { TONES as WARNING_TONES };