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
   PRODUCT COUPON
   ---------------------------------------------------------
   Mirrors controllers/seller/product/productCouponController.js

   REQUIRED when enabled = true
     code, discount, discountType, startDate, endDate

   OPTIONAL
     enabled, minimumOrderValue, maximumDiscount,
     usageLimit, perUserLimit,
     applicableProducts, applicableCategories

   DESIGN
     • Light mode only
     • Master toggle reveals the form with smooth motion
     • Live customer-facing coupon preview
     • Responsive: 1 → 2 → 3 columns
     • Reduced-motion aware
========================================================= */

/* =========================================================
   LIMITS  (mirrors backend LIMITS)
========================================================= */
const LIMITS = Object.freeze({
  code: { min: 3, max: 80 },

  minimumOrderValue: { min: 0, max: 9999999999.99 },

  discount: {
    min: 0.01,
    flatMax: 9999999999.99,
    percentMax: 100,
  },

  maximumDiscount: { min: 0.01, max: 9999999999.99 },

  usageLimit: { min: 1, max: 1000000000 },
  perUserLimit: { min: 1, max: 1000 },

  applicableProducts: { min: 1, max: 500 },
  applicableCategories: { min: 1, max: 200 },
});

const CODE_RE = /^[A-Z0-9_-]+$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DISCOUNT_TYPES = Object.freeze([
  {
    value: "PERCENTAGE",
    label: "Percentage",
    symbol: "%",
    hint: "e.g. 15% off the order value",
  },
  {
    value: "FLAT",
    label: "Flat amount",
    symbol: "₹",
    hint: "e.g. ₹200 off the order value",
  },
]);

/* =========================================================
   VALIDATOR  (client mirror of the controller)
========================================================= */
export function validateCoupon(v = {}) {
  const errors = {};
  const has = (x) =>
    x !== undefined && x !== null && String(x).trim() !== "";
  const enabled = v.enabled === true;

  /* ---------- code ---------- */
  const code = String(v.code ?? "").trim().toUpperCase();
  if (!code) {
    if (enabled) errors.code = "Coupon code is required when enabled.";
  } else if (code.length < LIMITS.code.min) {
    errors.code = `Code must be at least ${LIMITS.code.min} characters.`;
  } else if (code.length > LIMITS.code.max) {
    errors.code = `Code must not exceed ${LIMITS.code.max} characters.`;
  } else if (!CODE_RE.test(code)) {
    errors.code =
      "Use only A–Z, 0–9, underscores, and hyphens.";
  }

  /* ---------- discountType ---------- */
  const dt = String(v.discountType ?? "").trim().toUpperCase();
  if (!dt) {
    if (enabled) errors.discountType = "Choose a discount type.";
  } else if (dt !== "PERCENTAGE" && dt !== "FLAT") {
    errors.discountType = "Discount type must be PERCENTAGE or FLAT.";
  }

  /* ---------- discount ---------- */
  const discount = Number(v.discount);
  const discountMissing =
    v.discount === undefined || v.discount === null || v.discount === "";

  if (discountMissing) {
    if (enabled) errors.discount = "Discount value is required.";
  } else if (!Number.isFinite(discount)) {
    errors.discount = "Discount must be a valid number.";
  } else if (discount < LIMITS.discount.min) {
    errors.discount = `Discount must be at least ${LIMITS.discount.min}.`;
  } else if (dt === "PERCENTAGE" && discount > LIMITS.discount.percentMax) {
    errors.discount = `Percentage discount cannot exceed ${LIMITS.discount.percentMax}%.`;
  } else if (dt === "FLAT" && discount > LIMITS.discount.flatMax) {
    errors.discount = `Flat discount cannot exceed ${LIMITS.discount.flatMax}.`;
  }

  /* ---------- minimumOrderValue ---------- */
  if (has(v.minimumOrderValue)) {
    const n = Number(v.minimumOrderValue);
    if (!Number.isFinite(n)) errors.minimumOrderValue = "Enter a valid amount.";
    else if (n < LIMITS.minimumOrderValue.min)
      errors.minimumOrderValue = `Must be at least ${LIMITS.minimumOrderValue.min}.`;
    else if (n > LIMITS.minimumOrderValue.max)
      errors.minimumOrderValue = `Must not exceed ${LIMITS.minimumOrderValue.max}.`;
  }

  /* ---------- maximumDiscount ---------- */
  if (has(v.maximumDiscount)) {
    if (dt && dt !== "PERCENTAGE") {
      errors.maximumDiscount =
        "Maximum discount only applies to percentage coupons.";
    } else {
      const n = Number(v.maximumDiscount);
      if (!Number.isFinite(n))
        errors.maximumDiscount = "Enter a valid amount.";
      else if (n < LIMITS.maximumDiscount.min)
        errors.maximumDiscount = `Must be at least ${LIMITS.maximumDiscount.min}.`;
      else if (n > LIMITS.maximumDiscount.max)
        errors.maximumDiscount = `Must not exceed ${LIMITS.maximumDiscount.max}.`;
    }
  }

  /* ---------- dates ---------- */
  const start = has(v.startDate) ? new Date(v.startDate) : null;
  const end = has(v.endDate) ? new Date(v.endDate) : null;

  if (!start) {
    if (enabled) errors.startDate = "Start date is required.";
  } else if (Number.isNaN(start.getTime())) {
    errors.startDate = "Enter a valid start date.";
  }

  if (!end) {
    if (enabled) errors.endDate = "End date is required.";
  } else if (Number.isNaN(end.getTime())) {
    errors.endDate = "Enter a valid end date.";
  }

  if (
    start &&
    end &&
    !Number.isNaN(start.getTime()) &&
    !Number.isNaN(end.getTime()) &&
    end <= start
  ) {
    errors.endDate = "End date must be after the start date.";
  }

  /* ---------- usageLimit ---------- */
  if (has(v.usageLimit)) {
    const n = Number(v.usageLimit);
    if (!Number.isFinite(n) || !Number.isInteger(n))
      errors.usageLimit = "Enter a whole number.";
    else if (n < LIMITS.usageLimit.min)
      errors.usageLimit = `Must be at least ${LIMITS.usageLimit.min}.`;
    else if (n > LIMITS.usageLimit.max)
      errors.usageLimit = `Must not exceed ${LIMITS.usageLimit.max}.`;
  }

  /* ---------- perUserLimit ---------- */
  if (has(v.perUserLimit)) {
    const n = Number(v.perUserLimit);
    if (!Number.isFinite(n) || !Number.isInteger(n))
      errors.perUserLimit = "Enter a whole number.";
    else if (n < LIMITS.perUserLimit.min)
      errors.perUserLimit = `Must be at least ${LIMITS.perUserLimit.min}.`;
    else if (n > LIMITS.perUserLimit.max)
      errors.perUserLimit = `Must not exceed ${LIMITS.perUserLimit.max}.`;
    else if (
      has(v.usageLimit) &&
      Number(v.usageLimit) > 0 &&
      n > Number(v.usageLimit)
    ) {
      errors.perUserLimit = "Per-user limit cannot exceed the total usage limit.";
    }
  }

  /* ---------- UUID arrays ---------- */
  const uuidArray = (key, limits, label) => {
    const arr = v[key];
    if (arr === undefined || arr === null) return;
    if (!Array.isArray(arr)) {
      errors[key] = `${label} must be a list of IDs.`;
      return;
    }
    if (arr.length === 0) {
      errors[key] = `Add at least ${limits.min} ${label.toLowerCase()}.`;
      return;
    }
    if (arr.length > limits.max) {
      errors[key] = `Cannot exceed ${limits.max} ${label.toLowerCase()}.`;
      return;
    }
    const seen = new Set();
    for (let i = 0; i < arr.length; i += 1) {
      const id = arr[i];
      if (typeof id !== "string" || !UUID_RE.test(id.trim())) {
        errors[key] = `Item ${i + 1} must be a valid UUID v4.`;
        return;
      }
      const k = id.trim().toLowerCase();
      if (seen.has(k)) {
        errors[key] = `Duplicate ID at position ${i + 1}.`;
        return;
      }
      seen.add(k);
    }
  };

  uuidArray("applicableProducts", LIMITS.applicableProducts, "Products");
  uuidArray("applicableCategories", LIMITS.applicableCategories, "Categories");

  return errors;
}

/* =========================================================
   MOTION CSS
========================================================= */
const MOTION_CSS = `
@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
@keyframes pc-fade-up{from{opacity:0;transform:translate3d(0,12px,0)}to{opacity:1;transform:translate3d(0,0,0)}}
@keyframes pc-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.05)}100%{opacity:1;transform:scale(1)}}
@keyframes pc-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
@keyframes pc-ribbon{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes pc-slide-open{from{opacity:0;transform:translate3d(0,-6px,0)}to{opacity:1;transform:translate3d(0,0,0)}}
@keyframes pc-chip{from{opacity:0;transform:scale(.85) translateY(4px)}to{opacity:1;transform:none}}
@keyframes pc-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
.pc-fade-up{animation:pc-fade-up .45s cubic-bezier(.16,1,.3,1) both}
.pc-pop{animation:pc-pop .25s cubic-bezier(.16,1,.3,1) both}
.pc-shake{animation:pc-shake .35s ease-in-out}
.pc-slide-open{animation:pc-slide-open .3s cubic-bezier(.16,1,.3,1) both}
.pc-chip{animation:pc-chip .22s cubic-bezier(.16,1,.3,1) both}
`;

const STYLE_ID = "sjr-product-coupon-v1";
let styleInjected = false;

function useCouponStyles() {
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
  "peer w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition-all duration-200 ease-out placeholder:text-slate-400 hover:border-slate-300 focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400";

const INPUT_OK =
  "border-slate-200 focus:border-seller-gold-400 focus:ring-seller-gold-200/60";

const INPUT_BAD =
  "border-rose-300 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/10";

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/* =========================================================
   ICONS
========================================================= */
const IconAlert = (p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path
      fillRule="evenodd"
      d="M10 18a8 8 0 100-16 8 8 0 000 16zm0-13a1 1 0 011 1v4a1 1 0 11-2 0V6a1 1 0 011-1zm0 9a1.25 1.25 0 100-2.5A1.25 1.25 0 0010 14z"
      clipRule="evenodd"
    />
  </svg>
);

const IconTicket = (p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M3.5 7.5A2.5 2.5 0 016 5h12a2.5 2.5 0 012.5 2.5v1.25a1.75 1.75 0 000 3.5v1.25A2.5 2.5 0 0118 16H6a2.5 2.5 0 01-2.5-2.5v-1.25a1.75 1.75 0 000-3.5V7.5zM10 8a1 1 0 10-2 0v1a1 1 0 002 0V8zm0 3a1 1 0 10-2 0v1a1 1 0 002 0v-1zm0 3a1 1 0 10-2 0v1a1 1 0 002 0v-1zm6-5a1 1 0 10-2 0v1a1 1 0 002 0V9zm0 3a1 1 0 10-2 0v1a1 1 0 002 0v-1zm0 3a1 1 0 10-2 0v1a1 1 0 002 0v-1z" />
  </svg>
);

const IconPlus = (p) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    aria-hidden="true"
    {...p}
  >
    <path d="M10 4v12M4 10h12" />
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

const IconInfo = (p) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...p}
  >
    <circle cx="10" cy="10" r="7.25" />
    <path d="M10 9v4.5M10 6.75h.01" />
  </svg>
);

/* =========================================================
   FIELD SHELL
========================================================= */
function Field({
  id,
  label,
  required,
  hint,
  error,
  show,
  className,
  delay = 0,
  action,
  children,
}) {
  return (
    <div
      className={cx("pc-fade-up group", className)}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="mb-1.5 flex items-end justify-between gap-3">
        <label
          htmlFor={id}
          className="text-[13px] font-semibold tracking-tight text-slate-700 transition-colors duration-200 group-focus-within:text-seller-gold-deep"
        >
          {label}
          {required && (
            <span className="ml-1 text-rose-500" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {action}
      </div>

      {children}

      <div className="mt-1.5 min-h-[18px]">
        {show && error ? (
          <p
            id={`${id}-error`}
            role="alert"
            className="pc-pop flex items-start gap-1.5 text-[12px] font-medium leading-tight text-rose-600"
          >
            <IconAlert className="mt-px h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </p>
        ) : hint ? (
          <p
            id={`${id}-hint`}
            className="text-[12px] leading-tight text-slate-400"
          >
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/* =========================================================
   PROGRESS RING
========================================================= */
function ProgressRing({ value = 0, size = 44 }) {
  const r = 16;
  const c = 2 * Math.PI * r;

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      aria-label={`Coupon completion ${value}%`}
    >
      <svg viewBox="0 0 40 40" className="-rotate-90">
        <circle
          cx="20"
          cy="20"
          r={r}
          strokeWidth="4"
          className="fill-none stroke-slate-200"
        />
        <circle
          cx="20"
          cy="20"
          r={r}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * value) / 100}
          className="fill-none stroke-seller-gold-500 transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-[10px] font-black tabular-nums text-slate-600">
        {value}%
      </span>
    </div>
  );
}

/* =========================================================
   MASTER TOGGLE
========================================================= */
const MasterToggle = memo(function MasterToggle({
  enabled,
  onToggle,
  disabled,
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
          ? "border-emerald-300 bg-gradient-to-br from-emerald-50 via-white to-white shadow-[0_8px_24px_-20px_rgba(16,185,129,.7)]"
          : "border-slate-200 bg-white hover:border-seller-gold-300 hover:bg-seller-gold-50/40"
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "grid h-10 w-10 shrink-0 place-items-center rounded-xl text-lg ring-1 ring-inset transition-all duration-300",
          enabled
            ? "bg-emerald-100 text-emerald-700 ring-emerald-200"
            : "bg-seller-gold-50 text-seller-gold-deep ring-seller-gold-200"
        )}
      >
        🎟️
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-black text-slate-900">
            {enabled ? "Coupon is active" : "Add a coupon to this product"}
          </span>
          {enabled && (
            <span className="pc-pop inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-white px-2 py-0.5 text-[0.58rem] font-black uppercase tracking-wide text-emerald-700">
              ✓ Enabled
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-[0.72rem] font-medium leading-5 text-slate-500">
          {enabled
            ? "Customers can apply this code at checkout."
            : "Optional — turn on to reveal the coupon builder."}
        </span>
      </span>

      {/* Track */}
      <span
        aria-hidden="true"
        className={cx(
          "relative h-7 w-12 shrink-0 rounded-full transition-colors duration-300",
          enabled ? "bg-emerald-500" : "bg-slate-300"
        )}
      >
        <span
          className={cx(
            "absolute top-0.5 grid h-6 w-6 place-items-center rounded-full bg-white shadow-md transition-all duration-300 ease-out",
            enabled ? "left-[22px]" : "left-0.5"
          )}
        >
          <span
            className={cx(
              "text-[0.6rem] font-black transition-colors duration-200",
              enabled ? "text-emerald-600" : "text-slate-400"
            )}
          >
            {enabled ? "✓" : ""}
          </span>
        </span>
      </span>
    </button>
  );
});

/* =========================================================
   UUID LIST INPUT
========================================================= */
const UuidListInput = memo(function UuidListInput({
  id,
  ids = [],
  onChange,
  onBlur,
  disabled,
  hasError,
  maxItems,
  placeholder,
}) {
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState("");
  const inputRef = useRef(null);

  const add = useCallback(() => {
    const v = draft.trim().toLowerCase();
    if (!v) return;

    if (!UUID_RE.test(v)) {
      setDraftError("Enter a valid UUID v4.");
      return;
    }
    if (ids.some((x) => String(x).toLowerCase() === v)) {
      setDraftError("Already added.");
      return;
    }
    if (ids.length >= maxItems) {
      setDraftError(`Limit of ${maxItems} reached.`);
      return;
    }
    onChange([...ids, v]);
    setDraft("");
    setDraftError("");
  }, [draft, ids, maxItems, onChange]);

  const remove = (index) => onChange(ids.filter((_, i) => i !== index));

  const handleKeyDown = (ev) => {
    if (ev.key === "Enter" || ev.key === ",") {
      ev.preventDefault();
      add();
    } else if (ev.key === "Backspace" && !draft && ids.length) {
      remove(ids.length - 1);
    }
  };

  return (
    <div>
      <div
        onClick={() => inputRef.current?.focus()}
        className={cx(
          "flex min-h-[46px] w-full cursor-text flex-wrap items-center gap-1.5 rounded-xl border bg-white px-2.5 py-2 shadow-sm transition-all duration-200 ease-out focus-within:ring-4",
          hasError
            ? "border-rose-300 focus-within:border-rose-500 focus-within:ring-rose-500/10"
            : "border-slate-200 hover:border-seller-gold-300 focus-within:border-seller-gold-400 focus-within:ring-seller-gold-200/60"
        )}
      >
        {ids.map((id, i) => (
          <span
            key={`${id}-${i}`}
            style={{ animationDelay: `${Math.min(i, 8) * 25}ms` }}
            className="pc-chip inline-flex max-w-full items-center gap-1 rounded-lg bg-seller-gold-50 px-2.5 py-1 text-[11px] font-semibold text-seller-gold-deep ring-1 ring-inset ring-seller-gold-200"
          >
            <span className="truncate font-mono text-[10.5px]">{id}</span>
            <button
              type="button"
              tabIndex={-1}
              onClick={(ev) => {
                ev.stopPropagation();
                remove(i);
              }}
              aria-label={`Remove ${id}`}
              className="rounded-full p-0.5 text-seller-gold-500 transition-all duration-150 hover:scale-110 hover:bg-seller-gold-200/60 hover:text-seller-gold-deep"
            >
              <IconClose className="h-3 w-3" />
            </button>
          </span>
        ))}

        <input
          id={id}
          ref={inputRef}
          value={draft}
          disabled={disabled || ids.length >= maxItems}
          onChange={(ev) => {
            setDraft(ev.target.value);
            setDraftError("");
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (draft.trim()) add();
            onBlur?.();
          }}
          placeholder={
            ids.length === 0
              ? placeholder
              : ids.length >= maxItems
              ? `Limit of ${maxItems} reached`
              : "Add another…"
          }
          className="h-8 min-w-[11rem] flex-1 bg-transparent px-1.5 font-mono text-[12px] text-slate-900 outline-none placeholder:font-sans placeholder:text-slate-400 disabled:cursor-not-allowed"
        />
      </div>

      {draftError && (
        <p
          role="alert"
          className="pc-pop mt-1 flex items-center gap-1.5 text-[12px] font-medium text-rose-600"
        >
          <IconAlert className="h-3.5 w-3.5 shrink-0" />
          <span>{draftError}</span>
        </p>
      )}
    </div>
  );
});

/* =========================================================
   LIVE PREVIEW
========================================================= */
const CouponPreview = memo(function CouponPreview({
  enabled,
  code,
  discountType,
  discount,
  minimumOrderValue,
  maximumDiscount,
  startDate,
  endDate,
}) {
  const dt = String(discountType ?? "").toUpperCase();
  const d = Number(discount);

  const headline = useMemo(() => {
    if (dt === "PERCENTAGE" && Number.isFinite(d) && d > 0) {
      return `${d}% OFF`;
    }
    if (dt === "FLAT" && Number.isFinite(d) && d > 0) {
      return `${INR.format(d)} OFF`;
    }
    return "Discount";
  }, [dt, d]);

  const sub = useMemo(() => {
    const lines = [];
    if (Number(minimumOrderValue) > 0) {
      lines.push(`Min order ${INR.format(Number(minimumOrderValue))}`);
    }
    if (dt === "PERCENTAGE" && Number(maximumDiscount) > 0) {
      lines.push(`Up to ${INR.format(Number(maximumDiscount))}`);
    }
    return lines.join(" · ");
  }, [minimumOrderValue, maximumDiscount, dt]);

  const dates = useMemo(() => {
    if (!startDate && !endDate) return "";
    const fmt = (s) => {
      if (!s) return "—";
      const date = new Date(s);
      if (Number.isNaN(date.getTime())) return "—";
      return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    };
    return `${fmt(startDate)} → ${fmt(endDate)}`;
  }, [startDate, endDate]);

  return (
    <div
      aria-hidden="true"
      className={cx(
        "relative overflow-hidden rounded-2xl border-2 border-dashed p-4 transition-all duration-300",
        enabled
          ? "border-seller-gold-300 bg-gradient-to-br from-seller-gold-50/70 via-white to-white"
          : "border-slate-200 bg-slate-50/70"
      )}
    >
      {/* ticket notches */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-white"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-white"
      />

      <div className="relative flex items-center gap-4">
        {/* Left — big value */}
        <div className="flex flex-1 items-center gap-3">
          <span
            aria-hidden="true"
            className={cx(
              "grid h-11 w-11 shrink-0 place-items-center rounded-2xl ring-1 ring-inset transition-all duration-300",
              enabled
                ? "bg-seller-gold-100 text-seller-gold-deep ring-seller-gold-200 motion-safe:animate-[pc-float_4s_ease-in-out_infinite]"
                : "bg-slate-100 text-slate-400 ring-slate-200"
            )}
          >
            <IconTicket className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p
              className={cx(
                "truncate text-lg font-black tracking-tight transition-colors duration-300 sm:text-xl",
                enabled ? "text-slate-900" : "text-slate-400"
              )}
            >
              {headline}
            </p>
            {sub && enabled && (
              <p className="mt-0.5 truncate text-[0.66rem] font-semibold text-slate-500">
                {sub}
              </p>
            )}
            {dates && enabled && (
              <p className="mt-0.5 truncate text-[0.62rem] font-medium text-slate-400">
                {dates}
              </p>
            )}
          </div>
        </div>

        {/* Right — code chip */}
        <div className="shrink-0">
          <div
            className={cx(
              "rounded-xl border-2 border-dashed px-3 py-2 text-center transition-all duration-300",
              enabled && code
                ? "border-seller-gold-400 bg-white"
                : "border-slate-200 bg-white/70"
            )}
          >
            <p className="text-[0.52rem] font-black uppercase tracking-[0.14em] text-slate-400">
              Code
            </p>
            <p
              className={cx(
                "mt-0.5 max-w-[9rem] truncate font-mono text-[0.78rem] font-black tracking-widest transition-colors duration-300",
                enabled && code ? "text-seller-gold-deep" : "text-slate-300"
              )}
            >
              {code ? code.toUpperCase() : "——————"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */
export default function ProductCoupon({
  value = {},
  onChange,
  disabled = false,
  showAllErrors = false,
  onSave,
  saving = false,
}) {
  useCouponStyles();

  const [touched, setTouched] = useState({});
  const [showValidationErrors, setShowValidationErrors] = useState(false);
  const [internalDirty, setInternalDirty] = useState(false);
  const valueRef = useRef(value);
  const baselineRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);
  useEffect(() => {
    if (!internalDirty) baselineRef.current = value;
  }, [value, internalDirty]);

  /* ------------------------------------------------------
     STATE
  ------------------------------------------------------ */
  const enabled = value.enabled === true;

  const errors = useMemo(() => validateCoupon(value), [value]);
  const errorCount = Object.keys(errors).length;
  const displayAllErrors = showAllErrors || showValidationErrors;

  const visible = useCallback(
    (field) => (touched[field] || displayAllErrors) && errors[field],
    [touched, displayAllErrors, errors]
  );

  const markTouched = useCallback((field) => {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  }, []);

  const set = useCallback(
    (patch) => {
      const next = { ...valueRef.current, ...patch };
      valueRef.current = next;
      setInternalDirty(true);
      onChange?.(next);
    },
    [onChange]
  );

  const handleSave = useCallback(async () => {
    if (saving || disabled) return false;
    if (errorCount > 0) {
      setShowValidationErrors(true);
      return false;
    }
    if (typeof onSave !== "function") return false;

    const coupon = { ...valueRef.current };
    const saved = await onSave({ value: coupon });
    if (saved === false) return false;
    baselineRef.current = coupon;
    setInternalDirty(false);
    return true;
  }, [saving, disabled, errorCount, onSave]);

  const handleCancel = useCallback(() => {
    if (saving || disabled) return;
    const baseline = { ...baselineRef.current };
    valueRef.current = baseline;
    onChange?.(baseline);
    setInternalDirty(false);
    setShowValidationErrors(false);
    setTouched({});
  }, [saving, disabled, onChange]);

  /* ------------------------------------------------------
     TOGGLE
  ------------------------------------------------------ */
  const toggleEnabled = useCallback(() => {
    const next = !enabled;
    set({
      enabled: next,
      // seed defaults on first enable so required fields feel alive
      discountType: next && !value.discountType ? "PERCENTAGE" : value.discountType,
      usageLimit:
        next && value.usageLimit === undefined ? 100 : value.usageLimit,
      perUserLimit:
        next && value.perUserLimit === undefined ? 1 : value.perUserLimit,
    });
  }, [enabled, set, value.discountType, value.usageLimit, value.perUserLimit]);

  /* ------------------------------------------------------
     DERIVED HINTS
  ------------------------------------------------------ */
  const discountType = String(value.discountType ?? "").toUpperCase();
  const isPercentage = discountType === "PERCENTAGE";
  const isFlat = discountType === "FLAT";

  const today = useMemo(
    () => new Date().toISOString().slice(0, 10),
    []
  );

  /* ------------------------------------------------------
     COMPLETION
  ------------------------------------------------------ */
  const completion = useMemo(() => {
    if (!enabled) return 0;

    const required = [
      "code",
      "discountType",
      "discount",
      "startDate",
      "endDate",
    ];
    const optional = [
      "minimumOrderValue",
      "usageLimit",
      "perUserLimit",
      "maximumDiscount",
    ];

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
  }, [value, enabled]);

  /* ------------------------------------------------------
     RENDER
  ------------------------------------------------------ */
  return (
    <section
      aria-labelledby="product-coupon-heading"
      className="pc-fade-up overflow-hidden rounded-[1.5rem] border border-slate-200 bg-white shadow-[0_8px_30px_-24px_rgba(15,23,42,.5)]"
    >
      {/* ===================== HEADER ===================== */}
      <header className="relative flex flex-wrap items-start gap-3 border-b border-slate-100 px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-seller-gold-300 via-seller-gold-500 to-seller-gold-300 bg-[length:200%_100%] motion-safe:animate-[pc-ribbon_7s_ease-in-out_infinite]"
        />

        <div
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-seller-gold-100 to-seller-gold-200 text-seller-gold-deep ring-1 ring-inset ring-seller-gold-300/70 shadow-sm"
        >
          <IconTicket className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[0.6rem] font-black uppercase tracking-[0.16em] text-seller-gold-deep">
              Promotions
            </p>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[0.56rem] font-black uppercase tracking-wide text-slate-500">
              Optional
            </span>
            {errorCount > 0 && displayAllErrors && enabled && (
              <span className="pc-pop inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[0.56rem] font-black uppercase tracking-wide text-rose-700">
                <IconAlert className="h-3 w-3" />
                {errorCount} issue{errorCount > 1 ? "s" : ""}
              </span>
            )}
          </div>
          <h2
            id="product-coupon-heading"
            className="mt-1 text-base font-black tracking-tight text-slate-900 sm:text-lg"
          >
            Product coupon
          </h2>
          <p className="mt-0.5 max-w-2xl text-[0.72rem] font-medium leading-5 text-slate-500 sm:text-xs">
            Create a discount code customers can apply at checkout. Everything
            here is optional — leave it off if this product has no promotion.
          </p>
        </div>

        <div className="hidden sm:block">
          <ProgressRing value={completion} />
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
          enabled
            ? "grid-rows-[1fr] opacity-100"
            : "grid-rows-[0fr] opacity-0"
        )}
        aria-hidden={!enabled}
      >
        <div className="overflow-hidden">
          <div className="space-y-7 px-4 py-5 sm:px-6 sm:py-6">
            {/* ----------------------------------------------
                LIVE PREVIEW
            ---------------------------------------------- */}
            <CouponPreview
              enabled={enabled}
              code={value.code}
              discountType={value.discountType}
              discount={value.discount}
              minimumOrderValue={value.minimumOrderValue}
              maximumDiscount={value.maximumDiscount}
              startDate={value.startDate}
              endDate={value.endDate}
            />

            {/* ----------------------------------------------
                CODE + DISCOUNT TYPE
            ---------------------------------------------- */}
            <div>
              <h3 className="mb-3 text-sm font-black tracking-tight text-slate-900">
                Coupon essentials
              </h3>

              <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
                <Field
                  id="pc-code"
                  label="Coupon code"
                  required={enabled}
                  error={errors.code}
                  show={!!visible("code")}
                  hint="3–80 chars · A–Z, 0–9, _ , -"
                  className="sm:col-span-2"
                >
                  <input
                    id="pc-code"
                    type="text"
                    value={value.code ?? ""}
                    disabled={disabled}
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={LIMITS.code.max}
                    onChange={(ev) =>
                      set({ code: ev.target.value.toUpperCase() })
                    }
                    onBlur={() => markTouched("code")}
                    placeholder="e.g. SAVE15"
                    aria-invalid={visible("code") ? "true" : undefined}
                    className={cx(
                      BASE_INPUT,
                      "font-mono uppercase tracking-widest",
                      visible("code") ? INPUT_BAD : INPUT_OK
                    )}
                  />
                </Field>

                <Field
                  id="pc-discount-type"
                  label="Discount type"
                  required={enabled}
                  error={errors.discountType}
                  show={!!visible("discountType")}
                  hint="How the discount is calculated."
                >
                  <div className="grid grid-cols-2 gap-2">
                    {DISCOUNT_TYPES.map((opt) => {
                      const active = discountType === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            set({ discountType: opt.value });
                            markTouched("discountType");
                          }}
                          className={cx(
                            "group relative flex min-h-[46px] flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-left transition-all duration-200 active:scale-[0.98]",
                            active
                              ? "border-seller-gold-400 bg-seller-gold-50 shadow-[0_6px_18px_-14px_rgba(202,138,4,.9)]"
                              : "border-slate-200 bg-white hover:border-seller-gold-300 hover:bg-seller-gold-50/40"
                          )}
                        >
                          <span
                            className={cx(
                              "text-[0.6rem] font-black uppercase tracking-[0.1em] transition-colors",
                              active ? "text-seller-gold-deep" : "text-slate-400"
                            )}
                          >
                            {opt.label}
                          </span>
                          <span
                            className={cx(
                              "text-base font-black tabular-nums transition-colors",
                              active ? "text-seller-gold-deep" : "text-slate-500"
                            )}
                          >
                            {opt.symbol}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </Field>
              </div>
            </div>

            {/* ----------------------------------------------
                DISCOUNT VALUE + MAXIMUM
            ---------------------------------------------- */}
            <div>
              <h3 className="mb-3 text-sm font-black tracking-tight text-slate-900">
                Discount
              </h3>

              <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
                <Field
                  id="pc-discount"
                  label={isPercentage ? "Discount (%)" : "Discount (₹)"}
                  required={enabled}
                  error={errors.discount}
                  show={!!visible("discount")}
                  hint={
                    isPercentage
                      ? "0.01 – 100"
                      : "0.01 – 9,999,999,999.99"
                  }
                >
                  <div className="relative">
                    <input
                      id="pc-discount"
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min={LIMITS.discount.min}
                      max={
                        isPercentage
                          ? LIMITS.discount.percentMax
                          : LIMITS.discount.flatMax
                      }
                      value={value.discount ?? ""}
                      disabled={disabled}
                      onChange={(ev) => set({ discount: ev.target.value })}
                      onBlur={() => markTouched("discount")}
                      placeholder={isPercentage ? "15" : "200"}
                      aria-invalid={visible("discount") ? "true" : undefined}
                      className={cx(
                        BASE_INPUT,
                        "pr-12",
                        visible("discount") ? INPUT_BAD : INPUT_OK
                      )}
                    />
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[0.72rem] font-black text-slate-400">
                      {isPercentage ? "%" : "₹"}
                    </span>
                  </div>
                </Field>

                <Field
                  id="pc-max-discount"
                  label="Maximum discount (₹)"
                  error={errors.maximumDiscount}
                  show={!!visible("maximumDiscount")}
                  hint={
                    isFlat
                      ? "Only for percentage coupons."
                      : "Cap the total discount amount."
                  }
                >
                  <input
                    id="pc-max-discount"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min={LIMITS.maximumDiscount.min}
                    value={value.maximumDiscount ?? ""}
                    disabled={disabled || isFlat}
                    onChange={(ev) =>
                      set({ maximumDiscount: ev.target.value })
                    }
                    onBlur={() => markTouched("maximumDiscount")}
                    placeholder="e.g. 500"
                    aria-invalid={
                      visible("maximumDiscount") ? "true" : undefined
                    }
                    className={cx(
                      BASE_INPUT,
                      visible("maximumDiscount") ? INPUT_BAD : INPUT_OK
                    )}
                  />
                </Field>

                <Field
                  id="pc-min-order"
                  label="Minimum order value (₹)"
                  error={errors.minimumOrderValue}
                  show={!!visible("minimumOrderValue")}
                  hint="Order must reach this to qualify."
                >
                  <input
                    id="pc-min-order"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min={LIMITS.minimumOrderValue.min}
                    value={value.minimumOrderValue ?? ""}
                    disabled={disabled}
                    onChange={(ev) =>
                      set({ minimumOrderValue: ev.target.value })
                    }
                    onBlur={() => markTouched("minimumOrderValue")}
                    placeholder="e.g. 999"
                    aria-invalid={
                      visible("minimumOrderValue") ? "true" : undefined
                    }
                    className={cx(
                      BASE_INPUT,
                      visible("minimumOrderValue") ? INPUT_BAD : INPUT_OK
                    )}
                  />
                </Field>
              </div>
            </div>

            {/* ----------------------------------------------
                VALIDITY DATES
            ---------------------------------------------- */}
            <div>
              <h3 className="mb-3 text-sm font-black tracking-tight text-slate-900">
                Validity window
              </h3>

              <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
                <Field
                  id="pc-start"
                  label="Start date"
                  required={enabled}
                  error={errors.startDate}
                  show={!!visible("startDate")}
                  hint="When the coupon becomes usable."
                >
                  <input
                    id="pc-start"
                    type="date"
                    value={value.startDate ?? ""}
                    disabled={disabled}
                    onChange={(ev) => set({ startDate: ev.target.value })}
                    onBlur={() => markTouched("startDate")}
                    aria-invalid={visible("startDate") ? "true" : undefined}
                    className={cx(
                      BASE_INPUT,
                      visible("startDate") ? INPUT_BAD : INPUT_OK
                    )}
                  />
                </Field>

                <Field
                  id="pc-end"
                  label="End date"
                  required={enabled}
                  error={errors.endDate}
                  show={!!visible("endDate")}
                  hint="Must be after the start date."
                >
                  <input
                    id="pc-end"
                    type="date"
                    value={value.endDate ?? ""}
                    disabled={disabled}
                    min={value.startDate || today}
                    onChange={(ev) => set({ endDate: ev.target.value })}
                    onBlur={() => markTouched("endDate")}
                    aria-invalid={visible("endDate") ? "true" : undefined}
                    className={cx(
                      BASE_INPUT,
                      visible("endDate") ? INPUT_BAD : INPUT_OK
                    )}
                  />
                </Field>
              </div>
            </div>

            {/* ----------------------------------------------
                USAGE LIMITS
            ---------------------------------------------- */}
            <div>
              <h3 className="mb-3 text-sm font-black tracking-tight text-slate-900">
                Usage limits
              </h3>

              <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
                <Field
                  id="pc-usage-limit"
                  label="Total usage limit"
                  error={errors.usageLimit}
                  show={!!visible("usageLimit")}
                  hint="How many times the code can be redeemed."
                >
                  <input
                    id="pc-usage-limit"
                    type="number"
                    inputMode="numeric"
                    min={LIMITS.usageLimit.min}
                    value={value.usageLimit ?? ""}
                    disabled={disabled}
                    onChange={(ev) => set({ usageLimit: ev.target.value })}
                    onBlur={() => markTouched("usageLimit")}
                    placeholder="e.g. 100"
                    aria-invalid={visible("usageLimit") ? "true" : undefined}
                    className={cx(
                      BASE_INPUT,
                      visible("usageLimit") ? INPUT_BAD : INPUT_OK
                    )}
                  />
                </Field>

                <Field
                  id="pc-per-user"
                  label="Per-user limit"
                  error={errors.perUserLimit}
                  show={!!visible("perUserLimit")}
                  hint="Times a single customer can use it."
                >
                  <input
                    id="pc-per-user"
                    type="number"
                    inputMode="numeric"
                    min={LIMITS.perUserLimit.min}
                    max={LIMITS.perUserLimit.max}
                    value={value.perUserLimit ?? ""}
                    disabled={disabled}
                    onChange={(ev) => set({ perUserLimit: ev.target.value })}
                    onBlur={() => markTouched("perUserLimit")}
                    placeholder="e.g. 1"
                    aria-invalid={visible("perUserLimit") ? "true" : undefined}
                    className={cx(
                      BASE_INPUT,
                      visible("perUserLimit") ? INPUT_BAD : INPUT_OK
                    )}
                  />
                </Field>
              </div>
            </div>

            {/* ----------------------------------------------
                RESTRICTIONS
            ---------------------------------------------- */}
            <div>
              <div className="mb-3 flex items-center gap-2">
                <h3 className="text-sm font-black tracking-tight text-slate-900">
                  Restrictions
                </h3>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[0.58rem] font-black uppercase tracking-wide text-slate-500">
                  Optional
                </span>
              </div>

              <div className="grid grid-cols-1 gap-x-4 gap-y-1 lg:grid-cols-2">
                <Field
                  id="pc-products"
                  label="Applicable products"
                  error={errors.applicableProducts}
                  show={!!visible("applicableProducts")}
                  hint="Leave empty to apply to this product only."
                >
                  <UuidListInput
                    id="pc-products"
                    ids={
                      Array.isArray(value.applicableProducts)
                        ? value.applicableProducts
                        : []
                    }
                    onChange={(next) => set({ applicableProducts: next })}
                    onBlur={() => markTouched("applicableProducts")}
                    disabled={disabled}
                    hasError={!!visible("applicableProducts")}
                    maxItems={LIMITS.applicableProducts.max}
                    placeholder="Paste a product UUID and press Enter…"
                  />
                </Field>

                <Field
                  id="pc-categories"
                  label="Applicable categories"
                  error={errors.applicableCategories}
                  show={!!visible("applicableCategories")}
                  hint="Restrict the code to certain categories."
                >
                  <UuidListInput
                    id="pc-categories"
                    ids={
                      Array.isArray(value.applicableCategories)
                        ? value.applicableCategories
                        : []
                    }
                    onChange={(next) => set({ applicableCategories: next })}
                    onBlur={() => markTouched("applicableCategories")}
                    disabled={disabled}
                    hasError={!!visible("applicableCategories")}
                    maxItems={LIMITS.applicableCategories.max}
                    placeholder="Paste a category UUID and press Enter…"
                  />
                </Field>
              </div>
            </div>

            {/* ----------------------------------------------
                FOOT NOTE
            ---------------------------------------------- */}
            <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
              <span
                aria-hidden="true"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-seller-gold-deep ring-1 ring-inset ring-slate-200"
              >
                <IconInfo className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[0.72rem] font-black text-slate-700">
                  How the coupon behaves
                </p>
                <p className="mt-0.5 text-[0.72rem] font-medium leading-5 text-slate-500">
                  When enabled, code, discount, discount type, and both dates
                  are required. Percentage discounts are capped at 100%.
                  Per-user limit cannot exceed the total usage limit.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/60 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-xs font-medium text-slate-500" aria-live="polite">
          {errorCount > 0 && displayAllErrors
            ? `${errorCount} coupon field${errorCount === 1 ? "" : "s"} need attention.`
            : internalDirty
              ? "Coupon changes are not saved yet."
              : "Coupon changes are saved."}
        </p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <button
            type="button"
            onClick={handleCancel}
            disabled={disabled || saving || !internalDirty}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={disabled || saving || !internalDirty}
            aria-busy={saving || undefined}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 text-sm font-bold text-white shadow-sm transition hover:bg-seller-navy-light disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
          >
            {saving ? "Saving coupon…" : "Save coupon"}
          </button>
        </div>
      </div>
    </section>
  );
}