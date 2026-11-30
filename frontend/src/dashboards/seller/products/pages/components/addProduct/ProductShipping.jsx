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
   PRODUCT SHIPPING  ·  v2
   ---------------------------------------------------------
   Mirrors models/seller/product/ProductShipping.js

   REQUIRED (*)
     shippingCharge          DECIMAL(12,2)  0 .. 9,999,999,999.99
     shippingAvailable       BOOLEAN        (default true)
     freeShipping            BOOLEAN        (default false)
     autoIncreaseShipDate    BOOLEAN        (default false)
     codAvailable            BOOLEAN        (default true)
     productId               UUID

   REQUIRED WHEN shippingAvailable = true
     earliestDelivery        DATEONLY
     maximumDelivery         DATEONLY
     deliveryInformation     TEXT 2..5000
     weight                  DECIMAL(10,3)  0.001 .. 100,000

   OPTIONAL
     shippingMethod          STRING 2..100 (default "STANDARD")
     shippingFrom            STRING 2..180
     packageType             STRING 2..60
     length/width/height     DECIMAL(10,2)  0.1 .. 100,000
     shippingRegions         JSON array ≤ 100 items, each 2..100 chars
     shippingRestrictions    TEXT 2..5000

   BUSINESS RULES
     • shippingAvailable=false → no dates, charge = 0
     • freeShipping=true       → charge = 0
     • autoIncreaseShipDate=true → both dates required
     • maximumDelivery ≥ earliestDelivery

   NEW IN v2
   ---------------------------------------------------------
   • Save / Cancel / Reset moved to a STICKY TOP ACTION BAR
     (desktop) + FLOATING BOTTOM DOCK (mobile).
   • Model-aligned: added autoIncreaseShipDate, shippingMethod;
     removed deliveryTime (not on model).
   • Decimal precision checks added (charge ≤ 2dp,
     weight ≤ 3dp, dimensions ≤ 2dp).
   • Internal dirty tracking with optional parent override.
   • SVG icons replace emoji.
   • Rich 2026 animations.
========================================================= */

/* =========================================================
   LIMITS  (mirrors model constants)
========================================================= */
const LIMITS = Object.freeze({
  shippingCharge: { min: 0, max: 9999999999.99, decimals: 2 },
  weight:         { min: 0.001, max: 100000, decimals: 3 },
  length:         { min: 0.1, max: 100000, decimals: 2 },
  width:          { min: 0.1, max: 100000, decimals: 2 },
  height:         { min: 0.1, max: 100000, decimals: 2 },
  packageType:    { min: 2, max: 60 },
  shippingMethod: { min: 2, max: 100 },
  shippingFrom:   { min: 2, max: 180 },
  deliveryInformation:    { min: 2, max: 5000 },
  shippingRegions:        { max: 100, itemMin: 2, itemMax: 100 },
  shippingRestrictions:   { min: 2, max: 5000 },
});

const DEFAULT_SHIPPING_METHOD = "STANDARD";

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

const isValidDate = (s) => {
  if (!s || typeof s !== "string") return false;
  if (!DATE_RE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
};

const cmpDate = (a, b) => {
  if (!isValidDate(a) || !isValidDate(b)) return 0;
  return a < b ? -1 : a > b ? 1 : 0;
};

const decimalPlacesOf = (n) => {
  const s = String(n);
  if (!/^-?\d+(?:\.\d+)?$/.test(s)) return -1;
  const parts = s.split(".");
  return parts[1] ? parts[1].length : 0;
};

/* =========================================================
   VALIDATOR
========================================================= */
export function validateShipping(v = {}) {
  const errors = {};
  const available = v.shippingAvailable !== false;
  const freeShipping = v.freeShipping === true;
  const autoIncrease = v.autoIncreaseShipDate === true;

  /* ---------------- shippingCharge (*) ---------------- */
  const sc = v.shippingCharge;
  if (sc === undefined || sc === null || sc === "") {
    errors.shippingCharge = "Shipping charge is required.";
  } else if (typeof sc !== "number" || !Number.isFinite(sc)) {
    errors.shippingCharge = "Shipping charge must be a number.";
  } else if (sc < LIMITS.shippingCharge.min) {
    errors.shippingCharge = `Must be at least ${LIMITS.shippingCharge.min}.`;
  } else if (sc > LIMITS.shippingCharge.max) {
    errors.shippingCharge = "Charge is too large.";
  } else if (decimalPlacesOf(sc) > LIMITS.shippingCharge.decimals) {
    errors.shippingCharge = `Maximum ${LIMITS.shippingCharge.decimals} decimal places.`;
  } else if (freeShipping && sc !== 0) {
    errors.shippingCharge = "Must be 0 when free shipping is enabled.";
  } else if (!available && sc !== 0) {
    errors.shippingCharge = "Must be 0 when shipping is unavailable.";
  }

  /* ---------------- numeric fields ---------------- */
  const checkNum = (field, label, limits) => {
    const val = v[field];
    if (val === undefined || val === null || val === "") return;
    if (typeof val !== "number" || !Number.isFinite(val)) {
      errors[field] = `${label} must be a number.`;
      return;
    }
    if (val < limits.min) {
      errors[field] = `Must be at least ${limits.min}.`;
      return;
    }
    if (val > limits.max) {
      errors[field] = `Must not exceed ${limits.max}.`;
      return;
    }
    if (decimalPlacesOf(val) > limits.decimals) {
      errors[field] = `Maximum ${limits.decimals} decimal places.`;
    }
  };

  if (available && !has(v.weight)) {
    errors.weight = "Weight is required.";
  } else {
    checkNum("weight", "Weight", LIMITS.weight);
  }
  checkNum("length", "Length", LIMITS.length);
  checkNum("width", "Width", LIMITS.width);
  checkNum("height", "Height", LIMITS.height);

  /* ---------------- string fields ---------------- */
  const checkStr = (field, label, limits) => {
    if (!has(v[field])) return;
    const s = String(v[field]).trim();
    if (CTRL_RE.test(s)) {
      errors[field] = `${label} contains invalid characters.`;
    } else if (s.length < limits.min) {
      errors[field] = `Must be at least ${limits.min} characters.`;
    } else if (s.length > limits.max) {
      errors[field] = `Must not exceed ${limits.max} characters.`;
    }
  };

  checkStr("packageType", "Package type", LIMITS.packageType);
  checkStr("shippingMethod", "Shipping method", LIMITS.shippingMethod);
  checkStr("shippingFrom", "Shipping from", LIMITS.shippingFrom);
  checkStr("deliveryInformation", "Delivery information", LIMITS.deliveryInformation);
  checkStr("shippingRestrictions", "Shipping restrictions", LIMITS.shippingRestrictions);

  /* ---------------- regions ---------------- */
  const regions = v.shippingRegions;
  if (regions !== undefined && regions !== null) {
    if (!Array.isArray(regions)) {
      errors.shippingRegions = "Regions must be a list.";
    } else if (regions.length > LIMITS.shippingRegions.max) {
      errors.shippingRegions = `You can add up to ${LIMITS.shippingRegions.max} regions.`;
    } else {
      const seen = new Set();
      for (let i = 0; i < regions.length; i += 1) {
        const s = String(regions[i] ?? "").trim();
        if (!s) {
          errors.shippingRegions = `Region ${i + 1} cannot be empty.`;
          break;
        }
        if (s.length < LIMITS.shippingRegions.itemMin) {
          errors.shippingRegions = `Each region must be at least ${LIMITS.shippingRegions.itemMin} characters.`;
          break;
        }
        if (s.length > LIMITS.shippingRegions.itemMax) {
          errors.shippingRegions = `Each region must not exceed ${LIMITS.shippingRegions.itemMax} characters.`;
          break;
        }
        const k = s.toLowerCase();
        if (seen.has(k)) {
          errors.shippingRegions = `Duplicate region "${s}".`;
          break;
        }
        seen.add(k);
      }
    }
  }

  /* ---------------- dates ---------------- */
  const earliest = v.earliestDelivery;
  const maximum = v.maximumDelivery;

  /* Required when: available=true OR autoIncrease=true */
  const datesRequired = available || autoIncrease;

  if (datesRequired) {
    if (!has(earliest)) {
      errors.earliestDelivery = "Earliest delivery is required.";
    } else if (!isValidDate(String(earliest).trim())) {
      errors.earliestDelivery = "Use YYYY-MM-DD with a valid calendar date.";
    }

    if (!has(maximum)) {
      errors.maximumDelivery = "Maximum delivery is required.";
    } else if (!isValidDate(String(maximum).trim())) {
      errors.maximumDelivery = "Use YYYY-MM-DD with a valid calendar date.";
    }

    if (available && !has(v.deliveryInformation)) {
      errors.deliveryInformation = "Delivery information is required.";
    }
  } else {
    if (has(earliest)) {
      errors.earliestDelivery = "Not allowed when shipping is unavailable.";
    }
    if (has(maximum)) {
      errors.maximumDelivery = "Not allowed when shipping is unavailable.";
    }
  }

  if (
    has(earliest) &&
    has(maximum) &&
    isValidDate(String(earliest).trim()) &&
    isValidDate(String(maximum).trim()) &&
    cmpDate(String(maximum).trim(), String(earliest).trim()) < 0
  ) {
    errors.maximumDelivery = "Maximum delivery cannot be before earliest delivery.";
  }

  return errors;
}

/* =========================================================
   MOTION CSS
========================================================= */
const MOTION_CSS = `
@keyframes sh-fade-up{from{opacity:0;transform:translate3d(0,14px,0)}to{opacity:1;transform:none}}
@keyframes sh-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.05)}100%{opacity:1;transform:scale(1)}}
@keyframes sh-chip{from{opacity:0;transform:scale(.85) translateY(4px)}to{opacity:1;transform:none}}
@keyframes sh-spin{to{transform:rotate(360deg)}}
@keyframes sh-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
@keyframes sh-breathe{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes sh-dock-in{from{opacity:0;transform:translateY(100%)}to{opacity:1;transform:translateY(0)}}
@keyframes sh-ribbon{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes sh-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
@keyframes sh-slide-open{from{opacity:0;transform:translate3d(0,-6px,0)}to{opacity:1;transform:none}}

.sh-fade-up{animation:sh-fade-up .45s cubic-bezier(.16,1,.3,1) both}
.sh-pop{animation:sh-pop .25s cubic-bezier(.16,1,.3,1) both}
.sh-chip{animation:sh-chip .22s cubic-bezier(.16,1,.3,1) both}
.sh-spin{animation:sh-spin .9s linear infinite}
.sh-shake{animation:sh-shake .35s ease-in-out}
.sh-breathe{animation:sh-breathe 2.4s ease-in-out infinite}
.sh-dock-in{animation:sh-dock-in .4s cubic-bezier(.16,1,.3,1) both}
.sh-ribbon{background-size:200% 100%;animation:sh-ribbon 7s ease-in-out infinite}
.sh-float{animation:sh-float 4s ease-in-out infinite}
.sh-slide-open{animation:sh-slide-open .3s cubic-bezier(.16,1,.3,1) both}

.sh-glass{
  background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(255,255,255,.82));
  backdrop-filter:blur(18px) saturate(180%);
  -webkit-backdrop-filter:blur(18px) saturate(180%);
}

.sh-safe-bottom{padding-bottom:max(env(safe-area-inset-bottom), .5rem)}

@media (prefers-reduced-motion: reduce){
  .sh-fade-up,.sh-pop,.sh-chip,.sh-spin,.sh-shake,.sh-breathe,.sh-dock-in,.sh-ribbon,.sh-float,.sh-slide-open{
    animation:none!important
  }
  *{transition-duration:.01ms!important}
}
`;

const STYLE_ID = "sjr-product-shipping-v2";
let styleInjected = false;

function useShippingStyles() {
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

const IconClose = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" {...p}>
    <path d="M6 6l8 8M14 6l-8 8" />
  </svg>
));

const IconTruck = memo((p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M3 6a2 2 0 012-2h9a2 2 0 012 2v3h2.3a2 2 0 011.66.9l2.7 4.06c.22.33.34.72.34 1.12V17a2 2 0 01-2 2h-1.17a3.5 3.5 0 11-6.66 0h-2.34a3.5 3.5 0 11-6.66 0H4a1 1 0 01-1-1V6zm13 3v6h5v-1.09L18.6 9H16zM6.5 17a1.5 1.5 0 100 3 1.5 1.5 0 000-3zm11 0a1.5 1.5 0 100 3 1.5 1.5 0 000-3z" />
  </svg>
));

const IconInfo = memo((p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9 9a1 1 0 012 0v5a1 1 0 11-2 0V9zm1-4a1 1 0 100 2 1 1 0 000-2z" clipRule="evenodd" />
  </svg>
));

const IconBox = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M21 8.5 12 13 3 8.5 12 4z" />
    <path d="M3 8.5V16l9 4.5 9-4.5V8.5" />
    <path d="M12 13v7.5" />
  </svg>
));

const IconCalendar = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <rect x="3" y="4.5" width="14" height="12" rx="2" />
    <path d="M3 8.5h14M7 3.5v2M13 3.5v2" />
  </svg>
));

const IconCash = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <rect x="3" y="6" width="18" height="12" rx="2" />
    <circle cx="12" cy="12" r="2.5" />
    <path d="M6 10h.01M18 14h.01" />
  </svg>
));

const IconGift = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <rect x="3" y="8" width="18" height="4" rx="1" />
    <path d="M12 8v13M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
    <path d="M7.5 8a2.5 2.5 0 010-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 010 5" />
  </svg>
));

const IconCalendarRange = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M8 3v3M16 3v3" />
    <rect x="3" y="6" width="18" height="15" rx="2" />
    <path d="M3 11h18M8 15h.01M12 15h.01M16 15h.01" />
  </svg>
));

const IconMap = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M12 21s-7-6.3-7-11.5A7 7 0 0 1 12 2a7 7 0 0 1 7 7.5C19 14.7 12 21 12 21z" />
    <circle cx="12" cy="9.5" r="2.5" />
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

const IconClock = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <circle cx="10" cy="10" r="7.5" />
    <path d="M10 5.5V10l3 2" />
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
      aria-label={`Shipping completion ${clamped}%`}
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
      className={cx("sh-fade-up group", className)}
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
            <span className="sh-pop grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-white">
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
            className="sh-pop flex items-start gap-1.5 text-[11.5px] font-medium leading-tight text-rose-600 sm:text-[12px]"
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
        <IconTruck className="h-5 w-5" />
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-bold text-slate-900 sm:text-sm">
            {enabled ? "Shipping is available" : "Shipping is not available"}
          </span>
          {enabled && (
            <span className="sh-pop inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-sky-700">
              <IconCheck className="h-2.5 w-2.5" />
              Enabled
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-[11px] font-medium leading-5 text-slate-500 sm:text-[11.5px]">
          {enabled
            ? "Buyers can have this product delivered."
            : "Turn off for pickup-only or digital products."}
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
   TOGGLE CHIP
========================================================= */
const ToggleChip = memo(function ToggleChip({
  active, onToggle, disabled, icon, title, subtitle, tone = "sky",
}) {
  const tones = {
    sky: {
      on: "border-sky-300 bg-sky-50 shadow-[0_6px_18px_-14px_rgba(56,189,248,.9)]",
      chip: "bg-sky-100 text-sky-700 ring-sky-200",
      thumb: "bg-sky-500",
    },
    emerald: {
      on: "border-emerald-300 bg-emerald-50 shadow-[0_6px_18px_-14px_rgba(16,185,129,.9)]",
      chip: "bg-emerald-100 text-emerald-700 ring-emerald-200",
      thumb: "bg-emerald-500",
    },
    violet: {
      on: "border-violet-300 bg-violet-50 shadow-[0_6px_18px_-14px_rgba(139,92,246,.9)]",
      chip: "bg-violet-100 text-violet-700 ring-violet-200",
      thumb: "bg-violet-500",
    },
    amber: {
      on: "border-amber-300 bg-amber-50 shadow-[0_6px_18px_-14px_rgba(245,158,11,.9)]",
      chip: "bg-amber-100 text-amber-700 ring-amber-200",
      thumb: "bg-amber-500",
    },
  };
  const t = tones[tone] || tones.sky;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={active}
      onClick={onToggle}
      disabled={disabled}
      className={cx(
        "group flex items-center gap-3 rounded-2xl border p-3 text-left transition-all duration-200 active:scale-[0.98]",
        disabled && "cursor-not-allowed opacity-60",
        active ? t.on : "border-slate-200 bg-white hover:border-slate-300"
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "grid h-9 w-9 shrink-0 place-items-center rounded-2xl ring-1 ring-inset transition",
          active ? t.chip : "bg-slate-50 text-slate-400 ring-slate-200"
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] font-bold text-slate-900 sm:text-[13px]">
          {title}
        </span>
        <span className="mt-0.5 block truncate text-[11px] font-medium text-slate-500">
          {subtitle}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={cx(
          "relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200",
          active ? t.thumb : "bg-slate-300"
        )}
      >
        <span
          className={cx(
            "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-md transition-all duration-300",
            active ? "left-[22px]" : "left-0.5"
          )}
        />
      </span>
    </button>
  );
});

/* =========================================================
   LIVE PREVIEW
========================================================= */
const ShippingPreview = memo(function ShippingPreview({
  available, charge, freeShipping, codAvailable,
  earliestDelivery, maximumDelivery, shippingFrom,
  shippingMethod,
}) {
  const fmt = (s) => {
    if (!s) return "—";
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return s;
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
    });
  };

  const chargeLabel =
    freeShipping
      ? "Free"
      : typeof charge === "number" && Number.isFinite(charge)
        ? charge === 0
          ? "Free"
          : INR.format(charge)
        : "—";

  return (
    <div
      aria-hidden="true"
      className={cx(
        "relative overflow-hidden rounded-2xl border p-4 transition-all duration-300 sm:p-5",
        available
          ? "border-sky-200 bg-gradient-to-br from-sky-50 via-white to-white"
          : "border-slate-200 bg-slate-50/70"
      )}
    >
      <div className="flex flex-wrap items-start gap-4">
        <span
          className={cx(
            "grid h-12 w-12 shrink-0 place-items-center rounded-2xl ring-1 ring-inset transition",
            available
              ? "bg-white text-sky-700 ring-sky-200 shadow-sm sh-float"
              : "bg-white text-slate-400 ring-slate-200"
          )}
        >
          <IconTruck className="h-6 w-6" />
        </span>

        <div className="min-w-0 flex-1">
          <p
            className={cx(
              "text-[10px] font-black uppercase tracking-[0.16em]",
              available ? "text-sky-700" : "text-slate-400"
            )}
          >
            Buyer sees
          </p>
          <p
            className={cx(
              "mt-1 text-[14.5px] font-bold tracking-tight sm:text-[15.5px]",
              available ? "text-slate-900" : "text-slate-400"
            )}
          >
            {available
              ? `${chargeLabel} shipping`
              : "Not available for delivery"}
          </p>

          {available && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {shippingFrom && (
                <Chip icon={<IconMap className="h-3 w-3" />}>From {shippingFrom}</Chip>
              )}
              {(earliestDelivery || maximumDelivery) && (
                <Chip icon={<IconCalendarRange className="h-3 w-3" />}>
                  {fmt(earliestDelivery)} – {fmt(maximumDelivery)}
                </Chip>
              )}
              {shippingMethod && (
                <Chip icon={<IconTruck className="h-3 w-3" />}>{shippingMethod}</Chip>
              )}
              {codAvailable && <Chip icon={<IconCash className="h-3 w-3" />}>COD</Chip>}
              {freeShipping && <Chip icon={<IconGift className="h-3 w-3" />}>Free</Chip>}
            </div>
          )}
        </div>

        <div
          className={cx(
            "shrink-0 rounded-2xl border-2 border-dashed px-3 py-2 text-center transition-colors duration-300",
            available
              ? "border-sky-300 bg-white"
              : "border-slate-200 bg-white/70"
          )}
        >
          <p className="text-[9px] font-black uppercase tracking-[0.14em] text-slate-400">
            Charge
          </p>
          <p
            className={cx(
              "mt-0.5 max-w-[8rem] truncate text-[13px] font-bold tabular-nums",
              available ? "text-sky-700" : "text-slate-300"
            )}
          >
            {available ? chargeLabel : "—"}
          </p>
        </div>
      </div>
    </div>
  );
});

const Chip = memo(function Chip({ icon, children }) {
  return (
    <span className="sh-chip inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white px-2 py-0.5 text-[10.5px] font-bold text-sky-800">
      <span aria-hidden="true" className="grid h-3 w-3 place-items-center text-sky-600">{icon}</span>
      <span className="truncate">{children}</span>
    </span>
  );
});

/* =========================================================
   REGION TAG INPUT
========================================================= */
const RegionInput = memo(function RegionInput({
  id, regions = [], onChange, onBlur, disabled, hasError,
}) {
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState("");
  const inputRef = useRef(null);

  const add = useCallback(
    (raw) => {
      const s = String(raw ?? "").trim();
      if (!s) return;
      if (s.length < LIMITS.shippingRegions.itemMin) {
        setDraftError(`At least ${LIMITS.shippingRegions.itemMin} characters.`);
        return;
      }
      if (s.length > LIMITS.shippingRegions.itemMax) {
        setDraftError(`Maximum ${LIMITS.shippingRegions.itemMax} characters.`);
        return;
      }
      if (regions.some((r) => String(r).toLowerCase() === s.toLowerCase())) {
        setDraftError("Already added.");
        return;
      }
      if (regions.length >= LIMITS.shippingRegions.max) {
        setDraftError(`Limit of ${LIMITS.shippingRegions.max} reached.`);
        return;
      }
      onChange([...regions, s]);
      setDraft("");
      setDraftError("");
    },
    [regions, onChange]
  );

  const remove = (index) =>
    onChange(regions.filter((_, i) => i !== index));

  const handleKeyDown = (ev) => {
    if (ev.key === "Enter" || ev.key === ",") {
      ev.preventDefault();
      add(draft);
    } else if (ev.key === "Backspace" && !draft && regions.length) {
      remove(regions.length - 1);
    }
  };

  return (
    <div>
      <div
        onClick={() => inputRef.current?.focus()}
        className={cx(
          "flex min-h-[50px] w-full cursor-text flex-wrap items-center gap-1.5 rounded-2xl border bg-white px-3 py-2 transition-all duration-200 focus-within:ring-4",
          hasError
            ? "border-rose-300 focus-within:border-rose-500 focus-within:ring-rose-500/10"
            : "border-slate-200/80 shadow-[0_1px_0_rgba(255,255,255,.8)_inset,0_1px_2px_rgba(15,23,42,.03)] hover:border-sky-300 focus-within:border-sky-400 focus-within:ring-sky-500/10"
        )}
      >
        {regions.map((r, i) => (
          <span
            key={`${r}-${i}`}
            style={{ animationDelay: `${Math.min(i, 10) * 22}ms` }}
            className="sh-chip inline-flex max-w-full items-center gap-1 rounded-xl bg-gradient-to-br from-sky-50 to-cyan-50 px-2.5 py-1 text-[11.5px] font-semibold text-sky-800 ring-1 ring-inset ring-sky-200/70 sm:text-[12px]"
          >
            <span className="truncate">{r}</span>
            <button
              type="button"
              tabIndex={-1}
              onClick={(ev) => {
                ev.stopPropagation();
                remove(i);
              }}
              aria-label={`Remove region ${r}`}
              className="rounded-full p-0.5 text-sky-500 transition-all duration-150 hover:scale-110 hover:bg-sky-200/60 hover:text-sky-800"
            >
              <IconClose className="h-3 w-3" />
            </button>
          </span>
        ))}

        <input
          id={id}
          ref={inputRef}
          value={draft}
          disabled={disabled || regions.length >= LIMITS.shippingRegions.max}
          onChange={(ev) => {
            setDraft(ev.target.value);
            setDraftError("");
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (draft.trim()) add(draft);
            onBlur?.();
          }}
          placeholder={
            regions.length === 0
              ? "e.g. Maharashtra, Delhi NCR…"
              : regions.length >= LIMITS.shippingRegions.max
                ? "Limit reached"
                : "Add another…"
          }
          className="h-8 min-w-[9rem] flex-1 bg-transparent px-1.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
        />
      </div>

      {draftError && (
        <p
          role="alert"
          className="sh-pop mt-1.5 flex items-center gap-1.5 text-[11.5px] font-medium text-rose-600 sm:text-[12px]"
        >
          <IconAlert className="h-3.5 w-3.5 shrink-0" />
          <span>{draftError}</span>
        </p>
      )}
    </div>
  );
});

/* =========================================================
   TOP ACTION BAR  — desktop
========================================================= */
const TopActionBar = memo(function TopActionBar({
  dirty, saving, errorCount, showAllErrors,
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

  const hasBlockers = errorCount > 0 && showAllErrors;

  return (
    <div
      className={cx(
        "sh-glass sticky top-2 z-30 mb-4 hidden rounded-2xl border px-5 py-3 shadow-[0_14px_40px_-20px_rgba(15,23,42,.18)] lg:block",
        hasBlockers
          ? "border-rose-200"
          : dirty
            ? "border-amber-200"
            : "border-slate-200/80"
      )}
      role="region"
      aria-label="Shipping actions"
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
                  : dirty
                    ? "text-slate-800"
                    : "text-emerald-700"
              )}
            >
              {hasBlockers
                ? `${errorCount} issue${errorCount > 1 ? "s" : ""} to fix`
                : dirty
                  ? "Unsaved shipping changes"
                  : "Shipping saved"}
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
            title={errorCount > 0 ? "Save to see the fields that need attention" : undefined}
            className={cx(
              "inline-flex h-11 min-w-[10rem] items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-bold text-white shadow-lg transition-all duration-150",
              saving || disabled
                ? "cursor-not-allowed bg-slate-300 shadow-none"
                : "bg-gradient-to-r from-sky-500 to-cyan-600 shadow-sky-500/30 hover:from-sky-600 hover:to-cyan-700 hover:shadow-sky-500/40 active:scale-[.98]"
            )}
            aria-busy={saving || undefined}
          >
            {saving ? (
              <IconLoader className="sh-spin h-4 w-4" />
            ) : (
              <IconSave className="h-4 w-4" />
            )}
            <span>{saving ? "Saving…" : "Save shipping"}</span>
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
    if (saving || disabled) return;
    onSave?.();
  }, [saving, disabled, onSave]);

  const handleCancel = useCallback(() => {
    if (saving || disabled) return;
    onCancel?.();
  }, [saving, disabled, onCancel]);

  const hasBlockers = errorCount > 0 && showAllErrors;

  return (
    <div
      className="sh-dock-in sh-glass sh-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 px-3 pt-3 lg:hidden"
      role="region"
      aria-label="Shipping actions"
    >
      <div className="mb-2.5 flex items-center gap-3">
        <ProgressRing value={completion} size={36} />
        <div className="min-w-0 flex-1">
          {hasBlockers ? (
            <p className="truncate text-[12px] font-bold text-rose-700">
              {errorCount} issue{errorCount > 1 ? "s" : ""} to fix
            </p>
          ) : dirty ? (
            <p className="truncate text-[12px] font-bold text-slate-700">
              Unsaved shipping changes
            </p>
          ) : (
            <p className="truncate text-[12px] font-bold text-emerald-700">
              Shipping saved
            </p>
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
              : "bg-gradient-to-r from-sky-500 to-cyan-600 shadow-sky-500/30 hover:from-sky-600 hover:to-cyan-700 active:scale-[.98]"
          )}
          aria-busy={saving || undefined}
        >
          {saving ? <IconLoader className="sh-spin h-4 w-4" /> : <IconSave className="h-4 w-4" />}
          <span>{saving ? "Saving…" : "Save shipping"}</span>
        </button>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */
export default function ProductShipping({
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
  useShippingStyles();

  const [touched, setTouched] = useState({});
  const [internalDirty, setInternalDirty] = useState(false);
  const [showValidationErrors, setShowValidationErrors] = useState(false);

  /* Always-fresh value ref */
  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);

  /* Baseline for reset / cancel */
  const baselineRef = useRef(value);

  /* ------------------------------------------------------
     STATE
  ------------------------------------------------------ */
  const available = value.shippingAvailable !== false;
  const freeShipping = value.freeShipping === true;
  const codAvailable = value.codAvailable === true;
  const autoIncrease = value.autoIncreaseShipDate === true;

  const regions = useMemo(
    () => (Array.isArray(value.shippingRegions) ? value.shippingRegions : []),
    [value.shippingRegions]
  );

  const errors = useMemo(() => validateShipping(value), [value]);
  const errorCount = useMemo(() => Object.keys(errors).length, [errors]);
  const displayAllErrors = showAllErrors || showValidationErrors;

  const visible = useCallback(
    (field) => (touched[field] || displayAllErrors) && errors[field],
    [touched, displayAllErrors, errors]
  );

  const isValid = useCallback(
    (field) => {
      const v = value[field];
      const hasV =
        typeof v === "number"
          ? Number.isFinite(v)
          : v !== undefined && v !== null && String(v).trim() !== "";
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
     TOGGLES
  ------------------------------------------------------ */
  const toggleAvailable = useCallback(() => {
    const next = !valueRef.current.shippingAvailable;
    set({
      shippingAvailable: next === false ? false : true,
      ...(next === false
        ? {
            earliestDelivery: "",
            maximumDelivery: "",
            deliveryInformation: "",
            weight: "",
            autoIncreaseShipDate: false,
            shippingCharge: 0,
          }
        : {}),
    });
  }, [set]);

  const toggleFree = useCallback(() => {
    const next = !freeShipping;
    set({
      freeShipping: next,
      ...(next === true ? { shippingCharge: 0 } : {}),
    });
  }, [freeShipping, set]);

  const toggleCod = useCallback(() => {
    set({ codAvailable: !codAvailable });
  }, [codAvailable, set]);

  const toggleAutoIncrease = useCallback(() => {
    set({ autoIncreaseShipDate: !autoIncrease });
  }, [autoIncrease, set]);

  /* ------------------------------------------------------
     COMPLETION
  ------------------------------------------------------ */
  const completion = useMemo(() => {
    if (!available) {
      return value.shippingCharge === 0 ? 100 : 50;
    }
    const checks = [
      typeof value.shippingCharge === "number" && Number.isFinite(value.shippingCharge),
      has(value.earliestDelivery),
      has(value.maximumDelivery),
      has(value.deliveryInformation),
      typeof value.weight === "number" && Number.isFinite(value.weight),
    ];
    const done = checks.filter(Boolean).length;
    return Math.round((done / checks.length) * 100);
  }, [available, value]);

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
    if (errorCount > 0) {
      setShowValidationErrors(true);
      return false;
    }
    if (typeof onSave === "function") {
      const saved = await onSave({ value: valueRef.current });
      if (saved === false) return;
      baselineRef.current = valueRef.current;
      if (typeof dirtyProp !== "boolean") setInternalDirty(false);
      return;
    }
    baselineRef.current = valueRef.current;
    setInternalDirty(false);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("sjr:product-shipping:saved", { detail: { value: valueRef.current } })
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
     RENDER
  ------------------------------------------------------ */
  return (
    <section
      aria-labelledby="product-shipping-heading"
      className="sh-fade-up relative rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,.04)] sm:rounded-3xl"
    >
      {/* Desktop top action bar */}
      <div className="hidden px-5 pt-5 lg:block sm:px-6">
        <TopActionBar
          dirty={isDirty}
          saving={saving}
          errorCount={errorCount}
          showAllErrors={displayAllErrors}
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
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-sky-300 via-sky-500 to-sky-300 bg-[length:200%_100%] sh-ribbon"
        />

        <div
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-cyan-600 text-white shadow-lg shadow-sky-500/25"
        >
          <IconTruck className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-sky-600">
              Fulfilment
            </p>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-slate-500">
              {available ? "Shipping" : "No shipping"}
            </span>
            {errorCount > 0 && displayAllErrors && (
              <span className="sh-pop inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-rose-700">
                <IconAlert className="h-3 w-3" />
                {errorCount} issue{errorCount > 1 ? "s" : ""}
              </span>
            )}
          </div>
          <h2
            id="product-shipping-heading"
            className="mt-1 text-[15px] font-bold tracking-tight text-slate-900 sm:text-base"
          >
            Shipping & delivery
          </h2>
          <p className="mt-0.5 max-w-2xl text-[11.5px] font-medium leading-5 text-slate-500 sm:text-[12px]">
            Set how this product ships, when it arrives, and what it costs the
            buyer. Everything except the shipping charge is optional.
          </p>
        </div>
      </header>

      {/* ===================== MASTER TOGGLE ===================== */}
      <div className="px-4 pt-4 sm:px-6 sm:pt-5">
        <MasterToggle
          enabled={available}
          onToggle={toggleAvailable}
          disabled={disabled}
        />
      </div>

      {/* ===================== BODY ===================== */}
      <div className="space-y-5 px-4 py-5 pb-32 sm:space-y-6 sm:px-6 sm:py-6 lg:pb-6">
        {/* LIVE PREVIEW */}
        <ShippingPreview
          available={available}
          charge={value.shippingCharge}
          freeShipping={freeShipping}
          codAvailable={codAvailable}
          earliestDelivery={value.earliestDelivery}
          maximumDelivery={value.maximumDelivery}
          shippingFrom={value.shippingFrom}
          shippingMethod={value.shippingMethod}
        />

        {/* ---------- CHARGE & PAYMENT ---------- */}
        <div>
          <h3 className="mb-3 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
            Charge & payment
          </h3>

          <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            <Field
              id="sh-charge"
              label="Shipping charge (₹)"
              required
              error={errors.shippingCharge}
              show={!!visible("shippingCharge")}
              valid={isValid("shippingCharge")}
              hint={
                freeShipping || !available
                  ? "Forced to 0 by the toggle above."
                  : "0.00 – 9,999,999,999.99 (max 2 dp)"
              }
            >
              <div className="relative">
                <input
                  id="sh-charge"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min={LIMITS.shippingCharge.min}
                  value={value.shippingCharge ?? ""}
                  disabled={disabled || freeShipping || !available}
                  onChange={(e) => {
                    const raw = e.target.value;
                    set({ shippingCharge: raw === "" ? "" : Number(raw) });
                  }}
                  onBlur={() => markTouched("shippingCharge")}
                  placeholder="0"
                  aria-invalid={visible("shippingCharge") ? "true" : undefined}
                  aria-describedby={visible("shippingCharge") ? "sh-charge-error" : "sh-charge-hint"}
                  className={cx(
                    BASE_INPUT,
                    "pr-10 tabular-nums",
                    visible("shippingCharge") ? INPUT_BAD : INPUT_OK
                  )}
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[12px] font-bold text-slate-400">
                  ₹
                </span>
              </div>
            </Field>

            <Field
              id="sh-shipping-from"
              label="Ships from"
              error={errors.shippingFrom}
              show={!!visible("shippingFrom")}
              valid={isValid("shippingFrom")}
              hint="City, state or warehouse name."
              action={
                <Counter
                  value={value.shippingFrom}
                  max={LIMITS.shippingFrom.max}
                  min={LIMITS.shippingFrom.min}
                />
              }
            >
              <input
                id="sh-shipping-from"
                type="text"
                value={value.shippingFrom ?? ""}
                disabled={disabled}
                autoComplete="off"
                maxLength={LIMITS.shippingFrom.max}
                onChange={(e) => set({ shippingFrom: e.target.value })}
                onBlur={() => markTouched("shippingFrom")}
                placeholder="e.g. Mumbai, Maharashtra"
                aria-invalid={visible("shippingFrom") ? "true" : undefined}
                aria-describedby={visible("shippingFrom") ? "sh-shipping-from-error" : "sh-shipping-from-hint"}
                className={cx(BASE_INPUT, visible("shippingFrom") ? INPUT_BAD : INPUT_OK)}
              />
            </Field>

            <Field
              id="sh-shipping-method"
              label="Shipping method"
              error={errors.shippingMethod}
              show={!!visible("shippingMethod")}
              valid={isValid("shippingMethod")}
              hint="Default STANDARD — e.g. Express, Same-day"
            >
              <input
                id="sh-shipping-method"
                type="text"
                value={value.shippingMethod ?? ""}
                disabled={disabled}
                maxLength={LIMITS.shippingMethod.max}
                onChange={(e) => set({ shippingMethod: e.target.value })}
                onBlur={() => markTouched("shippingMethod")}
                placeholder={DEFAULT_SHIPPING_METHOD}
                aria-invalid={visible("shippingMethod") ? "true" : undefined}
                aria-describedby={visible("shippingMethod") ? "sh-shipping-method-error" : "sh-shipping-method-hint"}
                className={cx(BASE_INPUT, visible("shippingMethod") ? INPUT_BAD : INPUT_OK)}
              />
            </Field>
          </div>

          {/* Toggle chips row */}
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <ToggleChip
              active={freeShipping}
              onToggle={toggleFree}
              disabled={disabled || !available}
              icon={<IconGift className="h-4 w-4" />}
              title="Free shipping"
              subtitle={
                freeShipping
                  ? "Charge is forced to 0."
                  : "Buyer pays nothing for shipping."
              }
              tone="emerald"
            />
            <ToggleChip
              active={codAvailable}
              onToggle={toggleCod}
              disabled={disabled || !available}
              icon={<IconCash className="h-4 w-4" />}
              title="Cash on delivery"
              subtitle={
                codAvailable
                  ? "Buyers can pay at the door."
                  : "Prepaid only."
              }
              tone="violet"
            />
          </div>
        </div>

        {/* ---------- PACKAGE DIMENSIONS ---------- */}
        <div>
          <h3 className="mb-3 flex items-center gap-2 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
            <IconBox className="h-4 w-4 text-slate-400" />
            Package dimensions
          </h3>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-5">
            <Field
              id="sh-weight"
              label="Weight (kg)"
              required={available}
              error={errors.weight}
              show={!!visible("weight")}
              valid={isValid("weight")}
              hint="0.001 – 100,000 (max 3 dp)"
            >
              <input
                id="sh-weight"
                type="number"
                inputMode="decimal"
                step="0.001"
                min={LIMITS.weight.min}
                value={value.weight ?? ""}
                disabled={disabled}
                onChange={(e) => {
                  const raw = e.target.value;
                  set({ weight: raw === "" ? "" : Number(raw) });
                }}
                onBlur={() => markTouched("weight")}
                placeholder="0.5"
                aria-invalid={visible("weight") ? "true" : undefined}
                aria-describedby={visible("weight") ? "sh-weight-error" : "sh-weight-hint"}
                className={cx(BASE_INPUT, "tabular-nums", visible("weight") ? INPUT_BAD : INPUT_OK)}
              />
            </Field>

            <Field
              id="sh-length" label="Length (cm)"
              error={errors.length} show={!!visible("length")}
              valid={isValid("length")}
              hint="0.1 – 100,000 (max 2 dp)"
            >
              <input
                id="sh-length" type="number" inputMode="decimal" step="0.1"
                min={LIMITS.length.min}
                value={value.length ?? ""}
                disabled={disabled}
                onChange={(e) => {
                  const raw = e.target.value;
                  set({ length: raw === "" ? "" : Number(raw) });
                }}
                onBlur={() => markTouched("length")}
                placeholder="20"
                aria-invalid={visible("length") ? "true" : undefined}
                aria-describedby={visible("length") ? "sh-length-error" : "sh-length-hint"}
                className={cx(BASE_INPUT, "tabular-nums", visible("length") ? INPUT_BAD : INPUT_OK)}
              />
            </Field>

            <Field
              id="sh-width" label="Width (cm)"
              error={errors.width} show={!!visible("width")}
              valid={isValid("width")}
              hint="0.1 – 100,000 (max 2 dp)"
            >
              <input
                id="sh-width" type="number" inputMode="decimal" step="0.1"
                min={LIMITS.width.min}
                value={value.width ?? ""}
                disabled={disabled}
                onChange={(e) => {
                  const raw = e.target.value;
                  set({ width: raw === "" ? "" : Number(raw) });
                }}
                onBlur={() => markTouched("width")}
                placeholder="15"
                aria-invalid={visible("width") ? "true" : undefined}
                aria-describedby={visible("width") ? "sh-width-error" : "sh-width-hint"}
                className={cx(BASE_INPUT, "tabular-nums", visible("width") ? INPUT_BAD : INPUT_OK)}
              />
            </Field>

            <Field
              id="sh-height" label="Height (cm)"
              error={errors.height} show={!!visible("height")}
              valid={isValid("height")}
              hint="0.1 – 100,000 (max 2 dp)"
            >
              <input
                id="sh-height" type="number" inputMode="decimal" step="0.1"
                min={LIMITS.height.min}
                value={value.height ?? ""}
                disabled={disabled}
                onChange={(e) => {
                  const raw = e.target.value;
                  set({ height: raw === "" ? "" : Number(raw) });
                }}
                onBlur={() => markTouched("height")}
                placeholder="10"
                aria-invalid={visible("height") ? "true" : undefined}
                aria-describedby={visible("height") ? "sh-height-error" : "sh-height-hint"}
                className={cx(BASE_INPUT, "tabular-nums", visible("height") ? INPUT_BAD : INPUT_OK)}
              />
            </Field>

            <Field
              id="sh-package-type" label="Package type"
              error={errors.packageType} show={!!visible("packageType")}
              valid={isValid("packageType")}
              className="col-span-2 sm:col-span-1"
              hint="Box, Poly bag…"
            >
              <input
                id="sh-package-type" type="text"
                value={value.packageType ?? ""}
                disabled={disabled}
                maxLength={LIMITS.packageType.max}
                onChange={(e) => set({ packageType: e.target.value })}
                onBlur={() => markTouched("packageType")}
                placeholder="Box"
                aria-invalid={visible("packageType") ? "true" : undefined}
                aria-describedby={visible("packageType") ? "sh-package-type-error" : "sh-package-type-hint"}
                className={cx(BASE_INPUT, visible("packageType") ? INPUT_BAD : INPUT_OK)}
              />
            </Field>
          </div>

          {/* Regions */}
          <div className="mt-3">
            <Field
              id="sh-regions" label="Shipping regions"
              error={errors.shippingRegions} show={!!visible("shippingRegions")}
              valid={regions.length > 0 && !errors.shippingRegions}
              hint="Press Enter or comma · up to 100 regions"
              action={
                <span
                  className={cx(
                    "tabular-nums text-[10.5px] font-semibold sm:text-[11px]",
                    regions.length >= LIMITS.shippingRegions.max
                      ? "text-rose-500"
                      : "text-slate-400"
                  )}
                >
                  {regions.length}/{LIMITS.shippingRegions.max}
                </span>
              }
            >
              <RegionInput
                id="sh-regions"
                regions={regions}
                onChange={(next) => set({ shippingRegions: next })}
                onBlur={() => markTouched("shippingRegions")}
                disabled={disabled}
                hasError={!!visible("shippingRegions")}
              />
            </Field>
          </div>
        </div>

        {/* ---------- DELIVERY WINDOW ---------- */}
        <div
          className={cx(
            "grid transition-all duration-500 ease-out",
            available ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          )}
          aria-hidden={!available}
        >
          <div className="overflow-hidden">
            <div className="space-y-4">
              <h3 className="flex items-center gap-2 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
                <IconCalendarRange className="h-4 w-4 text-slate-400" />
                Delivery window
              </h3>

              <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
                <Field
                  id="sh-earliest" label="Earliest delivery"
                  required={available}
                  error={errors.earliestDelivery}
                  show={!!visible("earliestDelivery")}
                  valid={isValid("earliestDelivery")}
                  hint="YYYY-MM-DD · first day a buyer could receive."
                >
                  <input
                    id="sh-earliest" type="date"
                    value={value.earliestDelivery ?? ""}
                    disabled={disabled}
                    onChange={(e) => set({ earliestDelivery: e.target.value })}
                    onBlur={() => markTouched("earliestDelivery")}
                    aria-invalid={visible("earliestDelivery") ? "true" : undefined}
                    aria-describedby={visible("earliestDelivery") ? "sh-earliest-error" : "sh-earliest-hint"}
                    className={cx(BASE_INPUT, visible("earliestDelivery") ? INPUT_BAD : INPUT_OK)}
                  />
                </Field>

                <Field
                  id="sh-maximum" label="Maximum delivery"
                  required={available}
                  error={errors.maximumDelivery}
                  show={!!visible("maximumDelivery")}
                  valid={isValid("maximumDelivery")}
                  hint="Must be on or after the earliest date."
                >
                  <input
                    id="sh-maximum" type="date"
                    value={value.maximumDelivery ?? ""}
                    disabled={disabled}
                    min={value.earliestDelivery || undefined}
                    onChange={(e) => set({ maximumDelivery: e.target.value })}
                    onBlur={() => markTouched("maximumDelivery")}
                    aria-invalid={visible("maximumDelivery") ? "true" : undefined}
                    aria-describedby={visible("maximumDelivery") ? "sh-maximum-error" : "sh-maximum-hint"}
                    className={cx(BASE_INPUT, visible("maximumDelivery") ? INPUT_BAD : INPUT_OK)}
                  />
                </Field>
              </div>

              <Field
                id="sh-delivery-info" label="Delivery information"
                required={available}
                error={errors.deliveryInformation}
                show={!!visible("deliveryInformation")}
                valid={isValid("deliveryInformation")}
                hint="Notes buyers should see about delivery."
                action={
                  <Counter
                    value={value.deliveryInformation}
                    max={LIMITS.deliveryInformation.max}
                    min={LIMITS.deliveryInformation.min}
                  />
                }
              >
                <textarea
                  id="sh-delivery-info" rows={3}
                  value={value.deliveryInformation ?? ""}
                  disabled={disabled}
                  maxLength={LIMITS.deliveryInformation.max}
                  onChange={(e) => set({ deliveryInformation: e.target.value })}
                  onBlur={() => markTouched("deliveryInformation")}
                  placeholder="e.g. Orders placed before 2 PM ship the same day. Delivery attempted 9 AM – 6 PM."
                  aria-invalid={visible("deliveryInformation") ? "true" : undefined}
                  aria-describedby={visible("deliveryInformation") ? "sh-delivery-info-error" : "sh-delivery-info-hint"}
                  className={cx(
                    BASE_INPUT,
                    "resize-y leading-relaxed",
                    visible("deliveryInformation") ? INPUT_BAD : INPUT_OK
                  )}
                />
              </Field>

              {/* Auto-increase toggle */}
              <ToggleChip
                active={autoIncrease}
                onToggle={toggleAutoIncrease}
                disabled={disabled}
                icon={<IconClock className="h-4 w-4" />}
                title="Auto-increase ship date"
                subtitle={
                  autoIncrease
                    ? "The delivery window may be auto-shifted by fulfilment logic."
                    : "Keep the delivery window fixed."
                }
                tone="amber"
              />
            </div>
          </div>
        </div>

        {/* ---------- RESTRICTIONS ---------- */}
        <div>
          <h3 className="mb-3 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
            Restrictions
          </h3>

          <Field
            id="sh-restrictions" label="Shipping restrictions"
            error={errors.shippingRestrictions}
            show={!!visible("shippingRestrictions")}
            valid={isValid("shippingRestrictions")}
            hint="Optional — areas we don't ship to, hazardous goods, etc."
            action={
              <Counter
                value={value.shippingRestrictions}
                max={LIMITS.shippingRestrictions.max}
                min={LIMITS.shippingRestrictions.min}
              />
            }
          >
            <textarea
              id="sh-restrictions" rows={3}
              value={value.shippingRestrictions ?? ""}
              disabled={disabled}
              maxLength={LIMITS.shippingRestrictions.max}
              onChange={(e) => set({ shippingRestrictions: e.target.value })}
              onBlur={() => markTouched("shippingRestrictions")}
              placeholder="e.g. Not shipped to remote pincodes or PO boxes."
              aria-invalid={visible("shippingRestrictions") ? "true" : undefined}
              aria-describedby={visible("shippingRestrictions") ? "sh-restrictions-error" : "sh-restrictions-hint"}
              className={cx(
                BASE_INPUT,
                "resize-y leading-relaxed",
                visible("shippingRestrictions") ? INPUT_BAD : INPUT_OK
              )}
            />
          </Field>
        </div>

        {/* ---------- FOOT NOTE ---------- */}
        <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
          <span
            aria-hidden="true"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-sky-700 ring-1 ring-inset ring-slate-200"
          >
            <IconInfo className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[11.5px] font-bold text-slate-700 sm:text-[12px]">
              How shipping rules apply
            </p>
            <ul className="mt-1 space-y-0.5 text-[11px] font-medium leading-5 text-slate-500 sm:text-[11.5px]">
              <li>• Charge must be 0 when shipping is off or free.</li>
              <li>• Earliest, maximum, weight, and delivery information are required while shipping is on.</li>
              <li>• Maximum delivery can never come before the earliest date.</li>
              <li>• Auto-increase requires both dates to be set.</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Mobile floating dock */}
      <MobileDock
        dirty={isDirty}
        saving={saving}
        errorCount={errorCount}
        showAllErrors={displayAllErrors}
        onSave={handleSave}
        onCancel={handleCancel}
        disabled={disabled}
        completion={completion}
      />
    </section>
  );
}