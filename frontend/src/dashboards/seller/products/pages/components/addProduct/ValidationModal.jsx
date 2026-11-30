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
   PRODUCT VARIANTS
   ---------------------------------------------------------
   Mirrors controllers/seller/product/productVariantController.js

   REQUIRED (*) per variant
     name, sku, price, stock

   OPTIONAL
     oldPrice, unit, image, status,
     color, size, material, weight

   HARD LIMITS
     • Up to 100 variants
     • SKU unique across all variants (case-insensitive)
     • SKU pattern ^[A-Z0-9][A-Z0-9_-]*$
     • oldPrice >= price when present
     • status ∈ { ACTIVE, INACTIVE } (default ACTIVE)
     • unit defaults to PCS

   DESIGN
     • Light mode only
     • Variant grid with inline editing
     • Live preview showing customer-side swatch picker
     • ValidationModal surfaces every issue at once
     • Reduced-motion aware
========================================================= */

/* =========================================================
   LIMITS (mirrors backend)
========================================================= */
const LIMITS = Object.freeze({
  maxVariants: 100,
  name: { min: 2, max: 180 },
  sku: { min: 2, max: 100 },
  price: { min: 0.01, max: 9999999999.99 },
  stock: { min: 0, max: 1000000000 },
  oldPrice: { min: 0.01, max: 9999999999.99 },
  unit: { min: 1, max: 40 },
  image: { min: 1, max: 1000 },
  color: { min: 2, max: 100 },
  size: { min: 1, max: 100 },
  material: { min: 2, max: 180 },
  weight: { min: 1, max: 100 },
});

const VARIANT_STATUSES = Object.freeze([
  { value: "ACTIVE", label: "Active", tone: "emerald" },
  { value: "INACTIVE", label: "Inactive", tone: "slate" },
]);

const STATUS_MAP = new Map(VARIANT_STATUSES.map((s) => [s.value, s]));

const SKU_RE = /^[A-Z0-9][A-Z0-9_-]*$/;
const CTRL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const uid = () =>
  `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/* =========================================================
   COLOR SWATCH HELPER
========================================================= */
const COLOR_LOOKUP = {
  red: "#ef4444",
  crimson: "#dc2626",
  maroon: "#7f1d1d",
  pink: "#ec4899",
  rose: "#f43f5e",
  orange: "#f97316",
  amber: "#f59e0b",
  yellow: "#eab308",
  lime: "#84cc16",
  green: "#22c55e",
  emerald: "#10b981",
  teal: "#14b8a6",
  cyan: "#06b6d4",
  sky: "#0ea5e9",
  blue: "#3b82f6",
  indigo: "#6366f1",
  violet: "#8b5cf6",
  purple: "#a855f7",
  fuchsia: "#d946ef",
  slate: "#64748b",
  gray: "#6b7280",
  grey: "#6b7280",
  black: "#0f172a",
  white: "#f8fafc",
  beige: "#e7e5e4",
  brown: "#92400e",
  gold: "#ca8a04",
  silver: "#cbd5e1",
  navy: "#0f172a",
};

const getSwatchColor = (name) => {
  if (!name) return null;
  const k = String(name).toLowerCase().trim();
  return COLOR_LOOKUP[k] || null;
};

/* =========================================================
   VALIDATOR (client mirror of the controller)
========================================================= */
export function validateVariants(list = []) {
  const errors = { items: {}, root: null };

  if (!Array.isArray(list)) {
    errors.root = "Variants must be a list.";
    return errors;
  }

  if (list.length > LIMITS.maxVariants) {
    errors.root = `You can add up to ${LIMITS.maxVariants} variants.`;
  }

  const seenSkus = new Map();

  list.forEach((v, i) => {
    const row = v ?? {};
    const rowErrors = {};

    /* ---------- name (*) ---------- */
    const name = String(row.name ?? "").trim();
    if (!name) rowErrors.name = "Name is required.";
    else if (CTRL_RE.test(name)) rowErrors.name = "Contains invalid characters.";
    else if (name.length < LIMITS.name.min)
      rowErrors.name = `At least ${LIMITS.name.min} characters.`;
    else if (name.length > LIMITS.name.max)
      rowErrors.name = `Max ${LIMITS.name.max} characters.`;

    /* ---------- sku (*) ---------- */
    const sku = String(row.sku ?? "").trim().toUpperCase();
    if (!sku) {
      rowErrors.sku = "SKU is required.";
    } else if (CTRL_RE.test(sku)) {
      rowErrors.sku = "Contains invalid characters.";
    } else if (sku.length < LIMITS.sku.min) {
      rowErrors.sku = `At least ${LIMITS.sku.min} characters.`;
    } else if (sku.length > LIMITS.sku.max) {
      rowErrors.sku = `Max ${LIMITS.sku.max} characters.`;
    } else if (!SKU_RE.test(sku)) {
      rowErrors.sku = "Only A–Z, 0–9, _ , - allowed (start alphanumeric).";
    } else if (seenSkus.has(sku)) {
      rowErrors.sku = `Duplicate of row ${seenSkus.get(sku) + 1}.`;
    } else {
      seenSkus.set(sku, i);
    }

    /* ---------- price (*) ---------- */
    const price = row.price;
    if (price === undefined || price === null || price === "") {
      rowErrors.price = "Price is required.";
    } else if (typeof price !== "number" || !Number.isFinite(price)) {
      rowErrors.price = "Must be a number.";
    } else if (price < LIMITS.price.min) {
      rowErrors.price = `At least ${LIMITS.price.min}.`;
    } else if (price > LIMITS.price.max) {
      rowErrors.price = "Price is too large.";
    }

    /* ---------- stock (*) ---------- */
    const stock = row.stock;
    if (stock === undefined || stock === null || stock === "") {
      rowErrors.stock = "Stock is required.";
    } else if (typeof stock !== "number" || !Number.isFinite(stock)) {
      rowErrors.stock = "Must be a number.";
    } else if (!Number.isInteger(stock)) {
      rowErrors.stock = "Must be a whole number.";
    } else if (stock < LIMITS.stock.min) {
      rowErrors.stock = `Cannot be less than ${LIMITS.stock.min}.`;
    } else if (stock > LIMITS.stock.max) {
      rowErrors.stock = "Stock is too large.";
    }

    /* ---------- oldPrice (optional) ---------- */
    const oldPrice = row.oldPrice;
    if (oldPrice !== undefined && oldPrice !== null && oldPrice !== "") {
      if (typeof oldPrice !== "number" || !Number.isFinite(oldPrice)) {
        rowErrors.oldPrice = "Must be a number.";
      } else if (oldPrice < LIMITS.oldPrice.min) {
        rowErrors.oldPrice = `At least ${LIMITS.oldPrice.min}.`;
      } else if (
        typeof price === "number" &&
        Number.isFinite(price) &&
        oldPrice < price
      ) {
        rowErrors.oldPrice = "Must be ≥ price.";
      }
    }

    /* ---------- optional strings ---------- */
    const optText = (key, label, limits) => {
      const s = String(row[key] ?? "").trim();
      if (!s) return;
      if (CTRL_RE.test(s)) {
        rowErrors[key] = `${label} contains invalid characters.`;
      } else if (s.length < limits.min) {
        rowErrors[key] = `At least ${limits.min} characters.`;
      } else if (s.length > limits.max) {
        rowErrors[key] = `Max ${limits.max} characters.`;
      }
    };

    optText("image", "Image", LIMITS.image);
    optText("color", "Color", LIMITS.color);
    optText("size", "Size", LIMITS.size);
    optText("material", "Material", LIMITS.material);
    optText("weight", "Weight", LIMITS.weight);

    /* ---------- unit (optional, defaults PCS) ---------- */
    const unit = String(row.unit ?? "").trim();
    if (unit && unit.length > LIMITS.unit.max) {
      rowErrors.unit = `Max ${LIMITS.unit.max} characters.`;
    }

    /* ---------- status ---------- */
    if (
      row.status !== undefined &&
      row.status !== null &&
      row.status !== ""
    ) {
      const s = String(row.status).trim().toUpperCase();
      if (!STATUS_MAP.has(s)) {
        rowErrors.status = "Must be ACTIVE or INACTIVE.";
      }
    }

    if (Object.keys(rowErrors).length > 0) {
      errors.items[i] = rowErrors;
    }
  });

  return errors;
}

/* =========================================================
   MOTION CSS
========================================================= */
const MOTION_CSS = `
@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
@keyframes pv-fade-up{from{opacity:0;transform:translate3d(0,12px,0)}to{opacity:1;transform:translate3d(0,0,0)}}
@keyframes pv-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.05)}100%{opacity:1;transform:scale(1)}}
@keyframes pv-ribbon{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes pv-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
@keyframes pv-slide-in{from{opacity:0;transform:translate3d(0,-6px,0)}to{opacity:1;transform:translate3d(0,0,0)}}
@keyframes pv-backdrop{from{opacity:0}to{opacity:1}}
@keyframes pv-dialog{from{opacity:0;transform:scale(.94) translate3d(0,8px,0)}to{opacity:1;transform:scale(1) translate3d(0,0,0)}}
@keyframes pv-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
.pv-fade-up{animation:pv-fade-up .45s cubic-bezier(.16,1,.3,1) both}
.pv-pop{animation:pv-pop .25s cubic-bezier(.16,1,.3,1) both}
.pv-slide-in{animation:pv-slide-in .25s cubic-bezier(.16,1,.3,1) both}
.pv-backdrop{animation:pv-backdrop .22s ease-out both}
.pv-dialog{animation:pv-dialog .28s cubic-bezier(.22,1,.36,1) both}
.pv-shake{animation:pv-shake .35s ease-in-out}
`;

const STYLE_ID = "sjr-product-variant-v1";
let styleInjected = false;

function useVariantStyles() {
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

const IconGrid = (p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M4 4h7v7H4V4zm9 0h7v7h-7V4zM4 13h7v7H4v-7zm9 0h7v7h-7v-7z" />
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

const IconTrash = (p) => (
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
    <path d="M3.5 5.5h13M8 3.5h4M6 5.5l.7 10a1.5 1.5 0 001.5 1.4h3.6a1.5 1.5 0 001.5-1.4l.7-10" />
  </svg>
);

const IconDuplicate = (p) => (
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
    <rect x="7" y="7" width="10" height="10" rx="2" />
    <path d="M13 7V5a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2" />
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

const IconCheck = (p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path
      fillRule="evenodd"
      d="M16.7 5.3a1 1 0 010 1.4l-7.5 7.5a1 1 0 01-1.4 0l-3.5-3.5a1 1 0 011.4-1.4l2.8 2.8 6.8-6.8a1 1 0 011.4 0z"
      clipRule="evenodd"
    />
  </svg>
);

const IconShield = (p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M12 2.2l7.5 2.7c.4.15.7.55.7.98v6.05c0 4.6-3.1 8.9-7.4 10.3a1.6 1.6 0 01-1.06 0c-4.3-1.4-7.4-5.7-7.4-10.3V5.88c0-.43.3-.83.7-.98L12 2.2zM8 12l3 3 5-6-1.5-1.3L11 11 9.5 9.5 8 12z" />
  </svg>
);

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
      aria-label={`Variant coverage ${value}%`}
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
   INLINE FIELD
========================================================= */
function InlineField({ label, hint, error, show, className, children }) {
  return (
    <div className={cx("min-w-0", className)}>
      <span className="mb-1 block text-[11px] font-black uppercase tracking-wider text-slate-400">
        {label}
      </span>
      {children}
      {show && error ? (
        <p className="pv-pop mt-1 flex items-start gap-1 text-[11px] font-medium leading-tight text-rose-600">
          <IconAlert className="mt-px h-3 w-3 shrink-0" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p className="mt-1 text-[11px] leading-tight text-slate-400">{hint}</p>
      ) : null}
    </div>
  );
}

/* =========================================================
   ICON BUTTON
========================================================= */
const IconButton = memo(function IconButton({
  label,
  onClick,
  disabled,
  tone = "slate",
  children,
}) {
  const tones = {
    slate:
      "border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700",
    rose:
      "border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cx(
        "grid h-8 w-8 shrink-0 place-items-center rounded-lg border transition active:scale-95",
        disabled
          ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300"
          : tones[tone] || tones.slate
      )}
    >
      {children}
    </button>
  );
});

/* =========================================================
   VARIANT CARD
========================================================= */
const VariantCard = memo(function VariantCard({
  variant,
  index,
  errors = {},
  touched = {},
  disabled,
  onChange,
  onRemove,
  onDuplicate,
  onBlurField,
}) {
  const showErr = useCallback(
    (field) =>
      (touched[`${index}.${field}`] || !!variant._touched) && errors[field],
    [touched, index, variant._touched, errors]
  );

  const setField = (field, value) => onChange(index, field, value);

  const swatch = getSwatchColor(variant.color);
  const status = String(variant.status ?? "ACTIVE").toUpperCase();
  const statusMeta = STATUS_MAP.get(status) || VARIANT_STATUSES[0];
  const hasAnyError = Object.keys(errors).length > 0;

  const imagePreview =
    typeof variant.image === "string" && variant.image.trim().length > 0;

  return (
    <article
      style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}
      className={cx(
        "pv-slide-in group relative overflow-hidden rounded-2xl border bg-white transition-all duration-200",
        hasAnyError
          ? "border-rose-200 shadow-[0_10px_26px_-22px_rgba(244,63,94,.5)]"
          : "border-slate-200 hover:shadow-[0_10px_26px_-22px_rgba(15,23,42,.5)]"
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute inset-y-0 left-0 w-1",
          hasAnyError
            ? "bg-gradient-to-b from-rose-400 to-rose-600"
            : "bg-gradient-to-b from-seller-gold-300 to-seller-gold-500"
        )}
      />

      <div className="p-3 pl-4 sm:p-4 sm:pl-5">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div
            className={cx(
              "relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl ring-1 ring-inset transition",
              imagePreview
                ? "ring-slate-200"
                : "bg-slate-50 text-slate-400 ring-slate-200"
            )}
          >
            {imagePreview ? (
              <img
                src={variant.image}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover"
                onError={(e) => {
                  e.target.style.display = "none";
                }}
              />
            ) : swatch ? (
              <span
                className="h-7 w-7 rounded-full shadow-inner ring-2 ring-white"
                style={{ backgroundColor: swatch }}
              />
            ) : (
              <IconGrid className="h-5 w-5" />
            )}

            <span className="absolute -bottom-1 -right-1 rounded-full border border-white bg-slate-900 px-1.5 text-[0.5rem] font-black text-white">
              #{index + 1}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-[0.86rem] font-black tracking-tight text-slate-900">
              {variant.name || "Untitled variant"}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
              {variant.sku && (
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[0.6rem] font-bold text-slate-600">
                  {variant.sku.toUpperCase()}
                </span>
              )}
              {variant.color && (
                <span className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[0.6rem] font-bold text-slate-500">
                  {variant.color}
                </span>
              )}
              {variant.size && (
                <span className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[0.6rem] font-bold text-slate-500">
                  Size {variant.size}
                </span>
              )}
              <span
                className={cx(
                  "rounded-full border px-2 py-0.5 text-[0.55rem] font-black uppercase tracking-wide",
                  status === "ACTIVE"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-slate-200 bg-slate-50 text-slate-500"
                )}
              >
                {statusMeta.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <IconButton
              label="Duplicate"
              disabled={disabled}
              onClick={() => onDuplicate(index)}
            >
              <IconDuplicate className="h-4 w-4" />
            </IconButton>
            <IconButton
              label="Delete"
              tone="rose"
              disabled={disabled}
              onClick={() => onRemove(index)}
            >
              <IconTrash className="h-4 w-4" />
            </IconButton>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-12">
          <InlineField
            label="Name *"
            className="col-span-2 lg:col-span-6"
            error={errors.name}
            show={!!showErr("name")}
            hint="e.g. Red / Medium"
          >
            <input
              type="text"
              value={variant.name ?? ""}
              disabled={disabled}
              maxLength={LIMITS.name.max}
              onChange={(e) => setField("name", e.target.value)}
              onBlur={() => onBlurField(index, "name")}
              placeholder="Variant name"
              aria-invalid={showErr("name") ? "true" : undefined}
              className={cx(
                BASE_INPUT,
                "min-h-[38px] py-2 text-[0.82rem] font-semibold",
                showErr("name") ? INPUT_BAD : INPUT_OK
              )}
            />
          </InlineField>

          <InlineField
            label="SKU *"
            className="col-span-2 lg:col-span-6"
            error={errors.sku}
            show={!!showErr("sku")}
            hint="A–Z, 0–9, _ , - (must be unique)"
          >
            <input
              type="text"
              value={variant.sku ?? ""}
              disabled={disabled}
              maxLength={LIMITS.sku.max}
              onChange={(e) =>
                setField("sku", e.target.value.toUpperCase())
              }
              onBlur={() => onBlurField(index, "sku")}
              placeholder="TSHIRT-RED-M"
              aria-invalid={showErr("sku") ? "true" : undefined}
              className={cx(
                BASE_INPUT,
                "min-h-[38px] py-2 font-mono text-[0.76rem] tracking-wide uppercase",
                showErr("sku") ? INPUT_BAD : INPUT_OK
              )}
            />
          </InlineField>

          <InlineField
            label="Price *"
            className="lg:col-span-3"
            error={errors.price}
            show={!!showErr("price")}
          >
            <div className="relative">
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min={LIMITS.price.min}
                value={variant.price ?? ""}
                disabled={disabled}
                onChange={(e) => {
                  const raw = e.target.value;
                  setField("price", raw === "" ? "" : Number(raw));
                }}
                onBlur={() => onBlurField(index, "price")}
                placeholder="0"
                aria-invalid={showErr("price") ? "true" : undefined}
                className={cx(
                  BASE_INPUT,
                  "min-h-[38px] py-2 pr-8 text-[0.82rem] tabular-nums",
                  showErr("price") ? INPUT_BAD : INPUT_OK
                )}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[0.68rem] font-black text-slate-400">
                ₹
              </span>
            </div>
          </InlineField>

          <InlineField
            label="MRP"
            className="lg:col-span-3"
            error={errors.oldPrice}
            show={!!showErr("oldPrice")}
            hint="Optional"
          >
            <div className="relative">
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min={LIMITS.oldPrice.min}
                value={variant.oldPrice ?? ""}
                disabled={disabled}
                onChange={(e) => {
                  const raw = e.target.value;
                  setField(
                    "oldPrice",
                    raw === "" ? "" : Number(raw)
                  );
                }}
                onBlur={() => onBlurField(index, "oldPrice")}
                placeholder="0"
                aria-invalid={showErr("oldPrice") ? "true" : undefined}
                className={cx(
                  BASE_INPUT,
                  "min-h-[38px] py-2 pr-8 text-[0.82rem] tabular-nums",
                  showErr("oldPrice") ? INPUT_BAD : INPUT_OK
                )}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[0.68rem] font-black text-slate-400">
                ₹
              </span>
            </div>
          </InlineField>

          <InlineField
            label="Stock *"
            className="lg:col-span-3"
            error={errors.stock}
            show={!!showErr("stock")}
          >
            <input
              type="number"
              inputMode="numeric"
              step="1"
              min={LIMITS.stock.min}
              value={variant.stock ?? ""}
              disabled={disabled}
              onChange={(e) => {
                const raw = e.target.value;
                setField("stock", raw === "" ? "" : Number(raw));
              }}
              onBlur={() => onBlurField(index, "stock")}
              placeholder="0"
              aria-invalid={showErr("stock") ? "true" : undefined}
              className={cx(
                BASE_INPUT,
                "min-h-[38px] py-2 text-[0.82rem] tabular-nums font-bold",
                showErr("stock") ? INPUT_BAD : INPUT_OK
              )}
            />
          </InlineField>

          <InlineField
            label="Unit"
            className="lg:col-span-3"
            error={errors.unit}
            show={!!showErr("unit")}
            hint="Default PCS"
          >
            <input
              type="text"
              value={variant.unit ?? ""}
              disabled={disabled}
              maxLength={LIMITS.unit.max}
              onChange={(e) =>
                setField("unit", e.target.value.toUpperCase())
              }
              onBlur={() => onBlurField(index, "unit")}
              placeholder="PCS"
              aria-invalid={showErr("unit") ? "true" : undefined}
              className={cx(
                BASE_INPUT,
                "min-h-[38px] py-2 font-mono uppercase text-[0.76rem]",
                showErr("unit") ? INPUT_BAD : INPUT_OK
              )}
            />
          </InlineField>

          <InlineField
            label="Color"
            className="lg:col-span-2"
            error={errors.color}
            show={!!showErr("color")}
            hint="Red, Blue…"
          >
            <div className="relative">
              <input
                type="text"
                value={variant.color ?? ""}
                disabled={disabled}
                maxLength={LIMITS.color.max}
                onChange={(e) => setField("color", e.target.value)}
                onBlur={() => onBlurField(index, "color")}
                placeholder="Red"
                aria-invalid={showErr("color") ? "true" : undefined}
                className={cx(
                  BASE_INPUT,
                  "min-h-[38px] py-2 pl-8 text-[0.82rem]",
                  showErr("color") ? INPUT_BAD : INPUT_OK
                )}
              />
              {swatch && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full ring-2 ring-white"
                  style={{ backgroundColor: swatch }}
                />
              )}
            </div>
          </InlineField>

          <InlineField
            label="Size"
            className="lg:col-span-2"
            error={errors.size}
            show={!!showErr("size")}
            hint="S, M, L…"
          >
            <input
              type="text"
              value={variant.size ?? ""}
              disabled={disabled}
              maxLength={LIMITS.size.max}
              onChange={(e) => setField("size", e.target.value)}
              onBlur={() => onBlurField(index, "size")}
              placeholder="M"
              aria-invalid={showErr("size") ? "true" : undefined}
              className={cx(
                BASE_INPUT,
                "min-h-[38px] py-2 text-[0.82rem]",
                showErr("size") ? INPUT_BAD : INPUT_OK
              )}
            />
          </InlineField>

          <InlineField
            label="Material"
            className="lg:col-span-4"
            error={errors.material}
            show={!!showErr("material")}
            hint="Optional"
          >
            <input
              type="text"
              value={variant.material ?? ""}
              disabled={disabled}
              maxLength={LIMITS.material.max}
              onChange={(e) => setField("material", e.target.value)}
              onBlur={() => onBlurField(index, "material")}
              placeholder="100% cotton"
              aria-invalid={showErr("material") ? "true" : undefined}
              className={cx(
                BASE_INPUT,
                "min-h-[38px] py-2 text-[0.82rem]",
                showErr("material") ? INPUT_BAD : INPUT_OK
              )}
            />
          </InlineField>

          <InlineField
            label="Weight"
            className="lg:col-span-4"
            error={errors.weight}
            show={!!showErr("weight")}
            hint="e.g. 250g"
          >
            <input
              type="text"
              value={variant.weight ?? ""}
              disabled={disabled}
              maxLength={LIMITS.weight.max}
              onChange={(e) => setField("weight", e.target.value)}
              onBlur={() => onBlurField(index, "weight")}
              placeholder="250g"
              aria-invalid={showErr("weight") ? "true" : undefined}
              className={cx(
                BASE_INPUT,
                "min-h-[38px] py-2 text-[0.82rem]",
                showErr("weight") ? INPUT_BAD : INPUT_OK
              )}
            />
          </InlineField>

          <InlineField
            label="Image URL"
            className="col-span-2 lg:col-span-4"
            error={errors.image}
            show={!!showErr("image")}
            hint="Optional"
          >
            <input
              type="text"
              value={variant.image ?? ""}
              disabled={disabled}
              maxLength={LIMITS.image.max}
              onChange={(e) => setField("image", e.target.value)}
              onBlur={() => onBlurField(index, "image")}
              placeholder="https://cdn.example.com/red.jpg"
              aria-invalid={showErr("image") ? "true" : undefined}
              className={cx(
                BASE_INPUT,
                "min-h-[38px] py-2 font-mono text-[0.72rem]",
                showErr("image") ? INPUT_BAD : INPUT_OK
              )}
            />
          </InlineField>

          <InlineField
            label="Status"
            className="col-span-2 lg:col-span-4"
            error={errors.status}
            show={!!showErr("status")}
            hint="Inactive variants stay hidden from buyers"
          >
            <div className="grid grid-cols-2 gap-2">
              {VARIANT_STATUSES.map((opt) => {
                const active = status === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setField("status", opt.value);
                      onBlurField(index, "status");
                    }}
                    className={cx(
                      "min-h-[38px] rounded-xl border text-[0.76rem] font-black transition active:scale-95",
                      active
                        ? opt.value === "ACTIVE"
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                          : "border-slate-300 bg-slate-100 text-slate-700"
                        : "border-slate-200 bg-white text-slate-500 hover:border-slate-300"
                    )}
                  >
                    {active ? "✓ " : ""}
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </InlineField>
        </div>
      </div>
    </article>
  );
});

/* =========================================================
   LIVE PREVIEW — customer-facing swatch picker
========================================================= */
const VariantPreview = memo(function VariantPreview({ items = [] }) {
  const showcase = useMemo(() => {
    if (!items.length) return null;
    const withColor = items.find(
      (v) => String(v.color ?? "").trim().length > 0
    );
    return withColor || items[0];
  }, [items]);

  const activeItems = useMemo(
    () =>
      items.filter(
        (v) => String(v.status ?? "ACTIVE").toUpperCase() !== "INACTIVE"
      ),
    [items]
  );

  const swatchPool = useMemo(
    () =>
      activeItems
        .filter((v) => String(v.color ?? "").trim().length > 0)
        .slice(0, 8),
    [activeItems]
  );

  return (
    <div
      aria-hidden="true"
      className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-white"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span
            className={cx(
              "grid h-7 w-7 place-items-center rounded-xl ring-1 ring-inset",
              activeItems.length > 0
                ? "bg-seller-gold-100 text-seller-gold-deep ring-seller-gold-200"
                : "bg-white text-slate-400 ring-slate-200"
            )}
          >
            <IconGrid className="h-3.5 w-3.5" />
          </span>
          <p
            className={cx(
              "text-[0.62rem] font-black uppercase tracking-[0.14em]",
              activeItems.length > 0
                ? "text-seller-gold-deep"
                : "text-slate-400"
            )}
          >
            Buyer sees
          </p>
        </div>
        <span className="rounded-full bg-white px-2 py-0.5 text-[0.6rem] font-black tabular-nums text-slate-500 ring-1 ring-inset ring-slate-200">
          {activeItems.length} active
        </span>
      </div>

      {activeItems.length === 0 ? (
        <p className="px-4 py-6 text-center text-[0.72rem] font-medium leading-5 text-slate-400">
          Add at least one active variant to see how buyers will choose.
        </p>
      ) : (
        <div className="px-4 py-3.5">
          {showcase && (
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <span
                className={cx(
                  "relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white ring-1 ring-inset ring-slate-200"
                )}
              >
                {showcase.image ? (
                  <img
                    src={showcase.image}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover"
                    onError={(e) => (e.target.style.display = "none")}
                  />
                ) : getSwatchColor(showcase.color) ? (
                  <span
                    className="h-8 w-8 rounded-full shadow-inner ring-2 ring-white"
                    style={{
                      backgroundColor: getSwatchColor(showcase.color),
                    }}
                  />
                ) : (
                  <IconGrid className="h-5 w-5 text-slate-300" />
                )}
              </span>

              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.82rem] font-black text-slate-900">
                  {showcase.name || "Variant"}
                </p>
                <p className="mt-0.5 flex items-center gap-2 text-[0.7rem] font-semibold text-slate-500">
                  <span className="tabular-nums">
                    {typeof showcase.price === "number"
                      ? INR.format(showcase.price)
                      : "₹—"}
                  </span>
                  {typeof showcase.oldPrice === "number" &&
                    typeof showcase.price === "number" &&
                    showcase.oldPrice > showcase.price && (
                      <span className="tabular-nums text-slate-400 line-through">
                        {INR.format(showcase.oldPrice)}
                      </span>
                    )}
                  {typeof showcase.stock === "number" &&
                    showcase.stock > 0 && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[0.6rem] font-black text-emerald-700">
                        In stock
                      </span>
                    )}
                  {typeof showcase.stock === "number" &&
                    showcase.stock === 0 && (
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[0.6rem] font-black text-rose-700">
                        Out of stock
                      </span>
                    )}
                </p>
              </div>
            </div>
          )}

          {swatchPool.length > 0 && (
            <div className="mb-3">
              <p className="mb-1.5 text-[0.6rem] font-black uppercase tracking-wider text-slate-400">
                Colors
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {swatchPool.map((v, i) => {
                  const c = getSwatchColor(v.color);
                  return (
                    <span
                      key={v.id ?? i}
                      className="grid h-8 w-8 place-items-center rounded-full bg-white shadow-sm ring-2 ring-white"
                      title={v.color}
                    >
                      <span
                        className="h-6 w-6 rounded-full shadow-inner"
                        style={{ backgroundColor: c || "#cbd5e1" }}
                      />
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {activeItems.some((v) => String(v.size ?? "").trim()) && (
            <div>
              <p className="mb-1.5 text-[0.6rem] font-black uppercase tracking-wider text-slate-400">
                Sizes
              </p>
              <div className="flex flex-wrap gap-1.5">
                {activeItems
                  .filter((v) => String(v.size ?? "").trim())
                  .slice(0, 10)
                  .map((v, i) => (
                    <span
                      key={v.id ?? i}
                      className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-[0.7rem] font-black text-slate-700"
                    >
                      {v.size}
                    </span>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
});

/* =========================================================
   VALIDATION MODAL
   ---------------------------------------------------------
   Surfaces every issue at once so the seller can fix them
   from a single checklist instead of scrolling and guessing.
========================================================= */
const ValidationModal = memo(function ValidationModal({
  open,
  onClose,
  items = [],
  errors,
}) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open || typeof document === "undefined") return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  const issues = useMemo(() => {
    const list = [];
    if (errors?.root) {
      list.push({
        scope: "global",
        message: errors.root,
      });
    }
    const rowErrors = errors?.items || {};
    for (const [idx, rowMap] of Object.entries(rowErrors)) {
      const rowIndex = Number(idx);
      const name =
        items?.[rowIndex]?.name ||
        items?.[rowIndex]?.sku ||
        `Variant ${rowIndex + 1}`;
      for (const [field, message] of Object.entries(rowMap)) {
        list.push({
          scope: "item",
          index: rowIndex,
          name,
          field,
          message,
        });
      }
    }
    return list;
  }, [errors, items]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center p-2 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Variant validation issues"
    >
      <div
        className="pv-backdrop absolute inset-0 bg-slate-950/55 backdrop-blur-sm"
        onClick={onClose}
      />

      <div
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
        className="pv-dialog relative flex w-full max-w-lg flex-col overflow-hidden rounded-[1.5rem] bg-white shadow-2xl outline-none"
      >
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
          <span
            aria-hidden="true"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-rose-400 to-rose-600 text-white shadow-lg shadow-rose-500/25"
          >
            <IconAlert className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-black tracking-tight text-slate-900">
              Fix {issues.length} issue{issues.length === 1 ? "" : "s"} before
              saving
            </h3>
            <p className="mt-0.5 text-[0.72rem] font-medium leading-5 text-slate-500">
              Review the list below. Each row points to the exact variant and
              field that needs attention.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 active:scale-90"
          >
            <IconClose className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto px-4 py-3">
          {issues.length === 0 ? (
            <p className="px-2 py-6 text-center text-[0.78rem] font-medium text-slate-400">
              No issues found.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {issues.map((issue, i) => (
                <li
                  key={i}
                  className="pv-slide-in flex items-start gap-2.5 rounded-xl border border-rose-100 bg-rose-50/50 px-3 py-2"
                  style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }}
                >
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-rose-500 text-[0.6rem] font-black text-white">
                    !
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.74rem] font-black text-rose-900">
                      {issue.scope === "global"
                        ? "Overall"
                        : `#${issue.index + 1} · ${issue.name}`}
                    </p>
                    <p className="mt-0.5 text-[0.72rem] font-medium leading-4 text-rose-700">
                      {issue.field ? (
                        <>
                          <b className="capitalize">{issue.field}</b> — {issue.message}
                        </>
                      ) : (
                        issue.message
                      )}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl bg-gradient-to-r from-seller-gold-400 to-seller-gold-600 px-5 text-sm font-black text-seller-navy-deep shadow-sm transition hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
          >
            Got it — let me fix
          </button>
        </div>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */
export default function ProductVariant({
  value = [],
  onChange,
  disabled = false,
  showAllErrors = false,
  onSubmitAttempt,
}) {
  useVariantStyles();

  const [touched, setTouched] = useState({});
  const [modalOpen, setModalOpen] = useState(false);

  const items = useMemo(
    () => (Array.isArray(value) ? value : []),
    [value]
  );

  const errors = useMemo(() => validateVariants(items), [items]);
  const errorCount = useMemo(
    () =>
      Object.values(errors.items || {}).reduce(
        (acc, row) => acc + Object.keys(row).length,
        0
      ) + (errors.root ? 1 : 0),
    [errors]
  );

  const commit = useCallback(
    (next) => {
      onChange?.(next);
    },
    [onChange]
  );

  const setRow = useCallback(
    (index, field, val) => {
      const next = items.slice();
      const current = { ...(next[index] ?? {}) };
      current[field] = val;
      delete current._touched;
      next[index] = current;
      commit(next);
    },
    [items, commit]
  );

  const removeRow = useCallback(
    (index) => {
      const next = items.filter((_, i) => i !== index);
      commit(next);
      setTouched((prev) => {
        const copy = {};
        for (const k of Object.keys(prev)) {
          const [i, field] = k.split(".");
          const n = Number(i);
          if (n === index) continue;
          copy[n > index ? `${n - 1}.${field}` : k] = true;
        }
        return copy;
      });
    },
    [items, commit]
  );

  const duplicateRow = useCallback(
    (index) => {
      if (items.length >= LIMITS.maxVariants) return;
      const src = items[index] ?? {};
      const copy = { ...src, id: uid() };
      const next = items.slice();
      next.splice(index + 1, 0, copy);
      commit(next);
    },
    [items, commit]
  );

  const addRow = useCallback(() => {
    if (items.length >= LIMITS.maxVariants) return;
    const next = [
      ...items,
      {
        id: uid(),
        name: "",
        sku: "",
        price: "",
        stock: "",
        oldPrice: "",
        unit: "PCS",
        image: "",
        color: "",
        size: "",
        material: "",
        weight: "",
        status: "ACTIVE",
      },
    ];
    commit(next);
  }, [items, commit]);

  const markBlur = useCallback((index, field) => {
    setTouched((prev) => ({
      ...prev,
      [`${index}.${field}`]: true,
    }));
  }, []);

  useEffect(() => {
    if (!onSubmitAttempt) return undefined;
    const handler = () => {
      if (errorCount > 0) setModalOpen(true);
    };
    return onSubmitAttempt(handler);
  }, [onSubmitAttempt, errorCount]);

  const validRows = useMemo(
    () => items.length - Object.keys(errors.items || {}).length,
    [items.length, errors.items]
  );

  const completion =
    items.length === 0 ? 0 : Math.round((validRows / items.length) * 100);

  return (
    <section
      aria-labelledby="product-variant-heading"
      className="pv-fade-up overflow-hidden rounded-[1.5rem] border border-slate-200 bg-white shadow-[0_8px_30px_-24px_rgba(15,23,42,.5)]"
    >
      <header className="relative flex flex-wrap items-start gap-3 border-b border-slate-100 px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-seller-gold-300 via-seller-gold-500 to-seller-gold-300 bg-[length:200%_100%] motion-safe:animate-[pv-ribbon_7s_ease-in-out_infinite]"
        />

        <div
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-seller-gold-100 to-seller-gold-200 text-seller-gold-deep ring-1 ring-inset ring-seller-gold-300/70 shadow-sm motion-safe:animate-[pv-float_4s_ease-in-out_infinite]"
        >
          <IconGrid className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[0.6rem] font-black uppercase tracking-[0.16em] text-seller-gold-deep">
              Variants
            </p>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[0.56rem] font-black uppercase tracking-wide text-slate-500">
              {items.length}/{LIMITS.maxVariants}
            </span>
            {errorCount > 0 && (showAllErrors || modalOpen) && (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="pv-pop inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[0.56rem] font-black uppercase tracking-wide text-rose-700 transition hover:bg-rose-100"
              >
                <IconAlert className="h-3 w-3" />
                {errorCount} issue{errorCount > 1 ? "s" : ""}
                <span className="ml-0.5 underline">View</span>
              </button>
            )}
          </div>
          <h2
            id="product-variant-heading"
            className="mt-1 text-base font-black tracking-tight text-slate-900 sm:text-lg"
          >
            Product variants
          </h2>
          <p className="mt-0.5 max-w-2xl text-[0.72rem] font-medium leading-5 text-slate-500 sm:text-xs">
            Add each size, color, or configuration as its own variant. Buyers
            pick from these on the product page.
          </p>
        </div>

        <div className="hidden sm:block">
          <ProgressRing value={completion} />
        </div>
      </header>

      <div className="space-y-5 px-4 py-5 sm:px-6 sm:py-6">
        <VariantPreview items={items} />

        {showAllErrors && errors.root && (
          <div className="pv-pop flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3">
            <IconAlert className="mt-px h-4 w-4 shrink-0 text-rose-600" />
            <p className="text-[0.74rem] font-bold text-rose-700">
              {errors.root}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-black tracking-tight text-slate-900">
              Variant list
            </h3>
            {items.length > 0 && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[0.6rem] font-black tabular-nums text-slate-500">
                {validRows}/{items.length} valid
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={addRow}
            disabled={disabled || items.length >= LIMITS.maxVariants}
            className={cx(
              "group inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-[0.7rem] font-black transition active:scale-95",
              disabled || items.length >= LIMITS.maxVariants
                ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300"
                : "border-seller-gold-300 bg-seller-gold-50 text-seller-gold-deep hover:border-seller-gold-400 hover:bg-seller-gold-100"
            )}
          >
            <IconPlus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
            Add variant
          </button>
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center sm:py-14">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-3xl bg-white text-seller-gold-deep shadow-sm ring-1 ring-inset ring-slate-200 motion-safe:animate-[pv-float_4s_ease-in-out_infinite]">
              <IconGrid className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-black text-slate-700">
              No variants yet
            </p>
            <p className="mx-auto mt-1 max-w-md text-[0.72rem] font-medium leading-5 text-slate-500">
              If this product comes in multiple sizes, colors, or
              configurations, add each one below. Otherwise you can skip this
              section entirely.
            </p>
            <button
              type="button"
              onClick={addRow}
              disabled={disabled}
              className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-seller-gold-400 to-seller-gold-600 px-4 text-[0.72rem] font-black text-seller-navy-deep shadow-[0_10px_24px_-14px_rgba(202,138,4,.95)] transition hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
            >
              <IconPlus className="h-4 w-4" />
              Add your first variant
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((variant, index) => (
              <VariantCard
                key={variant.id || index}
                variant={variant}
                index={index}
                errors={errors.items?.[index] || {}}
                touched={touched}
                disabled={disabled}
                onChange={setRow}
                onRemove={removeRow}
                onDuplicate={duplicateRow}
                onBlurField={markBlur}
              />
            ))}
          </div>
        )}

        <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
          <span
            aria-hidden="true"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-seller-gold-deep ring-1 ring-inset ring-slate-200"
          >
            <IconInfo className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[0.72rem] font-black text-slate-700">
              Variant rules
            </p>
            <ul className="mt-1 space-y-0.5 text-[0.72rem] font-medium leading-5 text-slate-500">
              <li>• SKUs must be unique across all variants.</li>
              <li>• MRP (old price) can't be lower than the selling price.</li>
              <li>
                • Inactive variants stay saved but hidden from buyers.
              </li>
            </ul>
          </div>
        </div>
      </div>

      <ValidationModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        items={items}
        errors={errors}
      />
    </section>
  );
}