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
   PRODUCT OFFER  ·  v2
   ---------------------------------------------------------
   Mirrors models/seller/product/ProductOffer.js

   REQUIRED when enabled = true
     title, type, value, startDate, endDate

   OPTIONAL
     enabled (default false)
     minimumQuantity   int 1..1,000,000
     maximumDiscount   decimal 0.01..9,999,999,999.99 (2 dp)
     usageLimit        int 1..1,000,000,000

   STRICT RULES
     • type ∈ { FLAT, PERCENTAGE }
     • PERCENTAGE value ∈ [0.01, 100]
     • FLAT       value ∈ [0.01, 9,999,999,999.99]
     • Dates YYYY-MM-DD, endDate > startDate

   NEW IN v2
   ---------------------------------------------------------
   • Save / Cancel / Reset moved to a STICKY TOP ACTION BAR
     (desktop) + FLOATING BOTTOM DOCK (mobile).
   • Always-visible bar — even without parent onSave.
   • Save allowed when disabled=false OR when enabled+valid.
   • Internal dirty tracking with optional parent override.
   • maximumDiscount enabled for both FLAT and PERCENTAGE
     (aligns with model.validMaximumDiscount).
   • SVG icons replace unicode for cross-OS consistency.
   • Stale-closure fix via valueRef.
   • Rich 2026 animations.
========================================================= */

/* =========================================================
   LIMITS  (mirrors backend LIMITS)
========================================================= */
const LIMITS = Object.freeze({
  title: { min: 2, max: 180 },

  value: {
    min: 0.01,
    flatMax: 9999999999.99,
    percentMax: 100,
  },

  minimumQuantity: { min: 1, max: 1000000 },
  maximumDiscount: { min: 0.01, max: 9999999999.99 },
  usageLimit: { min: 1, max: 1000000000 },

  date: { length: 10, minYear: 1900, maxYear: 9999 },
});

const OFFER_TYPES = Object.freeze([
  {
    value: "PERCENTAGE",
    label: "Percentage off",
    symbol: "%",
    hint: "Save a % of the order value",
    accent: "violet",
  },
  {
    value: "FLAT",
    label: "Flat amount",
    symbol: "₹",
    hint: "Fixed discount on qualifying orders",
    accent: "sky",
  },
]);

const OFFER_TYPE_MAP = new Map(OFFER_TYPES.map((t) => [t.value, t]));

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CTRL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/* =========================================================
   HELPERS
========================================================= */
const has = (x) =>
  x !== undefined && x !== null && String(x).trim() !== "";

const toDateString = (v) => {
  if (!has(v)) return null;
  const s = String(v).trim();
  if (!DATE_RE.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  if (y < LIMITS.date.minYear || y > LIMITS.date.maxYear) return null;
  return s;
};

const hasAtMostTwoDecimals = (n) => {
  if (!Number.isFinite(n)) return false;
  const scaled = Math.round(n * 100);
  return Number.isSafeInteger(scaled) && Math.abs(n - scaled / 100) < 1e-10;
};

const todayIso = () => new Date().toISOString().slice(0, 10);

/* =========================================================
   VALIDATOR
========================================================= */
export function validateOffer(v = {}) {
  const errors = {};
  const enabled = v.enabled === true;

  /* ---------------- title ---------------- */
  const title = String(v.title ?? "").trim();
  if (!title) {
    if (enabled) errors.title = "Offer title is required.";
  } else if (title.length < LIMITS.title.min) {
    errors.title = `Title must be at least ${LIMITS.title.min} characters.`;
  } else if (title.length > LIMITS.title.max) {
    errors.title = `Title must not exceed ${LIMITS.title.max} characters.`;
  } else if (CTRL_RE.test(title)) {
    errors.title = "Title contains invalid characters.";
  }

  /* ---------------- type ---------------- */
  const type = String(v.type ?? "").trim().toUpperCase();
  if (!type) {
    if (enabled) errors.type = "Choose a discount type.";
  } else if (!OFFER_TYPE_MAP.has(type)) {
    errors.type = "Discount type must be FLAT or PERCENTAGE.";
  }

  /* ---------------- value ---------------- */
  const rawValue = v.value;
  const valueMissing =
    rawValue === undefined || rawValue === null || rawValue === "";

  if (valueMissing) {
    if (enabled) errors.value = "Offer value is required.";
  } else if (typeof rawValue !== "number" || !Number.isFinite(rawValue)) {
    errors.value = "Value must be a number.";
  } else if (rawValue < LIMITS.value.min) {
    errors.value = `Value must be at least ${LIMITS.value.min}.`;
  } else if (!hasAtMostTwoDecimals(rawValue)) {
    errors.value = "Value must have at most 2 decimal places.";
  } else if (type === "PERCENTAGE" && rawValue > LIMITS.value.percentMax) {
    errors.value = `Percentage cannot exceed ${LIMITS.value.percentMax}%.`;
  } else if (type === "FLAT" && rawValue > LIMITS.value.flatMax) {
    errors.value = `Flat value cannot exceed ${LIMITS.value.flatMax}.`;
  }

  /* ---------------- dates ---------------- */
  const start = has(v.startDate) ? v.startDate : null;
  const end = has(v.endDate) ? v.endDate : null;

  if (!start) {
    if (enabled) errors.startDate = "Start date is required.";
  } else if (!toDateString(start)) {
    errors.startDate = "Use YYYY-MM-DD with a valid calendar date.";
  }

  if (!end) {
    if (enabled) errors.endDate = "End date is required.";
  } else if (!toDateString(end)) {
    errors.endDate = "Use YYYY-MM-DD with a valid calendar date.";
  }

  if (
    start &&
    end &&
    toDateString(start) &&
    toDateString(end) &&
    String(end) <= String(start)
  ) {
    errors.endDate = "End date must be later than start date.";
  }

  /* ---------------- minimumQuantity ---------------- */
  if (has(v.minimumQuantity)) {
    const n = v.minimumQuantity;
    if (typeof n !== "number" || !Number.isFinite(n) || !Number.isInteger(n)) {
      errors.minimumQuantity = "Enter a whole number.";
    } else if (n < LIMITS.minimumQuantity.min) {
      errors.minimumQuantity = `Must be at least ${LIMITS.minimumQuantity.min}.`;
    } else if (n > LIMITS.minimumQuantity.max) {
      errors.minimumQuantity = `Must not exceed ${LIMITS.minimumQuantity.max}.`;
    }
  }

  /* ---------------- maximumDiscount ---------------- */
  if (has(v.maximumDiscount)) {
    const n = v.maximumDiscount;
    if (typeof n !== "number" || !Number.isFinite(n)) {
      errors.maximumDiscount = "Enter a valid amount.";
    } else if (n < LIMITS.maximumDiscount.min) {
      errors.maximumDiscount = `Must be at least ${LIMITS.maximumDiscount.min}.`;
    } else if (n > LIMITS.maximumDiscount.max) {
      errors.maximumDiscount = `Must not exceed ${LIMITS.maximumDiscount.max}.`;
    } else if (!hasAtMostTwoDecimals(n)) {
      errors.maximumDiscount = "Maximum 2 decimal places.";
    }
  }

  /* ---------------- usageLimit ---------------- */
  if (has(v.usageLimit)) {
    const n = v.usageLimit;
    if (typeof n !== "number" || !Number.isFinite(n) || !Number.isInteger(n)) {
      errors.usageLimit = "Enter a whole number.";
    } else if (n < LIMITS.usageLimit.min) {
      errors.usageLimit = `Must be at least ${LIMITS.usageLimit.min}.`;
    } else if (n > LIMITS.usageLimit.max) {
      errors.usageLimit = `Must not exceed ${LIMITS.usageLimit.max}.`;
    }
  }

  return errors;
}

/* =========================================================
   MOTION CSS
========================================================= */
const MOTION_CSS = `
@keyframes po-fade-up{from{opacity:0;transform:translate3d(0,14px,0)}to{opacity:1;transform:none}}
@keyframes po-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.05)}100%{opacity:1;transform:scale(1)}}
@keyframes po-chip{from{opacity:0;transform:scale(.85) translateY(4px)}to{opacity:1;transform:none}}
@keyframes po-spin{to{transform:rotate(360deg)}}
@keyframes po-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
@keyframes po-breathe{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes po-dock-in{from{opacity:0;transform:translateY(100%)}to{opacity:1;transform:translateY(0)}}
@keyframes po-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
@keyframes po-ribbon{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes po-slide-open{from{opacity:0;transform:translate3d(0,-6px,0)}to{opacity:1;transform:none}}

.po-fade-up{animation:po-fade-up .45s cubic-bezier(.16,1,.3,1) both}
.po-pop{animation:po-pop .25s cubic-bezier(.16,1,.3,1) both}
.po-chip{animation:po-chip .22s cubic-bezier(.16,1,.3,1) both}
.po-spin{animation:po-spin .9s linear infinite}
.po-shake{animation:po-shake .35s ease-in-out}
.po-breathe{animation:po-breathe 2.4s ease-in-out infinite}
.po-dock-in{animation:po-dock-in .4s cubic-bezier(.16,1,.3,1) both}
.po-float{animation:po-float 4s ease-in-out infinite}
.po-ribbon{background-size:200% 100%;animation:po-ribbon 7s ease-in-out infinite}
.po-slide-open{animation:po-slide-open .3s cubic-bezier(.16,1,.3,1) both}

.po-glass{
  background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(255,255,255,.82));
  backdrop-filter:blur(18px) saturate(180%);
  -webkit-backdrop-filter:blur(18px) saturate(180%);
}

.po-safe-bottom{padding-bottom:max(env(safe-area-inset-bottom), .5rem)}

@media (prefers-reduced-motion: reduce){
  .po-fade-up,.po-pop,.po-chip,.po-spin,.po-shake,.po-breathe,.po-dock-in,.po-float,.po-ribbon,.po-slide-open{
    animation:none!important
  }
  *{transition-duration:.01ms!important}
}
`;

const STYLE_ID = "sjr-product-offer-v2";
let styleInjected = false;

function useOfferStyles() {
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
  "border-slate-200/80 shadow-[0_1px_0_rgba(255,255,255,.8)_inset,0_1px_2px_rgba(15,23,42,.03)] focus:border-violet-400 focus:ring-violet-500/10";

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

const IconClose = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" {...p}>
    <path d="M6 6l8 8M14 6l-8 8" />
  </svg>
));

const IconTag = memo((p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M11.3 2.3a1 1 0 01.7-.3h7a2 2 0 012 2v7a1 1 0 01-.3.7l-9 9a2 2 0 01-2.83 0l-6.57-6.57a2 2 0 010-2.83l9-9zM17 5.5a1.5 1.5 0 100 3 1.5 1.5 0 000-3z" />
  </svg>
));

const IconInfo = memo((p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9 9a1 1 0 012 0v5a1 1 0 11-2 0V9zm1-4a1 1 0 100 2 1 1 0 000-2z" clipRule="evenodd" />
  </svg>
));

const IconCalendar = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <rect x="3" y="4.5" width="14" height="12" rx="2" />
    <path d="M3 8.5h14M7 3.5v2M13 3.5v2" />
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

const IconCheck = memo((p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path fillRule="evenodd" d="M16.7 5.3a1 1 0 010 1.4l-7.5 7.5a1 1 0 01-1.4 0l-3.5-3.5a1 1 0 011.4-1.4l2.8 2.8 6.8-6.8a1 1 0 011.4 0z" clipRule="evenodd" />
  </svg>
));

const IconPercent = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" {...p}>
    <path d="M15.5 4.5 4.5 15.5" />
    <circle cx="6.5" cy="6.5" r="2" />
    <circle cx="13.5" cy="13.5" r="2" />
  </svg>
));

const IconRupee = memo((p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M6 4h11a1 1 0 110 2h-3.06c.66.69 1.06 1.6 1.06 2.6 0 2.44-2.24 4.4-5 4.4H9.4l6.03 6.02a1 1 0 11-1.42 1.42l-7.7-7.7a1 1 0 01.7-1.7h2c1.96 0 3.5-1.06 3.5-2.44 0-.9-.62-1.72-1.6-2.2H6a1 1 0 110-2h3.2c-.5-.28-.85-.7-1.02-1.2H6a1 1 0 110-2z" />
  </svg>
));

/* =========================================================
   FIELD SHELL
========================================================= */
const Field = memo(function Field({
  id, label, required, hint, error, show, className, delay = 0,
  action, valid, children,
}) {
  return (
    <div
      className={cx("po-fade-up group", className)}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <label
          htmlFor={id}
          className="flex items-center gap-2 text-[12.5px] font-semibold tracking-tight text-slate-700 transition-colors duration-200 group-focus-within:text-violet-700 sm:text-[13px]"
        >
          <span>{label}</span>
          {required && <span className="text-rose-500" aria-hidden="true">*</span>}
          {valid && !show && (
            <span className="po-pop grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-white">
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
            className="po-pop flex items-start gap-1.5 text-[11.5px] font-medium leading-tight text-rose-600 sm:text-[12px]"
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
      aria-label={`Offer completion ${clamped}%`}
    >
      <svg viewBox="0 0 40 40" className="-rotate-90" style={{ width: size, height: size }}>
        <circle cx="20" cy="20" r={r} strokeWidth="4" className="fill-none stroke-slate-200/80" />
        <circle
          cx="20" cy="20" r={r} strokeWidth="4" strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * clamped) / 100}
          className={cx(
            "fill-none transition-[stroke-dashoffset] duration-700 ease-out",
            done ? "stroke-emerald-500" : "stroke-violet-500"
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
   MASTER TOGGLE
========================================================= */
const MasterToggle = memo(function MasterToggle({
  enabled, onToggle, disabled,
}) {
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
          ? "border-violet-300 bg-gradient-to-br from-violet-50 via-white to-white shadow-[0_8px_24px_-20px_rgba(139,92,246,.7)]"
          : "border-slate-200 bg-white hover:border-violet-300 hover:bg-violet-50/40"
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "grid h-10 w-10 shrink-0 place-items-center rounded-2xl ring-1 ring-inset transition-all duration-300",
          enabled
            ? "bg-gradient-to-br from-violet-500 to-violet-600 text-white ring-violet-300 shadow-md shadow-violet-500/25"
            : "bg-slate-100 text-slate-500 ring-slate-200"
        )}
      >
        <IconTag className="h-5 w-5" />
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-bold text-slate-900 sm:text-sm">
            {enabled ? "Offer is live" : "Add an offer to this product"}
          </span>
          {enabled && (
            <span className="po-pop inline-flex items-center gap-1 rounded-full border border-violet-200 bg-white px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-violet-700">
              <IconCheck className="h-2.5 w-2.5" />
              Enabled
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-[11px] font-medium leading-5 text-slate-500 sm:text-[11.5px]">
          {enabled
            ? "Customers see this offer on the product page."
            : "Optional — turn on to reveal the offer builder."}
        </span>
      </span>

      <span
        aria-hidden="true"
        className={cx(
          "relative h-7 w-12 shrink-0 rounded-full transition-colors duration-300",
          enabled ? "bg-violet-500" : "bg-slate-300"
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
   LIVE OFFER TAG PREVIEW
========================================================= */
const OfferPreview = memo(function OfferPreview({
  enabled, title, type, value, minimumQuantity, maximumDiscount, startDate, endDate,
}) {
  const t = String(type ?? "").toUpperCase();
  const meta = OFFER_TYPE_MAP.get(t);
  const numVal = Number(value);

  const { primary, secondary } = useMemo(() => {
    if (meta && Number.isFinite(numVal) && numVal > 0) {
      if (t === "PERCENTAGE") {
        return { primary: `${numVal}`, secondary: "%" };
      }
      return { primary: `${INR.format(numVal)}`, secondary: "OFF" };
    }
    return { primary: "—", secondary: "OFFER" };
  }, [meta, numVal, t]);

  const headline = useMemo(() => {
    if (meta && Number.isFinite(numVal) && numVal > 0) {
      if (t === "PERCENTAGE") return `${numVal}% OFF`;
      return `${INR.format(numVal)} OFF`;
    }
    return "OFFER";
  }, [meta, numVal, t]);

  const lines = useMemo(() => {
    const l = [];
    if (Number(minimumQuantity) > 0) {
      l.push(`On orders of ${Number(minimumQuantity)}+`);
    }
    if (t === "PERCENTAGE" && Number(maximumDiscount) > 0) {
      l.push(`Up to ${INR.format(Number(maximumDiscount))}`);
    }
    return l;
  }, [minimumQuantity, maximumDiscount, t]);

  const range = useMemo(() => {
    const fmt = (s) => {
      if (!s) return "—";
      const d = new Date(s);
      if (Number.isNaN(d.getTime())) return "—";
      return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
    };
    if (!startDate && !endDate) return "";
    return `${fmt(startDate)} → ${fmt(endDate)}`;
  }, [startDate, endDate]);

  return (
    <div
      aria-hidden="true"
      className={cx(
        "relative overflow-hidden rounded-2xl border transition-all duration-300",
        enabled
          ? "border-violet-200 bg-gradient-to-br from-violet-50 via-white to-white shadow-[0_8px_24px_-20px_rgba(139,92,246,.5)]"
          : "border-slate-200 bg-slate-50/70"
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute -right-6 -top-6 h-20 w-20 rotate-45 transition-colors duration-300",
          enabled ? "bg-violet-500/10" : "bg-slate-200/50"
        )}
      />

      <div className="relative flex flex-wrap items-center gap-4 p-4 sm:p-5">
        <div
          className={cx(
            "relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl transition-all duration-300",
            enabled
              ? "bg-gradient-to-br from-violet-500 to-violet-700 text-white shadow-lg shadow-violet-500/25 po-float"
              : "bg-slate-100 text-slate-400"
          )}
        >
          <span className="text-[13px] font-black uppercase tracking-wider leading-none">
            {primary}
          </span>
          <span className="mt-0.5 text-[9px] font-black uppercase tracking-wider leading-none opacity-90">
            {secondary}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <p
            className={cx(
              "truncate text-[14px] font-bold tracking-tight transition-colors duration-300 sm:text-[15px]",
              enabled && title ? "text-slate-900" : "text-slate-400"
            )}
          >
            {enabled && title ? title : "Offer title will appear here"}
          </p>

          {enabled && lines.length > 0 && (
            <p className="mt-0.5 truncate text-[11.5px] font-semibold text-slate-600">
              {lines.join(" · ")}
            </p>
          )}

          {enabled && range && (
            <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
              <IconCalendar className="h-3 w-3" />
              {range}
            </p>
          )}
        </div>

        {enabled && (
          <div className="shrink-0 rounded-2xl border-2 border-dashed border-violet-300 bg-white px-3.5 py-2 text-center">
            <p className="text-[9px] font-black uppercase tracking-[0.14em] text-slate-400">
              Save
            </p>
            <p className="mt-0.5 max-w-[8rem] truncate text-[13.5px] font-black tracking-tight text-violet-700">
              {headline}
            </p>
          </div>
        )}
      </div>
    </div>
  );
});

/* =========================================================
   TOP ACTION BAR  — desktop
========================================================= */
const TopActionBar = memo(function TopActionBar({
  dirty, saving, errorCount, showAllErrors, enabled,
  onSave, onCancel, onReset,
  disabled, completion = 0,
}) {
  const handleSave = useCallback(() => {
    if (saving || disabled) return;
    onSave?.();
  }, [saving, disabled, onSave]);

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

  const hasBlockers = enabled && errorCount > 0 && showAllErrors;
  return (
    <div
      className={cx(
        "po-glass sticky top-2 z-30 mb-4 hidden rounded-2xl border px-5 py-3 shadow-[0_14px_40px_-20px_rgba(15,23,42,.18)] lg:block",
        hasBlockers
          ? "border-rose-200"
          : dirty
            ? "border-amber-200"
            : "border-slate-200/80"
      )}
      role="region"
      aria-label="Offer actions"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <ProgressRing value={completion} size={40} />
          <div className="min-w-0">
            <p
              className={cx(
                "truncate text-[13px] font-bold",
                hasBlockers
                  ? "text-rose-700"
                  : !enabled
                    ? "text-slate-600"
                    : dirty
                      ? "text-slate-800"
                      : "text-emerald-700"
              )}
            >
              {hasBlockers
                ? `${errorCount} issue${errorCount > 1 ? "s" : ""} to fix`
                : !enabled
                  ? "Offer is off"
                  : dirty
                    ? "Unsaved offer changes"
                    : "Offer saved"}
            </p>
            <p className="truncate text-[11px] font-medium text-slate-500">
              {hasBlockers
                ? "Fix the highlighted fields, then save."
                : !enabled
                  ? "Turn it on to add an offer."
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
              "hidden h-11 items-center gap-1.5 rounded-xl border px-3.5 text-[13px] font-bold transition-all duration-150 sm:inline-flex",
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
              "inline-flex h-11 min-w-[6rem] items-center justify-center gap-2 rounded-xl border px-4 text-[13px] font-bold transition-all duration-150",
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
            disabled={saving || disabled}
            title={enabled && errorCount > 0 ? "Save to see the fields that need attention" : undefined}
            className={cx(
              "inline-flex h-11 min-w-[9rem] items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-bold text-white shadow-lg transition-all duration-150",
              saving || disabled
                ? "cursor-not-allowed bg-slate-300 shadow-none"
                : "bg-gradient-to-r from-violet-500 to-violet-700 shadow-violet-500/30 hover:from-violet-600 hover:to-violet-800 hover:shadow-violet-500/40 active:scale-[.98]"
            )}
            aria-busy={saving || undefined}
          >
            {saving ? (
              <IconLoader className="po-spin h-4 w-4" />
            ) : (
              <IconSave className="h-4 w-4" />
            )}
            <span>{saving ? "Saving…" : "Save offer"}</span>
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
  dirty, saving, errorCount, showAllErrors, enabled,
  onSave, onCancel,   disabled, completion = 0,
}) {
  const handleSave = useCallback(() => {
    if (saving || disabled) return;
    onSave?.();
  }, [saving, disabled, onSave]);

  const handleCancel = useCallback(() => {
    if (saving || disabled) return;
    onCancel?.();
  }, [saving, disabled, onCancel]);

  const hasBlockers = enabled && errorCount > 0 && showAllErrors;
  return (
    <div
      className="po-dock-in po-glass po-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 px-3 pt-3 lg:hidden"
      role="region"
      aria-label="Offer actions"
    >
      <div className="mb-2.5 flex items-center gap-3">
        <ProgressRing value={completion} size={36} />
        <div className="min-w-0 flex-1">
          {hasBlockers ? (
            <p className="truncate text-[12px] font-bold text-rose-700">
              {errorCount} issue{errorCount > 1 ? "s" : ""} to fix
            </p>
          ) : !enabled ? (
            <p className="truncate text-[12px] font-bold text-slate-600">
              Offer is off
            </p>
          ) : dirty ? (
            <p className="truncate text-[12px] font-bold text-slate-700">
              Unsaved offer changes
            </p>
          ) : (
            <p className="truncate text-[12px] font-bold text-emerald-700">
              Offer saved
            </p>
          )}
          <p className="truncate text-[10.5px] font-medium text-slate-500">
            {enabled ? `${completion}% complete` : "Toggle on to configure"}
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
            "grid h-11 w-11 shrink-0 place-items-center rounded-xl border transition-all duration-150",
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
          disabled={saving || disabled}
          className={cx(
            "inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-[12.5px] font-bold text-white shadow-lg transition-all duration-150",
            saving || disabled
              ? "cursor-not-allowed bg-slate-300 shadow-none"
              : "bg-gradient-to-r from-violet-500 to-violet-700 shadow-violet-500/30 hover:from-violet-600 hover:to-violet-800 active:scale-[.98]"
          )}
          aria-busy={saving || undefined}
        >
          {saving ? <IconLoader className="po-spin h-4 w-4" /> : <IconSave className="h-4 w-4" />}
          <span>{saving ? "Saving…" : "Save offer"}</span>
        </button>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */
export default function ProductOffer({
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
  useOfferStyles();

  const [touched, setTouched] = useState({});
  const [internalDirty, setInternalDirty] = useState(false);
  const [showValidationErrors, setShowValidationErrors] = useState(false);
  const titleRef = useRef(null);

  /* Always-fresh value ref */
  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);

  /* Baseline for reset / cancel */
  const baselineRef = useRef(value);

  /* ------------------------------------------------------
     DERIVED STATE
  ------------------------------------------------------ */
  const enabled = value.enabled === true;

  const errors = useMemo(() => validateOffer(value), [value]);
  const errorCount = useMemo(() => Object.keys(errors).length, [errors]);
  const displayAllErrors = showAllErrors || showValidationErrors;

  const visible = useCallback(
    (field) => (touched[field] || displayAllErrors) && errors[field],
    [touched, displayAllErrors, errors]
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
    const next = !valueRef.current.enabled;
    set({
      enabled: next,
      type: next && !valueRef.current.type ? "PERCENTAGE" : valueRef.current.type,
    });
    if (next) {
      setTimeout(() => titleRef.current?.focus(), 300);
    }
  }, [set]);

  /* ------------------------------------------------------
     DERIVED
  ------------------------------------------------------ */
  const type = String(value.type ?? "").toUpperCase();
  const isPercentage = type === "PERCENTAGE";
  const isFlat = type === "FLAT";

  /* ------------------------------------------------------
     COMPLETION
  ------------------------------------------------------ */
  const completion = useMemo(() => {
    if (!enabled) return 0;

    const required = ["title", "type", "value", "startDate", "endDate"];
    const optional = ["minimumQuantity", "maximumDiscount", "usageLimit"];

    let filled = 0;
    let total = 0;

    for (const f of required) {
      total += 1;
      if (has(value[f])) filled += 1;
    }
    for (const f of optional) {
      total += 1;
      if (has(value[f])) filled += 1;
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
    if (enabled && errorCount > 0) {
      setShowValidationErrors(true);
      return false;
    }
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
        new CustomEvent("sjr:product-offer:saved", { detail: { value: valueRef.current } })
      );
    }
  }, [onSave, enabled, errorCount, dirtyProp]);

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
     RENDER
  ------------------------------------------------------ */
  return (
    <section
      aria-labelledby="product-offer-heading"
      className="po-fade-up relative rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,.04)] sm:rounded-3xl"
    >
      {/* Desktop top action bar */}
      <div className="hidden px-5 pt-5 lg:block sm:px-6">
        <TopActionBar
          dirty={isDirty}
          saving={saving}
          errorCount={errorCount}
          showAllErrors={displayAllErrors}
          enabled={enabled}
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
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-violet-300 via-violet-500 to-violet-300 bg-[length:200%_100%] po-ribbon"
        />

        <div
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-violet-700 text-white shadow-lg shadow-violet-500/25"
        >
          <IconTag className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-violet-700">
              Promotions
            </p>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-slate-500">
              Optional
            </span>
            {enabled && errorCount > 0 && displayAllErrors && (
              <span className="po-pop inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-rose-700">
                <IconAlert className="h-3 w-3" />
                {errorCount} issue{errorCount > 1 ? "s" : ""}
              </span>
            )}
          </div>
          <h2
            id="product-offer-heading"
            className="mt-1 text-[15px] font-bold tracking-tight text-slate-900 sm:text-base"
          >
            Product offer
          </h2>
          <p className="mt-0.5 max-w-2xl text-[11.5px] font-medium leading-5 text-slate-500 sm:text-[12px]">
            Highlight a promotion on this product's listing. Entirely optional
            — leave it off if there's no active offer.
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
          <div className="space-y-5 px-4 py-5 pb-32 sm:space-y-7 sm:px-6 sm:py-6 lg:pb-6">
            {/* LIVE PREVIEW */}
            <OfferPreview
              enabled={enabled}
              title={value.title}
              type={value.type}
              value={value.value}
              minimumQuantity={value.minimumQuantity}
              maximumDiscount={value.maximumDiscount}
              startDate={value.startDate}
              endDate={value.endDate}
            />

            {/* ESSENTIALS */}
            <div>
              <h3 className="mb-3 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
                Offer essentials
              </h3>

              <div className="grid grid-cols-1 gap-x-4 gap-y-2 lg:grid-cols-3">
                <Field
                  id="po-title" label="Offer title" required={enabled}
                  error={errors.title} show={!!visible("title")}
                  hint="2–180 characters"
                  className="lg:col-span-2"
                  valid={isValid("title")}
                  action={
                    <span
                      className={cx(
                        "tabular-nums text-[10.5px] font-semibold sm:text-[11px]",
                        String(value.title ?? "").length > LIMITS.title.max
                          ? "text-rose-500"
                          : "text-slate-400"
                      )}
                    >
                      {String(value.title ?? "").trim().length}/{LIMITS.title.max}
                    </span>
                  }
                >
                  <input
                    id="po-title" ref={titleRef} type="text"
                    value={value.title ?? ""}
                    disabled={disabled}
                    autoComplete="off"
                    maxLength={LIMITS.title.max}
                    onChange={(e) => set({ title: e.target.value })}
                    onBlur={() => markTouched("title")}
                    placeholder="e.g. Festive sale — save 15%"
                    aria-invalid={visible("title") ? "true" : undefined}
                    aria-describedby={visible("title") ? "po-title-error" : "po-title-hint"}
                    className={cx(BASE_INPUT, visible("title") ? INPUT_BAD : INPUT_OK)}
                  />
                </Field>

                <Field
                  id="po-usage" label="Usage limit"
                  error={errors.usageLimit} show={!!visible("usageLimit")}
                  hint="Optional · total redemptions"
                  valid={isValid("usageLimit")}
                >
                  <input
                    id="po-usage" type="number" inputMode="numeric"
                    min={LIMITS.usageLimit.min}
                    value={value.usageLimit ?? ""}
                    disabled={disabled}
                    onChange={(e) => {
                      const v = e.target.value;
                      set({ usageLimit: v === "" ? "" : Number(v) });
                    }}
                    onBlur={() => markTouched("usageLimit")}
                    placeholder="e.g. 500"
                    aria-invalid={visible("usageLimit") ? "true" : undefined}
                    aria-describedby={visible("usageLimit") ? "po-usage-error" : "po-usage-hint"}
                    className={cx(BASE_INPUT, visible("usageLimit") ? INPUT_BAD : INPUT_OK)}
                  />
                </Field>

                <Field
                  id="po-type" label="Discount type" required={enabled}
                  error={errors.type} show={!!visible("type")}
                  hint="How the discount is calculated"
                  className="lg:col-span-3"
                  valid={isValid("type")}
                >
                  <div
                    role="radiogroup"
                    aria-label="Discount type"
                    className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                  >
                    {OFFER_TYPES.map((opt, i) => {
                      const active = type === opt.value;
                      const tone = {
                        violet: active
                          ? "border-violet-400 bg-violet-50 text-violet-800 shadow-[0_6px_18px_-14px_rgba(139,92,246,.9)]"
                          : "border-slate-200 bg-white text-slate-600 hover:border-violet-300 hover:bg-violet-50/40",
                        sky: active
                          ? "border-sky-400 bg-sky-50 text-sky-800 shadow-[0_6px_18px_-14px_rgba(56,189,248,.9)]"
                          : "border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:bg-sky-50/40",
                      }[opt.accent];

                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          disabled={disabled}
                          onClick={() => {
                            set({ type: opt.value });
                            markTouched("type");
                          }}
                          style={{ animationDelay: `${i * 40}ms` }}
                          className={cx(
                            "po-chip group/type relative flex items-center gap-3 rounded-2xl border-2 px-3.5 py-3 text-left transition-all duration-200 active:scale-[0.98]",
                            tone
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cx(
                              "grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ring-inset transition",
                              active
                                ? opt.accent === "violet"
                                  ? "bg-white text-violet-700 ring-violet-200"
                                  : "bg-white text-sky-700 ring-sky-200"
                                : "bg-slate-50 text-slate-400 ring-slate-200"
                            )}
                          >
                            {opt.accent === "violet" ? (
                              <IconPercent className="h-4 w-4" />
                            ) : (
                              <IconRupee className="h-4 w-4" />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-bold">
                              {opt.label}
                            </span>
                            <span className="mt-0.5 block truncate text-[11px] font-medium opacity-75">
                              {opt.hint}
                            </span>
                          </span>
                          {active && (
                            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white text-emerald-600 shadow-sm">
                              <IconCheck className="h-3 w-3" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </Field>
              </div>
            </div>

            {/* DISCOUNT VALUE */}
            <div>
              <h3 className="mb-3 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
                Discount
              </h3>

              <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                <Field
                  id="po-value"
                  label={isPercentage ? "Discount (%)" : "Discount (₹)"}
                  required={enabled}
                  error={errors.value} show={!!visible("value")}
                  hint={isPercentage ? "0.01 – 100" : "0.01 – 9,999,999,999.99"}
                  valid={isValid("value")}
                >
                  <div className="relative">
                    <input
                      id="po-value" type="number" inputMode="decimal"
                      step="0.01" min={LIMITS.value.min}
                      max={isPercentage ? LIMITS.value.percentMax : LIMITS.value.flatMax}
                      value={value.value ?? ""}
                      disabled={disabled}
                      onChange={(e) => {
                        const v = e.target.value;
                        set({ value: v === "" ? "" : Number(v) });
                      }}
                      onBlur={() => markTouched("value")}
                      placeholder={isPercentage ? "15" : "200"}
                      aria-invalid={visible("value") ? "true" : undefined}
                      aria-describedby={visible("value") ? "po-value-error" : "po-value-hint"}
                      className={cx(BASE_INPUT, "pr-12", visible("value") ? INPUT_BAD : INPUT_OK)}
                    />
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[12px] font-bold text-slate-400">
                      {isPercentage ? "%" : "₹"}
                    </span>
                  </div>
                </Field>

                <Field
                  id="po-max-discount"
                  label="Maximum discount (₹)"
                  error={errors.maximumDiscount} show={!!visible("maximumDiscount")}
                  hint={
                    isPercentage
                      ? "Cap the total discount."
                      : "Optional floor/cap for FLAT offers."
                  }
                  valid={isValid("maximumDiscount")}
                >
                  <input
                    id="po-max-discount" type="number" inputMode="decimal"
                    step="0.01" min={LIMITS.maximumDiscount.min}
                    value={value.maximumDiscount ?? ""}
                    disabled={disabled}
                    onChange={(e) => {
                      const v = e.target.value;
                      set({ maximumDiscount: v === "" ? "" : Number(v) });
                    }}
                    onBlur={() => markTouched("maximumDiscount")}
                    placeholder="e.g. 500"
                    aria-invalid={visible("maximumDiscount") ? "true" : undefined}
                    aria-describedby={visible("maximumDiscount") ? "po-max-discount-error" : "po-max-discount-hint"}
                    className={cx(BASE_INPUT, visible("maximumDiscount") ? INPUT_BAD : INPUT_OK)}
                  />
                </Field>

                <Field
                  id="po-min-qty" label="Minimum quantity"
                  error={errors.minimumQuantity} show={!!visible("minimumQuantity")}
                  hint="Order must have at least this many units."
                  valid={isValid("minimumQuantity")}
                >
                  <input
                    id="po-min-qty" type="number" inputMode="numeric"
                    min={LIMITS.minimumQuantity.min}
                    value={value.minimumQuantity ?? ""}
                    disabled={disabled}
                    onChange={(e) => {
                      const v = e.target.value;
                      set({ minimumQuantity: v === "" ? "" : Number(v) });
                    }}
                    onBlur={() => markTouched("minimumQuantity")}
                    placeholder="e.g. 2"
                    aria-invalid={visible("minimumQuantity") ? "true" : undefined}
                    aria-describedby={visible("minimumQuantity") ? "po-min-qty-error" : "po-min-qty-hint"}
                    className={cx(BASE_INPUT, visible("minimumQuantity") ? INPUT_BAD : INPUT_OK)}
                  />
                </Field>
              </div>
            </div>

            {/* VALIDITY WINDOW */}
            <div>
              <h3 className="mb-3 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
                Validity window
              </h3>

              <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
                <Field
                  id="po-start" label="Start date" required={enabled}
                  error={errors.startDate} show={!!visible("startDate")}
                  hint="When the offer becomes visible."
                  valid={isValid("startDate")}
                >
                  <input
                    id="po-start" type="date"
                    value={value.startDate ?? ""}
                    disabled={disabled}
                    onChange={(e) => set({ startDate: e.target.value })}
                    onBlur={() => markTouched("startDate")}
                    aria-invalid={visible("startDate") ? "true" : undefined}
                    aria-describedby={visible("startDate") ? "po-start-error" : "po-start-hint"}
                    className={cx(BASE_INPUT, visible("startDate") ? INPUT_BAD : INPUT_OK)}
                  />
                </Field>

                <Field
                  id="po-end" label="End date" required={enabled}
                  error={errors.endDate} show={!!visible("endDate")}
                  hint="Must be later than the start date."
                  valid={isValid("endDate")}
                >
                  <input
                    id="po-end" type="date"
                    value={value.endDate ?? ""}
                    disabled={disabled}
                    min={value.startDate || undefined}
                    onChange={(e) => set({ endDate: e.target.value })}
                    onBlur={() => markTouched("endDate")}
                    aria-invalid={visible("endDate") ? "true" : undefined}
                    aria-describedby={visible("endDate") ? "po-end-error" : "po-end-hint"}
                    className={cx(BASE_INPUT, visible("endDate") ? INPUT_BAD : INPUT_OK)}
                  />
                </Field>
              </div>
            </div>

            {/* FOOT NOTE */}
            <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
              <span
                aria-hidden="true"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-violet-700 ring-1 ring-inset ring-slate-200"
              >
                <IconInfo className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[11.5px] font-bold text-slate-700 sm:text-[12px]">
                  How the offer behaves
                </p>
                <p className="mt-0.5 text-[11px] font-medium leading-5 text-slate-500 sm:text-[11.5px]">
                  When enabled, title, type, value, and both dates are required.
                  Percentage values are capped at 100%. End date must be strictly
                  after the start date. Maximum discount applies to both FLAT
                  and PERCENTAGE offers.
                </p>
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
        showAllErrors={displayAllErrors}
        enabled={enabled}
        onSave={handleSave}
        onCancel={handleCancel}
        disabled={disabled}
        completion={completion}
      />
    </section>
  );
}