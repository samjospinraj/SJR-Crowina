"use strict";

/* =========================================================
   SJR CROWNIA
   BASIC INFORMATION · v18 · 2026 redesign
   ---------------------------------------------------------
   • Sticky top bar (Save draft / Save & submit / Cancel)
   • Mobile floating bottom dock (auto-hides when top bar visible)
   • Section jump-chips always visible (horizontal scroll)
   • One shared bottom-sheet / dialog for pickers
   • Draft saves only need what the API needs; Submit needs all
   • Motion only answers user actions (open, expand, error)
   • Fully responsive: phone → 2xl
   • A11y: focus rings, aria-describedby, radiogroup nav
   • ✅ FIXED: onSave now correctly propagates { isDraft }
   • ✅ FIXED: Save & Submit button sends isDraft: false
   • ✅ FIXED: Mobile dock buttons send correct isDraft value
   • ✅ FIXED: Section actions save draft correctly
========================================================= */

import {
  memo, useCallback, useEffect, useMemo, useRef, useState,
} from "react";
import { createPortal } from "react-dom";

import ProductUnit from "./ProductUnit";

/* =========================================================
   CONSTANTS
========================================================= */

export const PRODUCT_TYPES = [
  { value: "FOOD_DAIRY",  label: "Food & Dairy", emoji: "🥛" },
  { value: "GROCERY",     label: "Grocery",      emoji: "🛒" },
  { value: "ELECTRONICS", label: "Electronics",  emoji: "💻" },
  { value: "MOBILES",     label: "Mobiles",      emoji: "📱" },
  { value: "FASHION",     label: "Fashion",      emoji: "👕" },
  { value: "FURNITURE",   label: "Furniture",    emoji: "🛋️" },
  { value: "BEAUTY",      label: "Beauty",       emoji: "💄" },
  { value: "SPORTS",      label: "Sports",       emoji: "⚽" },
  { value: "AUTOMOTIVE",  label: "Automotive",   emoji: "🚗" },
  { value: "BOOKS",       label: "Books",        emoji: "📚" },
  { value: "TOYS",        label: "Toys",         emoji: "🧸" },
  { value: "JEWELLERY",   label: "Jewellery",    emoji: "💍" },
  { value: "PET",         label: "Pet",          emoji: "🐾" },
  { value: "GARDEN",      label: "Garden",       emoji: "🌱" },
  { value: "DIGITAL",     label: "Digital",      emoji: "⬇️" },
  { value: "GENERAL",     label: "General",      emoji: "📦" },
];

const FOOD_TYPES = new Set(["FOOD_DAIRY", "GROCERY"]);

export const PRODUCT_STATUS_OPTIONS = [
  { value: "DRAFT",    label: "Draft",    short: "Draft",  hint: "Saved, not submitted", tone: "slate",   icon: "📝" },
  { value: "PENDING",  label: "Pending",  short: "Pending",hint: "Awaiting review",      tone: "amber",   icon: "⏳" },
  { value: "ACTIVE",   label: "Active",   short: "Active", hint: "Live on storefront",   tone: "emerald", icon: "✓" },
  { value: "INACTIVE", label: "Inactive", short: "Off",    hint: "Hidden from buyers",   tone: "slate",   icon: "⏸" },
  { value: "REJECTED", label: "Rejected", short: "Reject", hint: "Needs changes",        tone: "rose",    icon: "!" },
];

const STATUS_TONES = {
  slate:   "bg-slate-900 text-white shadow-slate-900/20",
  amber:   "bg-amber-500 text-white shadow-amber-500/30",
  emerald: "bg-emerald-600 text-white shadow-emerald-600/30",
  rose:    "bg-rose-600 text-white shadow-rose-600/30",
};

const LIMITS = {
  name:               { min: 2, max: 180 },
  brand:              { min: 2, max: 120 },
  sku:                { min: 2, max: 100 },
  batchNumber:        { min: 1, max: 100 },
  fssaiLicenseNumber: { min: 5, max: 100 },
  shortDescription:   { min: 5, max: 500 },
  description:        { min: 20, max: 10000 },
  manufacturer:       { min: 2, max: 180 },
  countryOfOrigin:    { min: 2, max: 100 },
  currency:           { min: 3, max: 10 },
  unit:               { min: 1, max: 40 },
  tag:                { min: 1, max: 40, maxItems: 20 },
  categoryName:       { max: 60 },
  price:              { min: 0.01, max: 9999999999.99 },
  percent:            { min: 0, max: 100 },
  stockQuantity:      { min: 0, max: 1000000000 },
  minimumOrderQty:    { min: 1, max: 10 },
};

const UUID_RE   = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const SKU_RE    = /^[A-Z0-9_-]+$/;
const FSSAI_RE  = /^[A-Z0-9./_-]+$/;
const DATE_RE   = /^\d{4}-\d{2}-\d{2}$/;

const COMPLETION_FIELDS = [
  "name", "productType", "status", "categoryId", "sku", "brand",
  "unit", "shortDescription", "description", "countryOfOrigin",
  "tags", "price", "stockQuantity",
];

const SECTIONS = [
  { key: "identity",       id: "bi-identity",       label: "Identity",   fields: ["name", "brand", "productType", "status"] },
  { key: "classification", id: "bi-classification", label: "Category",   fields: ["categoryId", "subcategoryId", "subSubcategoryId"] },
  { key: "identifiers",    id: "bi-identifiers",    label: "Identifiers", fields: ["sku", "batchNumber", "fssaiLicenseNumber", "manufacturer", "countryOfOrigin"] },
  { key: "pricing",        id: "bi-pricing",        label: "Pricing",    fields: ["price", "oldPrice", "discountPercent", "taxPercent", "currency"] },
  { key: "inventory",      id: "bi-inventory",      label: "Inventory",  fields: ["stockQuantity", "lowStockAlert", "minimumOrderQty", "unit"] },
  { key: "dates",          id: "bi-dates",          label: "Dates",      fields: ["manufacturingDate", "expiryDate"] },
  { key: "description",    id: "bi-description",    label: "Description", fields: ["shortDescription", "description", "tags"] },
];

const CURRENCY_OPTIONS = [{ value: "INR", label: "INR — Indian Rupee", symbol: "₹" }];

/* =========================================================
   HELPERS
========================================================= */

const cx = (...a) => a.filter(Boolean).join(" ");
const hasValue = (x) => x !== undefined && x !== null && String(x).trim() !== "";
const filled = (v) => (Array.isArray(v) ? v.length > 0 : hasValue(v));
const isUuid = (v) => UUID_RE.test(String(v).trim());

const toNumberOrNull = (raw) => {
  if (!hasValue(raw)) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};

const isValidDate = (value) => {
  if (!hasValue(value)) return true;
  const s = String(value).trim();
  if (!DATE_RE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

const formatCurrency = (value, symbol = "₹") => {
  const n = toNumberOrNull(value);
  if (n === null) return "";
  try {
    return `${symbol}${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  } catch {
    return `${symbol}${n.toFixed(2)}`;
  }
};

const getItemId = (item) => item?.id ?? item?.value ?? item?.uuid ?? null;
const getItemLevel = (item) => {
  const raw = item?.level ?? item?.categoryLevel ?? item?.category_level ?? item?.depth ?? item?.tier;
  const n = Number(raw);
  return item && Number.isFinite(n) ? n : null;
};
const sameId = (a, b) =>
  a !== undefined && a !== null && b !== undefined && b !== null &&
  String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

function toOption(item) {
  if (!item) return null;
  const value = getItemId(item);
  if (!value) return null;
  const label = item.label ?? item.name ?? item.title ?? item.slug ?? "";
  if (!label) return null;
  return {
    value,
    label: String(label),
    description: item.description ?? item.meta ?? "",
    image: item.image ?? item.imageUrl ?? item.thumbnail ?? "",
  };
}
const toOptions = (list) => (Array.isArray(list) ? list.map(toOption).filter(Boolean) : []);
const rootOnly = (list) => {
  if (!Array.isArray(list) || !list.length) return [];
  const roots = list.filter((i) => { const l = getItemLevel(i); return l === null || l === 0; });
  return roots.length ? roots : list;
};
const optionsContain = (options, id) => options.some((o) => sameId(getItemId(o), id));

/* =========================================================
   VALIDATOR
========================================================= */

export function validateBasicInfo(v = {}, { submit = true } = {}) {
  const e = {};

  const text = (key, label, { min, max }, { pattern, patternMsg, required = false } = {}) => {
    if (!hasValue(v[key])) { if (required) e[key] = `${label} is required.`; return; }
    const s = String(v[key]).trim();
    if (CONTROL_RE.test(s)) e[key] = `${label} has invalid characters.`;
    else if (min !== undefined && s.length < min) e[key] = `At least ${min} characters.`;
    else if (max !== undefined && s.length > max) e[key] = `Max ${max} characters.`;
    else if (pattern && !pattern.test(s)) e[key] = patternMsg;
  };

  const num = (key, label, { min, max, integer = false, required = false }) => {
    if (v[key] === "" || v[key] === undefined || v[key] === null) {
      if (required) e[key] = `${label} is required.`;
      return null;
    }
    const n = toNumberOrNull(v[key]);
    if (n === null) { e[key] = `${label} must be a number.`; return null; }
    if (integer && !Number.isInteger(n)) e[key] = `${label} must be a whole number.`;
    else if (min !== undefined && n < min) e[key] = `At least ${min}.`;
    else if (max !== undefined && n > max) e[key] = `Max ${max}.`;
    return n;
  };

  text("name", "Product name", LIMITS.name, { required: true });

  if (!hasValue(v.productType)) e.productType = "Product type is required.";
  else if (!PRODUCT_TYPES.some((t) => t.value === v.productType)) e.productType = "Select a valid type.";

  if (!hasValue(v.status)) e.status = "Status is required.";
  else if (!PRODUCT_STATUS_OPTIONS.some((s) => s.value === v.status)) e.status = "Select a valid status.";

  if (!hasValue(v.categoryId)) e.categoryId = "Category is required.";
  else if (!isUuid(v.categoryId)) e.categoryId = "Pick a category from the list.";
  if (hasValue(v.subcategoryId) && !isUuid(v.subcategoryId)) e.subcategoryId = "Pick a subcategory from the list.";
  if (hasValue(v.subSubcategoryId) && !isUuid(v.subSubcategoryId)) e.subSubcategoryId = "Pick a sub-subcategory from the list.";
  if (hasValue(v.subSubcategoryId) && !hasValue(v.subcategoryId)) e.subcategoryId = "Select a subcategory first.";

  text("brand", "Brand", LIMITS.brand);
  text("sku", "SKU", LIMITS.sku, { pattern: SKU_RE, patternMsg: "Letters, numbers, hyphen and underscore only." });
  text("batchNumber", "Batch number", LIMITS.batchNumber);
  text("fssaiLicenseNumber", "FSSAI number", LIMITS.fssaiLicenseNumber, { pattern: FSSAI_RE, patternMsg: "Invalid characters." });
  text("shortDescription", "Short description", LIMITS.shortDescription);
  text("manufacturer", "Manufacturer", LIMITS.manufacturer);
  text("countryOfOrigin", "Country of origin", LIMITS.countryOfOrigin);
  text("currency", "Currency", LIMITS.currency);
  text("description", "Description", LIMITS.description, { required: submit });
  text("unit", "Selling unit", LIMITS.unit, { required: submit });

  const tags = Array.isArray(v.tags) ? v.tags : [];
  if (tags.length > LIMITS.tag.maxItems) e.tags = `Up to ${LIMITS.tag.maxItems} tags.`;
  else {
    const seen = new Set();
    for (const t of tags) {
      const s = String(t).trim();
      if (s.length < LIMITS.tag.min || s.length > LIMITS.tag.max) { e.tags = `Each tag must be ${LIMITS.tag.min}–${LIMITS.tag.max} characters.`; break; }
      if (seen.has(s.toLowerCase())) { e.tags = `"${s}" is added twice.`; break; }
      seen.add(s.toLowerCase());
    }
  }

  const price    = num("price", "Price", { ...LIMITS.price, required: true });
  const oldPrice = num("oldPrice", "MRP", LIMITS.price);
  num("discountPercent", "Discount", LIMITS.percent);
  num("taxPercent", "Tax", LIMITS.percent);
  const stock    = num("stockQuantity", "Stock", { ...LIMITS.stockQuantity, integer: true, required: true });
  const lowStock = num("lowStockAlert", "Low stock alert", { ...LIMITS.stockQuantity, integer: true });
  num("minimumOrderQty", "Minimum order qty", { ...LIMITS.minimumOrderQty, integer: true });

  if (price !== null && oldPrice !== null && !e.oldPrice && oldPrice < price) e.oldPrice = "MRP can't be lower than the selling price.";
  if (stock !== null && lowStock !== null && !e.lowStockAlert && lowStock > stock) e.lowStockAlert = "Can't be higher than stock.";

  ["manufacturingDate", "expiryDate"].forEach((k) => {
    if (hasValue(v[k]) && !isValidDate(v[k])) e[k] = "Enter a valid date.";
  });

  const ok = (k) => hasValue(v[k]) && !e[k];
  if (ok("manufacturingDate") && ok("expiryDate") && v.expiryDate < v.manufacturingDate) e.expiryDate = "Must be on or after the manufacturing date.";

  return e;
}

/* =========================================================
   STYLES
========================================================= */

const STYLES = `
@keyframes bi-in{from{opacity:0}to{opacity:1}}
@keyframes bi-out{from{opacity:1}to{opacity:0}}
@keyframes bi-pop{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}
@keyframes bi-rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes bi-sheet{from{transform:translate3d(0,100%,0)}to{transform:none}}
@keyframes bi-sheet-out{from{transform:none}to{transform:translate3d(0,100%,0)}}
@keyframes bi-dialog{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:none}}
@keyframes bi-dialog-out{from{opacity:1;transform:none}to{opacity:0;transform:translateY(6px) scale(.98)}}
@keyframes bi-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
@keyframes bi-breathe{0%,100%{opacity:.45}50%{opacity:1}}
@keyframes bi-slide{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
@keyframes bi-dock-in{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:none}}

.bi-in{animation:bi-in .2s ease-out both}
.bi-fade-out{animation:bi-out .18s ease-in both}
.bi-pop{animation:bi-pop .2s cubic-bezier(.16,1,.3,1) both}
.bi-rise{animation:bi-rise .22s cubic-bezier(.16,1,.3,1) both}
.bi-sheet{animation:bi-sheet .32s cubic-bezier(.22,1,.36,1) both}
.bi-sheet-out{animation:bi-sheet-out .2s ease-in both}
.bi-shake{animation:bi-shake .35s cubic-bezier(.36,.07,.19,.97) both}
.bi-breathe{animation:bi-breathe 2.2s ease-in-out infinite}
.bi-dock-in{animation:bi-dock-in .3s cubic-bezier(.16,1,.3,1) both}
.bi-busy::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent);animation:bi-slide 1.1s linear infinite}
@media (min-width:640px){
  .bi-sheet{animation-name:bi-dialog}
  .bi-sheet-out{animation-name:bi-dialog-out}
}

.bi-collapse{display:grid;grid-template-rows:0fr;visibility:hidden;opacity:0;
  transition:grid-template-rows .32s cubic-bezier(.16,1,.3,1),opacity .24s ease-out,visibility 0s .32s}
.bi-collapse[data-open="true"]{grid-template-rows:1fr;visibility:visible;opacity:1;transition-delay:0s}
.bi-collapse>div{overflow:hidden;min-height:0}

.bi-scroll{scrollbar-width:thin;scrollbar-color:rgb(203 213 225) transparent}
.bi-scroll::-webkit-scrollbar{width:6px;height:6px}
.bi-scroll::-webkit-scrollbar-thumb{background:rgb(203 213 225);border-radius:9999px}
.bi-noscroll{scrollbar-width:none}
.bi-noscroll::-webkit-scrollbar{display:none}

.bi-glass{background:rgba(255,255,255,.92);backdrop-filter:blur(18px) saturate(170%);-webkit-backdrop-filter:blur(18px) saturate(170%)}
.bi-safe-top{padding-top:max(env(safe-area-inset-top),.5rem)}
.bi-safe-bottom{padding-bottom:max(env(safe-area-inset-bottom),.75rem)}
.bi-dock{padding-bottom:max(env(safe-area-inset-bottom),.75rem)}

@media (max-width:639px){
  .bi-scope input:not([type=checkbox]):not([type=radio]),.bi-scope select,.bi-scope textarea,
  [role=dialog] input{font-size:16px!important}
}
@media (prefers-reduced-motion:reduce){
  .bi-in,.bi-fade-out,.bi-pop,.bi-rise,.bi-sheet,.bi-sheet-out,.bi-shake,.bi-breathe,.bi-busy::after,.bi-dock-in{animation:none!important}
  .bi-collapse{transition:none!important}
  .bi-scope *{transition-duration:.01ms!important}
}
`;

const STYLE_ID = "sjr-basic-information-v18";

function useBasicStyles() {
  useEffect(() => {
    if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
    const el = document.createElement("style");
    el.id = STYLE_ID;
    el.textContent = STYLES;
    document.head.appendChild(el);
  }, []);
}

/* =========================================================
   ICONS
========================================================= */

const PATHS = {
  alert: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v5M12 16.5v.01",
  chevron: "M6 9l6 6 6-6",
  right: "M9 6l6 6-6 6",
  close: "M6 6l12 12M18 6L6 18",
  check: "M5 12.5l4.5 4.5L19 7.5",
  search: "M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z",
  tag: "M3 3h8l10 10-8 8L3 11V3zM7.5 7.5h.01",
  plus: "M12 5v14M5 12h14",
  ruler: "M3 17L17 3l4 4L7 21l-4-4zM8 12l2 2M11 9l2 2M14 6l2 2",
  loader: "M12 3a9 9 0 109 9",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3",
  inbox: "M3 13l3-8h12l3 8v6H3v-6zM3 13h5l1 2h6l1-2h5",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  rupee: "M7 5h10M7 9h10M7 5c5 0 7 2 7 4s-2 4-7 4l7 6",
  box: "M21 8l-9-4-9 4 9 4 9-4zM3 8v8l9 4 9-4V8M12 12v8",
  save: "M5 3h11l4 4v13a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1zM8 3v5h7M8 21v-7h8v7",
  send: "M21 3L10 14M21 3l-7 18-4-8-8-4 19-6z",
  refresh: "M20 12a8 8 0 11-2.6-5.9L20 8M20 3v5h-5",
  text: "M4 6h16M4 12h16M4 18h10",
  factory: "M3 21V9l6 4V9l6 4V6h3v15H3z",
  globe: "M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  award: "M12 3a5 5 0 100 10 5 5 0 000-10zM8.5 12.5L7 21l5-3 5 3-1.5-8.5",
  hash: "M5 9h14M5 15h14M10 4L8 20M16 4l-2 16",
  percent: "M19 5L5 19M7 5a2 2 0 100 4 2 2 0 000-4zM17 15a2 2 0 100 4 2 2 0 000-4z",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM9 12l2 2 4-4",
  arrowUp: "M12 19V5M5 12l7-7 7 7",
};

const Ico = memo(function Ico({ n, className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d={PATHS[n]} />
    </svg>
  );
});

const Spinner = ({ className = "h-4 w-4" }) => <Ico n="loader" className={cx("animate-spin", className)} />;

/* =========================================================
   FIELD SHELL
========================================================= */

const fieldCls = (err) =>
  cx(
    "w-full rounded-2xl border bg-white px-4 py-3.5 text-[15px] text-slate-900 outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-slate-400 focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-50",
    err
      ? "border-rose-300 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/10 bi-shake"
      : "border-slate-200 hover:border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/15"
  );

const Counter = ({ value, max }) => {
  const len = String(value ?? "").trim().length;
  return (
    <span className={cx("text-[11px] font-medium tabular-nums transition-colors", len > max ? "text-rose-500" : len > max * 0.85 ? "text-amber-500" : "text-slate-400")} aria-live="polite">
      {len}<span className="text-slate-300">/{max}</span>
    </span>
  );
};

function Field({ id, label, required, optional, hint, error, show, valid, icon, counter, action, className, children }) {
  const showError = show && error;
  return (
    <div className={cx("group min-w-0", className)} data-invalid={showError ? "true" : undefined}>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label id={`${id}-label`} htmlFor={id} className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-slate-700 transition-colors group-focus-within:text-indigo-600">
          {icon && <Ico n={icon} className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-focus-within:text-indigo-500" />}
          <span className="truncate">{label}</span>
          {required && <span className="text-rose-500" aria-hidden="true">*</span>}
          {optional && !required && <span className="text-[11px] font-medium text-slate-400">optional</span>}
          {valid && !showError && (
            <span className="bi-pop grid h-4 w-4 shrink-0 place-items-center rounded-full bg-emerald-500 text-white"><Ico n="check" className="h-2.5 w-2.5" /></span>
          )}
        </label>
        <div className="flex shrink-0 items-center gap-2">{action}{counter}</div>
      </div>

      {children}

      <div className="mt-1.5 min-h-[18px]">
        {showError ? (
          <p id={`${id}-error`} role="alert" className="bi-rise flex items-start gap-1.5 text-[12px] font-medium leading-snug text-rose-600">
            <Ico n="alert" className="mt-px h-3.5 w-3.5 shrink-0" /><span>{error}</span>
          </p>
        ) : hint ? (
          <p id={`${id}-hint`} className="text-[12px] leading-snug text-slate-400">{hint}</p>
        ) : null}
      </div>
    </div>
  );
}

const describe = (id, showError, hint) => (showError ? `${id}-error` : hint ? `${id}-hint` : undefined);

/* =========================================================
   BASIC CONTROLS
========================================================= */

function TextField({
  id, label, required, optional, hint, icon, className, bind, disabled,
  max, min, mono, upper, multiline, rows = 3, placeholder, counter = true, autoCapitalize, enterKeyHint = "next",
}) {
  const Tag = multiline ? "textarea" : "input";
  const showError = !!(bind.show && bind.error);
  return (
    <Field
      id={id} label={label} required={required} optional={optional} hint={hint}
      error={bind.error} show={bind.show} valid={bind.valid} icon={icon} className={className}
      counter={counter && max ? <Counter value={bind.value} max={max} /> : null}
    >
      <Tag
        id={id}
        {...(multiline ? { rows } : { type: "text", enterKeyHint })}
        autoComplete="off"
        spellCheck={mono ? false : undefined}
        autoCapitalize={autoCapitalize}
        minLength={min}
        maxLength={max}
        disabled={disabled}
        required={required}
        aria-required={required || undefined}
        aria-invalid={showError ? "true" : undefined}
        aria-describedby={describe(id, showError, hint)}
        value={bind.value ?? ""}
        onChange={(ev) => bind.onValue(upper ? ev.target.value.toUpperCase() : ev.target.value)}
        onBlur={bind.onBlur}
        placeholder={placeholder}
        className={cx(fieldCls(showError), multiline && "resize-y leading-relaxed", mono && "font-mono tracking-wide", "font-medium")}
      />
    </Field>
  );
}

const NumberInput = memo(function NumberInput({
  id, value, onChange, onBlur, placeholder, disabled, hasError, prefix, suffix,
  integer = false, required, describedBy,
}) {
  const toText = (v) => (v === null || v === undefined ? "" : String(v));
  const [text, setText] = useState(toText(value));

  useEffect(() => {
    const parent = toText(value);
    setText((cur) => (toNumberOrNull(cur) === toNumberOrNull(parent) ? cur : parent));
  }, [value]);

  const handleChange = (ev) => {
    const raw = ev.target.value.replace(/[,\s]/g, "");
    if (!(integer ? /^\d*$/ : /^\d*\.?\d{0,2}$/).test(raw)) return;
    setText(raw);
    if (raw === "") return onChange?.("");
    const n = toNumberOrNull(raw);
    onChange?.(n === null ? raw : n);
  };

  const handleBlur = () => {
    const n = toNumberOrNull(text);
    if (n !== null) setText(String(n));
    onBlur?.();
  };

  const side = cx("flex select-none items-center bg-slate-50 px-3.5 text-[13px] font-bold", hasError ? "text-rose-500" : "text-slate-500");

  return (
    <div className={cx(
      "flex w-full items-stretch overflow-hidden rounded-2xl border bg-white transition-[border-color,box-shadow] duration-200 focus-within:ring-4",
      hasError ? "border-rose-300 focus-within:border-rose-500 focus-within:ring-rose-500/10 bi-shake" : "border-slate-200 hover:border-slate-300 focus-within:border-indigo-500 focus-within:ring-indigo-500/15"
    )}>
      {prefix && <span aria-hidden="true" className={cx(side, "border-r border-slate-100")}>{prefix}</span>}
      <input
        id={id} type="text" inputMode={integer ? "numeric" : "decimal"} autoComplete="off" spellCheck={false}
        disabled={disabled} required={required} aria-required={required || undefined}
        aria-invalid={hasError ? "true" : undefined} aria-describedby={describedBy}
        value={text} onChange={handleChange} onBlur={handleBlur} placeholder={placeholder}
        className="h-[52px] w-full min-w-0 bg-transparent px-4 text-right text-[15px] font-semibold tabular-nums text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-50"
      />
      {suffix && <span aria-hidden="true" className={cx(side, "border-l border-slate-100")}>{suffix}</span>}
    </div>
  );
});

function NumField({ id, label, required, optional, hint, icon, className, bind, disabled, prefix, suffix, integer, placeholder, action, displayValue }) {
  const showError = !!(bind.show && bind.error);
  return (
    <Field id={id} label={label} required={required} optional={optional} hint={hint} error={bind.error} show={bind.show} valid={bind.valid} icon={icon} className={className} action={action}>
      <NumberInput
        id={id} value={displayValue !== undefined ? displayValue : bind.value ?? ""}
        onChange={bind.onValue} onBlur={bind.onBlur} disabled={disabled} hasError={showError}
        prefix={prefix} suffix={suffix} integer={integer} placeholder={placeholder} required={required}
        describedBy={describe(id, showError, hint)}
      />
    </Field>
  );
}

function DateField({ id, label, hint, className, bind, disabled, min, max }) {
  const showError = !!(bind.show && bind.error);
  return (
    <Field id={id} label={label} optional hint={hint} error={bind.error} show={bind.show} valid={bind.valid} icon="calendar" className={className}>
      <input
        id={id} type="date" disabled={disabled} min={min} max={max}
        aria-invalid={showError ? "true" : undefined} aria-describedby={describe(id, showError, hint)}
        value={bind.value ?? ""} onChange={(ev) => bind.onValue(ev.target.value)} onBlur={bind.onBlur}
        className={cx(fieldCls(showError), "h-[52px] py-0 font-medium")}
      />
    </Field>
  );
}

function SelectField({ id, label, required, hint, icon, className, bind, disabled, children }) {
  const showError = !!(bind.show && bind.error);
  return (
    <Field id={id} label={label} required={required} optional={!required} hint={hint} error={bind.error} show={bind.show} valid={bind.valid} icon={icon} className={className}>
      <div className="relative">
        <select
          id={id} disabled={disabled} required={required} aria-required={required || undefined}
          aria-invalid={showError ? "true" : undefined} aria-describedby={describe(id, showError, hint)}
          value={bind.value ?? ""} onChange={(ev) => bind.onValue(ev.target.value)} onBlur={bind.onBlur}
          className={cx(fieldCls(showError), "h-[52px] appearance-none py-0 pr-11 font-medium")}
        >
          {children}
        </select>
        <Ico n="chevron" className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      </div>
    </Field>
  );
}

/* =========================================================
   TAG INPUT
========================================================= */

const TagInput = memo(function TagInput({ id, tags = [], onChange, onBlur, disabled, hasError, describedBy }) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef(null);
  const full = tags.length >= LIMITS.tag.maxItems;

  const addMany = useCallback((raw) => {
    const parts = String(raw ?? "").split(/[,\n]/).map((p) => p.trim()).filter(Boolean);
    if (!parts.length) { setDraft(""); return; }
    const next = [...tags];
    for (const p of parts) {
      if (next.length >= LIMITS.tag.maxItems) break;
      if (p.length > LIMITS.tag.max) continue;
      if (next.some((x) => x.toLowerCase() === p.toLowerCase())) continue;
      next.push(p);
    }
    if (next.length !== tags.length) onChange(next);
    setDraft("");
  }, [tags, onChange]);

  const remove = (i) => onChange(tags.filter((_, idx) => idx !== i));

  return (
    <div
      onClick={() => inputRef.current?.focus()}
      className={cx(
        "flex min-h-[52px] w-full cursor-text flex-wrap items-center gap-1.5 rounded-2xl border bg-white px-3 py-2 transition-[border-color,box-shadow] duration-200 focus-within:ring-4",
        hasError ? "border-rose-300 focus-within:border-rose-500 focus-within:ring-rose-500/10" : "border-slate-200 hover:border-slate-300 focus-within:border-indigo-500 focus-within:ring-indigo-500/15"
      )}
    >
      {tags.map((t, i) => (
        <span key={`${t}-${i}`} className="bi-pop inline-flex max-w-full items-center gap-0.5 rounded-xl bg-indigo-50 py-1 pl-3 pr-1 text-[13px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200/70">
          <span className="truncate">{t}</span>
          <button
            type="button" tabIndex={-1} aria-label={`Remove tag ${t}`}
            onClick={(ev) => { ev.stopPropagation(); remove(i); }}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-indigo-400 transition hover:bg-indigo-200/60 hover:text-indigo-700 active:scale-90"
          >
            <Ico n="close" className="h-3 w-3" />
          </button>
        </span>
      ))}
      <input
        id={id} ref={inputRef} value={draft} disabled={disabled || full} maxLength={LIMITS.tag.max}
        onChange={(ev) => setDraft(ev.target.value)}
        onKeyDown={(ev) => {
          if (ev.key === "Enter" || ev.key === ",") { ev.preventDefault(); addMany(draft); }
          else if (ev.key === "Backspace" && !draft && tags.length) remove(tags.length - 1);
        }}
        onPaste={(ev) => {
          const text = ev.clipboardData?.getData("text") ?? "";
          if (/[,\n]/.test(text)) { ev.preventDefault(); addMany(text); }
        }}
        onBlur={() => { addMany(draft); onBlur?.(); }}
        aria-describedby={describedBy} aria-invalid={hasError ? "true" : undefined} enterKeyHint="done"
        placeholder={full ? "Tag limit reached" : tags.length ? "Add another…" : "Type a tag, press Enter"}
        className="h-8 min-w-[8rem] flex-1 bg-transparent px-1 text-[15px] text-slate-900 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
      />
    </div>
  );
});

/* =========================================================
   STATUS PICKER
========================================================= */

const StatusPicker = memo(function StatusPicker({ id, value, onChange, onBlur, disabled, hasError }) {
  const groupRef = useRef(null);
  const locked = disabled || value === "REJECTED";

  const pick = (next) => {
    if (locked || next === value || next === "REJECTED") return;
    onChange?.(next);
    onBlur?.();
  };

  const onKeyDown = (ev) => {
    if (locked) return;
    const opts = PRODUCT_STATUS_OPTIONS.filter((o) => o.value !== "REJECTED");
    const cur = Math.max(0, opts.findIndex((o) => o.value === value));
    const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (!delta) return;
    ev.preventDefault();
    const next = opts[(cur + delta + opts.length) % opts.length];
    pick(next.value);
    groupRef.current?.querySelector(`[data-v="${next.value}"]`)?.focus();
  };

  return (
    <div
      id={id} ref={groupRef} role="radiogroup" aria-label="Product status" aria-required="true" onKeyDown={onKeyDown}
      className={cx(
        "grid grid-cols-2 gap-2 rounded-2xl border bg-slate-50/80 p-2 @sm:grid-cols-3",
        hasError ? "border-rose-300" : "border-slate-200"
      )}
    >
      {PRODUCT_STATUS_OPTIONS.map((opt) => {
        const active = opt.value === value;
        const off = locked || (opt.value === "REJECTED" && !active);
        return (
          <button
            key={opt.value} data-v={opt.value} type="button" role="radio" aria-checked={active}
            disabled={off} tabIndex={off ? -1 : active || (!value && opt.value === "DRAFT") ? 0 : -1}
            onClick={() => pick(opt.value)}
            className={cx(
              "relative flex min-h-[48px] min-w-0 items-center justify-start gap-2 rounded-xl border px-2.5 text-left text-[12px] font-semibold transition-all duration-200 active:scale-[.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/25 sm:px-3 sm:text-[13px]",
              active ? cx(STATUS_TONES[opt.tone], "border-transparent shadow-md") : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50",
              off && !active && "cursor-not-allowed opacity-40",
              active && "cursor-default"
            )}
          >
            <span
              aria-hidden="true"
              className={cx(
                "grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors",
                active ? "border-white/50 bg-white/20 text-white" : "border-slate-300 bg-white text-transparent"
              )}
            >
              <Ico n="check" className="h-3 w-3" />
            </span>
            <span className="min-w-0 flex-1 truncate">
              <span className="sm:hidden">{opt.short}</span>
              <span className="hidden sm:inline">{opt.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
});

/* =========================================================
   SHEET
========================================================= */

function useSheet(open, onClose) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (open) { setMounted(true); setClosing(false); return undefined; }
    if (!mounted) return undefined;
    setClosing(true);
    const t = setTimeout(() => { setMounted(false); setClosing(false); }, 210);
    return () => clearTimeout(t);
  }, [open, mounted]);

  useEffect(() => {
    if (!open) return undefined;
    const returnTo = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e) => {
      if (e.key === "Escape") { onClose?.(); return; }
      if (e.key !== "Tab" || !ref.current) return;
      const items = Array.from(
        ref.current.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')
      );
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      returnTo?.focus?.();
    };
  }, [open, onClose]);

  return { mounted, closing, ref };
}

function Sheet({ open, onClose, label, wide = false, children }) {
  const { mounted, closing, ref } = useSheet(open, onClose);
  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 flex items-end justify-center sm:items-center sm:p-4" style={{ zIndex: 220 }} role="dialog" aria-modal="true" aria-label={label}>
      <div className={cx("absolute inset-0 bg-slate-950/50 backdrop-blur-sm", closing ? "bi-fade-out" : "bi-in")} onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        className={cx(
          "relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl ring-1 ring-black/5 sm:max-h-[86dvh] sm:rounded-[28px]",
          wide ? "sm:max-w-2xl" : "sm:max-w-lg",
          closing ? "bi-sheet-out" : "bi-sheet"
        )}
      >
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true"><span className="h-1.5 w-10 rounded-full bg-slate-200" /></div>
        {children}
      </div>
    </div>,
    document.body
  );
}

function SheetHeader({ icon, title, subtitle, onClose, aside }) {
  return (
    <header className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-6 sm:py-4">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-slate-900 text-white" aria-hidden="true"><Ico n={icon} className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-[16px] font-bold tracking-tight text-slate-900">{title}</h3>
        {subtitle && <p className="line-clamp-2 text-[12.5px] leading-snug text-slate-500">{subtitle}</p>}
      </div>
      {aside}
      <button type="button" onClick={onClose} aria-label="Close" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 hover:text-slate-800 active:scale-90">
        <Ico n="close" className="h-4 w-4" />
      </button>
    </header>
  );
}

/* =========================================================
   CATEGORY PICKER
========================================================= */

const OptionRow = memo(function OptionRow({ opt, index, selected, active, onSelect, onHover }) {
  return (
    <li
      data-idx={index} role="option" aria-selected={selected}
      onMouseEnter={() => onHover(index)} onMouseDown={(e) => e.preventDefault()} onClick={() => onSelect(opt)}
      className={cx(
        "mx-3 mb-1.5 flex min-h-[60px] cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-2.5 transition-colors duration-150 sm:mx-4",
        selected ? "border-indigo-300 bg-indigo-50" : active ? "border-slate-200 bg-slate-50" : "border-transparent"
      )}
    >
      <span className={cx("grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl ring-1 ring-inset", selected ? "bg-indigo-100 text-indigo-600 ring-indigo-200" : "bg-slate-100 text-slate-500 ring-slate-200")} aria-hidden="true">
        {opt.image ? <img src={opt.image} alt="" loading="lazy" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} /> : <Ico n="tag" className="h-4 w-4" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cx("block truncate text-[15px] font-semibold", selected ? "text-indigo-900" : "text-slate-900")}>{opt.label}</span>
        {opt.description && <span className="block truncate text-[12px] text-slate-500">{opt.description}</span>}
      </span>
      {selected && <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-indigo-600 text-white"><Ico n="check" className="h-3.5 w-3.5" /></span>}
    </li>
  );
});

function CategoryModal({ open, onClose, title, subtitle, options, value, onSelect, onCreate, placeholder, noun, maxName, loading }) {
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [creating, setCreating] = useState(false);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const q = query.trim();
  const qLower = q.toLowerCase();

  const list = useMemo(
    () => (qLower ? options.filter((o) => `${o.label} ${o.description ?? ""}`.toLowerCase().includes(qLower)) : options),
    [options, qLower]
  );
  const exact = useMemo(() => !!qLower && options.some((o) => String(o.label).trim().toLowerCase() === qLower), [options, qLower]);
  const canCreate = typeof onCreate === "function" && !!q && !exact && !creating && q.length <= maxName;
  const rows = list.length + (canCreate ? 1 : 0);

  useEffect(() => {
    if (!open) return undefined;
    setQuery("");
    const idx = options.findIndex((o) => o.value === value);
    setHighlight(idx >= 0 ? idx : 0);
    const t = setTimeout(() => inputRef.current?.focus(), 120);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open && highlight > rows - 1) setHighlight(Math.max(rows - 1, 0));
  }, [rows, highlight, open]);

  useEffect(() => {
    if (!open) return;
    try { listRef.current?.querySelector(`[data-idx="${highlight}"]`)?.scrollIntoView({ block: "nearest" }); } catch { /* noop */ }
  }, [highlight, open]);

  const choose = useCallback((opt) => { onSelect?.(opt); onClose?.(); }, [onSelect, onClose]);

  const create = useCallback(async () => {
    if (!canCreate) return;
    setCreating(true);
    try { await onCreate(q); onClose?.(); } catch { /* parent shows the error */ } finally { setCreating(false); }
  }, [canCreate, onCreate, q, onClose]);

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setHighlight((h) => Math.min(h + 1, rows - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHighlight((h) => Math.max(h - 1, 0)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (canCreate && highlight === list.length) create();
      else if (list[highlight]) choose(list[highlight]);
      else if (canCreate) create();
    }
  };

  return (
    <Sheet open={open} onClose={onClose} label={title}>
      <SheetHeader icon="tag" title={title} subtitle={subtitle} onClose={onClose}
        aside={<span className="hidden rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-slate-500 sm:inline">{q.length}/{maxName}</span>} />

      <div className="border-b border-slate-100 px-4 py-3 sm:px-6">
        <div className="relative">
          <Ico n="search" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            ref={inputRef} type="text" value={query} onChange={(e) => { setQuery(e.target.value); setHighlight(0); }} onKeyDown={onKeyDown}
            placeholder={placeholder} autoComplete="off" spellCheck={false} enterKeyHint="go" aria-label="Search or type a new name" maxLength={maxName + 20}
            className="h-12 w-full rounded-2xl border border-slate-200 bg-white pl-11 pr-11 text-[15px] font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15"
          />
          {query && (
            <button type="button" aria-label="Clear search" onClick={() => { setQuery(""); inputRef.current?.focus(); }}
              className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 active:scale-90">
              <Ico n="close" className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <ul ref={listRef} role="listbox" className="bi-scroll min-h-[200px] flex-1 overflow-y-auto overscroll-contain py-2">
        {loading ? (
          <li className="grid place-items-center px-4 py-14 text-center">
            <Spinner className="h-6 w-6 text-indigo-500" />
            <p className="mt-3 text-[14px] font-semibold text-slate-600">Loading {noun}s…</p>
          </li>
        ) : rows === 0 ? (
          <li className="grid place-items-center px-6 py-14 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400"><Ico n={q ? "search" : "inbox"} className="h-6 w-6" /></span>
            <p className="mt-3 text-[14px] font-semibold text-slate-700">{q ? `Nothing matches "${q}"` : `No ${noun}s yet`}</p>
            <p className="mt-1 text-[12.5px] text-slate-400">{q ? "Try another word." : "Type a name above to add the first one."}</p>
          </li>
        ) : (
          <>
            {list.map((opt, i) => (
              <OptionRow key={opt.value ?? i} opt={opt} index={i} selected={opt.value === value} active={i === highlight} onSelect={choose} onHover={setHighlight} />
            ))}
            {canCreate && (
              <li
                data-idx={list.length} role="option" aria-selected={false} aria-busy={creating || undefined}
                onMouseEnter={() => setHighlight(list.length)} onMouseDown={(e) => e.preventDefault()} onClick={create}
                className={cx("mx-3 mb-2 mt-1.5 flex min-h-[60px] cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed px-3.5 py-2.5 transition-colors sm:mx-4", highlight === list.length ? "border-indigo-400 bg-indigo-50" : "border-slate-300")}
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-600 text-white">{creating ? <Spinner /> : <Ico n="plus" className="h-5 w-5" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-slate-900">{creating ? `Adding "${q}"…` : `Add "${q}"`}</span>
                  <span className="block text-[12px] text-slate-500">Create a new {noun}</span>
                </span>
              </li>
            )}
          </>
        )}
      </ul>

      <footer className="bi-safe-bottom flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-[12px] font-medium text-slate-500 sm:px-6">
        <span className="tabular-nums">{loading ? "Loading…" : `${list.length} of ${options.length}`}</span>
        <span className="hidden items-center gap-1.5 sm:flex">
          <kbd className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px]">↑↓</kbd> move
          <kbd className="ml-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px]">Enter</kbd> pick
        </span>
        <span className="sm:hidden">Tap a row to pick it</span>
      </footer>
    </Sheet>
  );
}

function PickerTrigger({ id, disabled, open, error, show, icon, selected, label, sub, onOpen, onClear, clearLabel, locked, loading, describedBy, ariaRequired }) {
  return (
    <div className={cx(
      "flex min-h-[52px] w-full items-center rounded-2xl border bg-white transition-[border-color,box-shadow] duration-200 focus-within:ring-4",
      disabled ? "bg-slate-50 opacity-70" : "hover:border-slate-300",
      error && show ? "border-rose-300 focus-within:border-rose-500 focus-within:ring-rose-500/10" : "border-slate-200 focus-within:border-indigo-500 focus-within:ring-indigo-500/15"
    )}>
      <button
        id={id} type="button" disabled={disabled} onClick={onOpen}
        aria-haspopup="dialog" aria-expanded={open} aria-required={ariaRequired || undefined} aria-describedby={describedBy}
        className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 py-2 text-left outline-none disabled:cursor-not-allowed"
      >
        <span className={cx("grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl ring-1 ring-inset", selected ? "bg-indigo-50 text-indigo-600 ring-indigo-200" : "bg-slate-100 text-slate-400 ring-slate-200")} aria-hidden="true">
          {loading ? <Spinner /> : selected?.image ? <img src={selected.image} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Ico n={locked ? "lock" : icon} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cx("block truncate text-[15px] font-semibold", selected ? "text-slate-900" : "text-slate-400")}>{label}</span>
          {sub && <span className="block truncate text-[12px] text-slate-500">{sub}</span>}
        </span>
        {!(selected && !disabled) && <Ico n="chevron" className={cx("h-4 w-4 shrink-0 text-slate-400 transition-transform duration-300", open && "rotate-180")} />}
      </button>
      {selected && !disabled && (
        <button type="button" onClick={onClear} aria-label={clearLabel}
          className="mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500 transition hover:bg-rose-100 hover:text-rose-600 active:scale-90">
          <Ico n="close" className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

function CategoryField({
  id, label, required, optional, hint, lockedHint, error, show, className, disabled,
  options = [], value, onChange, onCreate, placeholder, modalTitle, modalSubtitle,
  emptySelection, noun = "category", loading = false, parentSelected = true,
}) {
  const [open, setOpen] = useState(false);
  const selected = useMemo(() => options.find((o) => String(o.value) === String(value)) || null, [options, value]);
  const off = disabled || !parentSelected;
  const shownHint = lockedHint && !parentSelected ? lockedHint : hint;
  const showError = !!(show && error);
  const close = useCallback(() => setOpen(false), []);
  const pick = useCallback((opt) => onChange?.(opt.value), [onChange]);

  return (
    <Field id={id} label={label} required={required} optional={optional} hint={shownHint} error={error} show={show} valid={!!selected && !error} icon="tag" className={className}>
      <PickerTrigger
        id={id} disabled={off} open={open} error={error} show={show} icon="tag" selected={selected}
        label={loading ? `Loading ${noun}s…` : selected?.label || emptySelection}
        sub={selected?.description} loading={loading} locked={!parentSelected}
        onOpen={() => setOpen(true)} onClear={() => onChange?.(null)} clearLabel={`Clear ${label}`}
        ariaRequired={required} describedBy={describe(id, showError, shownHint)}
      />
      <CategoryModal
        open={open} onClose={close} title={modalTitle} subtitle={modalSubtitle} options={options} value={value}
        onSelect={pick} onCreate={onCreate} placeholder={placeholder} noun={noun}
        maxName={LIMITS.categoryName.max} loading={loading}
      />
    </Field>
  );
}

/* =========================================================
   UNIT PICKER
========================================================= */

function UnitField({ id, required, hint, error, show, className, disabled, value, onChange, units = [], unitsLoading = false, onCreateUnit, onSearchUnits }) {
  const [open, setOpen] = useState(false);
  const selected = useMemo(
    () => units.find((u) => String(u?.name ?? "").toUpperCase() === String(value ?? "").toUpperCase()) || null,
    [units, value]
  );
  const showError = !!(show && error);
  const close = useCallback(() => setOpen(false), []);
  const display = selected?.label || selected?.name || (hasValue(value) ? String(value) : "");

  return (
    <Field id={id} label="Selling unit" required={required} hint={hint} error={error} show={show} valid={hasValue(value) && !error} icon="ruler" className={className}>
      <PickerTrigger
        id={id} disabled={disabled} open={open} error={error} show={show} icon="ruler"
        selected={hasValue(value) ? selected || { name: value } : null}
        label={unitsLoading ? "Loading units…" : display || "Choose a unit"}
        sub={selected && selected.label && selected.label !== selected.name ? selected.name : null}
        loading={unitsLoading} onOpen={() => setOpen(true)} onClear={() => onChange?.(null)} clearLabel="Clear unit"
        ariaRequired={required} describedBy={describe(id, showError, hint)}
      />
      <Sheet open={open} onClose={close} label="Select unit" wide>
        <SheetHeader icon="ruler" title="Choose a unit" subtitle="Shared by all sellers. Search for one or add a new one." onClose={close} />
        <div className="bi-safe-bottom bi-scroll min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          <ProductUnit
            units={units} loading={unitsLoading} disabled={disabled} value={value}
            onSearch={onSearchUnits}
            onCreate={async (payload) => onCreateUnit?.(payload)}
            onSelect={(unit) => { onChange?.(unit?.name ?? null); close(); }}
          />
        </div>
      </Sheet>
    </Field>
  );
}

/* =========================================================
   PROGRESS RING
========================================================= */

const ProgressRing = memo(function ProgressRing({ value = 0, size = 44, stroke = 4 }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.min(100, Math.max(0, value));
  const done = v === 100;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${v}% complete`}>
      <svg viewBox={`0 0 ${size} ${size}`} className="-rotate-90" style={{ width: size, height: size }}>
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="fill-none stroke-slate-200" />
        <circle
          cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (c * v) / 100}
          className={cx("fill-none transition-[stroke-dashoffset] duration-700 ease-out", done ? "stroke-emerald-500" : "stroke-indigo-500")}
        />
      </svg>
      <span className={cx("absolute inset-0 grid place-items-center text-[10px] font-bold tabular-nums", done ? "text-emerald-600" : "text-slate-600")}>{v}%</span>
    </div>
  );
});

/* =========================================================
   SECTION CARD
========================================================= */

const TONES = {
  indigo:  "bg-indigo-600 shadow-indigo-600/25",
  emerald: "bg-emerald-600 shadow-emerald-600/25",
  amber:   "bg-amber-500 shadow-amber-500/25",
  slate:   "bg-slate-800 shadow-slate-800/25",
};

const SectionCard = memo(function SectionCard({ id, icon, title, subtitle, tone = "indigo", children, defaultOpen = true, errorCount = 0, done, total, forceOpen = 0 }) {
  const [open, setOpen] = useState(defaultOpen);

  useEffect(() => { if (errorCount > 0) setOpen(true); }, [errorCount, forceOpen]);

  return (
    <section
      id={id} aria-labelledby={`${id}-heading`}
      className={cx("scroll-mt-32 overflow-hidden rounded-3xl border bg-white shadow-[0_1px_2px_rgba(15,23,42,.04),0_12px_32px_-24px_rgba(15,23,42,.25)] transition-colors duration-300", errorCount > 0 ? "border-rose-200" : "border-slate-200")}
    >
      <button
        type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={`${id}-body`}
        className="flex w-full items-center gap-3.5 px-4 py-4 text-left transition-colors hover:bg-slate-50/70 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-indigo-500/20 sm:gap-4 sm:px-6 sm:py-5"
      >
        <span className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white shadow-lg", TONES[tone])} aria-hidden="true"><Ico n={icon} className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h3 id={`${id}-heading`} className="text-[16px] font-bold tracking-tight text-slate-900">{title}</h3>
            {errorCount > 0 ? (
              <span className="bi-pop inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-600 ring-1 ring-inset ring-rose-200">
                <Ico n="alert" className="h-3 w-3" />{errorCount} to fix
              </span>
            ) : total > 0 ? (
              <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums", done === total ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500")}>{done}/{total} filled</span>
            ) : null}
          </span>
          <span className="mt-0.5 block text-[13px] leading-snug text-slate-500">{subtitle}</span>
        </span>
        <span aria-hidden="true" className={cx("grid h-9 w-9 shrink-0 place-items-center rounded-full transition-all duration-300", open ? "rotate-180 bg-slate-900 text-white" : "bg-slate-100 text-slate-500")}>
          <Ico n="chevron" className="h-4 w-4" />
        </span>
      </button>

      <div className="bi-collapse" data-open={open ? "true" : "false"}>
        <div>
          <div id={`${id}-body`} className="border-t border-slate-100 px-4 py-5 sm:px-6 sm:py-6">{children}</div>
        </div>
      </div>
    </section>
  );
});

/* =========================================================
   TOP ACTION BAR — sticky, always visible
========================================================= */

const TopBar = memo(function TopBar({
  onSave, onCancel, onReset, saving, savingMode, dirty, errorCount, showErrors, disabled,
  cancelDisabled, showSubmit, showDraft, showActions, completion, sections, onJump, top = 0,
}) {
  const busy = saving;
  const draftBusy = saving && savingMode === "draft";
  const submitBusy = saving && savingMode === "submit";
  const hasErrors = showErrors && errorCount > 0;

  /* ✅ NORMAL SAVE — sends isDraft: true */
  const saveDraft = useCallback(
    () => { if (!saving && !disabled) onSave?.({ isDraft: true }); },
    [saving, disabled, onSave]
  );

  /* ✅ MAIN SAVE — sends isDraft: false */
  const submit = useCallback(
    () => { if (!saving && !disabled) onSave?.({ isDraft: false }); },
    [saving, disabled, onSave]
  );

  /* Ctrl/⌘ + S → normal save (draft) */
  useEffect(() => {
    if (!showDraft) return undefined;
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveDraft(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saveDraft, showDraft]);

  const status = hasErrors
    ? { dot: "bg-rose-500", title: `${errorCount} thing${errorCount > 1 ? "s" : ""} to fix`, text: "Check the highlighted fields.", tone: "text-rose-700" }
    : dirty
      ? { dot: "bg-amber-500 bi-breathe", title: "Unsaved changes", text: "Save a draft or submit for review.", tone: "text-slate-800" }
      : { dot: "bg-emerald-500", title: "All changes saved", text: "You can leave this page safely.", tone: "text-emerald-700" };

  const ghost = "inline-flex h-11 items-center justify-center gap-2 rounded-xl border px-3.5 text-[13px] font-semibold transition-all duration-150 active:scale-[.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/25 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400 disabled:active:scale-100";

  return (
    <div
      className={cx(
        "bi-glass bi-safe-top relative z-20 -mx-3 mb-4 border-b border-slate-200/80 px-3 pb-2.5 sm:-mx-6 sm:px-6",
        showActions && "sticky z-40"
      )}
      style={showActions ? { top } : undefined}
      role="region"
      aria-label={showActions ? "Save actions" : "Basic information progress"}
    >
      <div className="mx-auto flex max-w-7xl items-center gap-3 2xl:max-w-[1600px]">
        <ProgressRing value={completion} size={44} stroke={4} />

        <div className={cx("min-w-0 flex-1", showActions && "hidden min-[500px]:block")} aria-live="polite">
          <p className={cx("flex items-center gap-2 truncate text-[14px] font-bold", status.tone)}>
            <span className={cx("inline-block h-2 w-2 shrink-0 rounded-full", status.dot)} />
            <span className="truncate">{status.title}</span>
          </p>
          <p className="hidden truncate text-[12px] text-slate-500 md:block">{status.text}</p>
        </div>
        {showActions && <div className="flex-1 min-[500px]:hidden" aria-hidden="true" />}

        {showActions && <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Undo */}
          <button type="button" onClick={onReset} disabled={!dirty || busy || disabled} aria-label="Undo all changes" title="Undo all changes"
            className={cx(ghost, "hidden w-11 border-slate-300 bg-white px-0 text-slate-600 hover:bg-slate-50 md:inline-flex")}>
            <Ico n="refresh" />
          </button>

          {/* Cancel */}
          <button type="button" onClick={onCancel} disabled={busy || disabled || cancelDisabled} aria-label="Cancel"
            className={cx(ghost, "w-11 border-slate-300 bg-white px-0 text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 sm:w-auto sm:px-4")}>
            <Ico n="close" /><span className="hidden sm:inline">Cancel</span>
          </button>

          {/* ✅ NORMAL SAVE — draft */}
          {showDraft && (
            <button type="button" onClick={saveDraft} disabled={busy || disabled} aria-busy={draftBusy || undefined} title="Save draft (Ctrl/⌘ + S)"
              className={cx(ghost, "border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50")}>
              {draftBusy ? <Spinner /> : <Ico n="save" />}
              <span className="hidden sm:inline">{draftBusy ? "Saving…" : "Save draft"}</span>
            </button>
          )}

          {/* ✅ MAIN SAVE — submit */}
          {showSubmit && (
            <button type="button" onClick={submit} disabled={busy || disabled} aria-busy={submitBusy || undefined}
              className="relative inline-flex h-11 items-center justify-center gap-2 overflow-hidden rounded-xl bg-indigo-600 px-4 text-[13px] font-semibold text-white shadow-lg shadow-indigo-600/30 transition-all duration-150 hover:bg-indigo-700 active:scale-[.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/30 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none disabled:active:scale-100">
              {submitBusy ? <Spinner /> : <Ico n="send" />}
              <span className="hidden sm:inline">{submitBusy ? "Submitting…" : "Save & submit"}</span>
              <span className="sm:hidden">{submitBusy ? "…" : "Submit"}</span>
              {submitBusy && <span className="bi-busy absolute inset-0" aria-hidden="true" />}
            </button>
          )}
        </div>}
      </div>

      <nav aria-label="Jump to section" className="bi-noscroll mx-auto mt-2 flex max-w-7xl gap-1.5 overflow-x-auto px-0.5 pb-1 2xl:max-w-[1600px]">
        {sections.map((s) => (
          <button key={s.key} type="button" onClick={() => onJump(s.id)}
            className={cx(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/25",
              s.errors ? "bg-rose-50 text-rose-700 hover:bg-rose-100" : s.complete ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            )}>
            {s.errors ? <Ico n="alert" className="h-3 w-3" /> : s.complete ? <Ico n="check" className="h-3 w-3" /> : null}
            {s.label}
          </button>
        ))}
      </nav>

      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-200/70">
        <span className="block h-full bg-indigo-500 transition-[width] duration-700 ease-out" style={{ width: `${completion}%` }} />
      </span>
    </div>
  );
});

/* =========================================================
   MOBILE FLOATING DOCK — appears when top bar scrolled away
========================================================= */

const MobileDock = memo(function MobileDock({ onSave, dirty, saving, savingMode, errorCount, showErrors, disabled, showSubmit, showDraft }) {
  const [visible, setVisible] = useState(false);
  const busy = saving;
  const draftBusy = saving && savingMode === "draft";
  const submitBusy = saving && savingMode === "submit";

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => { setVisible(window.scrollY > 320); });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, []);

  if (!visible) return null;

  const hasErrors = showErrors && errorCount > 0;

  /* ✅ NORMAL SAVE — sends isDraft: true */
  const handleDraft = () => { if (!busy && !disabled) onSave?.({ isDraft: true }); };

  /* ✅ MAIN SAVE — sends isDraft: false */
  const handleSubmit = () => { if (!busy && !disabled) onSave?.({ isDraft: false }); };

  return (
    <div className="bi-dock bi-dock-in fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-slate-200 bg-white/95 px-3 pt-2.5 backdrop-blur-md sm:hidden" role="region" aria-label="Quick actions">
      <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} aria-label="Back to top"
        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-slate-300 bg-white text-slate-600 transition active:scale-95">
        <Ico n="arrowUp" />
      </button>

      {/* ✅ NORMAL SAVE */}
      {showDraft && (
        <button type="button" onClick={handleDraft} disabled={busy || disabled} aria-busy={draftBusy || undefined}
          className={cx(
            "inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border text-[13px] font-semibold transition active:scale-[.97] disabled:opacity-50",
            hasErrors ? "border-rose-200 bg-rose-50 text-rose-700" : "border-slate-300 bg-white text-slate-800"
          )}>
          {draftBusy ? <Spinner /> : <Ico n="save" />}
          <span>{draftBusy ? "Saving…" : "Draft"}</span>
        </button>
      )}

      {/* ✅ MAIN SAVE */}
      {showSubmit && (
        <button type="button" onClick={handleSubmit} disabled={busy || disabled} aria-busy={submitBusy || undefined}
          className="relative inline-flex h-11 flex-1 items-center justify-center gap-2 overflow-hidden rounded-xl bg-indigo-600 text-[13px] font-semibold text-white shadow-lg shadow-indigo-600/30 transition active:scale-[.97] disabled:bg-slate-300">
          {submitBusy ? <Spinner /> : <Ico n="send" />}
          <span>{submitBusy ? "Submitting…" : "Submit"}</span>
          {submitBusy && <span className="bi-busy absolute inset-0" aria-hidden="true" />}
        </button>
      )}
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function BasicInformation({
  value = {},
  onChange,
  disabled = false,
  showAllErrors = false,
  stickyTop = 0,

  categories = [],
  categoryLoading = false,
  subcategories = [],
  subcategoryLoading = false,
  subcategoryRequired = false,
  subSubcategories = [],
  subSubcategoryLoading = false,
  subSubcategoryRequired = false,

  units = [],
  unitsLoading = false,
  onCreateUnit,
  onSearchUnits,

  onCreateCategory,
  onCreateSubcategory,
  onCreateSubSubcategory,

  onSave,
  onCancel,
  onReset,
  saving = false,
  savingMode = null,
  dirty: dirtyProp,
  showSubmit = true,
  showDraft = true,
  showActions = true,
  showSectionActions = false,
  cancelDisabled = false,

  onCategoryChange,
  onSubcategoryChange,
}) {
  useBasicStyles();

  const rootRef = useRef(null);
  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);

  const [touched, setTouched] = useState({});
  const [attempted, setAttempted] = useState(false);
  const [mode, setMode] = useState("submit");
  const [forceOpen, setForceOpen] = useState(0);
  const showErrors = showAllErrors || attempted;

  const errors = useMemo(() => validateBasicInfo(value, { submit: mode === "submit" }), [value, mode]);
  const errorCount = Object.keys(errors).length;

  const visible = (field) => (touched[field] || showErrors) && errors[field];

  const markTouched = useCallback((field) => setTouched((p) => (p[field] ? p : { ...p, [field]: true })), []);

  const set = useCallback((patch) => onChange?.({ ...valueRef.current, ...patch }), [onChange]);

  const bind = (field) => ({
    value: value[field],
    error: errors[field],
    show: !!visible(field),
    valid: filled(value[field]) && !errors[field],
    onValue: (next) => set({ [field]: next }),
    onBlur: () => markTouched(field),
  });

  const isFood = FOOD_TYPES.has(value.productType);

  const completion = useMemo(
    () => Math.round((COMPLETION_FIELDS.filter((f) => filled(value[f])).length / COMPLETION_FIELDS.length) * 100),
    [value]
  );

  const sectionInfo = useMemo(() => {
    const out = {};
    for (const s of SECTIONS) {
      const fields = s.fields.filter((f) => f !== "fssaiLicenseNumber" || isFood);
      const done = fields.filter((f) => filled(value[f])).length;
      const errs = showErrors ? fields.filter((f) => errors[f]).length : 0;
      out[s.key] = { done, total: fields.length, errors: errs, complete: done === fields.length && errs === 0 };
    }
    return out;
  }, [value, errors, showErrors, isFood]);

  const navSections = useMemo(
    () => SECTIONS.map((s) => ({ ...s, errors: sectionInfo[s.key].errors, complete: sectionInfo[s.key].complete })),
    [sectionInfo]
  );

  const jump = useCallback((id) => {
    const target = document.getElementById(id);
    if (!target) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }, []);

  /* ---------- categories ---------- */
  const categoryOptions = useMemo(() => toOptions(rootOnly(categories)), [categories]);
  const subcategoryOptions = useMemo(() => toOptions(subcategories), [subcategories]);
  const subSubcategoryOptions = useMemo(() => toOptions(subSubcategories), [subSubcategories]);

  const handleCategoryChange = useCallback((id) => {
    set({ categoryId: id, subcategoryId: null, subSubcategoryId: null });
    markTouched("categoryId");
    onCategoryChange?.(id);
  }, [set, markTouched, onCategoryChange]);

  const handleSubcategoryChange = useCallback((id) => {
    set({ subcategoryId: id, subSubcategoryId: null });
    markTouched("subcategoryId");
    onSubcategoryChange?.(id);
  }, [set, markTouched, onSubcategoryChange]);

  const handleSubSubcategoryChange = useCallback((id) => {
    set({ subSubcategoryId: id });
    markTouched("subSubcategoryId");
  }, [set, markTouched]);

  /* ---------- cascade cleanup ---------- */
  const subLoaded = useRef(false);
  const subSubLoaded = useRef(false);

  useEffect(() => {
    if (subcategoryLoading) subLoaded.current = false;
    else if (subcategoryOptions.length) subLoaded.current = true;
  }, [subcategoryLoading, subcategoryOptions.length]);

  useEffect(() => {
    if (subSubcategoryLoading) subSubLoaded.current = false;
    else if (subSubcategoryOptions.length) subSubLoaded.current = true;
  }, [subSubcategoryLoading, subSubcategoryOptions.length]);

  useEffect(() => {
    const v = valueRef.current;
    if (!v?.categoryId || !v?.subcategoryId || !subLoaded.current) return;
    if (!optionsContain(subcategoryOptions, v.subcategoryId)) onChange?.({ ...v, subcategoryId: null, subSubcategoryId: null });
  }, [value.categoryId, value.subcategoryId, subcategoryOptions, onChange]);

  useEffect(() => {
    const v = valueRef.current;
    if (!v?.subcategoryId || !v?.subSubcategoryId || !subSubLoaded.current) return;
    if (!optionsContain(subSubcategoryOptions, v.subSubcategoryId)) onChange?.({ ...v, subSubcategoryId: null });
  }, [value.subcategoryId, value.subSubcategoryId, subSubcategoryOptions, onChange]);

  /* ---------- status ---------- */
  const handleStatusChange = useCallback((next) => {
    const patch = { status: next };
    if (next !== "REJECTED" && valueRef.current?.rejectionReason !== undefined) patch.rejectionReason = null;
    set(patch);
    markTouched("status");
  }, [set, markTouched]);

  /* ---------- discount derivation ---------- */
  const derivedDiscount = useMemo(() => {
    const p = toNumberOrNull(value.price);
    const o = toNumberOrNull(value.oldPrice);
    if (p === null || o === null || o <= 0 || o < p) return null;
    return Math.round(((o - p) / o) * 100);
  }, [value.price, value.oldPrice]);

  const discountEdited = useRef(false);

  const handleOldPriceBlur = () => {
    markTouched("oldPrice");
    if (discountEdited.current || derivedDiscount === null) return;
    if (hasValue(valueRef.current?.discountPercent)) return;
    set({ discountPercent: derivedDiscount });
  };

  /* ---------- dirty baseline ---------- */
  const baselineRef = useRef(value);
  const baselineKey = useRef(JSON.stringify(value ?? {}));
  const [internalDirty, setInternalDirty] = useState(false);

  useEffect(() => {
    const key = JSON.stringify(value ?? {});
    if (dirtyProp === false) {
      baselineRef.current = value;
      baselineKey.current = key;
      setInternalDirty(false);
      return;
    }
    setInternalDirty(key !== baselineKey.current);
  }, [value, dirtyProp]);

  const dirty = dirtyProp !== undefined ? Boolean(dirtyProp) : internalDirty;

  const revert = useCallback(() => {
    onChange?.({ ...baselineRef.current });
    setTouched({});
    setAttempted(false);
    setInternalDirty(false);
    discountEdited.current = false;
    baselineKey.current = JSON.stringify(baselineRef.current ?? {});
  }, [onChange]);

  const handleCancel = useCallback(() => { if (onCancel) onCancel(); else revert(); }, [onCancel, revert]);
  const handleReset = useCallback(() => { if (onReset) onReset(); else revert(); }, [onReset, revert]);

  /* ---------- save ---------- */
  const scrollToFirstError = useCallback(() => {
    window.setTimeout(() => {
      const el = rootRef.current?.querySelector('[data-invalid="true"]');
      if (!el) return;
      try { el.scrollIntoView({ behavior: "smooth", block: "center" }); } catch { el.scrollIntoView(); }
      window.setTimeout(() => {
        try { el.querySelector("input, textarea, select, button")?.focus({ preventScroll: true }); } catch { /* noop */ }
      }, 260);
    }, 80);
  }, []);

  /* ✅ THE ONLY SAVE HANDLER — validates and forwards { isDraft } to parent */
  const handleSave = useCallback(async ({ isDraft } = {}) => {
    const errs = validateBasicInfo(valueRef.current, { submit: !isDraft });

    if (Object.keys(errs).length > 0) {
      setMode(isDraft ? "draft" : "submit");
      setAttempted(true);
      setForceOpen((n) => n + 1);
      scrollToFirstError();
      return;
    }

    if (onSave) {
      try {
        await onSave({ isDraft });           // ← parent decides: draft vs submit
      } catch {
        /* parent owns error state */
      }
      return;
    }

    /* No parent handler — reset dirty baseline locally */
    baselineRef.current = valueRef.current;
    baselineKey.current = JSON.stringify(valueRef.current ?? {});
    setInternalDirty(false);
  }, [onSave, scrollToFirstError]);

  const statusHint = PRODUCT_STATUS_OPTIONS.find((s) => s.value === value.status)?.hint ?? "Only Active products appear on the storefront.";
  const grid = "grid grid-cols-1 gap-x-5 gap-y-2 @md:grid-cols-2 @2xl:grid-cols-3";
  const info = (key) => sectionInfo[key];

  return (
    <div ref={rootRef} className="bi-scope @container relative w-full" style={{ fontFamily: "inherit" }}>
      <TopBar
        onSave={handleSave} onCancel={handleCancel} onReset={handleReset}
        saving={saving} savingMode={savingMode} dirty={dirty}
        errorCount={errorCount} showErrors={showErrors} disabled={disabled}
        cancelDisabled={cancelDisabled} showSubmit={showSubmit} showDraft={showDraft} showActions={showActions}
        completion={completion} sections={navSections} onJump={jump} top={stickyTop}
      />

      <div className="mx-auto w-full max-w-7xl space-y-4 pb-24 sm:space-y-5 sm:pb-10 2xl:max-w-[1600px]">
        {/* ============ IDENTITY ============ */}
        <SectionCard id="bi-identity" icon="spark" title="Identity" subtitle="Name, type and status of your listing." tone="indigo"
          errorCount={info("identity").errors} done={info("identity").done} total={info("identity").total} forceOpen={forceOpen}>
          <div className="grid grid-cols-1 gap-x-5 gap-y-2 @md:grid-cols-2 @2xl:grid-cols-3">
            <TextField id="bi-name" label="Product name" required icon="box" className="@2xl:col-span-2" bind={bind("name")}
              hint="What buyers see first. Be specific." max={LIMITS.name.max} min={LIMITS.name.min} disabled={disabled}
              placeholder="e.g. Premium Fresh Whole Milk 1L" />
            <TextField id="bi-brand" label="Brand" optional icon="award" bind={bind("brand")}
              hint="Who makes it." max={LIMITS.brand.max} min={LIMITS.brand.min} disabled={disabled} placeholder="e.g. Crownia Naturals" />
            <SelectField id="bi-product-type" label="Product type" required icon="tag" bind={{ ...bind("productType"), onValue: (v) => set({ productType: v }) }}
              hint="Sets the rules and fields for this product." disabled={disabled}>
              <option value="">Select a type…</option>
              {PRODUCT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.emoji} {t.label}</option>)}
            </SelectField>
            <Field id="bi-status" label="Product status" required hint={statusHint} error={errors.status} show={!!visible("status")} valid={filled(value.status) && !errors.status} className="@2xl:col-span-2">
              <StatusPicker id="bi-status" value={value.status ?? ""} onChange={handleStatusChange} onBlur={() => markTouched("status")} disabled={disabled} hasError={!!visible("status")} />
            </Field>
          </div>
        </SectionCard>

        {/* ============ CLASSIFICATION ============ */}
        <SectionCard id="bi-classification" icon="tag" title="Category" subtitle="Where buyers will find this product." tone="amber"
          errorCount={info("classification").errors} done={info("classification").done} total={info("classification").total} forceOpen={forceOpen}>
          <div className="grid grid-cols-1 gap-x-5 gap-y-2 @md:grid-cols-2 @2xl:grid-cols-3">
            <CategoryField
              id="bi-category" label="Category" required disabled={disabled}
              hint="Search, or add a new one." error={errors.categoryId} show={!!visible("categoryId")}
              options={categoryOptions} value={value.categoryId ?? null} onChange={handleCategoryChange} onCreate={onCreateCategory}
              loading={categoryLoading} placeholder="Search categories…" modalTitle="Choose a category"
              modalSubtitle="Pick an existing one or type a new name to add it." emptySelection="Choose a category" noun="category"
            />
            <CategoryField
              id="bi-subcategory" label="Subcategory" optional required={subcategoryRequired}
              disabled={disabled || !value.categoryId} parentSelected={!!value.categoryId}
              hint={subcategoryRequired ? "Required for this category." : "Narrows the category."} lockedHint="Choose a category first."
              error={errors.subcategoryId} show={!!visible("subcategoryId")}
              options={subcategoryOptions} value={value.subcategoryId ?? null} onChange={handleSubcategoryChange} onCreate={onCreateSubcategory}
              loading={subcategoryLoading} placeholder="Search subcategories…" modalTitle="Choose a subcategory"
              modalSubtitle="Only subcategories of the selected category are shown." emptySelection="Choose a subcategory" noun="subcategory"
            />
            <CategoryField
              id="bi-subsubcategory" label="Sub-subcategory" optional required={subSubcategoryRequired}
              disabled={disabled || !value.subcategoryId} parentSelected={!!value.subcategoryId}
              hint={subSubcategoryRequired ? "Required for this subcategory." : "The most specific level."} lockedHint="Choose a subcategory first."
              error={errors.subSubcategoryId} show={!!visible("subSubcategoryId")}
              options={subSubcategoryOptions} value={value.subSubcategoryId ?? null} onChange={handleSubSubcategoryChange} onCreate={onCreateSubSubcategory}
              loading={subSubcategoryLoading} placeholder="Search sub-subcategories…" modalTitle="Choose a sub-subcategory"
              modalSubtitle="Only children of the selected subcategory are shown." emptySelection="Choose a sub-subcategory" noun="sub-subcategory"
            />
          </div>
        </SectionCard>

        {/* ============ IDENTIFIERS ============ */}
        <SectionCard id="bi-identifiers" icon="hash" title="Identifiers & origin" subtitle="SKU, batch, manufacturer and where it was made." tone="slate"
          errorCount={info("identifiers").errors} done={info("identifiers").done} total={info("identifiers").total} forceOpen={forceOpen}>
          <div className={cx(grid, "lg:grid-cols-3")}>
            <TextField id="bi-sku" label="SKU" optional icon="hash" bind={bind("sku")} hint="Your own stock code." mono upper autoCapitalize="characters"
              max={LIMITS.sku.max} min={LIMITS.sku.min} disabled={disabled} placeholder="SKU-001-A" />
            <TextField id="bi-batch" label="Batch number" optional icon="hash" bind={bind("batchNumber")} hint="The batch this stock came from." mono
              max={LIMITS.batchNumber.max} min={LIMITS.batchNumber.min} disabled={disabled} placeholder="BATCH-2026-08" />
            {isFood && (
              <TextField id="bi-fssai" label="FSSAI licence number" optional icon="shield" bind={bind("fssaiLicenseNumber")} hint="Recommended for food items." mono upper autoCapitalize="characters"
                max={LIMITS.fssaiLicenseNumber.max} min={LIMITS.fssaiLicenseNumber.min} disabled={disabled} placeholder="10012345678901" />
            )}
            <TextField id="bi-manufacturer" label="Manufacturer" optional icon="factory" bind={bind("manufacturer")} hint="Company that makes or packs it."
              max={LIMITS.manufacturer.max} min={LIMITS.manufacturer.min} disabled={disabled} placeholder="Manufacturer or packer" />
            <TextField id="bi-country" label="Country of origin" optional icon="globe" bind={bind("countryOfOrigin")} hint="Where it was made."
              max={LIMITS.countryOfOrigin.max} min={LIMITS.countryOfOrigin.min} disabled={disabled} placeholder="e.g. India" />
          </div>
        </SectionCard>

        {/* ============ PRICING ============ */}
        <SectionCard id="bi-pricing" icon="rupee" title="Pricing" subtitle="Selling price, MRP, discount and tax." tone="emerald"
          errorCount={info("pricing").errors} done={info("pricing").done} total={info("pricing").total} forceOpen={forceOpen}>
          <div className={cx(grid, "lg:grid-cols-3")}>
            <NumField id="bi-price" label="Selling price" required icon="rupee" bind={bind("price")} prefix="₹" placeholder="0.00" disabled={disabled}
              hint={hasValue(value.price) ? formatCurrency(value.price) : "What the buyer pays."} />
            <NumField id="bi-old-price" label="MRP / old price" optional icon="rupee" prefix="₹" placeholder="0.00" disabled={disabled}
              bind={{ ...bind("oldPrice"), onBlur: handleOldPriceBlur }}
              hint={hasValue(value.oldPrice) ? formatCurrency(value.oldPrice) : "Shown struck through."} />
            <NumField id="bi-discount" label="Discount" optional icon="percent" suffix="%" placeholder="0" integer disabled={disabled}
              bind={{ ...bind("discountPercent"), onValue: (n) => { discountEdited.current = true; set({ discountPercent: n }); } }}
              displayValue={hasValue(value.discountPercent) ? value.discountPercent : derivedDiscount ?? ""}
              hint={derivedDiscount !== null && !hasValue(value.discountPercent) ? `Worked out from MRP: ${derivedDiscount}% off.` : "0 to 100."} />
            <NumField id="bi-tax" label="Tax / GST" optional icon="percent" suffix="%" placeholder="0" integer disabled={disabled} bind={bind("taxPercent")} hint="0 to 100." />
            <SelectField id="bi-currency" label="Currency" icon="globe" bind={{ ...bind("currency"), value: value.currency ?? "INR", onValue: (v) => set({ currency: v }) }}
              hint="INR is the only supported currency." disabled={disabled}>
              {CURRENCY_OPTIONS.map((c) => <option key={c.value} value={c.value}>{c.symbol} {c.label}</option>)}
            </SelectField>
          </div>
        </SectionCard>

        {/* ============ INVENTORY ============ */}
        <SectionCard id="bi-inventory" icon="box" title="Inventory & unit" subtitle="Stock, unit of sale and order limits." tone="slate"
          errorCount={info("inventory").errors} done={info("inventory").done} total={info("inventory").total} forceOpen={forceOpen}>
          <div className={cx(grid, "xl:grid-cols-4")}>
            <NumField id="bi-stock" label="Stock quantity" required icon="box" bind={bind("stockQuantity")} integer placeholder="0" disabled={disabled} hint="Units available now." />
            <NumField id="bi-low-stock" label="Low stock alert" optional icon="alert" bind={bind("lowStockAlert")} integer placeholder="5" disabled={disabled} hint="Warn me at this level." />
            <NumField id="bi-moq" label="Minimum order qty" optional icon="box" bind={bind("minimumOrderQty")} integer placeholder="1" disabled={disabled} hint="Between 1 and 10." />
            <UnitField
              id="bi-unit" required disabled={disabled} hint="e.g. PCS, KG, PACK." error={errors.unit} show={!!visible("unit")}
              value={value.unit ?? ""} onChange={(next) => { set({ unit: next ?? "" }); markTouched("unit"); }}
              units={units} unitsLoading={unitsLoading} onCreateUnit={onCreateUnit} onSearchUnits={onSearchUnits}
            />
          </div>
        </SectionCard>

        {/* ============ DATES ============ */}
        <SectionCard id="bi-dates" icon="calendar" title="Dates" subtitle="Manufacturing and expiry dates. Add only what applies." tone="slate"
          errorCount={info("dates").errors} done={info("dates").done} total={info("dates").total} forceOpen={forceOpen}>
          <div className={cx(grid, "@2xl:grid-cols-2")}>
            <DateField id="bi-mfg-date" label="Manufacturing date" bind={bind("manufacturingDate")} hint="When it was produced." disabled={disabled} max={value.expiryDate || undefined} />
            <DateField id="bi-expiry-date" label="Expiry date" bind={bind("expiryDate")} hint="Best before or use by." disabled={disabled} min={value.manufacturingDate || undefined} />
          </div>
        </SectionCard>

        {/* ============ DESCRIPTION ============ */}
        <SectionCard id="bi-description" icon="text" title="Description & tags" subtitle="What it is, who it's for and why to buy it." tone="indigo"
          errorCount={info("description").errors} done={info("description").done} total={info("description").total} forceOpen={forceOpen}>
          <div className="grid grid-cols-1 gap-y-1">
            <TextField id="bi-short-desc" label="Short description" optional icon="text" multiline rows={2} bind={bind("shortDescription")}
              hint="One or two lines shown in listings." max={LIMITS.shortDescription.max} min={LIMITS.shortDescription.min} disabled={disabled}
              placeholder="A crisp summary buyers see first." />
            <TextField id="bi-description-text" label="Full description" required icon="text" multiline rows={6} bind={bind("description")}
              hint="Specs, materials, usage and care." max={LIMITS.description.max} min={LIMITS.description.min} disabled={disabled}
              placeholder="Describe your product in detail…" />
            <Field
              id="bi-tags" label="Tags" optional icon="tag" error={errors.tags} show={!!visible("tags")} valid={filled(value.tags) && !errors.tags}
              hint={`Press Enter or comma to add. Up to ${LIMITS.tag.maxItems}.`}
              action={<span className={cx("text-[11px] font-medium tabular-nums", (value.tags?.length ?? 0) >= LIMITS.tag.maxItems ? "text-rose-500" : "text-slate-400")}>{value.tags?.length ?? 0}/{LIMITS.tag.maxItems}</span>}
            >
              <TagInput
                id="bi-tags" tags={Array.isArray(value.tags) ? value.tags : []} onChange={(tags) => set({ tags })}
                onBlur={() => markTouched("tags")} disabled={disabled} hasError={!!visible("tags")}
                describedBy={describe("bi-tags", !!visible("tags"), true)}
              />
            </Field>
          </div>
        </SectionCard>
      </div>

      {showSectionActions && (
        <div className="mb-6 flex flex-col-reverse gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row sm:justify-end sm:p-4">
          <button
            type="button"
            onClick={handleCancel}
            disabled={saving || disabled || cancelDisabled}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-[13px] font-semibold text-slate-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 active:scale-[.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Ico n="close" />
            Cancel
          </button>
          <button
            type="button"
            onClick={() => handleSave({ isDraft: true })}
            disabled={saving || disabled}
            aria-busy={(saving && savingMode === "draft") || undefined}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-[13px] font-semibold text-white shadow-md shadow-indigo-600/20 transition hover:bg-indigo-700 active:scale-[.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/25 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
          >
            {saving && savingMode === "draft" ? <Spinner /> : <Ico n="save" />}
            {saving && savingMode === "draft" ? "Saving…" : "Save draft"}
          </button>
        </div>
      )}

      {/* Mobile floating dock */}
      {showActions && (
        <MobileDock
          onSave={handleSave}
          dirty={dirty}
          saving={saving}
          savingMode={savingMode}
          errorCount={errorCount}
          showErrors={showErrors}
          disabled={disabled}
          showSubmit={showSubmit}
          showDraft={showDraft}
        />
      )}
    </div>
  );
}