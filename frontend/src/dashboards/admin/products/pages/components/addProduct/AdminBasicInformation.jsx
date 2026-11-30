"use strict";

/* =========================================================
   SJR CROWNIA ADMIN
   BASIC INFORMATION · v1 · 2026 admin redesign
   ---------------------------------------------------------
   Converted from seller BasicInformation with admin colors
========================================================= */

import {
  memo, useCallback, useEffect, useMemo, useRef, useState,
} from "react";
import { createPortal } from "react-dom";

import AdminProductUnit from "./AdminProductUnit";
import {
  AdminIcon, AdminSpinner, AdminProgressRing,
  cx, hasValue, filled, formatCurrency,
  useAdminStyles,
  ADMIN_FIELD_BASE, ADMIN_FIELD_OK, ADMIN_FIELD_BAD,
} from "./AdminTheme";

/* =========================================================
   CONSTANTS
========================================================= */

export const PRODUCT_TYPES = [
  { value: "FOOD_DAIRY", label: "Food & Dairy", emoji: "🥛" },
  { value: "GROCERY", label: "Grocery", emoji: "🛒" },
  { value: "ELECTRONICS", label: "Electronics", emoji: "💻" },
  { value: "MOBILES", label: "Mobiles", emoji: "📱" },
  { value: "FASHION", label: "Fashion", emoji: "👕" },
  { value: "FURNITURE", label: "Furniture", emoji: "🛋️" },
  { value: "BEAUTY", label: "Beauty", emoji: "💄" },
  { value: "SPORTS", label: "Sports", emoji: "⚽" },
  { value: "AUTOMOTIVE", label: "Automotive", emoji: "🚗" },
  { value: "BOOKS", label: "Books", emoji: "📚" },
  { value: "TOYS", label: "Toys", emoji: "🧸" },
  { value: "JEWELLERY", label: "Jewellery", emoji: "💍" },
  { value: "PET", label: "Pet", emoji: "🐾" },
  { value: "GARDEN", label: "Garden", emoji: "🌱" },
  { value: "DIGITAL", label: "Digital", emoji: "⬇️" },
  { value: "GENERAL", label: "General", emoji: "📦" },
];

const FOOD_TYPES = new Set(["FOOD_DAIRY", "GROCERY"]);

export const PRODUCT_STATUS_OPTIONS = [
  { value: "DRAFT", label: "Draft", short: "Draft", hint: "Saved, not submitted", tone: "slate", icon: "📝" },
  { value: "PENDING", label: "Pending", short: "Pending", hint: "Awaiting review", tone: "amber", icon: "⏳" },
  { value: "ACTIVE", label: "Active", short: "Active", hint: "Live on storefront", tone: "emerald", icon: "✓" },
  { value: "INACTIVE", label: "Inactive", short: "Off", hint: "Hidden from buyers", tone: "slate", icon: "⏸" },
  { value: "REJECTED", label: "Rejected", short: "Reject", hint: "Needs changes", tone: "rose", icon: "!" },
];

const STATUS_TONES = {
  slate: "bg-slate-900 text-white shadow-slate-900/20",
  amber: "bg-amber-500 text-white shadow-amber-500/30",
  emerald: "bg-emerald-600 text-white shadow-emerald-600/30",
  rose: "bg-rose-600 text-white shadow-rose-600/30",
};

const LIMITS = {
  name: { min: 2, max: 180 },
  brand: { min: 2, max: 120 },
  sku: { min: 2, max: 100 },
  batchNumber: { min: 1, max: 100 },
  fssaiLicenseNumber: { min: 5, max: 100 },
  shortDescription: { min: 5, max: 500 },
  description: { min: 20, max: 10000 },
  manufacturer: { min: 2, max: 180 },
  countryOfOrigin: { min: 2, max: 100 },
  currency: { min: 3, max: 10 },
  unit: { min: 1, max: 40 },
  tag: { min: 1, max: 40, maxItems: 20 },
  categoryName: { max: 60 },
  price: { min: 0.01, max: 9999999999.99 },
  percent: { min: 0, max: 100 },
  stockQuantity: { min: 0, max: 1000000000 },
  minimumOrderQty: { min: 1, max: 10 },
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const SKU_RE = /^[A-Z0-9_-]+$/;
const FSSAI_RE = /^[A-Z0-9./_-]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const COMPLETION_FIELDS = [
  "name", "productType", "status", "categoryId", "sku", "brand",
  "unit", "shortDescription", "description", "countryOfOrigin",
  "tags", "price", "stockQuantity",
];

const SECTIONS = [
  { key: "identity", id: "bi-identity", label: "Identity", fields: ["name", "brand", "productType", "status"] },
  { key: "classification", id: "bi-classification", label: "Category", fields: ["categoryId", "subcategoryId", "subSubcategoryId"] },
  { key: "identifiers", id: "bi-identifiers", label: "Identifiers", fields: ["sku", "batchNumber", "fssaiLicenseNumber", "manufacturer", "countryOfOrigin"] },
  { key: "pricing", id: "bi-pricing", label: "Pricing", fields: ["price", "oldPrice", "discountPercent", "taxPercent", "currency"] },
  { key: "inventory", id: "bi-inventory", label: "Inventory", fields: ["stockQuantity", "lowStockAlert", "minimumOrderQty", "unit"] },
  { key: "dates", id: "bi-dates", label: "Dates", fields: ["manufacturingDate", "expiryDate"] },
  { key: "description", id: "bi-description", label: "Description", fields: ["shortDescription", "description", "tags"] },
];

const CURRENCY_OPTIONS = [{ value: "INR", label: "INR — Indian Rupee", symbol: "₹" }];

/* =========================================================
   HELPERS
========================================================= */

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

  const price = num("price", "Price", { ...LIMITS.price, required: true });
  const oldPrice = num("oldPrice", "MRP", LIMITS.price);
  num("discountPercent", "Discount", LIMITS.percent);
  num("taxPercent", "Tax", LIMITS.percent);
  const stock = num("stockQuantity", "Stock", { ...LIMITS.stockQuantity, integer: true, required: true });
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
   FIELD SHELL
========================================================= */

const fieldCls = (err) =>
  cx(
    ADMIN_FIELD_BASE,
    "py-3.5 text-[15px]",
    err ? cx(ADMIN_FIELD_BAD, "admin-shake") : ADMIN_FIELD_OK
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
        <label id={`${id}-label`} htmlFor={id} className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-slate-700 transition-colors group-focus-within:text-amber-700">
          {icon && <AdminIcon name={icon} className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-focus-within:text-amber-600" />}
          <span className="truncate">{label}</span>
          {required && <span className="text-rose-500" aria-hidden="true">*</span>}
          {optional && !required && <span className="text-[11px] font-medium text-slate-400">optional</span>}
          {valid && !showError && (
            <span className="admin-pop grid h-4 w-4 shrink-0 place-items-center rounded-full bg-emerald-500 text-white"><AdminIcon name="check" className="h-2.5 w-2.5" /></span>
          )}
        </label>
        <div className="flex shrink-0 items-center gap-2">{action}{counter}</div>
      </div>

      {children}

      <div className="mt-1.5 min-h-[18px]">
        {showError ? (
          <p id={`${id}-error`} role="alert" className="admin-slide-in flex items-start gap-1.5 text-[12px] font-medium leading-snug text-rose-600">
            <AdminIcon name="alert" className="mt-px h-3.5 w-3.5 shrink-0" /><span>{error}</span>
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
      "flex w-full items-stretch overflow-hidden rounded-xl border bg-white transition-[border-color,box-shadow] duration-200 focus-within:ring-4",
      hasError ? "border-rose-300 focus-within:border-rose-500 focus-within:ring-rose-500/10 admin-shake" : "border-slate-200 hover:border-slate-300 focus-within:border-amber-500 focus-within:ring-amber-500/15"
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
        <AdminIcon name="chevron" className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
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
        "flex min-h-[52px] w-full cursor-text flex-wrap items-center gap-1.5 rounded-xl border bg-white px-3 py-2 transition-[border-color,box-shadow] duration-200 focus-within:ring-4",
        hasError ? "border-rose-300 focus-within:border-rose-500 focus-within:ring-rose-500/10" : "border-slate-200 hover:border-slate-300 focus-within:border-amber-500 focus-within:ring-amber-500/15"
      )}
    >
      {tags.map((t, i) => (
        <span key={`${t}-${i}`} className="admin-pop inline-flex max-w-full items-center gap-0.5 rounded-xl bg-amber-50 py-1 pl-3 pr-1 text-[13px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200/70">
          <span className="truncate">{t}</span>
          <button
            type="button" tabIndex={-1} aria-label={`Remove tag ${t}`}
            onClick={(ev) => { ev.stopPropagation(); remove(i); }}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-amber-500 transition hover:bg-amber-200/60 hover:text-amber-800 active:scale-90"
          >
            <AdminIcon name="close" className="h-3 w-3" />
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

const StatusPicker = memo(function StatusPicker({ value, onChange, onBlur, disabled, hasError }) {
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
      ref={groupRef} role="radiogroup" aria-label="Product status" aria-required="true" onKeyDown={onKeyDown}
      className={cx(
        "grid grid-cols-2 gap-2 rounded-xl border bg-slate-50/80 p-2 @sm:grid-cols-3",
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
              "relative flex min-h-[48px] min-w-0 items-center justify-start gap-2 rounded-xl border px-2.5 text-left text-[12px] font-semibold transition-all duration-200 active:scale-[.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/25 sm:px-3 sm:text-[13px]",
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
              <AdminIcon name="check" className="h-3 w-3" />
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
   SECTION CARD
========================================================= */

const TONES = {
  amber: "bg-amber-500 shadow-amber-500/25",
  navy: "bg-slate-800 shadow-slate-800/25",
  emerald: "bg-emerald-600 shadow-emerald-600/25",
  sapphire: "bg-sky-600 shadow-sky-600/25",
};

const SectionCard = memo(function SectionCard({ id, icon, title, subtitle, tone = "amber", children, defaultOpen = true, errorCount = 0, done, total, forceOpen = 0 }) {
  const [open, setOpen] = useState(defaultOpen);

  useEffect(() => { if (errorCount > 0) setOpen(true); }, [errorCount, forceOpen]);

  return (
    <section
      id={id} aria-labelledby={`${id}-heading`}
      className={cx("scroll-mt-32 overflow-hidden rounded-2xl border bg-white shadow-[0_1px_2px_rgba(7,21,47,.04),0_12px_32px_-24px_rgba(7,21,47,.25)] transition-colors duration-300", errorCount > 0 ? "border-rose-200" : "border-slate-200")}
    >
      <button
        type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={`${id}-body`}
        className="flex w-full items-center gap-3.5 px-4 py-4 text-left transition-colors hover:bg-amber-50/40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-amber-500/20 sm:gap-4 sm:px-6 sm:py-5"
      >
        <span className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white shadow-lg", TONES[tone])} aria-hidden="true"><AdminIcon name={icon} className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h3 id={`${id}-heading`} className="text-[16px] font-bold tracking-tight text-slate-900">{title}</h3>
            {errorCount > 0 ? (
              <span className="admin-pop inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-600 ring-1 ring-inset ring-rose-200">
                <AdminIcon name="alert" className="h-3 w-3" />{errorCount} to fix
              </span>
            ) : total > 0 ? (
              <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums", done === total ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500")}>{done}/{total} filled</span>
            ) : null}
          </span>
          <span className="mt-0.5 block text-[13px] leading-snug text-slate-500">{subtitle}</span>
        </span>
        <span aria-hidden="true" className={cx("grid h-9 w-9 shrink-0 place-items-center rounded-full transition-all duration-300", open ? "rotate-180 bg-slate-800 text-white" : "bg-slate-100 text-slate-500")}>
          <AdminIcon name="chevron" className="h-4 w-4" />
        </span>
      </button>

      <div className="admin-collapse" data-open={open ? "true" : "false"} style={{ display: "grid", gridTemplateRows: open ? "1fr" : "0fr", transition: "grid-template-rows .32s cubic-bezier(.16,1,.3,1)" }}>
        <div style={{ overflow: "hidden", minHeight: 0 }}>
          <div id={`${id}-body`} className="border-t border-slate-100 px-4 py-5 sm:px-6 sm:py-6">{children}</div>
        </div>
      </div>
    </section>
  );
});

/* =========================================================
   TOP BAR
========================================================= */

const TopBar = memo(function TopBar({
  onSave, onCancel, onReset, saving, savingMode, dirty, errorCount, showErrors, disabled,
  cancelDisabled, showSubmit, showDraft, showActions, completion, sections, onJump, top = 0,
}) {
  const busy = saving;
  const draftBusy = saving && savingMode === "draft";
  const submitBusy = saving && savingMode === "submit";
  const hasErrors = showErrors && errorCount > 0;

  const saveDraft = useCallback(() => { if (!saving && !disabled) onSave?.({ isDraft: true }); }, [saving, disabled, onSave]);
  const submit = useCallback(() => { if (!saving && !disabled) onSave?.({ isDraft: false }); }, [saving, disabled, onSave]);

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
      ? { dot: "bg-amber-500 admin-breathe", title: "Unsaved changes", text: "Save a draft or submit for review.", tone: "text-slate-800" }
      : { dot: "bg-emerald-500", title: "All changes saved", text: "You can leave this page safely.", tone: "text-emerald-700" };

  const ghost = "inline-flex h-11 items-center justify-center gap-2 rounded-xl border px-3.5 text-[13px] font-semibold transition-all duration-150 active:scale-[.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/25 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400 disabled:active:scale-100";

  return (
    <div
      className={cx("admin-glass admin-safe-top relative z-20 -mx-3 mb-4 border-b border-slate-200/80 px-3 pb-2.5 sm:-mx-6 sm:px-6", showActions && "sticky z-40")}
      style={showActions ? { top } : undefined}
      role="region"
      aria-label={showActions ? "Save actions" : "Basic information progress"}
    >
      <div className="mx-auto flex max-w-7xl items-center gap-3 2xl:max-w-[1600px]">
        <AdminProgressRing value={completion} size={44} stroke={4} />

        <div className={cx("min-w-0 flex-1", showActions && "hidden min-[500px]:block")} aria-live="polite">
          <p className={cx("flex items-center gap-2 truncate text-[14px] font-bold", status.tone)}>
            <span className={cx("inline-block h-2 w-2 shrink-0 rounded-full", status.dot)} />
            <span className="truncate">{status.title}</span>
          </p>
          <p className="hidden truncate text-[12px] text-slate-500 md:block">{status.text}</p>
        </div>
        {showActions && <div className="flex-1 min-[500px]:hidden" aria-hidden="true" />}

        {showActions && <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button type="button" onClick={onReset} disabled={!dirty || busy || disabled} aria-label="Undo all changes" title="Undo all changes"
            className={cx(ghost, "hidden w-11 border-slate-300 bg-white px-0 text-slate-600 hover:bg-slate-50 md:inline-flex")}>
            <AdminIcon name="refresh" />
          </button>

          <button type="button" onClick={onCancel} disabled={busy || disabled || cancelDisabled} aria-label="Cancel"
            className={cx(ghost, "w-11 border-slate-300 bg-white px-0 text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 sm:w-auto sm:px-4")}>
            <AdminIcon name="close" /><span className="hidden sm:inline">Cancel</span>
          </button>

          {showDraft && (
            <button type="button" onClick={saveDraft} disabled={busy || disabled} aria-busy={draftBusy || undefined} title="Save draft (Ctrl/⌘ + S)"
              className={cx(ghost, "border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50")}>
              {draftBusy ? <AdminSpinner /> : <AdminIcon name="save" />}
              <span className="hidden sm:inline">{draftBusy ? "Saving…" : "Save draft"}</span>
            </button>
          )}

          {showSubmit && (
            <button type="button" onClick={submit} disabled={busy || disabled} aria-busy={submitBusy || undefined}
              className="relative inline-flex h-11 items-center justify-center gap-2 overflow-hidden rounded-xl bg-amber-500 px-4 text-[13px] font-semibold text-white shadow-lg shadow-amber-500/30 transition-all duration-150 hover:bg-amber-600 active:scale-[.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/30 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none disabled:active:scale-100">
              {submitBusy ? <AdminSpinner /> : <AdminIcon name="send" />}
              <span className="hidden sm:inline">{submitBusy ? "Submitting…" : "Save & submit"}</span>
              <span className="sm:hidden">{submitBusy ? "…" : "Submit"}</span>
              {submitBusy && <span className="admin-busy absolute inset-0" aria-hidden="true" />}
            </button>
          )}
        </div>}
      </div>

      <nav aria-label="Jump to section" className="admin-noscroll mx-auto mt-2 flex max-w-7xl gap-1.5 overflow-x-auto px-0.5 pb-1 2xl:max-w-[1600px]">
        {sections.map((s) => (
          <button key={s.key} type="button" onClick={() => onJump(s.id)}
            className={cx(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/25",
              s.errors ? "bg-rose-50 text-rose-700 hover:bg-rose-100" : s.complete ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            )}>
            {s.errors ? <AdminIcon name="alert" className="h-3 w-3" /> : s.complete ? <AdminIcon name="check" className="h-3 w-3" /> : null}
            {s.label}
          </button>
        ))}
      </nav>

      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-200/70">
        <span className="block h-full bg-amber-500 transition-[width] duration-700 ease-out" style={{ width: `${completion}%` }} />
      </span>
    </div>
  );
});

/* =========================================================
   MOBILE DOCK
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

  const handleDraft = () => { if (!busy && !disabled) onSave?.({ isDraft: true }); };
  const handleSubmit = () => { if (!busy && !disabled) onSave?.({ isDraft: false }); };

  return (
    <div className="admin-safe-bottom admin-dock-in fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-slate-200 bg-white/95 px-3 pt-2.5 backdrop-blur-md sm:hidden" role="region" aria-label="Quick actions">
      <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} aria-label="Back to top"
        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-slate-300 bg-white text-slate-600 transition active:scale-95">
        <AdminIcon name="arrowUp" />
      </button>

      {showDraft && (
        <button type="button" onClick={handleDraft} disabled={busy || disabled} aria-busy={draftBusy || undefined}
          className={cx(
            "inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border text-[13px] font-semibold transition active:scale-[.97] disabled:opacity-50",
            hasErrors ? "border-rose-200 bg-rose-50 text-rose-700" : "border-slate-300 bg-white text-slate-800"
          )}>
          {draftBusy ? <AdminSpinner /> : <AdminIcon name="save" />}
          <span>{draftBusy ? "Saving…" : "Draft"}</span>
        </button>
      )}

      {showSubmit && (
        <button type="button" onClick={handleSubmit} disabled={busy || disabled} aria-busy={submitBusy || undefined}
          className="relative inline-flex h-11 flex-1 items-center justify-center gap-2 overflow-hidden rounded-xl bg-amber-500 text-[13px] font-semibold text-white shadow-lg shadow-amber-500/30 transition active:scale-[.97] disabled:bg-slate-300">
          {submitBusy ? <AdminSpinner /> : <AdminIcon name="send" />}
          <span>{submitBusy ? "Submitting…" : "Submit"}</span>
          {submitBusy && <span className="admin-busy absolute inset-0" aria-hidden="true" />}
        </button>
      )}
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function AdminBasicInformation({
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
  cancelDisabled = false,

  onCategoryChange,
  onSubcategoryChange,
}) {
  useAdminStyles();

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

  const handleStatusChange = useCallback((next) => {
    const patch = { status: next };
    if (next !== "REJECTED" && valueRef.current?.rejectionReason !== undefined) patch.rejectionReason = null;
    set(patch);
    markTouched("status");
  }, [set, markTouched]);

  const derivedDiscount = useMemo(() => {
    const p = toNumberOrNull(value.price);
    const o = toNumberOrNull(value.oldPrice);
    if (p === null || o === null || o <= 0 || o < p) return null;
    return Math.round(((o - p) / o) * 100);
  }, [value.price, value.oldPrice]);

  const handleOldPriceBlur = () => {
    markTouched("oldPrice");
  };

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
    baselineKey.current = JSON.stringify(baselineRef.current ?? {});
  }, [onChange]);

  const handleCancel = useCallback(() => { if (onCancel) onCancel(); else revert(); }, [onCancel, revert]);
  const handleReset = useCallback(() => { if (onReset) onReset(); else revert(); }, [onReset, revert]);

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
        await onSave({ isDraft });
      } catch {
        /* parent owns error state */
      }
      return;
    }

    baselineRef.current = valueRef.current;
    baselineKey.current = JSON.stringify(valueRef.current ?? {});
    setInternalDirty(false);
  }, [onSave, scrollToFirstError]);

  const statusHint = PRODUCT_STATUS_OPTIONS.find((s) => s.value === value.status)?.hint ?? "Only Active products appear on the storefront.";
  const grid = "grid grid-cols-1 gap-x-5 gap-y-2 @md:grid-cols-2 @2xl:grid-cols-3";
  const info = (key) => sectionInfo[key];

  return (
    <div ref={rootRef} className="admin-scope @container relative w-full" style={{ fontFamily: "inherit" }}>
      <TopBar
        onSave={handleSave} onCancel={handleCancel} onReset={handleReset}
        saving={saving} savingMode={savingMode} dirty={dirty}
        errorCount={errorCount} showErrors={showErrors} disabled={disabled}
        cancelDisabled={cancelDisabled} showSubmit={showSubmit} showDraft={showDraft} showActions={showActions}
        completion={completion} sections={navSections} onJump={jump} top={stickyTop}
      />

      <div className="mx-auto w-full max-w-7xl space-y-4 pb-24 sm:space-y-5 sm:pb-10 2xl:max-w-[1600px]">
        {/* IDENTITY */}
        <SectionCard id="bi-identity" icon="spark" title="Identity" subtitle="Name, type and status of your listing." tone="amber"
          errorCount={info("identity").errors} done={info("identity").done} total={info("identity").total} forceOpen={forceOpen}>
          <div className={grid}>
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
              <StatusPicker value={value.status ?? ""} onChange={handleStatusChange} onBlur={() => markTouched("status")} disabled={disabled} hasError={!!visible("status")} />
            </Field>
          </div>
        </SectionCard>

        {/* CLASSIFICATION */}
        <SectionCard id="bi-classification" icon="tag" title="Category" subtitle="Where buyers will find this product." tone="navy"
          errorCount={info("classification").errors} done={info("classification").done} total={info("classification").total} forceOpen={forceOpen}>
          <div className={grid}>
            <Field id="bi-category" label="Category" required hint="Search, or add a new one." error={errors.categoryId} show={!!visible("categoryId")}
              valid={filled(value.categoryId) && !errors.categoryId} icon="tag">
              <select
                id="bi-category"
                value={value.categoryId ?? ""}
                disabled={disabled}
                onChange={(e) => handleCategoryChange(e.target.value)}
                onBlur={() => markTouched("categoryId")}
                className={cx(fieldCls(visible("categoryId")), "appearance-none cursor-pointer")}
              >
                <option value="">Choose a category…</option>
                {categoryOptions.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </Field>

            <Field id="bi-subcategory" label="Subcategory" optional hint="Narrows the category." error={errors.subcategoryId} show={!!visible("subcategoryId")}
              valid={filled(value.subcategoryId) && !errors.subcategoryId} icon="tag">
              <select
                id="bi-subcategory"
                value={value.subcategoryId ?? ""}
                disabled={disabled || !value.categoryId}
                onChange={(e) => handleSubcategoryChange(e.target.value)}
                onBlur={() => markTouched("subcategoryId")}
                className={cx(fieldCls(visible("subcategoryId")), "appearance-none cursor-pointer disabled:opacity-60")}
              >
                <option value="">Choose a subcategory…</option>
                {subcategoryOptions.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </Field>

            <Field id="bi-subsubcategory" label="Sub-subcategory" optional hint="The most specific level." error={errors.subSubcategoryId} show={!!visible("subSubcategoryId")}
              valid={filled(value.subSubcategoryId) && !errors.subSubcategoryId} icon="tag">
              <select
                id="bi-subsubcategory"
                value={value.subSubcategoryId ?? ""}
                disabled={disabled || !value.subcategoryId}
                onChange={(e) => handleSubSubcategoryChange(e.target.value)}
                onBlur={() => markTouched("subSubcategoryId")}
                className={cx(fieldCls(visible("subSubcategoryId")), "appearance-none cursor-pointer disabled:opacity-60")}
              >
                <option value="">Choose a sub-subcategory…</option>
                {subSubcategoryOptions.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </Field>
          </div>
        </SectionCard>

        {/* IDENTIFIERS */}
        <SectionCard id="bi-identifiers" icon="hash" title="Identifiers & origin" subtitle="SKU, batch, manufacturer and where it was made." tone="navy"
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

        {/* PRICING */}
        <SectionCard id="bi-pricing" icon="rupee" title="Pricing" subtitle="Selling price, MRP, discount and tax." tone="emerald"
          errorCount={info("pricing").errors} done={info("pricing").done} total={info("pricing").total} forceOpen={forceOpen}>
          <div className={cx(grid, "lg:grid-cols-3")}>
            <NumField id="bi-price" label="Selling price" required icon="rupee" bind={bind("price")} prefix="₹" placeholder="0.00" disabled={disabled}
              hint={hasValue(value.price) ? formatCurrency(value.price) : "What the buyer pays."} />
            <NumField id="bi-old-price" label="MRP / old price" optional icon="rupee" prefix="₹" placeholder="0.00" disabled={disabled}
              bind={{ ...bind("oldPrice"), onBlur: handleOldPriceBlur }}
              hint={hasValue(value.oldPrice) ? formatCurrency(value.oldPrice) : "Shown struck through."} />
            <NumField id="bi-discount" label="Discount" optional icon="percent" suffix="%" placeholder="0" integer disabled={disabled}
              bind={bind("discountPercent")}
              displayValue={hasValue(value.discountPercent) ? value.discountPercent : derivedDiscount ?? ""}
              hint={derivedDiscount !== null && !hasValue(value.discountPercent) ? `Worked out from MRP: ${derivedDiscount}% off.` : "0 to 100."} />
            <NumField id="bi-tax" label="Tax / GST" optional icon="percent" suffix="%" placeholder="0" integer disabled={disabled} bind={bind("taxPercent")} hint="0 to 100." />
            <SelectField id="bi-currency" label="Currency" icon="globe" bind={{ ...bind("currency"), value: value.currency ?? "INR", onValue: (v) => set({ currency: v }) }}
              hint="INR is the only supported currency." disabled={disabled}>
              {CURRENCY_OPTIONS.map((c) => <option key={c.value} value={c.value}>{c.symbol} {c.label}</option>)}
            </SelectField>
          </div>
        </SectionCard>

        {/* INVENTORY */}
        <SectionCard id="bi-inventory" icon="box" title="Inventory & unit" subtitle="Stock, unit of sale and order limits." tone="navy"
          errorCount={info("inventory").errors} done={info("inventory").done} total={info("inventory").total} forceOpen={forceOpen}>
          <div className={cx(grid, "xl:grid-cols-4")}>
            <NumField id="bi-stock" label="Stock quantity" required icon="box" bind={bind("stockQuantity")} integer placeholder="0" disabled={disabled} hint="Units available now." />
            <NumField id="bi-low-stock" label="Low stock alert" optional icon="alert" bind={bind("lowStockAlert")} integer placeholder="5" disabled={disabled} hint="Warn me at this level." />
            <NumField id="bi-moq" label="Minimum order qty" optional icon="box" bind={bind("minimumOrderQty")} integer placeholder="1" disabled={disabled} hint="Between 1 and 10." />

            <Field id="bi-unit" label="Selling unit" required hint="e.g. PCS, KG, PACK." error={errors.unit} show={!!visible("unit")} valid={filled(value.unit) && !errors.unit} icon="ruler">
              <select
                id="bi-unit"
                value={value.unit ?? ""}
                disabled={disabled}
                onChange={(e) => { set({ unit: e.target.value }); markTouched("unit"); }}
                onBlur={() => markTouched("unit")}
                className={cx(fieldCls(visible("unit")), "appearance-none cursor-pointer")}
              >
                <option value="">Choose a unit…</option>
                {units.map((u) => <option key={u.name || u.id} value={u.name}>{u.label || u.name}</option>)}
              </select>
            </Field>
          </div>
        </SectionCard>

        {/* DATES */}
        <SectionCard id="bi-dates" icon="calendar" title="Dates" subtitle="Manufacturing and expiry dates. Add only what applies." tone="navy"
          errorCount={info("dates").errors} done={info("dates").done} total={info("dates").total} forceOpen={forceOpen}>
          <div className={cx(grid, "@2xl:grid-cols-2")}>
            <DateField id="bi-mfg-date" label="Manufacturing date" bind={bind("manufacturingDate")} hint="When it was produced." disabled={disabled} max={value.expiryDate || undefined} />
            <DateField id="bi-expiry-date" label="Expiry date" bind={bind("expiryDate")} hint="Best before or use by." disabled={disabled} min={value.manufacturingDate || undefined} />
          </div>
        </SectionCard>

        {/* DESCRIPTION */}
        <SectionCard id="bi-description" icon="text" title="Description & tags" subtitle="What it is, who it's for and why to buy it." tone="amber"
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