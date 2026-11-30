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
   PRODUCT NUTRITION  ·  v2
   ---------------------------------------------------------
   Mirrors models/seller/product/ProductNutrition.js

   MODEL FIELDS (source of truth)
     vegType, ingredients, allergens,
     nutritionData (JSON object),
     servingSize, netQuantity, batchNumber,
     fssaiLicense, storageInstructions

   NOTE — fields NOT stored on ProductNutrition:
     • foodCategory        → not in model
     • manufacturingDate   → lives on Product
     • expiryDate          → lives on Product

   NEW IN v2
   ---------------------------------------------------------
   • Save / Cancel / Reset moved to a STICKY TOP ACTION BAR
     (desktop) + FLOATING BOTTOM DOCK (mobile).
   • Always-visible bar — even without parent onSave.
   • Internal dirty tracking with optional parent override.
   • Save disabled until at least one field is filled.
   • SVG icons replace emoji for consistent cross-OS rendering.
   • Stale-closure fix via valueRef.
   • toModelShape() helper converts the array-editor form into
     the JSON object shape the model expects.
   • Rich 2026 animations: fade-up, pop, chip, shake, dock-in,
     breathe, slide-in.
========================================================= */

/* =========================================================
   LIMITS  (mirrors model constants)
========================================================= */
const LIMITS = Object.freeze({
  ingredients: { min: 2, max: 10000 },
  allergens: { min: 2, max: 5000 },
  servingSize: { min: 1, max: 100 },
  netQuantity: { min: 1, max: 100 },
  batchNumber: { min: 2, max: 100 },
  fssaiLicense: { min: 2, max: 100 },
  storageInstructions: { min: 2, max: 5000 },

  nutritionData: {
    maxFields: 50,
    keyMin: 1,
    keyMax: 100,
    stringMin: 1,
    stringMax: 200,
    numberMin: 0,
    numberMax: 999999999999,
  },
});

const VEG_TYPES = Object.freeze([
  {
    value: "VEG",
    label: "Vegetarian",
    tone: "emerald",
    dot: "bg-emerald-500",
    ring: "border-emerald-300 bg-emerald-50 text-emerald-700",
  },
  {
    value: "NON_VEG",
    label: "Non-veg",
    tone: "rose",
    dot: "bg-rose-500",
    ring: "border-rose-300 bg-rose-50 text-rose-700",
  },
  {
    value: "EGG",
    label: "Contains egg",
    tone: "amber",
    dot: "bg-amber-500",
    ring: "border-amber-300 bg-amber-50 text-amber-700",
  },
  {
    value: "NOT_APPLICABLE",
    label: "Not applicable",
    tone: "slate",
    dot: "bg-slate-400",
    ring: "border-slate-300 bg-slate-50 text-slate-600",
  },
]);

const VEG_TYPE_MAP = new Map(VEG_TYPES.map((t) => [t.value, t]));

const FSSAI_RE = /^[A-Z0-9./_-]+$/;
const CTRL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const FOOD_TYPES = new Set(["FOOD_DAIRY", "GROCERY", "PET"]);
const NUTRITION_APPLICABLE_TYPE = "FOOD_DAIRY";

/* =========================================================
   MODEL-SHAPE CONVERTER
   ---------------------------------------------------------
   The UI edits nutrition facts as an array of { key, value }
   rows. The model expects a JSON object.

   Call this in the parent before persisting.

   Example:
     toModelShape({ nutritionData: [{key:"Protein",value:"12 g"}] })
     → { nutritionData: { Protein: "12 g" } }
========================================================= */
export function toModelShape(v = {}) {
  const out = { ...v };

  if (Array.isArray(v.nutritionData)) {
    const obj = {};
    for (const row of v.nutritionData) {
      const key = String(row?.key ?? "").trim();
      if (!key) continue;
      const value = row?.value;
      if (value === undefined || value === null || String(value).trim() === "") continue;
      obj[key] = value;
    }
    out.nutritionData = Object.keys(obj).length > 0 ? obj : null;
  }

  return out;
}

/* =========================================================
   VALIDATOR
========================================================= */
export function validateNutrition(v = {}) {
  const errors = {};
  const has = (x) =>
    x !== undefined && x !== null && String(x).trim() !== "";

  /* ---------------- vegType ---------------- */
  if (has(v.vegType) && !VEG_TYPE_MAP.has(v.vegType)) {
    errors.vegType = "Select a valid veg type.";
  }

  /* ---------------- simple strings ---------------- */
  const checkString = (field, label, limits) => {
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

  checkString("ingredients", "Ingredients", LIMITS.ingredients);
  checkString("allergens", "Allergens", LIMITS.allergens);
  checkString("servingSize", "Serving size", LIMITS.servingSize);
  checkString("netQuantity", "Net quantity", LIMITS.netQuantity);
  checkString("batchNumber", "Batch number", LIMITS.batchNumber);
  checkString("storageInstructions", "Storage instructions", LIMITS.storageInstructions);

  /* ---------------- fssai ---------------- */
  if (has(v.fssaiLicense)) {
    const s = String(v.fssaiLicense).trim().toUpperCase();
    if (s.length < LIMITS.fssaiLicense.min)
      errors.fssaiLicense = `Must be at least ${LIMITS.fssaiLicense.min} characters.`;
    else if (s.length > LIMITS.fssaiLicense.max)
      errors.fssaiLicense = `Must not exceed ${LIMITS.fssaiLicense.max} characters.`;
    else if (!FSSAI_RE.test(s))
      errors.fssaiLicense = "Only A–Z, 0–9, . / _ - are allowed.";
  }

  /* ---------------- nutritionData ---------------- */
  const nd = v.nutritionData;
  if (nd !== undefined && nd !== null) {
    if (Array.isArray(nd)) {
      if (nd.length > LIMITS.nutritionData.maxFields) {
        errors.nutritionData = `You can add up to ${LIMITS.nutritionData.maxFields} entries.`;
      } else {
        const seen = new Set();
        for (let i = 0; i < nd.length; i += 1) {
          const row = nd[i] ?? {};
          const key = String(row.key ?? "").trim();
          const value = row.value;

          if (!key && (value === undefined || value === null || String(value).trim() === "")) {
            continue; // skip entirely empty rows
          }
          if (!key) {
            errors.nutritionData = `Entry ${i + 1}: nutrient name is required.`;
            break;
          }
          if (key.length > LIMITS.nutritionData.keyMax) {
            errors.nutritionData = `Entry ${i + 1}: name is too long.`;
            break;
          }
          const lk = key.toLowerCase();
          if (seen.has(lk)) {
            errors.nutritionData = `Duplicate nutrient "${key}".`;
            break;
          }
          seen.add(lk);

          const hasValue =
            value !== undefined &&
            value !== null &&
            String(value).trim() !== "";
          if (!hasValue) {
            errors.nutritionData = `Entry ${i + 1}: amount is required.`;
            break;
          }

          if (typeof value === "number") {
            if (!Number.isFinite(value)) {
              errors.nutritionData = `Entry ${i + 1}: invalid number.`;
              break;
            }
            if (value < LIMITS.nutritionData.numberMin) {
              errors.nutritionData = `Entry ${i + 1}: number cannot be negative.`;
              break;
            }
            if (value > LIMITS.nutritionData.numberMax) {
              errors.nutritionData = `Entry ${i + 1}: number is too large.`;
              break;
            }
          } else {
            const s = String(value).trim();
            if (s.length > LIMITS.nutritionData.stringMax) {
              errors.nutritionData = `Entry ${i + 1}: value is too long.`;
              break;
            }
            if (CTRL_RE.test(s)) {
              errors.nutritionData = `Entry ${i + 1}: invalid characters.`;
              break;
            }
          }
        }
      }
    } else if (typeof nd === "object") {
      /* Already in model shape — validate keys/values */
      const keys = Object.keys(nd);
      if (keys.length > LIMITS.nutritionData.maxFields) {
        errors.nutritionData = `You can add up to ${LIMITS.nutritionData.maxFields} entries.`;
      }
    } else {
      errors.nutritionData = "Nutrition facts must be a list.";
    }
  }

  return errors;
}

/* =========================================================
   HAS AT LEAST ONE MEANINGFUL FIELD
========================================================= */
export function hasAtLeastOneNutritionField(v = {}) {
  const simple = [
    "vegType",
    "ingredients",
    "allergens",
    "servingSize",
    "netQuantity",
    "batchNumber",
    "fssaiLicense",
    "storageInstructions",
  ];
  for (const f of simple) {
    if (v[f] !== undefined && v[f] !== null && String(v[f]).trim() !== "") {
      return true;
    }
  }
  if (Array.isArray(v.nutritionData) && v.nutritionData.length > 0) {
    return v.nutritionData.some((row) => {
      const k = String(row?.key ?? "").trim();
      const val = row?.value;
      return k && val !== undefined && val !== null && String(val).trim() !== "";
    });
  }
  if (v.nutritionData && typeof v.nutritionData === "object") {
    return Object.keys(v.nutritionData).length > 0;
  }
  return false;
}

/* =========================================================
   MOTION CSS
========================================================= */
const MOTION_CSS = `
@keyframes pn-fade-up{from{opacity:0;transform:translate3d(0,14px,0)}to{opacity:1;transform:none}}
@keyframes pn-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.05)}100%{opacity:1;transform:scale(1)}}
@keyframes pn-chip{from{opacity:0;transform:scale(.85) translateY(4px)}to{opacity:1;transform:none}}
@keyframes pn-spin{to{transform:rotate(360deg)}}
@keyframes pn-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
@keyframes pn-breathe{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes pn-slide-in{from{opacity:0;transform:translate3d(0,-8px,0)}to{opacity:1;transform:none}}
@keyframes pn-dock-in{from{opacity:0;transform:translateY(100%)}to{opacity:1;transform:translateY(0)}}

.pn-fade-up{animation:pn-fade-up .45s cubic-bezier(.16,1,.3,1) both}
.pn-pop{animation:pn-pop .25s cubic-bezier(.16,1,.3,1) both}
.pn-chip{animation:pn-chip .22s cubic-bezier(.16,1,.3,1) both}
.pn-spin{animation:pn-spin .9s linear infinite}
.pn-shake{animation:pn-shake .35s ease-in-out}
.pn-breathe{animation:pn-breathe 2.4s ease-in-out infinite}
.pn-slide-in{animation:pn-slide-in .22s cubic-bezier(.16,1,.3,1) both}
.pn-dock-in{animation:pn-dock-in .4s cubic-bezier(.16,1,.3,1) both}

.pn-glass{
  background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(255,255,255,.82));
  backdrop-filter:blur(18px) saturate(180%);
  -webkit-backdrop-filter:blur(18px) saturate(180%);
}

.pn-safe-bottom{padding-bottom:max(env(safe-area-inset-bottom), .5rem)}

@media (prefers-reduced-motion: reduce){
  .pn-fade-up,.pn-pop,.pn-chip,.pn-spin,.pn-shake,.pn-breathe,.pn-slide-in,.pn-dock-in{
    animation:none!important
  }
  *{transition-duration:.01ms!important}
}
`;

const STYLE_ID = "sjr-product-nutrition-v2";
let styleInjected = false;

function useNutritionStyles() {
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
  "border-slate-200/80 shadow-[0_1px_0_rgba(255,255,255,.8)_inset,0_1px_2px_rgba(15,23,42,.03)] focus:border-emerald-400 focus:ring-emerald-500/10";

const INPUT_BAD =
  "border-rose-300 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/10";

/* =========================================================
   ICONS (SVG, cross-OS consistent)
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

const IconTrash = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M3.5 5.5h13M8 3.5h4M6 5.5l.7 10a1.5 1.5 0 001.5 1.4h3.6a1.5 1.5 0 001.5-1.4l.7-10" />
  </svg>
));

const IconPlus = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" {...p}>
    <path d="M10 4v12M4 10h12" />
  </svg>
));

const IconLeaf = memo((p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M20.5 3.5a.75.75 0 00-.75-.75C11.5 2.75 5.5 6 5.5 12.5c0 1.5.4 2.9 1.1 4.1L4.3 18.9a.75.75 0 101.06 1.06l2.3-2.3a7.4 7.4 0 004.09 1.24c6.5 0 9.75-6 9.75-14.25 0-.08 0-.15-.01-.22l-1-.93zM8.9 16.1a5.4 5.4 0 01-.9-3c0-4.6 3.6-7.3 9-7.75-1.4 3.85-3.7 6.5-6.5 7.75a.75.75 0 00-.35 1 .75.75 0 001 .35c1.3-.6 2.5-1.4 3.55-2.35-1.1 2-3 3.4-5.8 4z" />
  </svg>
));

const IconInfo = memo((p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9 9a1 1 0 012 0v5a1 1 0 11-2 0V9zm1-4a1 1 0 100 2 1 1 0 000-2z" clipRule="evenodd" />
  </svg>
));

const IconChart = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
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
      aria-label={`Nutrition completion ${clamped}%`}
    >
      <svg viewBox="0 0 40 40" className="-rotate-90" style={{ width: size, height: size }}>
        <circle cx="20" cy="20" r={r} strokeWidth="4" className="fill-none stroke-slate-200/80" />
        <circle
          cx="20" cy="20" r={r} strokeWidth="4" strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * clamped) / 100}
          className={cx(
            "fill-none transition-[stroke-dashoffset] duration-700 ease-out",
            done ? "stroke-emerald-500" : "stroke-indigo-500"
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
  id, label, hint, error, show, className, delay = 0, action, valid, children,
}) {
  return (
    <div
      className={cx("pn-fade-up group", className)}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <label
          htmlFor={id}
          className="flex items-center gap-2 text-[12.5px] font-semibold tracking-tight text-slate-700 transition-colors duration-200 group-focus-within:text-emerald-700 sm:text-[13px]"
        >
          <span>{label}</span>
          {valid && !show && (
            <span className="pn-pop grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-white">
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
            className="pn-pop flex items-start gap-1.5 text-[11.5px] font-medium leading-tight text-rose-600 sm:text-[12px]"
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
   VEG TYPE CHIPS
========================================================= */
const VegTypeChips = memo(function VegTypeChips({
  value, onChange, disabled, hasError,
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Veg type"
      aria-required="false"
      className={cx(
        "grid grid-cols-2 gap-2 sm:grid-cols-4",
        hasError && "pn-shake"
      )}
    >
      {VEG_TYPES.map((opt, i) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            style={{ animationDelay: `${i * 30}ms` }}
            className={cx(
              "pn-chip group/veg relative flex min-h-[60px] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 px-2 py-2.5 text-center transition-all duration-200 active:scale-[0.97]",
              active
                ? cx("shadow-[0_8px_22px_-14px_rgba(15,23,42,.4)]", opt.ring)
                : "border-slate-200 bg-white text-slate-600 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50"
            )}
          >
            <span
              aria-hidden="true"
              className={cx(
                "relative grid h-5 w-5 place-items-center rounded-full transition-all duration-200",
                active ? "bg-white/95 ring-1 ring-inset ring-current" : opt.dot
              )}
            >
              {active && (
                <IconCheck className="h-3 w-3" />
              )}
            </span>
            <span className="text-[10.5px] font-bold tracking-tight sm:text-[11px]">
              {opt.label}
            </span>

            {active && (
              <span
                aria-hidden="true"
                className={cx(
                  "absolute -right-1 -top-1 h-3 w-3 rounded-full ring-2 ring-white",
                  opt.dot
                )}
              />
            )}
          </button>
        );
      })}
    </div>
  );
});

/* =========================================================
   NUTRITION FACTS ROW
========================================================= */
const NutritionFactsRow = memo(function NutritionFactsRow({
  index, row, onChange, onRemove, disabled, canRemove,
}) {
  const [key, setKey] = useState(row?.key ?? "");
  const [val, setVal] = useState(
    row?.value === undefined || row?.value === null ? "" : String(row.value)
  );

  useEffect(() => {
    setKey(row?.key ?? "");
    setVal(
      row?.value === undefined || row?.value === null ? "" : String(row.value)
    );
  }, [row?.key, row?.value]);

  const commitKey = () => onChange(index, "key", key.trim());

  const commitVal = () => {
    const trimmed = val.trim();
    if (trimmed === "") {
      onChange(index, "value", "");
      return;
    }
    /* Preserve number type if user typed pure digits */
    const asNum = Number(trimmed);
    if (/^-?\d+(\.\d+)?$/.test(trimmed) && Number.isFinite(asNum)) {
      onChange(index, "value", asNum);
    } else {
      onChange(index, "value", trimmed);
    }
  };

  return (
    <div
      style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}
      className="pn-slide-in grid grid-cols-1 gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-2.5 sm:grid-cols-[1fr_1fr_auto] sm:items-start sm:gap-2.5"
    >
      <div className="relative">
        <input
          type="text"
          value={key}
          disabled={disabled}
          placeholder="e.g. Protein"
          maxLength={LIMITS.nutritionData.keyMax}
          onChange={(e) => setKey(e.target.value)}
          onBlur={commitKey}
          className={cx(BASE_INPUT, "min-h-[42px] py-2 text-[13px] sm:text-[13.5px]", INPUT_OK)}
        />
      </div>
      <div className="relative">
        <input
          type="text"
          value={val}
          disabled={disabled}
          placeholder="e.g. 12 or 12 g"
          maxLength={LIMITS.nutritionData.stringMax}
          onChange={(e) => setVal(e.target.value)}
          onBlur={commitVal}
          className={cx(BASE_INPUT, "min-h-[42px] py-2 text-[13px] sm:text-[13.5px]", INPUT_OK)}
        />
      </div>
      <button
        type="button"
        onClick={() => onRemove(index)}
        disabled={disabled || !canRemove}
        aria-label={`Remove fact ${index + 1}`}
        className={cx(
          "grid h-[42px] w-[42px] shrink-0 place-items-center self-start rounded-2xl border transition active:scale-95",
          disabled || !canRemove
            ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300"
            : "border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
        )}
      >
        <IconTrash className="h-4 w-4" />
      </button>
    </div>
  );
});

/* =========================================================
   TOP ACTION BAR  — desktop
========================================================= */
const TopActionBar = memo(function TopActionBar({
  dirty, saving, errorCount, showAllErrors, hasContent,
  onSave, onCancel, onReset,
  disabled, completion = 0,
}) {
  const handleSave = useCallback(() => {
    if (saving || disabled || !hasContent || errorCount > 0) return;
    onSave?.();
  }, [saving, disabled, hasContent, errorCount, onSave]);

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
  const canSave = hasContent && errorCount === 0;

  return (
    <div
      className={cx(
        "pn-glass sticky top-2 z-30 mb-4 hidden rounded-2xl border px-5 py-3 shadow-[0_14px_40px_-20px_rgba(15,23,42,.18)] lg:block",
        hasBlockers
          ? "border-rose-200"
          : dirty
            ? "border-amber-200"
            : "border-slate-200/80"
      )}
      role="region"
      aria-label="Nutrition actions"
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
                  ? "Unsaved nutrition info"
                  : "All nutrition info saved"}
            </p>
            <p className="truncate text-[11px] font-medium text-slate-500">
              {hasBlockers
                ? "Fix the highlighted fields, then save."
                : !hasContent
                  ? "Add at least one field to enable save."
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
            disabled={saving || disabled || !canSave}
            title={!hasContent ? "Add at least one field first" : undefined}
            className={cx(
              "inline-flex h-11 min-w-[9rem] items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-bold text-white shadow-lg transition-all duration-150",
              saving || disabled || !canSave
                ? "cursor-not-allowed bg-slate-300 shadow-none"
                : "bg-gradient-to-r from-emerald-500 to-emerald-600 shadow-emerald-500/30 hover:from-emerald-600 hover:to-emerald-700 hover:shadow-emerald-500/40 active:scale-[.98]"
            )}
            aria-busy={saving || undefined}
          >
            {saving ? (
              <IconLoader className="pn-spin h-4 w-4" />
            ) : (
              <IconSave className="h-4 w-4" />
            )}
            <span>{saving ? "Saving…" : "Save nutrition"}</span>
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
  dirty, saving, errorCount, showAllErrors, hasContent,
  onSave, onCancel, disabled, completion = 0,
}) {
  const handleSave = useCallback(() => {
    if (saving || disabled || !hasContent || errorCount > 0) return;
    onSave?.();
  }, [saving, disabled, hasContent, errorCount, onSave]);

  const handleCancel = useCallback(() => {
    if (saving || disabled) return;
    onCancel?.();
  }, [saving, disabled, onCancel]);

  const hasBlockers = errorCount > 0 && showAllErrors;
  const canSave = hasContent && errorCount === 0;

  return (
    <div
      className="pn-dock-in pn-glass pn-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 px-3 pt-3 lg:hidden"
      role="region"
      aria-label="Nutrition actions"
    >
      <div className="mb-2.5 flex items-center gap-3">
        <ProgressRing value={completion} size={36} />
        <div className="min-w-0 flex-1">
          {hasBlockers ? (
            <p className="truncate text-[12px] font-bold text-rose-700">
              {errorCount} issue{errorCount > 1 ? "s" : ""} to fix
            </p>
          ) : !hasContent ? (
            <p className="truncate text-[12px] font-bold text-amber-700">
              Add at least one field
            </p>
          ) : dirty ? (
            <p className="truncate text-[12px] font-bold text-slate-700">
              Unsaved nutrition info
            </p>
          ) : (
            <p className="truncate text-[12px] font-bold text-emerald-700">
              All nutrition info saved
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
          disabled={saving || disabled || !canSave}
          className={cx(
            "inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-[12.5px] font-bold text-white shadow-lg transition-all duration-150",
            saving || disabled || !canSave
              ? "cursor-not-allowed bg-slate-300 shadow-none"
              : "bg-gradient-to-r from-emerald-500 to-emerald-600 shadow-emerald-500/30 hover:from-emerald-600 hover:to-emerald-700 active:scale-[.98]"
          )}
          aria-busy={saving || undefined}
        >
          {saving ? <IconLoader className="pn-spin h-4 w-4" /> : <IconSave className="h-4 w-4" />}
          <span>{saving ? "Saving…" : "Save nutrition"}</span>
        </button>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */
export default function ProductNutrition({
  value = {},
  onChange,
  productType = "",
  disabled = false,
  showAllErrors = false,

  /* Save / cancel API */
  onSave,
  onCancel,
  onReset,
  saving = false,
  dirty: dirtyProp,
}) {
  useNutritionStyles();

  const [touched, setTouched] = useState({});
  const [internalDirty, setInternalDirty] = useState(false);

  /* Always-fresh value ref — kills stale closures */
  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);

  /* Baseline for reset / cancel */
  const baselineRef = useRef(value);

  /* ------------------------------------------------------
     ROWS (array-form editor view)
  ------------------------------------------------------ */
  const rows = useMemo(() => {
    const nd = value.nutritionData;
    if (Array.isArray(nd)) return nd;
    /* Convert model object → array of rows for editing */
    if (nd && typeof nd === "object") {
      return Object.entries(nd).map(([key, val]) => ({ key, value: val }));
    }
    return [];
  }, [value.nutritionData]);

  const errors = useMemo(() => validateNutrition({ ...value, nutritionData: rows }), [value, rows]);
  const errorCount = useMemo(() => Object.keys(errors).length, [errors]);
  const anyFilled = useMemo(
    () => hasAtLeastOneNutritionField({ ...value, nutritionData: rows }),
    [value, rows]
  );

  const visible = useCallback(
    (field) => (touched[field] || showAllErrors) && errors[field],
    [touched, showAllErrors, errors]
  );

  const isValid = useCallback(
    (field) => {
      const v = value[field];
      const has = v !== undefined && v !== null && String(v).trim() !== "";
      return has && !errors[field];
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
     ROW HANDLERS
  ------------------------------------------------------ */
  const addRow = useCallback(() => {
    if (rows.length >= LIMITS.nutritionData.maxFields) return;
    set({ nutritionData: [...rows, { key: "", value: "" }] });
  }, [rows, set]);

  const removeRow = useCallback(
    (index) => {
      set({ nutritionData: rows.filter((_, i) => i !== index) });
    },
    [rows, set]
  );

  const updateRow = useCallback(
    (index, key, val) => {
      const next = rows.slice();
      next[index] = { ...(next[index] ?? {}), [key]: val };
      set({ nutritionData: next });
    },
    [rows, set]
  );

  /* ------------------------------------------------------
     COMPLETION
  ------------------------------------------------------ */
  const completion = useMemo(() => {
    const fields = [
      "vegType",
      "ingredients",
      "allergens",
      "servingSize",
      "netQuantity",
      "batchNumber",
      "fssaiLicense",
      "storageInstructions",
    ];
    let filled = 0;
    const total = fields.length + 1; // + nutritionData bucket
    for (const f of fields) {
      const v = value[f];
      if (v !== undefined && v !== null && String(v).trim() !== "") filled += 1;
    }
    if (rows.some((r) => r.key && r.value)) filled += 1;
    return Math.round((filled / total) * 100);
  }, [value, rows]);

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
    if (errorCount > 0 || !anyFilled) return;
    /* Emit in model shape — object form, not array */
    const modelValue = toModelShape({ ...valueRef.current, nutritionData: rows });
    if (typeof onSave === "function") {
      const saved = await onSave({ value: modelValue, raw: valueRef.current });
      if (saved === false) return;
      baselineRef.current = { ...valueRef.current };
      if (typeof dirtyProp !== "boolean") setInternalDirty(false);
      return;
    }
    baselineRef.current = valueRef.current;
    setInternalDirty(false);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("sjr:product-nutrition:saved", { detail: { value: modelValue } })
      );
    }
  }, [onSave, errorCount, anyFilled, rows, dirtyProp]);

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
     CATEGORY AWARENESS
  ------------------------------------------------------ */
  const isFood = FOOD_TYPES.has(productType);
  const isNutritionApplicable = productType === NUTRITION_APPLICABLE_TYPE;

  /* ------------------------------------------------------
     RENDER
  ------------------------------------------------------ */
  return (
    <section
      aria-labelledby="product-nutrition-heading"
      className="pn-fade-up relative rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,.04)] sm:rounded-3xl"
    >
      {/* Desktop top action bar */}
      <div className="hidden px-5 pt-5 lg:block sm:px-6">
        <TopActionBar
          dirty={isDirty}
          saving={saving}
          errorCount={errorCount}
          showAllErrors={showAllErrors}
          hasContent={anyFilled}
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
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-emerald-300 via-emerald-500 to-emerald-300 bg-[length:200%_100%]"
        />

        <div
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/25"
        >
          <IconLeaf className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-emerald-600">
              Nutrition
            </p>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-slate-500">
              Optional
            </span>
            {isFood && (
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-emerald-700">
                Recommended for food
              </span>
            )}
            {isNutritionApplicable && (
              <span className="rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-emerald-800">
                Applies to FOOD_DAIRY
              </span>
            )}
            {errorCount > 0 && showAllErrors && (
              <span className="pn-pop inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-rose-700">
                <IconAlert className="h-3 w-3" />
                {errorCount} issue{errorCount > 1 ? "s" : ""}
              </span>
            )}
          </div>
          <h2
            id="product-nutrition-heading"
            className="mt-1 text-[15px] font-bold tracking-tight text-slate-900 sm:text-base"
          >
            Nutrition information
          </h2>
          <p className="mt-0.5 max-w-2xl text-[11.5px] font-medium leading-5 text-slate-500 sm:text-[12px]">
            Add nutrition facts, ingredients, and compliance details for food,
            grocery, and pet products. All fields are optional — but if you
            save, at least one field must be filled.
          </p>
        </div>
      </header>

      {/* ===================== STATUS BANNER ===================== */}
      <div className="px-4 pt-4 sm:px-6 sm:pt-5">
        <div
          className={cx(
            "flex items-start gap-3 rounded-2xl border p-3.5 transition-colors duration-300 sm:p-4",
            anyFilled
              ? "border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-white"
              : "border-amber-200 bg-gradient-to-br from-amber-50 via-white to-white"
          )}
        >
          <span
            aria-hidden="true"
            className={cx(
              "grid h-8 w-8 shrink-0 place-items-center rounded-xl",
              anyFilled
                ? "bg-emerald-100 text-emerald-700"
                : "bg-amber-100 text-amber-700"
            )}
          >
            {anyFilled ? (
              <IconCheck className="h-4 w-4" />
            ) : (
              <IconAlert className="h-4 w-4" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p
              className={cx(
                "text-[12.5px] font-bold sm:text-[13px]",
                anyFilled ? "text-emerald-800" : "text-amber-800"
              )}
            >
              {anyFilled
                ? "Nutrition data captured"
                : "Add at least one nutrition field to save"}
            </p>
            <p
              className={cx(
                "mt-0.5 text-[11px] font-medium leading-5 sm:text-[11.5px]",
                anyFilled ? "text-emerald-700/80" : "text-amber-800/80"
              )}
            >
              {anyFilled
                ? "You can add more, or move on to the next section."
                : "Pick any field below — veg type, ingredients, nutrition facts, and more."}
            </p>
          </div>
        </div>
      </div>

      {/* ===================== BODY ===================== */}
      <div className="space-y-5 px-4 py-5 pb-32 sm:space-y-6 sm:px-6 sm:py-6 lg:pb-6">
        {/* GROUP A · FOOD IDENTITY */}
        <div>
          <h3 className="mb-3 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
            Food identity
          </h3>

          <Field
            id="pn-veg-type"
            label="Veg type"
            error={errors.vegType}
            show={!!visible("vegType")}
            hint="Required for food products"
            className="lg:col-span-3"
            valid={isValid("vegType")}
          >
            <VegTypeChips
              value={value.vegType ?? ""}
              onChange={(v) => {
                set({ vegType: v });
                markTouched("vegType");
              }}
              disabled={disabled}
              hasError={!!visible("vegType")}
            />
          </Field>
        </div>

        {/* GROUP B · INGREDIENTS & ALLERGENS */}
        <div>
          <h3 className="mb-3 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
            Ingredients & allergens
          </h3>

          <div className="grid grid-cols-1 gap-x-4 gap-y-3 lg:grid-cols-2">
            <Field
              id="pn-ingredients"
              label="Ingredients"
              error={errors.ingredients}
              show={!!visible("ingredients")}
              hint="List ingredients in descending order."
              valid={isValid("ingredients")}
              action={
                <Counter
                  value={value.ingredients}
                  max={LIMITS.ingredients.max}
                  min={LIMITS.ingredients.min}
                />
              }
            >
              <textarea
                id="pn-ingredients"
                rows={4}
                value={value.ingredients ?? ""}
                disabled={disabled}
                maxLength={LIMITS.ingredients.max}
                onChange={(e) => set({ ingredients: e.target.value })}
                onBlur={() => markTouched("ingredients")}
                placeholder="Whole wheat flour, oats, honey, sea salt…"
                aria-invalid={visible("ingredients") ? "true" : undefined}
                aria-describedby={visible("ingredients") ? "pn-ingredients-error" : "pn-ingredients-hint"}
                className={cx(
                  BASE_INPUT,
                  "resize-y leading-relaxed",
                  visible("ingredients") ? INPUT_BAD : INPUT_OK
                )}
              />
            </Field>

            <Field
              id="pn-allergens"
              label="Allergens"
              error={errors.allergens}
              show={!!visible("allergens")}
              hint="Contains / may contain statements."
              valid={isValid("allergens")}
              action={
                <Counter
                  value={value.allergens}
                  max={LIMITS.allergens.max}
                  min={LIMITS.allergens.min}
                />
              }
            >
              <textarea
                id="pn-allergens"
                rows={4}
                value={value.allergens ?? ""}
                disabled={disabled}
                maxLength={LIMITS.allergens.max}
                onChange={(e) => set({ allergens: e.target.value })}
                onBlur={() => markTouched("allergens")}
                placeholder="Contains: milk, wheat, soy. May contain traces of nuts."
                aria-invalid={visible("allergens") ? "true" : undefined}
                aria-describedby={visible("allergens") ? "pn-allergens-error" : "pn-allergens-hint"}
                className={cx(
                  BASE_INPUT,
                  "resize-y leading-relaxed",
                  visible("allergens") ? INPUT_BAD : INPUT_OK
                )}
              />
            </Field>
          </div>
        </div>

        {/* GROUP C · SERVING & PACK */}
        <div>
          <h3 className="mb-3 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
            Serving & pack
          </h3>

          <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            <Field
              id="pn-serving-size"
              label="Serving size"
              error={errors.servingSize}
              show={!!visible("servingSize")}
              hint="e.g. 30 g, 1 cup"
              valid={isValid("servingSize")}
            >
              <input
                id="pn-serving-size"
                type="text"
                value={value.servingSize ?? ""}
                disabled={disabled}
                maxLength={LIMITS.servingSize.max}
                onChange={(e) => set({ servingSize: e.target.value })}
                onBlur={() => markTouched("servingSize")}
                placeholder="30 g"
                aria-invalid={visible("servingSize") ? "true" : undefined}
                aria-describedby={visible("servingSize") ? "pn-serving-size-error" : "pn-serving-size-hint"}
                className={cx(
                  BASE_INPUT,
                  visible("servingSize") ? INPUT_BAD : INPUT_OK
                )}
              />
            </Field>

            <Field
              id="pn-net-qty"
              label="Net quantity"
              error={errors.netQuantity}
              show={!!visible("netQuantity")}
              hint="e.g. 500 g, 1 L"
              valid={isValid("netQuantity")}
            >
              <input
                id="pn-net-qty"
                type="text"
                value={value.netQuantity ?? ""}
                disabled={disabled}
                maxLength={LIMITS.netQuantity.max}
                onChange={(e) => set({ netQuantity: e.target.value })}
                onBlur={() => markTouched("netQuantity")}
                placeholder="500 g"
                aria-invalid={visible("netQuantity") ? "true" : undefined}
                aria-describedby={visible("netQuantity") ? "pn-net-qty-error" : "pn-net-qty-hint"}
                className={cx(
                  BASE_INPUT,
                  visible("netQuantity") ? INPUT_BAD : INPUT_OK
                )}
              />
            </Field>

            <Field
              id="pn-batch"
              label="Batch number"
              error={errors.batchNumber}
              show={!!visible("batchNumber")}
              hint="Lot / batch identifier"
              valid={isValid("batchNumber")}
            >
              <input
                id="pn-batch"
                type="text"
                value={value.batchNumber ?? ""}
                disabled={disabled}
                maxLength={LIMITS.batchNumber.max}
                onChange={(e) => set({ batchNumber: e.target.value })}
                onBlur={() => markTouched("batchNumber")}
                placeholder="BATCH-2024-08"
                aria-invalid={visible("batchNumber") ? "true" : undefined}
                aria-describedby={visible("batchNumber") ? "pn-batch-error" : "pn-batch-hint"}
                className={cx(
                  BASE_INPUT,
                  "font-mono",
                  visible("batchNumber") ? INPUT_BAD : INPUT_OK
                )}
              />
            </Field>

            <Field
              id="pn-fssai"
              label="FSSAI licence"
              error={errors.fssaiLicense}
              show={!!visible("fssaiLicense")}
              hint="Format: A–Z, 0–9, . / _ -"
              className="sm:col-span-2 lg:col-span-3"
              valid={isValid("fssaiLicense")}
            >
              <input
                id="pn-fssai"
                type="text"
                value={value.fssaiLicense ?? ""}
                disabled={disabled}
                maxLength={LIMITS.fssaiLicense.max}
                onChange={(e) => set({ fssaiLicense: e.target.value.toUpperCase() })}
                onBlur={() => markTouched("fssaiLicense")}
                placeholder="10012345678901"
                aria-invalid={visible("fssaiLicense") ? "true" : undefined}
                aria-describedby={visible("fssaiLicense") ? "pn-fssai-error" : "pn-fssai-hint"}
                className={cx(
                  BASE_INPUT,
                  "font-mono uppercase tracking-wide",
                  visible("fssaiLicense") ? INPUT_BAD : INPUT_OK
                )}
              />
            </Field>
          </div>
        </div>

        {/* GROUP D · NUTRITION FACTS */}
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
                Nutrition facts
              </h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black tabular-nums text-slate-500">
                {rows.length}/{LIMITS.nutritionData.maxFields}
              </span>
            </div>

            <button
              type="button"
              onClick={addRow}
              disabled={disabled || rows.length >= LIMITS.nutritionData.maxFields}
              className={cx(
                "group inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-[12px] font-bold transition active:scale-95",
                disabled || rows.length >= LIMITS.nutritionData.maxFields
                  ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300"
                  : "border-emerald-300 bg-emerald-50 text-emerald-700 hover:border-emerald-400 hover:bg-emerald-100"
              )}
            >
              <IconPlus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
              Add fact
            </button>
          </div>

          {errors.nutritionData && showAllErrors && (
            <p
              role="alert"
              className="pn-pop mb-3 flex items-start gap-1.5 text-[11.5px] font-semibold text-rose-600 sm:text-[12px]"
            >
              <IconAlert className="mt-px h-3.5 w-3.5 shrink-0" />
              <span>{errors.nutritionData}</span>
            </p>
          )}

          {rows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center sm:p-8">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white text-emerald-600 shadow-sm ring-1 ring-inset ring-slate-200">
                <IconChart className="h-6 w-6" />
              </div>
              <p className="mt-3 text-[13px] font-bold text-slate-700">
                No nutrition facts yet
              </p>
              <p className="mt-1 text-[11.5px] font-medium leading-5 text-slate-500">
                Add key/value pairs like <b>Protein: 12 g</b> or{" "}
                <b>Energy: 240 kcal</b>.
              </p>
              <button
                type="button"
                onClick={addRow}
                disabled={disabled}
                className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-4 text-[12px] font-bold text-white shadow-lg shadow-emerald-500/25 transition hover:-translate-y-0.5 hover:from-emerald-600 hover:to-emerald-700 active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <IconPlus className="h-4 w-4" />
                Add your first fact
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {/* Column labels (desktop) */}
              <div className="hidden grid-cols-[1fr_1fr_auto] gap-2.5 px-2.5 sm:grid">
                <span className="text-[10px] font-black uppercase tracking-wide text-slate-400">
                  Nutrient
                </span>
                <span className="text-[10px] font-black uppercase tracking-wide text-slate-400">
                  Amount
                </span>
                <span className="w-[42px]" />
              </div>

              {rows.map((row, index) => (
                <NutritionFactsRow
                  key={index}
                  index={index}
                  row={row}
                  onChange={updateRow}
                  onRemove={removeRow}
                  disabled={disabled}
                  canRemove={rows.length > 1}
                />
              ))}
            </div>
          )}
        </div>

        {/* GROUP E · STORAGE */}
        <div>
          <h3 className="mb-3 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
            Storage instructions
          </h3>

          <Field
            id="pn-storage"
            label="Storage instructions"
            error={errors.storageInstructions}
            show={!!visible("storageInstructions")}
            hint="How to store before and after opening."
            valid={isValid("storageInstructions")}
            action={
              <Counter
                value={value.storageInstructions}
                max={LIMITS.storageInstructions.max}
                min={LIMITS.storageInstructions.min}
              />
            }
          >
            <textarea
              id="pn-storage"
              rows={3}
              value={value.storageInstructions ?? ""}
              disabled={disabled}
              maxLength={LIMITS.storageInstructions.max}
              onChange={(e) => set({ storageInstructions: e.target.value })}
              onBlur={() => markTouched("storageInstructions")}
              placeholder="Store in a cool, dry place. Keep away from direct sunlight."
              aria-invalid={visible("storageInstructions") ? "true" : undefined}
              aria-describedby={visible("storageInstructions") ? "pn-storage-error" : "pn-storage-hint"}
              className={cx(
                BASE_INPUT,
                "resize-y leading-relaxed",
                visible("storageInstructions") ? INPUT_BAD : INPUT_OK
              )}
            />
          </Field>
        </div>

        {/* FOOT NOTE */}
        <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
          <span
            aria-hidden="true"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-emerald-700 ring-1 ring-inset ring-slate-200"
          >
            <IconInfo className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[11.5px] font-bold text-slate-700 sm:text-[12px]">
              This section is optional
            </p>
            <p className="mt-0.5 text-[11px] font-medium leading-5 text-slate-500 sm:text-[11.5px]">
              As long as at least one field is filled, you can save. Nutrition
              facts support both numbers (like <code>12</code>) and units
              (like <code>12 g</code>) in the same value field.
            </p>
          </div>
        </div>
      </div>

      {/* Mobile floating dock */}
      <MobileDock
        dirty={isDirty}
        saving={saving}
        errorCount={errorCount}
        showAllErrors={showAllErrors}
        hasContent={anyFilled}
        onSave={handleSave}
        onCancel={handleCancel}
        disabled={disabled}
        completion={completion}
      />
    </section>
  );
}