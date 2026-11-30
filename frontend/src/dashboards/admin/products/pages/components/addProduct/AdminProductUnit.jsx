"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT UNIT MANAGER  ·  v6
   ---------------------------------------------------------
   Mirrors src/controllers/seller/product/productUnitController.js
   and src/validators/seller/product/productUnitValidator.js

   ENDPOINTS
     GET    /api/seller/product-units         (list)
     POST   /api/seller/product-units         (create)

   LIST RESPONSE SHAPE
     {
       success, message, code,
       data: {
         units: [{
           id, name, label,
           isDefault,                 // true → system unit
           createdBySellerId,         // seller owner, if applicable
           createdByRole, createdById, // creator identity
           isActive,                  // false → hidden
           isLocked,                  // sellers cannot edit/delete when true
           createdAt, updatedAt
         }],
         count,                     // number of units
         defaults,                  // COUNT of system units
         custom                     // COUNT of seller units
       }
     }

   CREATE REQUEST BODY (POST)
     name*   1..40   ^[A-Z0-9][A-Z0-9 ._/-]*$  (uppercased, trimmed)
     label   1..100  optional text, whitespace collapsed

   The backend accepts ONLY `name` and `label`. Anything else is
   rejected, so this form sends exactly those two fields.

   SHARED MASTER
     The unit master is global. Unit changes are broadcast to
     connected seller, admin, and super-admin sessions; the shared
     SocketProvider refreshes the Redux unit list on each client.

   UX
     • Dropdown is the ONLY control (no grid)
     • Searchable, grouped, keyboard-navigable
     • Inline "Add new unit" inside the dropdown → POST
     • Live duplicate hint
     • Required (*) name + live validation + min/max limits
     • Bottom sheet on phones, centred dialog on tablet+
     • Motion-aware, reduced-motion friendly
========================================================= */

import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { createPortal } from "react-dom";

/* =========================================================
   LIMITS  (mirrors backend constants)
========================================================= */

const LIMITS = Object.freeze({
  name:  { min: 1, max: 40 },
  label: { min: 1, max: 100 },
  search: { max: 100 },
});

const UNIT_NAME_PATTERN = /^[A-Z0-9][A-Z0-9 ._/-]*$/;

const PROTECTED_FIELDS = new Set([
  "id", "unitId", "sellerId", "seller", "sellerInfo",
  "isDefault", "active", "status", "isActive", "isLocked",
  "createdBy", "updatedBy", "createdAt", "updatedAt", "deletedAt",
  "createdBySellerId",
]);

const EDITABLE_FIELDS = new Set(["name", "label"]);

/* =========================================================
   UNIT GROUPS
   ---------------------------------------------------------
   Matches both the short codes and the label variants that the
   server actually ships (see live payload).
========================================================= */

const UNIT_GROUP = Object.freeze({
  weight:    "Weight",
  volume:    "Volume",
  length:    "Length",
  area:      "Area",
  quantity:  "Quantity / Pack",
  packaging: "Packaging",
  custom:    "Custom / Seller units",
});

const GROUP_ORDER = [
  UNIT_GROUP.weight,
  UNIT_GROUP.volume,
  UNIT_GROUP.length,
  UNIT_GROUP.area,
  UNIT_GROUP.quantity,
  UNIT_GROUP.packaging,
  UNIT_GROUP.custom,
];

const GROUP_MEMBERS = Object.freeze({
  [UNIT_GROUP.weight]: new Set([
    "KG","KGS","KILOGRAM","KILOGRAMS",
    "G","GM","GRAM","GRAMS",
    "MG","MILLIGRAM","MILLIGRAMS",
  ]),
  [UNIT_GROUP.volume]: new Set([
    "L","LT","LTR","LITRE","LITER","LITRES","LITERS",
    "ML","MILLILITRE","MILLILITER","MILLILITRES","MILLILITERS",
    "GAL","GALLON",
  ]),
  [UNIT_GROUP.length]: new Set([
    "MM","MILLIMETRE","MILLIMETER",
    "CM","CENTIMETRE","CENTIMETER",
    "M","METER","METRE",
    "INCH","IN","FT","FEET","FOOT","YARD","YD",
  ]),
  [UNIT_GROUP.area]: new Set([
    "SQFT","SQ_M","SQM","SQ_CM","SQMM","SQMM","SQ_METER","SQ_METRE",
  ]),
  [UNIT_GROUP.quantity]: new Set([
    "PCS","PIECE","PIECES","UNIT","UNITS","ITEM","ITEMS","COUNT",
    "PAIR","SET","DOZEN","DOZ","KIT",
  ]),
  [UNIT_GROUP.packaging]: new Set([
    "PACK","BOX","BUNDLE","TRAY","JAR","BOTTLE","CAN","TUBE",
    "SACHET","STRIP","ROLL","SHEET",
  ]),
});

function groupOfUnit(unit) {
  const isDefault = unit?.isDefault === true;
  const sellerOwned =
    unit?.createdBySellerId !== undefined && unit?.createdBySellerId !== null;
  if (!isDefault || sellerOwned) return UNIT_GROUP.custom;

  const code = String(unit?.name ?? "").trim().toUpperCase();
  for (const [group, members] of Object.entries(GROUP_MEMBERS)) {
    if (members.has(code)) return group;
  }
  return UNIT_GROUP.quantity;
}

/* =========================================================
   VALIDATOR
========================================================= */

export function validateUnit(v = {}, { strict = false } = {}) {
  const errors = {};

  /* name (*) */
  const rawName = v.name;
  if (rawName === undefined || rawName === null || rawName === "") {
    errors.name = "Unit name is required.";
  } else if (typeof rawName !== "string") {
    errors.name = "Unit name must be a string.";
  } else {
    const name = rawName.trim();
    if (name.length === 0) {
      errors.name = "Unit name cannot be empty.";
    } else if (name.length < LIMITS.name.min) {
      errors.name = `At least ${LIMITS.name.min} character.`;
    } else if (name.length > LIMITS.name.max) {
      errors.name = `Must not exceed ${LIMITS.name.max} characters.`;
    } else if (!UNIT_NAME_PATTERN.test(name)) {
      errors.name =
        "Only uppercase letters, numbers, spaces, dot, underscore, slash, and hyphen are allowed.";
    }
  }

  /* label (optional — the server stores null when omitted) */
  const rawLabel = v.label;
  if (rawLabel !== undefined && rawLabel !== null && rawLabel !== "") {
    if (typeof rawLabel !== "string") {
      errors.label = "Unit label must be a string.";
    } else {
      const label = rawLabel.trim();
      if (label.length > LIMITS.label.max) {
        errors.label = `Must not exceed ${LIMITS.label.max} characters.`;
      }
    }
  }

  /* protected / unknown */
  for (const field of Object.keys(v)) {
    if (EDITABLE_FIELDS.has(field)) continue;
    if (PROTECTED_FIELDS.has(field)) {
      errors[field] = `"${field}" is server-controlled.`;
    } else if (strict) {
      errors[field] = `Unknown field "${field}".`;
    }
  }

  return errors;
}

/* =========================================================
   API HELPERS
   ---------------------------------------------------------
   Live response shape (productUnitController.getUnits):

     {
       success, message, code,
       data: {
         units:    [ { id, name, label, isDefault,
                       createdBySellerId, isActive,
                       isLocked, createdAt, updatedAt } ],
         count:    number,
         defaults: number,   ← a COUNT, not an array
         custom:   number    ← a COUNT, not an array
       }
     }
========================================================= */

export function extractUnitsFromListResponse(response) {
  if (!response) return { units: [], count: 0, defaults: 0, custom: 0 };

  const data = response?.data ?? response;

  let units = [];
  if (Array.isArray(data?.units)) units = data.units;
  else if (Array.isArray(data?.items)) units = data.items;
  else if (Array.isArray(data?.rows)) units = data.rows;
  else if (Array.isArray(data?.list)) units = data.list;
  else if (Array.isArray(data)) units = data;
  else if (Array.isArray(response?.units)) units = response.units;

  const count =
    Number.isFinite(data?.count) && data.count >= 0 ? data.count : units.length;

  /*
    `defaults` / `custom` arrive as counts. Derive them from the units
    themselves if they are missing, but never treat them as arrays.
  */
  const defaults =
    Number.isFinite(data?.defaults) && data.defaults >= 0
      ? data.defaults
      : units.filter((u) => u?.isDefault === true).length;

  const custom =
    Number.isFinite(data?.custom) && data.custom >= 0
      ? data.custom
      : units.filter((u) => u?.isDefault !== true).length;

  return { units, count, defaults, custom };
}

export function unwrapUnit(response) {
  if (!response) return null;
  const r = response;
  if (r.data?.unit && typeof r.data.unit === "object") return r.data.unit;
  if (r.data && typeof r.data === "object" && !Array.isArray(r.data)) {
    if (r.data.id || r.data.name) return r.data;
  }
  if (r.unit && typeof r.unit === "object") return r.unit;
  if (r.id || r.name) return r;
  return null;
}

/* =========================================================
   MOTION CSS
========================================================= */

const MOTION_CSS = `
@media (prefers-reduced-motion: reduce){
  *,*::before,*::after{
    animation-duration:.01ms!important;
    animation-iteration-count:1!important;
    transition-duration:.01ms!important
  }
}
@keyframes pu-fade-up{from{opacity:0;transform:translate3d(0,12px,0)}to{opacity:1;transform:translate3d(0,0,0)}}
@keyframes pu-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.05)}100%{opacity:1;transform:scale(1)}}
@keyframes pu-ribbon{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes pu-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
@keyframes pu-row-in{from{opacity:0;transform:translate3d(0,6px,0)}to{opacity:1;transform:translate3d(0,0,0)}}
@keyframes pu-shimmer{100%{transform:translateX(100%)}}
@keyframes pu-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
@keyframes pu-backdrop-in{from{opacity:0}to{opacity:1}}
@keyframes pu-backdrop-out{from{opacity:1}to{opacity:0}}
@keyframes pu-sheet-up{from{opacity:0;transform:translate3d(0,100%,0)}to{opacity:1;transform:translate3d(0,0,0)}}
@keyframes pu-sheet-down{from{opacity:1;transform:translate3d(0,0,0)}to{opacity:0;transform:translate3d(0,100%,0)}}
@keyframes pu-dialog-in{from{opacity:0;transform:translate3d(0,10px,0) scale(.97)}to{opacity:1;transform:translate3d(0,0,0) scale(1)}}
@keyframes pu-dialog-out{from{opacity:1;transform:translate3d(0,0,0) scale(1)}to{opacity:0;transform:translate3d(0,6px,0) scale(.97)}}

.pu-fade-up{animation:pu-fade-up .45s cubic-bezier(.16,1,.3,1) both}
.pu-pop{animation:pu-pop .25s cubic-bezier(.16,1,.3,1) both}
.pu-row-in{animation:pu-row-in .22s cubic-bezier(.16,1,.3,1) both}
.pu-shake{animation:pu-shake .35s ease-in-out}
.pu-backdrop-in{animation:pu-backdrop-in .2s ease-out both}
.pu-backdrop-out{animation:pu-backdrop-out .16s ease-in both}
.pu-sheet-up{animation:pu-sheet-up .32s cubic-bezier(.22,1,.36,1) both}
.pu-sheet-down{animation:pu-sheet-down .22s ease-in both}
.pu-dialog-in{animation:pu-dialog-in .26s cubic-bezier(.22,1,.36,1) both}
.pu-dialog-out{animation:pu-dialog-out .16s ease-in both}

.pu-portal{position:fixed;inset:0;z-index:220}

.pu-thin-scrollbar{scrollbar-width:thin;scrollbar-color:rgb(203 213 225) transparent}
.pu-thin-scrollbar::-webkit-scrollbar{width:6px;height:6px}
.pu-thin-scrollbar::-webkit-scrollbar-thumb{background:rgb(203 213 225);border-radius:9999px}
.pu-thin-scrollbar::-webkit-scrollbar-thumb:hover{background:rgb(148 163 184)}

.pu-safe-bottom{padding-bottom:max(env(safe-area-inset-bottom), .5rem)}
`;

const STYLE_ID = "sjr-product-unit-v5";
let styleInjected = false;

function useUnitStyles() {
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    if (styleInjected && document.getElementById(STYLE_ID)) return undefined;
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

const normalizeText = (s) =>
  typeof s === "string" ? s.trim().replace(/\s+/g, " ") : s;

const isActiveUnit = (u) => u?.isActive !== false;

const sameName = (a, b) =>
  String(a ?? "").trim().toUpperCase() === String(b ?? "").trim().toUpperCase();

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

const IconSearch = (p) => (
  <svg
    viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}
  >
    <circle cx="9" cy="9" r="6" />
    <path d="M14 14l4 4" />
  </svg>
);

const IconPlus = (p) => (
  <svg
    viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2"
    strokeLinecap="round" aria-hidden="true" {...p}
  >
    <path d="M10 4v12M4 10h12" />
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

const IconRuler = (p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M2.9 8.3l5.4-5.4a2 2 0 012.83 0l10.9 10.9a2 2 0 010 2.83l-5.4 5.4a2 2 0 01-2.83 0L2.9 11.13a2 2 0 010-2.83zm4.6 1.4l1.4 1.4 1.4-1.4-1.4-1.4-1.4 1.4zm3 3l1.4 1.4 1.4-1.4-1.4-1.4-1.4 1.4zm3 3l1.4 1.4 1.4-1.4-1.4-1.4-1.4 1.4z" />
  </svg>
);

const IconInfo = (p) => (
  <svg
    viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}
  >
    <circle cx="10" cy="10" r="7.25" />
    <path d="M10 9v4.5M10 6.75h.01" />
  </svg>
);

const IconX = (p) => (
  <svg
    viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2"
    strokeLinecap="round" aria-hidden="true" {...p}
  >
    <path d="M6 6l8 8M14 6l-8 8" />
  </svg>
);

const IconChevron = (p) => (
  <svg
    viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}
  >
    <path d="M6 8l4 4 4-4" />
  </svg>
);

const IconLoader = (p) => (
  <svg
    viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" aria-hidden="true" {...p}
  >
    <path d="M12 3a9 9 0 109 9" className="opacity-30" />
    <path d="M12 3a9 9 0 017.2 3.6" />
  </svg>
);

const IconLock = (p) => (
  <svg
    viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}
  >
    <rect x="4" y="8" width="12" height="9" rx="2" />
    <path d="M6.5 8V6a3.5 3.5 0 017 0v2" />
  </svg>
);

/* =========================================================
   FIELD SHELL
========================================================= */

const Field = memo(function Field({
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
  const describedBy = show && error
    ? `${id}-error`
    : hint
      ? `${id}-hint`
      : undefined;

  return (
    <div
      className={cx("pu-fade-up group", className)}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="mb-1.5 flex items-end justify-between gap-3">
        <label
          htmlFor={id}
          className="text-[13px] font-semibold tracking-tight text-slate-700 transition-colors duration-200 group-focus-within:text-seller-gold-deep"
        >
          {label}
          {required && (
            <span className="ml-1 text-rose-500" aria-hidden="true">*</span>
          )}
        </label>
        {action}
      </div>

      <div data-describedby={describedBy}>{children}</div>

      <div className="mt-1.5 min-h-[18px]">
        {show && error ? (
          <p
            id={`${id}-error`}
            role="alert"
            className="pu-pop flex items-start gap-1.5 text-[12px] font-medium leading-tight text-rose-600"
          >
            <IconAlert className="mt-px h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </p>
        ) : hint ? (
          <p id={`${id}-hint`} className="text-[12px] leading-tight text-slate-400">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
});

/* =========================================================
   CREATE FORM
========================================================= */

const CreateForm = memo(function CreateForm({
  initialName = "",
  onCreated,
  onCreateUnit,
  onCancel,
  disabled = false,
  compact = false,
}) {
  const [form, setForm] = useState({
    name: initialName.toUpperCase(),
    label: "",
  });
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [shakeKey, setShakeKey] = useState(0);

  const nameRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    []
  );

  useEffect(() => {
    const t = setTimeout(() => nameRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, []);

  const errors = useMemo(() => validateUnit(form), [form]);
  const isValid = Object.keys(errors).length === 0;

  const visible = useCallback(
    (field) => touched[field] && errors[field],
    [touched, errors]
  );

  const markTouched = useCallback((field) => {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  }, []);

  const setField = useCallback((field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  }, []);

  const submit = useCallback(async () => {
    if (submitting) return;

    setTouched({ name: true, label: true });

    if (!isValid) {
      setShakeKey((k) => k + 1);
      return;
    }

    setSubmitting(true);
    setResult(null);

    try {
      /* -----------------------------------------------------
         POST payload — the server accepts ONLY name + label.
         `label` is nullable: an empty label is sent as null.
      ----------------------------------------------------- */
      const name = (normalizeText(form.name) || "").toUpperCase();
      const label = normalizeText(form.label);

      const payload = {
        name,
        label: label ? label : null,
      };

      const response = await onCreateUnit?.(payload);
      const unit = unwrapUnit(response);

      const alreadyExisted = response?.code === "PRODUCT_UNIT_EXISTS";

      setResult({
        ok: true,
        message:
          response?.message ||
          (alreadyExisted
            ? "This unit already exists — it is selected for you."
            : "Unit created and selected for you."),
      });

      const freshName =
        typeof unit?.name === "string" && unit.name.trim()
          ? unit.name.trim()
          : payload.name;

      const created = {
        ...(unit || {}),
        name: freshName,
        label: unit?.label ?? payload.label,
      };

      onCreated?.(created);

      /* reset form for another create */
      setForm({ name: "", label: "" });
      setTouched({});
    } catch (e) {
      setResult({
        ok: false,
        message:
          e?.response?.data?.message ||
          e?.response?.message ||
          e?.message ||
          "Unable to create unit.",
      });
      setShakeKey((k) => k + 1);
    } finally {
      if (mountedRef.current) setSubmitting(false);
    }
  }, [isValid, submitting, form, onCreateUnit, onCreated]);

  const handleKeyDown = useCallback(
    (e) => {
      /* Ctrl/Cmd + Enter → submit */
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        submit();
        return;
      }
      if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        submit();
      } else if (e.key === "Escape") {
        e.preventDefault();
        onCancel?.();
      }
    },
    [submit, onCancel]
  );

  return (
    <div
      key={shakeKey}
      onKeyDown={handleKeyDown}
      className={cx("space-y-4", shakeKey > 0 && !isValid && "pu-shake")}
    >
      <div className={cx("grid gap-x-3 gap-y-1", compact ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-2")}>
        <Field
          id="pu-new-name"
          label="Unit name"
          required
          error={errors.name}
          show={!!visible("name")}
          hint={`Uppercase, ${LIMITS.name.min}–${LIMITS.name.max} chars. e.g. TRAY, KG, PACK.`}
          action={
            <span
              className={cx(
                "tabular-nums text-[11px] font-semibold",
                String(form.name ?? "").trim().length > LIMITS.name.max
                  ? "text-rose-500"
                  : "text-slate-400"
              )}
            >
              {String(form.name ?? "").trim().length}/{LIMITS.name.max}
            </span>
          }
        >
          <input
            id="pu-new-name"
            ref={nameRef}
            type="text"
            value={form.name}
            disabled={disabled || submitting}
            autoComplete="off"
            spellCheck={false}
            required
            minLength={LIMITS.name.min}
            maxLength={LIMITS.name.max}
            aria-required="true"
            aria-invalid={visible("name") ? "true" : undefined}
            aria-describedby={visible("name") ? "pu-new-name-error" : "pu-new-name-hint"}
            onChange={(e) => setField("name", e.target.value.toUpperCase())}
            onBlur={() => markTouched("name")}
            placeholder="e.g. TRAY"
            className={cx(
              BASE_INPUT,
              "font-mono uppercase tracking-wide",
              visible("name") ? INPUT_BAD : INPUT_OK
            )}
          />
        </Field>

        <Field
          id="pu-new-label"
          label="Display label"
          error={errors.label}
          show={!!visible("label")}
          hint={`Optional, shown to buyers — ≤ ${LIMITS.label.max} chars.`}
          action={
            <span
              className={cx(
                "tabular-nums text-[11px] font-semibold",
                String(form.label ?? "").trim().length > LIMITS.label.max
                  ? "text-rose-500"
                  : "text-slate-400"
              )}
            >
              {String(form.label ?? "").trim().length}/{LIMITS.label.max}
            </span>
          }
        >
          <input
            id="pu-new-label"
            type="text"
            value={form.label}
            disabled={disabled || submitting}
            autoComplete="off"
            maxLength={LIMITS.label.max}
            aria-invalid={visible("label") ? "true" : undefined}
            aria-describedby={visible("label") ? "pu-new-label-error" : "pu-new-label-hint"}
            onChange={(e) => setField("label", e.target.value)}
            onBlur={() => markTouched("label")}
            placeholder="e.g. Tray (Pack of 6)"
            className={cx(BASE_INPUT, visible("label") ? INPUT_BAD : INPUT_OK)}
          />
        </Field>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
        <span
          aria-hidden="true"
          className="mt-px grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white text-[0.62rem] font-black text-seller-gold-deep ring-1 ring-inset ring-slate-200"
        >
          i
        </span>
        <p className="text-[0.7rem] font-medium leading-5 text-slate-500">
          The name is the value stored on the product (e.g. <b>KG</b>, <b>PACK</b>).
          The label is the friendly text buyers see. Units are shared — this one
          becomes available to every seller on every device instantly.
        </p>
      </div>

      {!compact && (
        <div className="grid grid-cols-1 gap-x-3 gap-y-1 sm:grid-cols-2 lg:grid-cols-4">
          <Field
            id="pu-new-symbol"
            label="Symbol"
            error={errors.symbol}
            show={!!visible("symbol")}
            hint={`Optional, ≤ ${LIMITS.symbol.max}.`}
          >
            <input
              id="pu-new-symbol"
              type="text"
              value={form.symbol}
              disabled={disabled || submitting}
              autoComplete="off"
              maxLength={LIMITS.symbol.max}
              onChange={(e) => setField("symbol", e.target.value)}
              onBlur={() => markTouched("symbol")}
              placeholder="e.g. 🧺  or  kg"
              className={cx(BASE_INPUT, visible("symbol") ? INPUT_BAD : INPUT_OK)}
            />
          </Field>

          <Field
            id="pu-new-description"
            label="Description"
            error={errors.description}
            show={!!visible("description")}
            hint={`Optional, ≤ ${LIMITS.description.max}.`}
            className="sm:col-span-1 lg:col-span-2"
          >
            <input
              id="pu-new-description"
              type="text"
              value={form.description}
              disabled={disabled || submitting}
              autoComplete="off"
              maxLength={LIMITS.description.max}
              onChange={(e) => setField("description", e.target.value)}
              onBlur={() => markTouched("description")}
              placeholder="e.g. Biodegradable tray, pack of 6"
              className={cx(BASE_INPUT, visible("description") ? INPUT_BAD : INPUT_OK)}
            />
          </Field>

          <Field
            id="pu-new-sort"
            label="Sort order"
            error={errors.sortOrder}
            show={!!visible("sortOrder")}
            hint={`Optional ${LIMITS.sortOrder.min}–${LIMITS.sortOrder.max}.`}
          >
            <input
              id="pu-new-sort"
              type="text"
              inputMode="numeric"
              value={form.sortOrder}
              disabled={disabled || submitting}
              autoComplete="off"
              onChange={(e) => {
                const raw = e.target.value;
                if (raw !== "" && !/^\d*$/.test(raw)) return;
                setField("sortOrder", raw);
              }}
              onBlur={() => markTouched("sortOrder")}
              placeholder="100"
              className={cx(BASE_INPUT, "tabular-nums", visible("sortOrder") ? INPUT_BAD : INPUT_OK)}
            />
          </Field>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={form.allowDecimal}
          disabled={disabled || submitting}
          onClick={() => setField("allowDecimal", !form.allowDecimal)}
          className={cx(
            "inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3 text-[0.72rem] font-bold shadow-sm transition-all duration-200 focus:outline-none focus:ring-4",
            form.allowDecimal
              ? "border-emerald-300 bg-emerald-50 text-emerald-700 focus:ring-emerald-500/15"
              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 focus:ring-seller-gold-200"
          )}
        >
          <span
            className={cx(
              "relative h-5 w-9 shrink-0 rounded-full transition-colors duration-300",
              form.allowDecimal ? "bg-emerald-500" : "bg-slate-300"
            )}
          >
            <span
              className={cx(
                "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-md transition-all duration-300 ease-out",
                form.allowDecimal ? "left-[18px]" : "left-0.5"
              )}
            />
          </span>
          Allow decimal
        </button>
        <span className="text-[0.66rem] font-medium text-slate-400">
          On for KG, L — off for PCS, PACK.
        </span>
      </div>

      {result && (
        <div
          role="status"
          className={cx(
            "pu-pop flex items-start gap-2 rounded-xl border p-2.5",
            result.ok
              ? "border-emerald-200 bg-emerald-50"
              : "border-rose-200 bg-rose-50"
          )}
        >
          <span
            aria-hidden="true"
            className={cx(
              "grid h-5 w-5 shrink-0 place-items-center rounded-full text-[0.62rem] font-black text-white",
              result.ok ? "bg-emerald-500" : "bg-rose-500"
            )}
          >
            {result.ok ? "✓" : "!"}
          </span>
          <p
            className={cx(
              "text-[0.72rem] font-bold",
              result.ok ? "text-emerald-800" : "text-rose-800"
            )}
          >
            {result.message}
          </p>
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3.5 text-[0.72rem] font-bold text-slate-600 transition hover:bg-slate-50 active:scale-[0.98] disabled:opacity-60"
        >
          Back to list
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={disabled || submitting || !isValid}
          className={cx(
            "inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl px-4 text-[0.72rem] font-black shadow-sm transition active:scale-[0.98]",
            disabled || submitting || !isValid
              ? "cursor-not-allowed bg-slate-100 text-slate-400"
              : "bg-gradient-to-r from-seller-gold-400 to-seller-gold-600 text-seller-navy-deep hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-14px_rgba(202,138,4,.95)]"
          )}
        >
          {submitting ? (
            <>
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Creating…
            </>
          ) : (
            <>
              <IconPlus className="h-3.5 w-3.5" />
              Create unit
            </>
          )}
        </button>
      </div>
    </div>
  );
});

/* =========================================================
   DROPDOWN
========================================================= */

const UnitDropdown = memo(function UnitDropdown({
  open,
  onClose,
  units,
  loading,
  value,
  onSelect,
  onCreateUnit,
  onCreated,
  disabled = false,
  labelId,
}) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [creatingFor, setCreatingFor] = useState(null);

  /* freshly created units appended locally so they show up
     immediately even before the parent re-fetches */
  const [localUnits, setLocalUnits] = useState([]);

  const inputRef = useRef(null);
  const listRef = useRef(null);
  const returnFocusRef = useRef(null);
  const justCreatedRef = useRef(null);

  /* merge server units + freshly created ones */
  const mergedUnits = useMemo(() => {
    if (localUnits.length === 0) return units;
    const seen = new Set(
      units.map((u) => String(u?.name ?? "").toUpperCase())
    );
    const extra = localUnits.filter(
      (u) => !seen.has(String(u?.name ?? "").toUpperCase())
    );
    return [...extra, ...units];
  }, [units, localUnits]);

  /* mount / unmount animation */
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

  /* capture return focus */
  useEffect(() => {
    if (open && typeof document !== "undefined") {
      returnFocusRef.current = document.activeElement;
    }
  }, [open]);

  /* reset on open */
  useEffect(() => {
    if (!open) return undefined;
    setQuery("");
    setCreatingFor(null);
    justCreatedRef.current = null;
    const idx = mergedUnits.findIndex(
      (u) => sameName(u?.name, value)
    );
    setHighlight(idx >= 0 ? idx : 0);
    const t = setTimeout(() => inputRef.current?.focus(), 80);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  /* escape + body scroll lock */
  useEffect(() => {
    if (!open || typeof document === "undefined") return undefined;

    const onKey = (e) => {
      if (e.key === "Escape") {
        /* if we are inside the create form, close the form first */
        if (creatingFor !== null) {
          e.preventDefault();
          setCreatingFor(null);
          return;
        }
        onClose?.();
      }
    };
    document.addEventListener("keydown", onKey);

    const prevOverflow = document.body.style.overflow;
    const prevPadding = document.body.style.paddingRight;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = "hidden";
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPadding;
      returnFocusRef.current?.focus?.();
    };
  }, [open, onClose, creatingFor]);

  /* filtered + grouped */
  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();

    const matches = mergedUnits.filter((u) => {
      if (!isActiveUnit(u)) return false;
      if (!q) return true;
      const n = String(u?.name ?? "").toLowerCase();
      const l = String(u?.label ?? "").toLowerCase();
      return n.includes(q) || l.includes(q);
    });

    const bucket = new Map();
    for (const u of matches) {
      const g = groupOfUnit(u);
      if (!bucket.has(g)) bucket.set(g, []);
      bucket.get(g).push(u);
    }

    const ordered = [];
    for (const g of GROUP_ORDER) {
      if (!bucket.has(g)) continue;
      const rows = bucket.get(g);
      rows.sort((a, b) => {
        const sa = Number.isFinite(a?.sortOrder) ? a.sortOrder : 100;
        const sb = Number.isFinite(b?.sortOrder) ? b.sortOrder : 100;
        if (sa !== sb) return sa - sb;
        return String(a?.name ?? "").localeCompare(String(b?.name ?? ""));
      });
      ordered.push({ group: g, rows });
    }
    return ordered;
  }, [mergedUnits, query]);

  const flat = useMemo(() => grouped.flatMap((g) => g.rows), [grouped]);

  /* duplicate check */
  const exactMatch = useMemo(() => {
    const q = query.trim().toUpperCase();
    if (!q) return null;
    return mergedUnits.find((u) => sameName(u?.name, q)) || null;
  }, [mergedUnits, query]);

  const canCreate =
    query.trim().length > 0 &&
    !exactMatch &&
    query.trim().length <= LIMITS.name.max;

  const rowCount = flat.length + (canCreate ? 1 : 0);

  useEffect(() => {
    if (highlight > rowCount - 1) setHighlight(Math.max(rowCount - 1, 0));
  }, [rowCount, highlight]);

  useEffect(() => {
    if (!open) return;
    const node = listRef.current?.querySelector(`[data-idx="${highlight}"]`);
    if (node && typeof node.scrollIntoView === "function") {
      try {
        node.scrollIntoView({ block: "nearest" });
      } catch {
        /* noop */
      }
    }
  }, [highlight, open]);

  const selectUnit = useCallback(
    (unit) => {
      if (!unit) return;
      onSelect?.(unit);
      onClose?.();
    },
    [onSelect, onClose]
  );

  const startCreate = useCallback((suggestedName) => {
    setCreatingFor(suggestedName || "");
  }, []);

  /* the create form fires this. Append locally, keep the sheet open
     for a beat so the user sees the new unit in the list. */
  const handleCreated = useCallback(
    (unit) => {
      if (unit) {
        setLocalUnits((prev) => {
          const name = String(unit.name ?? "").toUpperCase();
          const filtered = prev.filter(
            (u) => String(u?.name ?? "").toUpperCase() !== name
          );
          return [unit, ...filtered];
        });
        justCreatedRef.current = String(unit.name ?? "").toUpperCase();
      }

      onCreated?.(unit);

      /* go back to the list view */
      setCreatingFor(null);
      setQuery("");

      /* if this is a brand-new unit, close the sheet after a beat */
      const t = setTimeout(() => {
        onClose?.();
      }, 900);

      return () => clearTimeout(t);
    },
    [onCreated, onClose]
  );

  const onKeyDown = useCallback(
    (e) => {
      if (creatingFor !== null) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlight((h) => Math.min(h + 1, rowCount - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlight((h) => Math.max(h - 1, 0));
      } else if (e.key === "Home") {
        e.preventDefault();
        setHighlight(0);
      } else if (e.key === "End") {
        e.preventDefault();
        setHighlight(Math.max(0, rowCount - 1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (canCreate && highlight === flat.length) {
          startCreate(query.trim().toUpperCase());
          return;
        }
        const pick = flat[highlight];
        if (pick) selectUnit(pick);
        else if (canCreate) startCreate(query.trim().toUpperCase());
      }
    },
    [creatingFor, rowCount, canCreate, highlight, flat, selectUnit, startCreate, query]
  );

  if (!mounted || typeof document === "undefined" || !document.body) {
    return null;
  }

  const showEmpty = !loading && flat.length === 0 && !canCreate;

  return createPortal(
    <div
      className="pu-portal flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        aria-hidden="true"
        className={cx(
          "absolute inset-0 bg-slate-950/55 backdrop-blur-[3px]",
          closing ? "pu-backdrop-out" : "pu-backdrop-in"
        )}
        onClick={onClose}
      />

      <div
        onClick={(e) => e.stopPropagation()}
        className={cx(
          "relative flex w-full flex-col overflow-hidden bg-white shadow-2xl ring-1 ring-black/5 outline-none",
          "max-h-[92dvh] rounded-t-3xl sm:max-h-[86dvh] sm:rounded-3xl",
          "sm:w-full sm:max-w-lg lg:max-w-xl",
          closing
            ? "pu-sheet-down sm:pu-dialog-out"
            : "pu-sheet-up sm:pu-dialog-in"
        )}
      >
        <div className="flex justify-center pt-2.5 sm:hidden">
          <span className="h-1.5 w-11 rounded-full bg-slate-200" />
        </div>

        <header className="flex items-start gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
          <span
            aria-hidden="true"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-seller-gold-100 to-seller-gold-200 text-seller-gold-deep ring-1 ring-inset ring-seller-gold-300/70 shadow-sm sm:h-11 sm:w-11"
          >
            <IconRuler className="h-4 w-4 sm:h-5 sm:w-5" />
          </span>

          <div className="min-w-0 flex-1">
            <h3
              id={labelId}
              className="truncate text-[15px] font-black tracking-tight text-slate-900 sm:text-base"
            >
              Select measurement unit
            </h3>
            <p className="mt-0.5 line-clamp-2 text-[11.5px] font-medium leading-snug text-slate-500 sm:text-xs">
              Search {mergedUnits.length} units, or create a new one shared with every seller.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500 transition-all duration-150 hover:bg-slate-200 hover:text-slate-800 active:scale-90"
          >
            <IconX className="h-4 w-4" />
          </button>
        </header>

        {creatingFor !== null ? (
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
            <div className="mb-4 flex items-center gap-2">
              <span className="rounded-full border border-seller-gold-200 bg-seller-gold-50 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-seller-gold-deep">
                New unit
              </span>
              <p className="text-[11px] font-medium text-slate-500">
                Shared with every seller immediately.
              </p>
            </div>

            <CreateForm
              initialName={creatingFor}
              onCreateUnit={onCreateUnit}
              onCreated={handleCreated}
              onCancel={() => setCreatingFor(null)}
              disabled={disabled}
              compact
            />
          </div>
        ) : (
          <>
            <div className="border-b border-slate-100 px-4 py-3 sm:px-5">
              <div className="relative">
                <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-seller-gold-deep" />

                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  disabled={disabled}
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={LIMITS.search.max}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlight(0);
                  }}
                  onKeyDown={onKeyDown}
                  placeholder="Search units by name or label…"
                  aria-label="Search units"
                  className="h-11 w-full rounded-2xl border-2 border-seller-gold-100 bg-white pl-10 pr-24 text-sm font-medium text-slate-800 outline-none transition-all duration-200 placeholder:text-slate-400 focus:border-seller-gold-400 focus:ring-4 focus:ring-seller-gold-200/40"
                />

                {query && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery("");
                      setHighlight(0);
                      inputRef.current?.focus();
                    }}
                    className="absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-slate-400 transition-all duration-150 hover:bg-slate-100 hover:text-slate-700 active:scale-90"
                  >
                    <IconX className="h-3.5 w-3.5" />
                  </button>
                )}

                {query && (
                  <span className="pointer-events-none absolute right-11 top-1/2 -translate-y-1/2 text-[10px] font-black tabular-nums text-slate-400">
                    {query.length}/{LIMITS.search.max}
                  </span>
                )}
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 text-[10.5px] font-semibold">
                <span className="tabular-nums text-slate-500">
                  {loading
                    ? "Loading…"
                    : `${flat.length} shown · ${mergedUnits.length} available`}
                </span>

                {exactMatch && (
                  <span className="pu-pop inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-black text-amber-800">
                    <IconCheck className="h-3 w-3" />
                    Already exists
                  </span>
                )}
              </div>
            </div>

            <ul
              ref={listRef}
              role="listbox"
              aria-label="Units"
              className="pu-thin-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain py-1.5"
            >
              {loading ? (
                <li className="px-4 py-10 text-center sm:py-14">
                  <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-seller-gold-50 text-seller-gold-deep ring-1 ring-inset ring-seller-gold-200">
                    <IconLoader className="animate-spin h-5 w-5" />
                  </div>
                  <p className="mt-3 text-[13px] font-black text-slate-700">
                    Loading units…
                  </p>
                </li>
              ) : showEmpty ? (
                <li className="px-4 py-10 text-center sm:py-14">
                  <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-50 text-slate-400 ring-1 ring-inset ring-slate-200">
                    {query ? <IconSearch className="h-6 w-6" /> : "📏"}
                  </div>
                  <p className="mt-3 text-[13px] font-black text-slate-700">
                    {query ? `No match for “${query}”` : "No units yet"}
                  </p>
                  <p className="mx-auto mt-1 max-w-xs text-[11px] font-medium text-slate-400">
                    {query
                      ? "Try another keyword or create a new unit."
                      : "Create your first unit to get started."}
                  </p>
                </li>
              ) : (
                <>
                  {grouped.map((bucket) => (
                    <li key={bucket.group} className="select-none">
                      <p className="sticky top-0 z-10 bg-white/95 px-4 py-2 text-[10px] font-black uppercase tracking-[0.14em] text-slate-400 backdrop-blur-sm sm:px-5">
                        {bucket.group}
                      </p>
                      <ul>
                        {bucket.rows.map((unit, i) => {
                          const idx = flat.indexOf(unit);
                          const selected = sameName(unit?.name, value);
                          const active = idx === highlight;
                          const isDefault = unit?.isDefault === true;
                          const isLocked = unit?.isLocked === true;
                          const isFresh =
                            justCreatedRef.current &&
                            sameName(unit?.name, justCreatedRef.current);

                          return (
                            <li
                              key={unit?.id ?? `${bucket.group}-${unit?.name}-${i}`}
                              data-idx={idx}
                              role="option"
                              aria-selected={selected}
                              onMouseEnter={() => setHighlight(idx)}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => selectUnit(unit)}
                              style={{ animationDelay: `${Math.min(i, 10) * 15}ms` }}
                              className={cx(
                                "pu-row-in group/row relative mx-2 mb-1 flex min-h-[54px] cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2.5 transition-all duration-150 sm:mx-3 sm:px-3.5",
                                selected
                                  ? "border-seller-gold-300 bg-seller-gold-50/80 shadow-[0_8px_22px_-16px_rgba(202,138,4,.75)]"
                                  : isFresh
                                    ? "border-emerald-300 bg-emerald-50/70 ring-1 ring-emerald-200"
                                    : active
                                      ? "border-seller-gold-200 bg-seller-gold-50/50"
                                      : "border-transparent hover:border-slate-200 hover:bg-slate-50"
                              )}
                            >
                              {selected && (
                                <span
                                  aria-hidden="true"
                                  className="absolute inset-y-2 -left-px w-[3px] rounded-full bg-gradient-to-b from-seller-gold-400 to-seller-gold-600"
                                />
                              )}

                              <span
                                aria-hidden="true"
                                className={cx(
                                  "grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[0.66rem] font-black tabular-nums ring-1 ring-inset sm:h-10 sm:w-10 sm:text-[0.72rem]",
                                  selected
                                    ? "bg-gradient-to-br from-seller-gold-100 to-seller-gold-200 ring-seller-gold-300"
                                    : isDefault
                                      ? "bg-seller-gold-50 text-seller-gold-deep ring-seller-gold-200"
                                      : "bg-slate-100 text-slate-600 ring-slate-200"
                                )}
                              >
                                {String(unit?.name ?? "").slice(0, 4)}
                              </span>

                              <span className="min-w-0 flex-1">
                                <span
                                  className={cx(
                                    "block truncate text-[13px] font-bold tracking-tight sm:text-sm",
                                    selected ? "text-seller-gold-deep" : "text-slate-900"
                                  )}
                                >
                                  {unit?.name ?? "—"}
                                </span>
                                {unit?.label && unit.label !== unit.name && (
                                  <span className="mt-0.5 block truncate text-[11px] font-medium text-slate-500">
                                    {unit.label}
                                  </span>
                                )}
                              </span>

                              {isLocked && (
                                <span
                                  title="Locked by system"
                                  className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500"
                                >
                                  <IconLock className="h-3 w-3" />
                                </span>
                              )}

                              {isFresh && !selected && (
                                <span className="pu-pop shrink-0 rounded-full border border-emerald-200 bg-white px-1.5 py-0.5 text-[0.5rem] font-black uppercase tracking-wide text-emerald-700">
                                  New
                                </span>
                              )}

                              {isDefault && !selected && !isFresh && (
                                <span className="shrink-0 rounded-full border border-seller-gold-200 bg-white px-1.5 py-0.5 text-[0.5rem] font-black uppercase tracking-wide text-seller-gold-deep">
                                  System
                                </span>
                              )}

                              {selected && (
                                <span className="pu-pop grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gradient-to-br from-seller-gold-400 to-seller-gold-600 text-seller-navy-deep shadow-md shadow-seller-gold-500/30">
                                  <IconCheck className="h-3.5 w-3.5" />
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </li>
                  ))}

                  {canCreate && (
                    <li
                      data-idx={flat.length}
                      role="option"
                      aria-selected={false}
                      onMouseEnter={() => setHighlight(flat.length)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => startCreate(query.trim().toUpperCase())}
                      className={cx(
                        "pu-row-in mx-2 mt-1 mb-2 flex min-h-[54px] cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed px-3 py-2.5 transition-all duration-150 sm:mx-3 sm:px-3.5",
                        highlight === flat.length
                          ? "border-seller-gold-400 bg-seller-gold-50"
                          : "border-seller-gold-200 bg-white hover:border-seller-gold-300 hover:bg-seller-gold-50/40"
                      )}
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-seller-gold-400 to-seller-gold-600 text-seller-navy-deep shadow-md shadow-seller-gold-500/30 sm:h-10 sm:w-10">
                        <IconPlus className="h-4 w-4" />
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-bold tracking-tight text-slate-900 sm:text-sm">
                          Create “{query.trim().toUpperCase()}”
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] font-medium text-seller-gold-deep">
                          Add as a new shared unit
                        </span>
                      </span>
                    </li>
                  )}
                </>
              )}
            </ul>

            <div className="pu-safe-bottom border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 sm:px-5">
              <div className="flex items-center justify-between gap-2 text-[10.5px] font-semibold text-slate-500">
                <span className="tabular-nums">
                  {loading
                    ? "Loading…"
                    : `${flat.length} shown · ${mergedUnits.length} available`}
                </span>

                <span className="hidden items-center gap-1.5 sm:flex">
                  <kbd className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-black text-slate-500">
                    ↑↓
                  </kbd>
                  <span>navigate</span>
                  <span className="text-slate-300">·</span>
                  <kbd className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-black text-slate-500">
                    ⏎
                  </kbd>
                  <span>select</span>
                </span>

                <span className="text-slate-400 sm:hidden">Tap a row to select</span>
              </div>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
});

/* =========================================================
   TRIGGER
========================================================= */

const UnitTrigger = memo(function UnitTrigger({
  selected,
  open,
  onClick,
  disabled,
  hasError,
  triggerId,
  labelId,
}) {
  return (
    <button
      id={triggerId}
      type="button"
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={labelId}
      aria-labelledby={`${triggerId} ${labelId}`}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "group/trigger flex min-h-[52px] w-full items-center gap-2.5 rounded-xl border bg-white px-3 py-2 text-left shadow-sm outline-none transition-all duration-200 sm:min-h-[46px]",
        disabled
          ? "cursor-not-allowed bg-slate-50 opacity-70"
          : "cursor-pointer hover:border-seller-gold-300 hover:bg-seller-gold-50/30 hover:shadow-[0_4px_14px_-10px_rgba(202,138,4,.5)]",
        !disabled &&
          "focus:border-seller-gold-400 focus:ring-4 focus:ring-seller-gold-200/60",
        hasError
          ? "border-rose-300 ring-1 ring-rose-200 focus:border-rose-400 focus:ring-rose-500/15"
          : "border-slate-200"
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg ring-1 ring-inset transition sm:h-8 sm:w-8",
          selected
            ? "bg-gradient-to-br from-seller-gold-100 to-seller-gold-200 text-seller-gold-deep ring-seller-gold-300"
            : "bg-slate-100 text-slate-400 ring-slate-200"
        )}
      >
        {selected?.name ? (
          <span className="text-[0.7rem] font-black">
            {String(selected.name).slice(0, 4)}
          </span>
        ) : (
          <IconRuler className="h-4 w-4" />
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span
          className={cx(
            "block truncate text-[0.88rem] font-bold sm:text-[0.84rem]",
            selected ? "text-slate-900" : "text-slate-400"
          )}
        >
          {selected?.label || selected?.name || "Select measurement unit"}
        </span>

        {selected?.label && selected?.name && selected.label !== selected.name && (
          <span className="mt-0.5 block truncate text-[0.66rem] font-medium text-slate-500">
            {selected.name}
          </span>
        )}
      </span>

      <IconChevron
        className={cx(
          "h-4 w-4 shrink-0 text-slate-400 transition-transform duration-300 group-hover/trigger:text-seller-gold-deep",
          open ? "rotate-180" : ""
        )}
      />
    </button>
  );
});

/* =========================================================
   MAIN
========================================================= */

export default function ProductUnit({
  units = [],
  loading = false,
  onCreate,
  onSelect,
  onSearch,
  value = "",
  disabled = false,
  showAllErrors = false,
  /* Optional metadata from the list response */
  count,
  defaults,
  custom,
  /* Optional: open the dropdown on first mount */
  autoOpen = false,
}) {
  useUnitStyles();

  const triggerId = useId();
  const labelId = useId();

  const [open, setOpen] = useState(autoOpen);

  const activeUnits = useMemo(
    () => (Array.isArray(units) ? units.filter(isActiveUnit) : []),
    [units]
  );

  const selected = useMemo(() => {
    if (!value) return null;
    return activeUnits.find((u) => sameName(u?.name, value)) || null;
  }, [activeUnits, value]);

  const stats = useMemo(() => {
    const totalFromApi =
      Number.isFinite(count) && count >= 0 ? count : activeUnits.length;
    const defaultsFromApi =
      Number.isFinite(defaults) && defaults >= 0
        ? defaults
        : activeUnits.filter((u) => u?.isDefault === true).length;
    const customFromApi =
      Number.isFinite(custom) && custom >= 0
        ? custom
        : activeUnits.filter((u) => u?.isDefault === false).length;

    return {
      total: totalFromApi,
      defaults: defaultsFromApi,
      custom: customFromApi,
    };
  }, [count, defaults, custom, activeUnits]);

  /* Debounced onSearch hook if the parent supplied one */
  useEffect(() => {
    if (typeof onSearch !== "function") return undefined;
    const t = setTimeout(() => onSearch(""), 100);
    return () => clearTimeout(t);
  }, [onSearch]);

  const handleSelect = useCallback(
    (unit) => {
      if (!unit) return;
      onSelect?.(unit);
    },
    [onSelect]
  );

  const handleCreateUnit = useCallback(
    (payload) => onCreate?.(payload),
    [onCreate]
  );

  const handleCreated = useCallback(
    (unit) => onSelect?.(unit),
    [onSelect]
  );

  return (
    <section
      aria-labelledby="product-unit-heading"
      className="pu-fade-up overflow-hidden rounded-[1.5rem] border border-slate-200 bg-white shadow-[0_8px_30px_-24px_rgba(15,23,42,.5)]"
    >
      {/* ===================== HEADER ===================== */}
      <header className="relative flex flex-wrap items-start gap-3 border-b border-slate-100 px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-seller-gold-300 via-seller-gold-500 to-seller-gold-300 bg-[length:200%_100%] motion-safe:animate-[pu-ribbon_7s_ease-in-out_infinite]"
        />

        <div
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-seller-gold-100 to-seller-gold-200 text-seller-gold-deep ring-1 ring-inset ring-seller-gold-300/70 shadow-sm motion-safe:animate-[pu-float_4s_ease-in-out_infinite]"
        >
          <IconRuler className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[0.6rem] font-black uppercase tracking-[0.16em] text-seller-gold-deep">
              Shared master
            </p>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[0.56rem] font-black uppercase tracking-wide text-slate-500">
              {stats.total} total
            </span>
            {stats.defaults > 0 && (
              <span className="rounded-full border border-seller-gold-200 bg-seller-gold-50 px-2 py-0.5 text-[0.56rem] font-black uppercase tracking-wide text-seller-gold-deep">
                {stats.defaults} system
              </span>
            )}
            {stats.custom > 0 && (
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[0.56rem] font-black uppercase tracking-wide text-emerald-700">
                {stats.custom} custom
              </span>
            )}
          </div>

          <h2
            id="product-unit-heading"
            className="mt-1 text-base font-black tracking-tight text-slate-900 sm:text-lg"
          >
            Product unit
          </h2>
          <p className="mt-0.5 max-w-2xl text-[0.72rem] font-medium leading-5 text-slate-500 sm:text-xs">
            Pick a unit for pricing and inventory, or create a new shared unit.
            New units are available to every seller immediately.
          </p>
        </div>
      </header>

      {/* ===================== PRIMARY SELECT ===================== */}
      <div className="space-y-3 border-b border-slate-100 px-4 py-4 sm:px-6 sm:py-5">
        <label
          htmlFor={triggerId}
          className="block text-[13px] font-semibold tracking-tight text-slate-700"
        >
          Measurement unit
          <span className="ml-1 text-rose-500" aria-hidden="true">*</span>
          <span className="sr-only" id={labelId}>
            Measurement unit selector
          </span>
        </label>

        <UnitTrigger
          triggerId={triggerId}
          labelId={labelId}
          selected={selected}
          open={open}
          onClick={() => !disabled && setOpen(true)}
          disabled={disabled}
          hasError={showAllErrors && !selected}
        />

        {showAllErrors && !selected && (
          <p
            role="alert"
            className="pu-pop flex items-start gap-1.5 text-[12px] font-medium leading-tight text-rose-600"
          >
            <IconAlert className="mt-px h-3.5 w-3.5 shrink-0" />
            <span>Select a measurement unit.</span>
          </p>
        )}

        <p className="text-[0.66rem] font-medium text-slate-400">
          Tap to search or create a unit. Options are grouped by category.
        </p>
      </div>

      {/* ===================== FOOT NOTE ===================== */}
      <div className="px-4 py-4 sm:px-6">
        <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
          <span
            aria-hidden="true"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-seller-gold-deep ring-1 ring-inset ring-slate-200"
          >
            <IconInfo className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[0.72rem] font-black text-slate-700">
              Units are shared across the marketplace
            </p>
            <p className="mt-0.5 text-[0.72rem] font-medium leading-5 text-slate-500">
              Creating a unit makes it instantly available to every seller.
              System units can't be edited. Name is auto-uppercased and may
              contain only A–Z, 0–9, space, dot, underscore, slash, and hyphen.
            </p>
          </div>
        </div>
      </div>

      {/* ===================== DROPDOWN ===================== */}
      <UnitDropdown
        open={open}
        onClose={() => setOpen(false)}
        units={activeUnits}
        loading={loading}
        value={value}
        onSelect={handleSelect}
        onCreateUnit={handleCreateUnit}
        onCreated={handleCreated}
        disabled={disabled}
        labelId={labelId}
      />
    </section>
  );
}