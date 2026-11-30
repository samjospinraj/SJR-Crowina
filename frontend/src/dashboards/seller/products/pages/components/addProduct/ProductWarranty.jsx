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
   PRODUCT WARRANTY  ·  v2
   ---------------------------------------------------------
   Mirrors models/seller/product/ProductWarranty.js

   MASTER TOGGLE
     available  BOOLEAN  (default false)

   REQUIRED when available = true
     duration        STRING 2..80
     type            STRING 2..80
     provider        STRING 2..180
     serviceCenter   STRING 2..500

   OPTIONAL
     description     TEXT 5..5000
     conditions      TEXT 2..5000
     exclusions      TEXT 2..5000

   NEW IN v2
   ---------------------------------------------------------
   • Save / Cancel / Reset moved to a STICKY TOP ACTION BAR
     (desktop) + FLOATING BOTTOM DOCK (mobile).
   • Model-aligned limits (duration/type max 80, provider
     max 180, description min 5).
   • Suggestion chips replace <datalist> for warranty type.
   • SVG icons replace emoji in preview chips.
   • Toggle-off clears ALL fields.
   • Internal dirty tracking with optional parent override.
   • Rich 2026 animations.
========================================================= */

/* =========================================================
   LIMITS  (mirrors model)
========================================================= */
const LIMITS = Object.freeze({
  duration:      { min: 2, max: 80 },
  type:          { min: 2, max: 80 },
  provider:      { min: 2, max: 180 },
  description:   { min: 5, max: 5000 },
  conditions:    { min: 2, max: 5000 },
  exclusions:    { min: 2, max: 5000 },
  serviceCenter: { min: 2, max: 500 },
});

const CTRL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

const WARRANTY_TYPE_SUGGESTIONS = [
  "Manufacturer",
  "Seller",
  "Extended",
  "International",
  "On-site",
  "Carry-in",
];

/* =========================================================
   VALIDATOR
========================================================= */
export function validateWarranty(v = {}) {
  const errors = {};

  /* ---------------- available ---------------- */
  if (typeof v.available !== "boolean") {
    errors.available = "Availability must be true or false.";
  }

  const available = v.available === true;

  /* ---------------- required-when-available ---------------- */
  const checkRequired = (field, label, limits) => {
    const s = String(v[field] ?? "").trim();
    if (!s) {
      if (available) errors[field] = `${label} is required.`;
      return;
    }
    if (CTRL_RE.test(s)) errors[field] = `${label} contains invalid characters.`;
    else if (s.length < limits.min) errors[field] = `At least ${limits.min} characters.`;
    else if (s.length > limits.max) errors[field] = `Max ${limits.max} characters.`;
  };

  checkRequired("duration", "Warranty duration", LIMITS.duration);
  checkRequired("type", "Warranty type", LIMITS.type);
  checkRequired("provider", "Warranty provider", LIMITS.provider);
  checkRequired("serviceCenter", "Service center", LIMITS.serviceCenter);

  /* ---------------- optional ---------------- */
  const checkOptional = (field, label, limits) => {
    const s = String(v[field] ?? "").trim();
    if (!s) return;
    if (CTRL_RE.test(s)) errors[field] = `${label} contains invalid characters.`;
    else if (s.length < limits.min) errors[field] = `At least ${limits.min} characters.`;
    else if (s.length > limits.max) errors[field] = `Max ${limits.max} characters.`;
  };

  checkOptional("description", "Warranty description", LIMITS.description);
  checkOptional("conditions", "Warranty conditions", LIMITS.conditions);
  checkOptional("exclusions", "Warranty exclusions", LIMITS.exclusions);

  return errors;
}

/* =========================================================
   MOTION CSS
========================================================= */
const MOTION_CSS = `
@keyframes pw-fade-up{from{opacity:0;transform:translate3d(0,14px,0)}to{opacity:1;transform:none}}
@keyframes pw-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.05)}100%{opacity:1;transform:scale(1)}}
@keyframes pw-spin{to{transform:rotate(360deg)}}
@keyframes pw-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
@keyframes pw-breathe{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes pw-dock-in{from{opacity:0;transform:translateY(100%)}to{opacity:1;transform:translateY(0)}}
@keyframes pw-ribbon{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes pw-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
@keyframes pw-seal{0%{opacity:0;transform:scale(.4) rotate(-20deg)}70%{transform:scale(1.15) rotate(6deg)}100%{opacity:1;transform:scale(1) rotate(0)}}
@keyframes pw-slide-open{from{opacity:0;transform:translate3d(0,-6px,0)}to{opacity:1;transform:none}}

.pw-fade-up{animation:pw-fade-up .45s cubic-bezier(.16,1,.3,1) both}
.pw-pop{animation:pw-pop .25s cubic-bezier(.16,1,.3,1) both}
.pw-spin{animation:pw-spin .9s linear infinite}
.pw-shake{animation:pw-shake .35s ease-in-out}
.pw-breathe{animation:pw-breathe 2.4s ease-in-out infinite}
.pw-dock-in{animation:pw-dock-in .4s cubic-bezier(.16,1,.3,1) both}
.pw-ribbon{background-size:200% 100%;animation:pw-ribbon 7s ease-in-out infinite}
.pw-float{animation:pw-float 4s ease-in-out infinite}
.pw-seal{animation:pw-seal .55s cubic-bezier(.16,1,.3,1) both}
.pw-slide-open{animation:pw-slide-open .3s cubic-bezier(.16,1,.3,1) both}

.pw-glass{
  background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(255,255,255,.82));
  backdrop-filter:blur(18px) saturate(180%);
  -webkit-backdrop-filter:blur(18px) saturate(180%);
}

.pw-safe-bottom{padding-bottom:max(env(safe-area-inset-bottom), .5rem)}

@media (prefers-reduced-motion: reduce){
  .pw-fade-up,.pw-pop,.pw-spin,.pw-shake,.pw-breathe,.pw-dock-in,.pw-ribbon,.pw-float,.pw-seal,.pw-slide-open{
    animation:none!important
  }
  *{transition-duration:.01ms!important}
}
`;

const STYLE_ID = "sjr-product-warranty-v2";
let styleInjected = false;

function useWarrantyStyles() {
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

const BASE_INPUT =
  "peer w-full rounded-2xl border bg-white px-4 py-3 text-sm text-slate-900 outline-none transition-all duration-200 placeholder:text-slate-400 hover:border-slate-300 focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400";

const INPUT_OK =
  "border-slate-200/80 shadow-[0_1px_0_rgba(255,255,255,.8)_inset,0_1px_2px_rgba(15,23,42,.03)] focus:border-sky-400 focus:ring-sky-500/10";

const INPUT_BAD =
  "border-rose-300 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/10";

/* =========================================================
   ICONS
========================================================= */
const IconAlert = memo((p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm0-13a1 1 0 011 1v4a1 1 0 11-2 0V6a1 1 0 011-1zm0 9a1.25 1.25 0 100-2.5A1.25 1.25 0 0010 14z" clipRule="evenodd" />
  </svg>
));

const IconShield = memo((p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path fillRule="evenodd" d="M12 2.2l7.5 2.7c.4.15.7.55.7.98v6.05c0 4.6-3.1 8.9-7.4 10.3a1.6 1.6 0 01-1.06 0c-4.3-1.4-7.4-5.7-7.4-10.3V5.88c0-.43.3-.83.7-.98L12 2.2zm3.55 7.05a1 1 0 00-1.4-1.42L11.15 11 9.6 9.45a1 1 0 00-1.42 1.4l2.25 2.26a1 1 0 001.42 0l3.7-3.86z" clipRule="evenodd" />
  </svg>
));

const IconInfo = memo((p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9 9a1 1 0 012 0v5a1 1 0 11-2 0V9zm1-4a1 1 0 100 2 1 1 0 000-2z" clipRule="evenodd" />
  </svg>
));

const IconCheck = memo((p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path fillRule="evenodd" d="M16.7 5.3a1 1 0 010 1.4l-7.5 7.5a1 1 0 01-1.4 0l-3.5-3.5a1 1 0 011.4-1.4l2.8 2.8 6.8-6.8a1 1 0 011.4 0z" clipRule="evenodd" />
  </svg>
));

const IconX = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" {...p}>
    <path d="M6 6l8 8M14 6l-8 8" />
  </svg>
));

const IconClock = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <circle cx="10" cy="10" r="7.25" />
    <path d="M10 5.75V10l3 1.75" />
  </svg>
));

const IconBuilding = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M3.5 17.5h13M5 17.5V6l5-3 5 3v11.5M8 10h.01M8 13.5h.01M12 10h.01M12 13.5h.01" />
  </svg>
));

const IconTag = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M3 3h6l8 8-6 6-8-8V3z" />
    <circle cx="6.5" cy="6.5" r="1" />
  </svg>
));

const IconFile = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M4 3.5A1.5 1.5 0 015.5 2h5.5L15.5 6.5V15.5A1.5 1.5 0 0114 17H5.5A1.5 1.5 0 014 15.5v-12z" />
    <path d="M11 2v4.5h4.5M6.5 10h6M6.5 13h4" />
  </svg>
));

const IconMap = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M10 17.5s-5-4.5-5-8.5a5 5 0 0 1 10 0c0 4-5 8.5-5 8.5z" />
    <circle cx="10" cy="9" r="1.75" />
  </svg>
));

const IconBan = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <circle cx="10" cy="10" r="7.25" />
    <path d="M4.75 4.75l10.5 10.5" />
  </svg>
));

const IconSave = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M4 4.5A1.5 1.5 0 015.5 3h7.5L17 6.5V15.5A1.5 1.5 0 0115.5 17h-10A1.5 1.5 0 014 15.5v-11z" />
    <path d="M7 3v4h5M7 17v-5h6v5" />
  </svg>
));

const IconLoader = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" {...p}>
    <path d="M10 3a7 7 0 017 7" />
    <path d="M10 3a7 7 0 00-7 7" opacity="0.3" />
  </svg>
));

const IconRefresh = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M17 10a7 7 0 11-2-4.9L17 7M17 3v4h-4" />
  </svg>
));

const IconClose = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" {...p}>
    <path d="M6 6l8 8M14 6l-8 8" />
  </svg>
));

/* =========================================================
   PROGRESS RING
========================================================= */
const ProgressRing = memo(function ProgressRing({ value = 0, size = 44 }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, value));
  const done = clamped >= 100;

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      aria-label={`Warranty completion ${clamped}%`}
    >
      <svg viewBox="0 0 40 40" className="-rotate-90" style={{ width: size, height: size }}>
        <circle cx="20" cy="20" r={r} strokeWidth="4" className="fill-none stroke-slate-200/80" />
        <circle
          cx="20" cy="20" r={r} strokeWidth="4" strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * clamped) / 100}
          className={cx(
            "fill-none transition-[stroke-dashoffset] duration-700 ease-out",
            done ? "stroke-emerald-500" : "stroke-sky-500"
          )}
        />
      </svg>
      <span className={cx(
        "absolute inset-0 grid place-items-center text-[10px] font-bold tabular-nums",
        done ? "text-emerald-600" : "text-slate-600"
      )}>
        {clamped}%
      </span>
    </div>
  );
});

/* =========================================================
   FIELD SHELL
========================================================= */
const Field = memo(function Field({
  id, label, required, hint, error, show, className, delay = 0,
  action, valid, children,
}) {
  return (
    <div
      className={cx("pw-fade-up group", className)}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <label
          htmlFor={id}
          className="flex items-center gap-2 text-[12.5px] font-semibold tracking-tight text-slate-700 transition-colors duration-200 group-focus-within:text-sky-700 sm:text-[13px]"
        >
          <span>{label}</span>
          {required && <span className="text-rose-500" aria-hidden="true">*</span>}
          {valid && !show && (
            <span className="pw-pop grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-white">
              <IconCheck className="h-2.5 w-2.5" />
            </span>
          )}
        </label>
        {action}
      </div>

      {children}

      <div className="mt-2 min-h-[18px]">
        {show && error ? (
          <p
            id={`${id}-error`}
            role="alert"
            className="pw-pop flex items-start gap-1.5 text-[11.5px] font-medium leading-tight text-rose-600 sm:text-[12px]"
          >
            <IconAlert className="mt-px h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </p>
        ) : hint ? (
          <p id={`${id}-hint`} className="text-[11.5px] leading-tight text-slate-400 sm:text-[12px]">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
});

/* =========================================================
   COUNTER
========================================================= */
const Counter = memo(function Counter({ value = "", min, max }) {
  const len = String(value ?? "").trim().length;
  const near = max && len > max * 0.85;
  const over = max && len > max;

  return (
    <span
      className={cx(
        "tabular-nums text-[10.5px] font-semibold transition-colors duration-200 sm:text-[11px]",
        over ? "text-rose-500" : near ? "text-amber-500" : "text-slate-400"
      )}
      aria-live="polite"
    >
      {len}
      <span className="text-slate-300">/{max}</span>
      {min && len > 0 && len < min && (
        <span className="ml-1 text-amber-500">min {min}</span>
      )}
    </span>
  );
});

/* =========================================================
   MASTER TOGGLE
========================================================= */
const MasterToggle = memo(function MasterToggle({ enabled, onToggle, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      onClick={onToggle}
      disabled={disabled}
      className={cx(
        "group relative flex w-full items-center gap-3 overflow-hidden rounded-2xl border p-3.5 text-left transition-all duration-300 sm:p-4",
        disabled && "cursor-not-allowed opacity-60",
        enabled
          ? "border-sky-300 bg-gradient-to-br from-sky-50 via-white to-white shadow-[0_8px_24px_-20px_rgba(56,189,248,.7)]"
          : "border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/40"
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "grid h-10 w-10 shrink-0 place-items-center rounded-2xl ring-1 ring-inset transition-all duration-300",
          enabled
            ? "bg-gradient-to-br from-sky-500 to-sky-600 text-white ring-sky-300 shadow-md shadow-sky-500/25"
            : "bg-slate-100 text-slate-500 ring-slate-200"
        )}
      >
        <IconShield className="h-5 w-5" />
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-bold text-slate-900 sm:text-sm">
            {enabled ? "Warranty is available" : "Offer a warranty on this product"}
          </span>
          {enabled && (
            <span className="pw-pop inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-sky-700">
              <IconCheck className="h-2.5 w-2.5" />
              Enabled
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-[11px] font-medium leading-5 text-slate-500 sm:text-[11.5px]">
          {enabled
            ? "Buyers see duration, provider, and service details."
            : "Optional — turn on to disclose warranty coverage."}
        </span>
      </span>

      <span
        aria-hidden="true"
        className={cx(
          "relative h-7 w-12 shrink-0 rounded-full transition-colors duration-300",
          enabled ? "bg-sky-500" : "bg-slate-300"
        )}
      >
        <span
          className={cx(
            "absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-md transition-all duration-300 ease-out",
            enabled ? "left-[22px]" : "left-0.5"
          )}
        />
      </span>
    </button>
  );
});

/* =========================================================
   LIVE PREVIEW
========================================================= */
const WarrantyPreview = memo(function WarrantyPreview({
  enabled, duration, type, provider, serviceCenter,
  description, conditions, exclusions,
}) {
  const hasContent =
    enabled &&
    (String(duration ?? "").trim().length > 0 ||
      String(provider ?? "").trim().length > 0);

  return (
    <div
      aria-hidden="true"
      className={cx(
        "relative overflow-hidden rounded-2xl border p-4 transition-all duration-300 sm:p-5",
        hasContent
          ? "border-sky-200 bg-gradient-to-br from-sky-50 via-white to-white"
          : "border-slate-200 bg-slate-50/70"
      )}
    >
      <div className="relative flex items-start gap-4">
        <div
          className={cx(
            "relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl ring-2 transition-all duration-300",
            hasContent
              ? "bg-gradient-to-br from-sky-500 to-sky-700 text-white shadow-lg shadow-sky-500/25 ring-white pw-seal"
              : "bg-white text-slate-400 ring-slate-200"
          )}
        >
          <IconShield className="h-8 w-8" />
          {hasContent && (
            <span className="pw-seal absolute -bottom-2 -right-2 grid h-6 w-6 place-items-center rounded-full bg-emerald-500 text-white ring-2 ring-white">
              <IconCheck className="h-3 w-3" strokeWidth={3} />
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p
            className={cx(
              "text-[10px] font-black uppercase tracking-[0.14em]",
              hasContent ? "text-sky-700" : "text-slate-400"
            )}
          >
            Buyer sees
          </p>

          <p
            className={cx(
              "mt-1 text-[16px] font-bold tracking-tight transition-colors sm:text-[17px]",
              hasContent ? "text-slate-900" : "text-slate-400"
            )}
          >
            {hasContent
              ? `${duration || "Warranty"} · ${type || "Coverage"}`
              : "Warranty disclosure"}
          </p>

          {hasContent && provider && (
            <p className="mt-0.5 truncate text-[11.5px] font-semibold text-slate-500">
              Provided by {provider}
            </p>
          )}

          {hasContent && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {duration && <Chip icon={<IconClock className="h-3 w-3" />}>{duration}</Chip>}
              {type && <Chip icon={<IconTag className="h-3 w-3" />}>{type}</Chip>}
              {serviceCenter && (
                <Chip icon={<IconMap className="h-3 w-3" />}>Service center</Chip>
              )}
              {description && <Chip icon={<IconFile className="h-3 w-3" />}>Details</Chip>}
              {conditions && <Chip icon={<IconCheck className="h-3 w-3" />}>Conditions</Chip>}
              {exclusions && <Chip icon={<IconBan className="h-3 w-3" />}>Exclusions</Chip>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

const Chip = memo(function Chip({ icon, children }) {
  return (
    <span className="pw-pop inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white px-2 py-0.5 text-[10.5px] font-bold text-sky-800">
      <span aria-hidden="true" className="grid h-3 w-3 place-items-center text-sky-600">
        {icon}
      </span>
      <span className="truncate">{children}</span>
    </span>
  );
});

/* =========================================================
   TOP ACTION BAR
========================================================= */
const TopActionBar = memo(function TopActionBar({
  dirty, saving, errorCount, showAllErrors,
  onSave, onCancel, onReset,
  disabled, completion = 0,
}) {
  const handleSave = useCallback(() => {
    if (saving || disabled || errorCount > 0) return;
    onSave?.();
  }, [saving, disabled, errorCount, onSave]);

  const handleCancel = useCallback(() => {
    if (saving || disabled) return;
    onCancel?.();
  }, [saving, disabled, onCancel]);

  const handleReset = useCallback(() => {
    if (saving || disabled || !dirty) return;
    onReset?.();
  }, [saving, disabled, dirty, onReset]);

  useEffect(() => {
    const onKey = (e) => {
      const isSave = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s";
      if (!isSave) return;
      e.preventDefault();
      handleSave();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleSave]);

  const hasBlockers = errorCount > 0 && showAllErrors;
  const canSave = errorCount === 0;

  return (
    <div
      className={cx(
        "pw-glass sticky top-2 z-30 mb-4 hidden rounded-2xl border px-5 py-3 shadow-[0_14px_40px_-20px_rgba(15,23,42,.18)] lg:block",
        hasBlockers ? "border-rose-200" : dirty ? "border-amber-200" : "border-slate-200/80"
      )}
      role="region"
      aria-label="Warranty actions"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <ProgressRing value={completion} size={40} />
          <div className="min-w-0">
            <p className={cx(
              "truncate text-[13px] font-bold",
              hasBlockers ? "text-rose-700" : dirty ? "text-slate-800" : "text-emerald-700"
            )}>
              {hasBlockers
                ? `${errorCount} issue${errorCount > 1 ? "s" : ""} to fix`
                : dirty
                  ? "Unsaved warranty changes"
                  : "Warranty saved"}
            </p>
            <p className="truncate text-[11px] font-medium text-slate-500">
              {hasBlockers
                ? "Fix the highlighted fields, then save."
                : dirty
                  ? "Save to keep your changes."
                  : "You can safely move on."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            disabled={!dirty || saving || disabled}
            aria-label="Reset changes"
            className={cx(
              "hidden h-11 items-center gap-1.5 rounded-2xl border px-3.5 text-[13px] font-bold transition-all duration-150 sm:inline-flex",
              !dirty || saving || disabled
                ? "cursor-not-allowed border-slate-200 bg-slate-50/60 text-slate-400"
                : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 active:scale-[.98]"
            )}
          >
            <IconRefresh className="h-4 w-4" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={handleCancel}
            disabled={saving || disabled}
            className={cx(
              "inline-flex h-11 min-w-[6rem] items-center justify-center gap-2 rounded-2xl border px-4 text-[13px] font-bold transition-all duration-150",
              saving || disabled
                ? "cursor-not-allowed border-slate-200 bg-slate-50/60 text-slate-400"
                : "border-slate-300 bg-white text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 active:scale-[.98]"
            )}
            aria-label="Cancel changes"
          >
            <IconClose className="h-4 w-4" />
            <span>Cancel</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || disabled || !canSave}
            title={!canSave ? "Fix validation errors first" : undefined}
            className={cx(
              "inline-flex h-11 min-w-[11rem] items-center justify-center gap-2 rounded-2xl px-4 text-[13px] font-bold text-white shadow-lg transition-all duration-150",
              saving || disabled || !canSave
                ? "cursor-not-allowed bg-slate-300 shadow-none"
                : "bg-gradient-to-r from-sky-500 to-blue-600 shadow-sky-500/30 hover:from-sky-600 hover:to-blue-700 hover:shadow-sky-500/40 active:scale-[.98]"
            )}
            aria-busy={saving || undefined}
          >
            {saving ? (
              <IconLoader className="pw-spin h-4 w-4" />
            ) : (
              <IconSave className="h-4 w-4" />
            )}
            <span>{saving ? "Saving…" : "Save warranty"}</span>
            <span className="hidden text-[10px] font-black text-white/70 sm:inline">⌘S</span>
          </button>
        </div>
      </div>
    </div>
  );
});

/* =========================================================
   MOBILE DOCK
========================================================= */
const MobileDock = memo(function MobileDock({
  dirty, saving, errorCount, showAllErrors,
  onSave, onCancel, disabled, completion = 0,
}) {
  const handleSave = useCallback(() => {
    if (saving || disabled || errorCount > 0) return;
    onSave?.();
  }, [saving, disabled, errorCount, onSave]);

  const handleCancel = useCallback(() => {
    if (saving || disabled) return;
    onCancel?.();
  }, [saving, disabled, onCancel]);

  const hasBlockers = errorCount > 0 && showAllErrors;
  const canSave = errorCount === 0;

  return (
    <div
      className="pw-dock-in pw-glass pw-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 px-3 pt-3 lg:hidden"
      role="region"
      aria-label="Warranty actions"
    >
      <div className="mb-2.5 flex items-center gap-3">
        <ProgressRing value={completion} size={36} />
        <div className="min-w-0 flex-1">
          {hasBlockers ? (
            <p className="truncate text-[12px] font-bold text-rose-700">
              {errorCount} issue{errorCount > 1 ? "s" : ""} to fix
            </p>
          ) : dirty ? (
            <p className="truncate text-[12px] font-bold text-slate-700">Unsaved warranty changes</p>
          ) : (
            <p className="truncate text-[12px] font-bold text-emerald-700">Warranty saved</p>
          )}
          <p className="truncate text-[10.5px] font-medium text-slate-500">
            {completion}% complete
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 pb-3">
        <button
          type="button"
          onClick={handleCancel}
          disabled={saving || disabled}
          aria-label="Cancel"
          className={cx(
            "grid h-11 w-11 shrink-0 place-items-center rounded-2xl border transition-all duration-150",
            saving || disabled
              ? "cursor-not-allowed border-slate-200 bg-slate-50/60 text-slate-400"
              : "border-slate-300 bg-white text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 active:scale-[.98]"
          )}
        >
          <IconClose className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving || disabled || !canSave}
          className={cx(
            "inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl px-3 text-[12.5px] font-bold text-white shadow-lg transition-all duration-150",
            saving || disabled || !canSave
              ? "cursor-not-allowed bg-slate-300 shadow-none"
              : "bg-gradient-to-r from-sky-500 to-blue-600 shadow-sky-500/30 hover:from-sky-600 hover:to-blue-700 active:scale-[.98]"
          )}
          aria-busy={saving || undefined}
        >
          {saving ? <IconLoader className="pw-spin h-4 w-4" /> : <IconSave className="h-4 w-4" />}
          <span>{saving ? "Saving…" : "Save warranty"}</span>
        </button>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */
export default function ProductWarranty({
  value = {},
  onChange,
  disabled = false,
  showAllErrors = false,

  /* Save / cancel API */
  onSave,
  onCancel,
  onReset,
  saving = false,
  dirty: dirtyProp,
}) {
  useWarrantyStyles();

  const [touched, setTouched] = useState({});
  const [internalDirty, setInternalDirty] = useState(false);
  const durationRef = useRef(null);

  /* Always-fresh value ref */
  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);

  /* Baseline for reset / cancel */
  const baselineRef = useRef(value);

  /* ------------------------------------------------------
     STATE
  ------------------------------------------------------ */
  const enabled = value.available === true;

  const errors = useMemo(() => validateWarranty(value), [value]);
  const errorCount = useMemo(() => Object.keys(errors).length, [errors]);

  const visible = useCallback(
    (field) => (touched[field] || showAllErrors) && errors[field],
    [touched, showAllErrors, errors]
  );

  const isValid = useCallback(
    (field) => {
      const v = value[field];
      const hasV = v !== undefined && v !== null && String(v).trim() !== "";
      return hasV && !errors[field];
    },
    [value, errors]
  );

  const markTouched = useCallback((field) => {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  }, []);

  const set = useCallback(
    (patch) => {
      const current = valueRef.current;
      setInternalDirty(true);
      onChange?.({ ...current, ...patch });
    },
    [onChange]
  );

  /* ------------------------------------------------------
     TOGGLE
  ------------------------------------------------------ */
  const toggleEnabled = useCallback(() => {
    const next = !valueRef.current.available;
    if (next) {
      set({ available: true });
      setTimeout(() => durationRef.current?.focus(), 300);
    } else {
      /* Toggle off → clear all fields */
      set({
        available: false,
        duration: "",
        type: "",
        provider: "",
        description: "",
        conditions: "",
        exclusions: "",
        serviceCenter: "",
      });
    }
  }, [set]);

  /* ------------------------------------------------------
     COMPLETION
  ------------------------------------------------------ */
  const completion = useMemo(() => {
    if (!enabled) return 100;

    const required = ["duration", "type", "provider", "serviceCenter"];
    const optional = ["description", "conditions", "exclusions"];

    let filled = 0;
    let total = 0;

    for (const f of required) {
      total += 1;
      const v = value[f];
      if (v !== undefined && v !== null && String(v).trim() !== "") filled += 1;
    }
    for (const f of optional) {
      total += 1;
      const v = value[f];
      if (v !== undefined && v !== null && String(v).trim() !== "") filled += 1;
    }

    return Math.round((filled / total) * 100);
  }, [enabled, value]);

  /* ------------------------------------------------------
     DIRTY TRACKING
  ------------------------------------------------------ */
  useEffect(() => {
    if (dirtyProp === false) {
      baselineRef.current = value;
      setInternalDirty(false);
    }
  }, [value, dirtyProp]);

  const isDirty = typeof dirtyProp === "boolean" ? dirtyProp : internalDirty;

  /* ------------------------------------------------------
     SAVE / CANCEL / RESET
  ------------------------------------------------------ */
  const handleSave = useCallback(async () => {
    if (errorCount > 0) return;
    if (typeof onSave === "function") {
      const saved = await onSave({ value: valueRef.current });
      if (saved === false) return;
      baselineRef.current = { ...valueRef.current };
      if (typeof dirtyProp !== "boolean") setInternalDirty(false);
      return;
    }
    baselineRef.current = valueRef.current;
    setInternalDirty(false);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("sjr:product-warranty:saved", { detail: { value: valueRef.current } })
      );
    }
  }, [onSave, errorCount, dirtyProp]);

  const handleCancel = useCallback(() => {
    if (typeof onCancel === "function") {
      onCancel();
    } else {
      onChange?.({ ...baselineRef.current });
      setInternalDirty(false);
    }
    setTouched({});
  }, [onCancel, onChange]);

  const handleReset = useCallback(() => {
    if (typeof onReset === "function") {
      onReset();
    } else {
      onChange?.({ ...baselineRef.current });
      setInternalDirty(false);
    }
    setTouched({});
  }, [onReset, onChange]);

  /* ------------------------------------------------------
     SUGGESTION CHIP
  ------------------------------------------------------ */
  const applyTypeSuggestion = useCallback((t) => {
    set({ type: t });
    setTouched((prev) => ({ ...prev, type: true }));
  }, [set]);

  /* ------------------------------------------------------
     RENDER
  ------------------------------------------------------ */
  return (
    <section
      aria-labelledby="product-warranty-heading"
      className="pw-fade-up relative rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,.04)] sm:rounded-3xl"
    >
      {/* Desktop top action bar */}
      <div className="hidden px-5 pt-5 lg:block sm:px-6">
        <TopActionBar
          dirty={isDirty}
          saving={saving}
          errorCount={errorCount}
          showAllErrors={showAllErrors}
          onSave={handleSave}
          onCancel={handleCancel}
          onReset={handleReset}
          disabled={disabled}
          completion={completion}
        />
      </div>

      {/* ===================== HEADER ===================== */}
      <header className="relative flex flex-wrap items-start gap-3 border-b border-slate-100 px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-sky-300 via-sky-500 to-sky-300 bg-[length:200%_100%] pw-ribbon"
        />

        <div
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-lg shadow-sky-500/25"
        >
          <IconShield className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-sky-600">
              Warranty
            </p>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-slate-500">
              {enabled ? "Available" : "Not available"}
            </span>
            {errorCount > 0 && showAllErrors && enabled && (
              <span className="pw-pop inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-rose-700">
                <IconAlert className="h-3 w-3" />
                {errorCount} issue{errorCount > 1 ? "s" : ""}
              </span>
            )}
          </div>
          <h2
            id="product-warranty-heading"
            className="mt-1 text-[15px] font-bold tracking-tight text-slate-900 sm:text-base"
          >
            Warranty & service
          </h2>
          <p className="mt-0.5 max-w-2xl text-[11.5px] font-medium leading-5 text-slate-500 sm:text-[12px]">
            Describe the coverage, provider, and how customers can reach
            service if they need help.
          </p>
        </div>
      </header>

      {/* ===================== MASTER TOGGLE ===================== */}
      <div className="px-4 pt-4 sm:px-6 sm:pt-5">
        <MasterToggle
          enabled={enabled}
          onToggle={toggleEnabled}
          disabled={disabled}
        />
      </div>

      {/* ===================== EXPANDING FORM ===================== */}
      <div
        className={cx(
          "grid transition-all duration-500 ease-out",
          enabled ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        )}
        aria-hidden={!enabled}
      >
        <div className="overflow-hidden">
          <div className="space-y-5 px-4 py-5 pb-32 sm:space-y-6 sm:px-6 sm:py-6 lg:pb-6">
            {/* LIVE PREVIEW */}
            <WarrantyPreview
              enabled={enabled}
              duration={value.duration}
              type={value.type}
              provider={value.provider}
              serviceCenter={value.serviceCenter}
              description={value.description}
              conditions={value.conditions}
              exclusions={value.exclusions}
            />

            {/* CORE COVERAGE */}
            <div>
              <h3 className="mb-3 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
                Core coverage
              </h3>

              <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                <Field
                  id="pw-duration" label="Duration" required
                  error={errors.duration} show={!!visible("duration")}
                  hint="e.g. 12 Months, 2 Years"
                  valid={isValid("duration")}
                  action={
                    <Counter
                      value={value.duration}
                      max={LIMITS.duration.max}
                      min={LIMITS.duration.min}
                    />
                  }
                >
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sky-500 z-10"
                    >
                      <IconClock className="h-4 w-4" />
                    </span>
                    <input
                      id="pw-duration" ref={durationRef} type="text"
                      value={value.duration ?? ""}
                      disabled={disabled}
                      maxLength={LIMITS.duration.max}
                      onChange={(e) => set({ duration: e.target.value })}
                      onBlur={() => markTouched("duration")}
                      placeholder="12 Months"
                      aria-invalid={visible("duration") ? "true" : undefined}
                      aria-describedby={visible("duration") ? "pw-duration-error" : "pw-duration-hint"}
                      className={cx(BASE_INPUT, "pl-10", visible("duration") ? INPUT_BAD : INPUT_OK)}
                    />
                  </div>
                </Field>

                <Field
                  id="pw-type" label="Warranty type" required
                  error={errors.type} show={!!visible("type")}
                  hint="Manufacturer, Seller, Extended…"
                  valid={isValid("type")}
                  action={
                    <Counter
                      value={value.type}
                      max={LIMITS.type.max}
                      min={LIMITS.type.min}
                    />
                  }
                >
                  <input
                    id="pw-type" type="text"
                    value={value.type ?? ""}
                    disabled={disabled}
                    maxLength={LIMITS.type.max}
                    onChange={(e) => set({ type: e.target.value })}
                    onBlur={() => markTouched("type")}
                    placeholder="Manufacturer"
                    aria-invalid={visible("type") ? "true" : undefined}
                    aria-describedby={visible("type") ? "pw-type-error" : "pw-type-hint"}
                    className={cx(BASE_INPUT, visible("type") ? INPUT_BAD : INPUT_OK)}
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {WARRANTY_TYPE_SUGGESTIONS.map((t) => {
                      const active = String(value.type ?? "").trim().toLowerCase() === t.toLowerCase();
                      return (
                        <button
                          key={t}
                          type="button"
                          disabled={disabled}
                          onClick={() => applyTypeSuggestion(t)}
                          className={cx(
                            "rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition active:scale-95",
                            active
                              ? "border-sky-300 bg-sky-100 text-sky-800"
                              : "border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700"
                          )}
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>
                </Field>

                <Field
                  id="pw-provider" label="Warranty provider" required
                  error={errors.provider} show={!!visible("provider")}
                  hint="Who actually honours the warranty"
                  valid={isValid("provider")}
                  action={
                    <Counter
                      value={value.provider}
                      max={LIMITS.provider.max}
                      min={LIMITS.provider.min}
                    />
                  }
                >
                  <input
                    id="pw-provider" type="text"
                    value={value.provider ?? ""}
                    disabled={disabled}
                    maxLength={LIMITS.provider.max}
                    onChange={(e) => set({ provider: e.target.value })}
                    onBlur={() => markTouched("provider")}
                    placeholder="e.g. Crownia Electronics"
                    aria-invalid={visible("provider") ? "true" : undefined}
                    aria-describedby={visible("provider") ? "pw-provider-error" : "pw-provider-hint"}
                    className={cx(BASE_INPUT, visible("provider") ? INPUT_BAD : INPUT_OK)}
                  />
                </Field>

                <Field
                  id="pw-service-center" label="Service center" required
                  error={errors.serviceCenter} show={!!visible("serviceCenter")}
                  hint="Address or contact for warranty service."
                  className="sm:col-span-2 lg:col-span-3"
                  valid={isValid("serviceCenter")}
                  action={
                    <Counter
                      value={value.serviceCenter}
                      max={LIMITS.serviceCenter.max}
                      min={LIMITS.serviceCenter.min}
                    />
                  }
                >
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-3.5 text-sky-500 z-10"
                    >
                      <IconBuilding className="h-4 w-4" />
                    </span>
                    <textarea
                      id="pw-service-center" rows={3}
                      value={value.serviceCenter ?? ""}
                      disabled={disabled}
                      maxLength={LIMITS.serviceCenter.max}
                      onChange={(e) => set({ serviceCenter: e.target.value })}
                      onBlur={() => markTouched("serviceCenter")}
                      placeholder="e.g. Crownia Service, 12 Main Street, New Delhi 110001 · +91 98765 43210"
                      aria-invalid={visible("serviceCenter") ? "true" : undefined}
                      aria-describedby={visible("serviceCenter") ? "pw-service-center-error" : "pw-service-center-hint"}
                      className={cx(
                        BASE_INPUT,
                        "resize-y pl-10 leading-relaxed",
                        visible("serviceCenter") ? INPUT_BAD : INPUT_OK
                      )}
                    />
                  </div>
                </Field>
              </div>
            </div>

            {/* OPTIONAL DETAILS */}
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <h3 className="text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
                  Optional details
                </h3>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-slate-500">
                  Helps buyers trust the offer
                </span>
              </div>

              <div className="space-y-3">
                <Field
                  id="pw-description" label="Warranty description"
                  error={errors.description} show={!!visible("description")}
                  hint="What's covered in plain language."
                  valid={isValid("description")}
                  action={
                    <Counter
                      value={value.description}
                      max={LIMITS.description.max}
                      min={LIMITS.description.min}
                    />
                  }
                >
                  <textarea
                    id="pw-description" rows={3}
                    value={value.description ?? ""}
                    disabled={disabled}
                    maxLength={LIMITS.description.max}
                    onChange={(e) => set({ description: e.target.value })}
                    onBlur={() => markTouched("description")}
                    placeholder="e.g. Covers manufacturing defects in materials and workmanship."
                    aria-invalid={visible("description") ? "true" : undefined}
                    aria-describedby={visible("description") ? "pw-description-error" : "pw-description-hint"}
                    className={cx(
                      BASE_INPUT,
                      "resize-y leading-relaxed",
                      visible("description") ? INPUT_BAD : INPUT_OK
                    )}
                  />
                </Field>

                <div className="grid grid-cols-1 gap-x-4 gap-y-2 lg:grid-cols-2">
                  <Field
                    id="pw-conditions" label="Conditions"
                    error={errors.conditions} show={!!visible("conditions")}
                    hint="What the buyer must do to keep the warranty valid."
                    valid={isValid("conditions")}
                    action={
                      <Counter
                        value={value.conditions}
                        max={LIMITS.conditions.max}
                        min={LIMITS.conditions.min}
                      />
                    }
                  >
                    <textarea
                      id="pw-conditions" rows={4}
                      value={value.conditions ?? ""}
                      disabled={disabled}
                      maxLength={LIMITS.conditions.max}
                      onChange={(e) => set({ conditions: e.target.value })}
                      onBlur={() => markTouched("conditions")}
                      placeholder="e.g. Original invoice required. Register within 30 days of purchase."
                      aria-invalid={visible("conditions") ? "true" : undefined}
                      aria-describedby={visible("conditions") ? "pw-conditions-error" : "pw-conditions-hint"}
                      className={cx(
                        BASE_INPUT,
                        "resize-y leading-relaxed",
                        visible("conditions") ? INPUT_BAD : INPUT_OK
                      )}
                    />
                  </Field>

                  <Field
                    id="pw-exclusions" label="Exclusions"
                    error={errors.exclusions} show={!!visible("exclusions")}
                    hint="What the warranty does NOT cover."
                    valid={isValid("exclusions")}
                    action={
                      <Counter
                        value={value.exclusions}
                        max={LIMITS.exclusions.max}
                        min={LIMITS.exclusions.min}
                      />
                    }
                  >
                    <textarea
                      id="pw-exclusions" rows={4}
                      value={value.exclusions ?? ""}
                      disabled={disabled}
                      maxLength={LIMITS.exclusions.max}
                      onChange={(e) => set({ exclusions: e.target.value })}
                      onBlur={() => markTouched("exclusions")}
                      placeholder="e.g. Physical damage, water damage, unauthorised repairs."
                      aria-invalid={visible("exclusions") ? "true" : undefined}
                      aria-describedby={visible("exclusions") ? "pw-exclusions-error" : "pw-exclusions-hint"}
                      className={cx(
                        BASE_INPUT,
                        "resize-y leading-relaxed",
                        visible("exclusions") ? INPUT_BAD : INPUT_OK
                      )}
                    />
                  </Field>
                </div>
              </div>
            </div>

            {/* FOOT NOTE */}
            <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
              <span
                aria-hidden="true"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-sky-700 ring-1 ring-inset ring-slate-200"
              >
                <IconInfo className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[11.5px] font-bold text-slate-700 sm:text-[12px]">
                  How warranty works
                </p>
                <ul className="mt-1 space-y-0.5 text-[11px] font-medium leading-5 text-slate-500 sm:text-[11.5px]">
                  <li>• Duration, type, provider, and service center are required once the warranty is available.</li>
                  <li>• Conditions and exclusions are optional but help buyers understand exactly what's covered.</li>
                  <li>• Turning the toggle off clears the warranty details for this product.</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile floating dock */}
      <MobileDock
        dirty={isDirty}
        saving={saving}
        errorCount={errorCount}
        showAllErrors={showAllErrors}
        onSave={handleSave}
        onCancel={handleCancel}
        disabled={disabled}
        completion={completion}
      />
    </section>
  );
}