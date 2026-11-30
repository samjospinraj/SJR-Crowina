import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/* =========================================================
   SJR CROWNIA — PRODUCT COMPLIANCE · v4 (2026)
   FILE: src/components/seller/product/ProductCompliance.jsx

   BACKEND CONTRACT
   ---------------------------------------------------------
   Model : models/seller/product/ProductCompliance.js
   Ctrl  : controllers/seller/product/productComplianceController.js

   OPTIONAL FIELDS
     certifications        ARRAY ≤ 20 · { name, number } · 2..120 each
                           UNIQUE BY (name, number) case-insensitive
     bis / isi / ce / rohs / fssai   2..120
     countryOfOrigin                 2..100
     manufacturer / importer         2..180
     license                         2..120
     regulatoryInformation           2..5000
     safetyInformation               2..5000

   UI-ONLY
     • `_id` on certification rows — used as React key, stripped
       before emitting to the parent.
     • All animations respect prefers-reduced-motion.
========================================================= */

/* ---------------------------------------------------------
   LIMITS (mirrors backend)
--------------------------------------------------------- */
const LIMITS = Object.freeze({
  maxCertifications: 20,
  certName:   { min: 2, max: 120 },
  certNumber: { min: 2, max: 120 },
  bis:        { min: 2, max: 120 },
  isi:        { min: 2, max: 120 },
  ce:         { min: 2, max: 120 },
  rohs:       { min: 2, max: 120 },
  fssai:      { min: 2, max: 120 },
  countryOfOrigin:       { min: 2, max: 100 },
  manufacturer:          { min: 2, max: 180 },
  importer:              { min: 2, max: 180 },
  license:               { min: 2, max: 120 },
  regulatoryInformation: { min: 2, max: 5000 },
  safetyInformation:     { min: 2, max: 5000 },
});

const CODE_FIELDS = Object.freeze([
  "bis", "isi", "ce", "rohs", "fssai", "license",
]);

/* Control chars — allow \t \n \r for multiline textareas */
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

const FOOD_TYPES = new Set(["FOOD_DAIRY", "GROCERY", "PET"]);
const ELECTRONICS_TYPES = new Set([
  "ELECTRONICS", "MOBILES", "DIGITAL", "AUTOMOTIVE",
]);

/* ---------------------------------------------------------
   UTILITIES
--------------------------------------------------------- */
let seq = 0;
const uid = () =>
  `pc_${Date.now().toString(36)}_${(seq++).toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;

const cx = (...a) => a.filter(Boolean).join(" ");

const str = (v) => (v === undefined || v === null ? "" : String(v));
const trim = (v) => str(v).trim();
const has = (v) => trim(v) !== "";

/* Strip client-only `_id` so we never send it to the API */
function toPayload(value) {
  const { certifications, ...rest } = value || {};
  return {
    ...rest,
    ...(Array.isArray(certifications)
      ? {
          certifications: certifications.map((c) => ({
            name: trim(c?.name),
            number: trim(c?.number),
          })),
        }
      : {}),
  };
}

/* ---------------------------------------------------------
   VALIDATOR — mirrors controller
--------------------------------------------------------- */
export function validateCompliance(v = {}) {
  const errors = { items: {}, root: null };
  const certs = Array.isArray(v.certifications) ? v.certifications : [];

  if (certs.length > LIMITS.maxCertifications) {
    errors.root = `You can add up to ${LIMITS.maxCertifications} certifications.`;
  } else {
    const seen = new Map(); // "name::number" lowercase → index
    certs.forEach((c, i) => {
      const row = c ?? {};
      const rowErrors = {};

      /* ---- name ---- */
      const name = trim(row.name);
      if (!name) {
        rowErrors.name = "Name is required.";
      } else if (CONTROL_RE.test(name)) {
        rowErrors.name = "Contains invalid characters.";
      } else if (name.length < LIMITS.certName.min) {
        rowErrors.name = `At least ${LIMITS.certName.min} characters.`;
      } else if (name.length > LIMITS.certName.max) {
        rowErrors.name = `Max ${LIMITS.certName.max} characters.`;
      }

      /* ---- number ---- */
      const number = trim(row.number);
      if (!number) {
        rowErrors.number = "Number is required.";
      } else if (CONTROL_RE.test(number)) {
        rowErrors.number = "Contains invalid characters.";
      } else if (number.length < LIMITS.certNumber.min) {
        rowErrors.number = `At least ${LIMITS.certNumber.min} characters.`;
      } else if (number.length > LIMITS.certNumber.max) {
        rowErrors.number = `Max ${LIMITS.certNumber.max} characters.`;
      }

      /* ---- duplicate (name::number, case-insensitive) ---- */
      if (!rowErrors.name && !rowErrors.number) {
        const key = `${name.toLowerCase()}::${number.toLowerCase()}`;
        if (seen.has(key)) {
          rowErrors.name = `Duplicate of certification ${seen.get(key) + 1}.`;
        } else {
          seen.set(key, i);
        }
      }

      if (Object.keys(rowErrors).length > 0) {
        errors.items[i] = rowErrors;
      }
    });
  }

  const checkStr = (field, label, limits) => {
    const s = trim(v[field]);
    if (!s) return;
    if (CONTROL_RE.test(s)) {
      errors[field] = `${label} contains invalid characters.`;
    } else if (s.length < limits.min) {
      errors[field] = `At least ${limits.min} characters.`;
    } else if (s.length > limits.max) {
      errors[field] = `Max ${limits.max} characters.`;
    }
  };

  checkStr("bis", "BIS code", LIMITS.bis);
  checkStr("isi", "ISI code", LIMITS.isi);
  checkStr("ce", "CE code", LIMITS.ce);
  checkStr("rohs", "RoHS code", LIMITS.rohs);
  checkStr("fssai", "FSSAI number", LIMITS.fssai);
  checkStr("countryOfOrigin", "Country of origin", LIMITS.countryOfOrigin);
  checkStr("manufacturer", "Manufacturer", LIMITS.manufacturer);
  checkStr("importer", "Importer", LIMITS.importer);
  checkStr("license", "Licence", LIMITS.license);
  checkStr("regulatoryInformation", "Regulatory information", LIMITS.regulatoryInformation);
  checkStr("safetyInformation", "Safety information", LIMITS.safetyInformation);

  return errors;
}

/* ---------------------------------------------------------
   MOTION CSS — 2026 micro-interactions
--------------------------------------------------------- */
const MOTION_CSS = `
@keyframes pc-fade-up{from{opacity:0;transform:translate3d(0,14px,0)}to{opacity:1;transform:none}}
@keyframes pc-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.05)}100%{opacity:1;transform:scale(1)}}
@keyframes pc-slide-in{from{opacity:0;transform:translate3d(0,-6px,0)}to{opacity:1;transform:none}}
@keyframes pc-spin{to{transform:rotate(360deg)}}
@keyframes pc-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
@keyframes pc-breathe{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes pc-dock-in{from{opacity:0;transform:translateY(100%)}to{opacity:1;transform:translateY(0)}}
@keyframes pc-ribbon{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes pc-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}

.pc-fade-up{animation:pc-fade-up .45s cubic-bezier(.16,1,.3,1) both}
.pc-pop{animation:pc-pop .25s cubic-bezier(.16,1,.3,1) both}
.pc-slide-in{animation:pc-slide-in .28s cubic-bezier(.16,1,.3,1) both}
.pc-spin{animation:pc-spin .9s linear infinite}
.pc-shake{animation:pc-shake .35s ease-in-out}
.pc-breathe{animation:pc-breathe 2.4s ease-in-out infinite}
.pc-dock-in{animation:pc-dock-in .4s cubic-bezier(.16,1,.3,1) both}
.pc-ribbon{background-size:200% 100%;animation:pc-ribbon 7s ease-in-out infinite}
.pc-float{animation:pc-float 4s ease-in-out infinite}

.pc-glass{
  background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(255,255,255,.82));
  backdrop-filter:blur(18px) saturate(180%);
  -webkit-backdrop-filter:blur(18px) saturate(180%);
}
.pc-safe-bottom{padding-bottom:max(env(safe-area-inset-bottom), .5rem)}

@media (prefers-reduced-motion: reduce){
  .pc-fade-up,.pc-pop,.pc-slide-in,.pc-spin,.pc-shake,.pc-breathe,
  .pc-dock-in,.pc-ribbon,.pc-float{animation:none!important}
  *{transition-duration:.01ms!important}
}
`;

const STYLE_ID = "sjr-product-compliance-v4";
let styleInjected = false;

function useComplianceStyles() {
  useEffect(() => {
    if (styleInjected || typeof document === "undefined") return;
    if (document.getElementById(STYLE_ID)) {
      styleInjected = true;
      return;
    }
    const el = document.createElement("style");
    el.id = STYLE_ID;
    el.textContent = MOTION_CSS;
    document.head.appendChild(el);
    styleInjected = true;
  }, []);
}

/* ---------------------------------------------------------
   INPUT STYLES
--------------------------------------------------------- */
const BASE_INPUT =
  "peer block w-full min-w-0 rounded-2xl border bg-white px-4 py-3 text-sm text-slate-900 outline-none transition-all duration-200 placeholder:text-slate-400 hover:border-slate-300 focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400";

const INPUT_OK =
  "border-slate-200/80 shadow-[0_1px_0_rgba(255,255,255,.8)_inset,0_1px_2px_rgba(15,23,42,.03)] focus:border-indigo-400 focus:ring-indigo-500/10";

const INPUT_BAD =
  "border-rose-300 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/10";

/* ---------------------------------------------------------
   ICONS
--------------------------------------------------------- */
const IconAlert = memo((p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm0-13a1 1 0 011 1v4a1 1 0 11-2 0V6a1 1 0 011-1zm0 9a1.25 1.25 0 100-2.5A1.25 1.25 0 0010 14z" clipRule="evenodd" />
  </svg>
));

const IconShield = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M12 3l7 3v6c0 4.5-3 8-7 9-4-1-7-4.5-7-9V6z" />
    <path d="m9 12 2 2 4-4" />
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

const IconPlus = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" {...p}>
    <path d="M10 4v12M4 10h12" />
  </svg>
));

const IconTrash = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M3.5 5.5h13M8 3.5h4M6 5.5l.7 10a1.5 1.5 0 001.5 1.4h3.6a1.5 1.5 0 001.5-1.4l.7-10" />
  </svg>
));

const IconDuplicate = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <rect x="7" y="7" width="10" height="10" rx="2" />
    <path d="M13 7V5a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2" />
  </svg>
));

const IconUp = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M5 12l5-5 5 5" />
  </svg>
));

const IconDown = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M5 8l5 5 5-5" />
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

const IconAward = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <circle cx="12" cy="9" r="5" />
    <path d="M8.5 13.5 7 21l5-2.5L17 21l-1.5-7.5" />
  </svg>
));

/* ---------------------------------------------------------
   PROGRESS RING
--------------------------------------------------------- */
const ProgressRing = memo(function ProgressRing({ value = 0, size = 44 }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, value));
  const done = clamped >= 100;

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      aria-label={`Completion ${clamped}%`}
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

/* ---------------------------------------------------------
   FIELD SHELL
--------------------------------------------------------- */
const Field = memo(function Field({
  id, label, hint, error, show, className, delay = 0,
  action, valid, children,
}) {
  return (
    <div
      className={cx("pc-fade-up group min-w-0", className)}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <label
          htmlFor={id}
          className="flex min-w-0 items-center gap-2 text-[12.5px] font-semibold tracking-tight text-slate-700 transition-colors duration-200 group-focus-within:text-indigo-700 sm:text-[13px]"
        >
          <span className="truncate">{label}</span>
          {valid && !show && (
            <span className="pc-pop grid h-4 w-4 shrink-0 place-items-center rounded-full bg-emerald-500 text-white">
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
            className="pc-pop flex items-start gap-1.5 text-[11.5px] font-medium leading-tight text-rose-600 sm:text-[12px]"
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

/* ---------------------------------------------------------
   COUNTER
--------------------------------------------------------- */
const Counter = memo(function Counter({ value = "", min, max }) {
  const len = trim(value).length;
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

/* ---------------------------------------------------------
   ICON BUTTON
--------------------------------------------------------- */
const IconButton = memo(function IconButton({
  label, onClick, disabled, tone = "slate", children,
}) {
  const tones = {
    slate: "border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700",
    rose:  "border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cx(
        "grid h-8 w-8 shrink-0 place-items-center rounded-xl border transition active:scale-95",
        disabled
          ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300"
          : tones[tone] || tones.slate
      )}
    >
      {children}
    </button>
  );
});

/* ---------------------------------------------------------
   CERTIFICATION ROW
--------------------------------------------------------- */
const CertificationRow = memo(function CertificationRow({
  cert, index, total, rowErrors = {}, touched = {}, disabled,
  onChange, onRemove, onDuplicate, onMove, onBlurField,
}) {
  const showErr = useCallback(
    (field) => touched[`${index}.${field}`] && rowErrors[field],
    [touched, index, rowErrors]
  );

  const setField = (field, value) => onChange(index, field, value);

  return (
    <div
      style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}
      className="pc-slide-in relative min-w-0 rounded-2xl border border-slate-200/80 bg-white p-3 transition-shadow duration-200 hover:shadow-[0_8px_24px_-20px_rgba(15,23,42,.4)] sm:p-3.5"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-slate-500">
          <IconAward className="h-3 w-3" />
          Certification {index + 1}
        </span>

        <div className="flex items-center gap-1">
          <IconButton
            label="Move up"
            disabled={disabled || index === 0}
            onClick={() => onMove(index, -1)}
          >
            <IconUp className="h-4 w-4" />
          </IconButton>
          <IconButton
            label="Move down"
            disabled={disabled || index === total - 1}
            onClick={() => onMove(index, 1)}
          >
            <IconDown className="h-4 w-4" />
          </IconButton>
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <label className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-400">
            Name *
          </label>
          <input
            type="text"
            value={cert.name ?? ""}
            disabled={disabled}
            maxLength={LIMITS.certName.max}
            onChange={(e) => setField("name", e.target.value)}
            onBlur={() => onBlurField(index, "name")}
            placeholder="e.g. ISO 9001"
            aria-invalid={showErr("name") ? "true" : undefined}
            className={cx(
              BASE_INPUT,
              "min-h-[42px] py-2 text-[13px] font-semibold",
              showErr("name") ? INPUT_BAD : INPUT_OK
            )}
          />
          {showErr("name") && (
            <p className="pc-pop mt-1 flex items-start gap-1 text-[10.5px] font-medium text-rose-600">
              <IconAlert className="mt-px h-3 w-3 shrink-0" />
              <span>{rowErrors.name}</span>
            </p>
          )}
        </div>

        <div className="min-w-0">
          <label className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-400">
            Number *
          </label>
          <input
            type="text"
            value={cert.number ?? ""}
            disabled={disabled}
            maxLength={LIMITS.certNumber.max}
            onChange={(e) => setField("number", e.target.value)}
            onBlur={() => onBlurField(index, "number")}
            placeholder="e.g. IN-9001-2024-001"
            aria-invalid={showErr("number") ? "true" : undefined}
            className={cx(
              BASE_INPUT,
              "min-h-[42px] py-2 font-mono text-[13px]",
              showErr("number") ? INPUT_BAD : INPUT_OK
            )}
          />
          {showErr("number") && (
            <p className="pc-pop mt-1 flex items-start gap-1 text-[10.5px] font-medium text-rose-600">
              <IconAlert className="mt-px h-3 w-3 shrink-0" />
              <span>{rowErrors.number}</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
});

/* ---------------------------------------------------------
   TOP ACTION BAR (md+)
--------------------------------------------------------- */
const TopActionBar = memo(function TopActionBar({
  dirty, saving, errorCount, showAllErrors,
  onSave, onCancel, onReset, disabled, completion = 0,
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
        "pc-glass sticky top-2 z-40 hidden rounded-2xl border px-3 py-2.5 shadow-[0_14px_40px_-20px_rgba(15,23,42,.25)] md:block sm:px-4 lg:px-5 lg:py-3",
        hasBlockers
          ? "border-rose-200"
          : dirty
            ? "border-amber-200"
            : "border-slate-200/80"
      )}
      role="region"
      aria-label="Compliance actions"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 lg:gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 lg:gap-3">
          <ProgressRing value={completion} size={36} />
          <div className="min-w-0">
            <p className={cx(
              "truncate text-[12px] font-bold lg:text-[13px]",
              hasBlockers ? "text-rose-700" : dirty ? "text-slate-800" : "text-emerald-700"
            )}>
              {hasBlockers
                ? `${errorCount} issue${errorCount > 1 ? "s" : ""} to fix`
                : dirty
                  ? "Unsaved changes"
                  : "All saved"}
            </p>
            <p className="hidden truncate text-[11px] font-medium text-slate-500 sm:block">
              {hasBlockers
                ? "Fix the highlighted fields, then save."
                : dirty
                  ? "Save to keep your changes."
                  : "You can safely move on."}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            disabled={!dirty || saving || disabled}
            aria-label="Reset changes"
            title="Reset"
            className={cx(
              "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-[12.5px] font-bold transition-all duration-150 lg:h-11 lg:px-3.5 lg:text-[13px]",
              !dirty || saving || disabled
                ? "cursor-not-allowed border-slate-200 bg-slate-50/60 text-slate-400"
                : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 active:scale-[.98]"
            )}
          >
            <IconRefresh className="h-4 w-4" />
            <span className="hidden lg:inline">Reset</span>
          </button>

          <button
            type="button"
            onClick={handleCancel}
            disabled={saving || disabled}
            aria-label="Cancel changes"
            className={cx(
              "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-[12.5px] font-bold transition-all duration-150 lg:h-11 lg:px-4 lg:text-[13px]",
              saving || disabled
                ? "cursor-not-allowed border-slate-200 bg-slate-50/60 text-slate-400"
                : "border-slate-300 bg-white text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 active:scale-[.98]"
            )}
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
              "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-[12.5px] font-bold text-white shadow-lg transition-all duration-150 lg:h-11 lg:px-4 lg:text-[13px]",
              saving || disabled || !canSave
                ? "cursor-not-allowed bg-slate-300 shadow-none"
                : "bg-gradient-to-r from-indigo-500 to-violet-600 shadow-indigo-500/30 hover:from-indigo-600 hover:to-violet-700 hover:shadow-indigo-500/40 active:scale-[.98]"
            )}
            aria-busy={saving || undefined}
          >
            {saving ? (
              <IconLoader className="pc-spin h-4 w-4" />
            ) : (
              <IconSave className="h-4 w-4" />
            )}
            <span>{saving ? "Saving…" : "Save"}</span>
            <span className="hidden text-[10px] font-black text-white/70 lg:inline">⌘S</span>
          </button>
        </div>
      </div>
    </div>
  );
});

/* ---------------------------------------------------------
   MOBILE DOCK (below md)
--------------------------------------------------------- */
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
      className="pc-dock-in pc-glass pc-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 px-3 pt-3 md:hidden"
      role="region"
      aria-label="Compliance actions"
    >
      <div className="mb-2.5 flex items-center gap-3">
        <ProgressRing value={completion} size={36} />
        <div className="min-w-0 flex-1">
          {hasBlockers ? (
            <p className="truncate text-[12px] font-bold text-rose-700">
              {errorCount} issue{errorCount > 1 ? "s" : ""} to fix
            </p>
          ) : dirty ? (
            <p className="truncate text-[12px] font-bold text-slate-700">Unsaved changes</p>
          ) : (
            <p className="truncate text-[12px] font-bold text-emerald-700">All saved</p>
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
              : "bg-gradient-to-r from-indigo-500 to-violet-600 shadow-indigo-500/30 hover:from-indigo-600 hover:to-violet-700 active:scale-[.98]"
          )}
          aria-busy={saving || undefined}
        >
          {saving ? <IconLoader className="pc-spin h-4 w-4" /> : <IconSave className="h-4 w-4" />}
          <span>{saving ? "Saving…" : "Save compliance"}</span>
        </button>
      </div>
    </div>
  );
});

/* ---------------------------------------------------------
   MAIN COMPONENT
--------------------------------------------------------- */
export default function ProductCompliance({
  value = {},
  onChange,
  productType = "",
  disabled = false,
  showAllErrors = false,
  onSave,
  onCancel,
  onReset,
  saving = false,
  dirty: dirtyProp,
}) {
  useComplianceStyles();

  const [touched, setTouched] = useState({});
  const [internalDirty, setInternalDirty] = useState(false);

  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);

  const baselineRef = useRef(value);
  const pendingFocusRef = useRef(null);

  /* ---------- STATE ---------- */
  const items = useMemo(
    () => (Array.isArray(value.certifications) ? value.certifications : []),
    [value.certifications]
  );

  const errors = useMemo(
    () => validateCompliance({ ...value, certifications: items }),
    [value, items]
  );

  const errorCount = useMemo(() => {
    const itemErrors = Object.values(errors.items || {}).reduce(
      (a, r) => a + Object.keys(r).length,
      0
    );
    const scalarErrors = Object.keys(errors).filter(
      (k) => k !== "items" && k !== "root"
    ).length;
    return itemErrors + scalarErrors + (errors.root ? 1 : 0);
  }, [errors]);

  const visible = useCallback(
    (field) => (touched[field] || showAllErrors) && errors[field],
    [touched, showAllErrors, errors]
  );

  const isValid = useCallback(
    (field) => has(value[field]) && !errors[field],
    [value, errors]
  );

  const markTouched = useCallback((field) => {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  }, []);

  /* Emits stripped payload so `_id` never reaches the network */
  const set = useCallback(
    (patch) => {
      setInternalDirty(true);
      const merged = { ...valueRef.current, ...patch };
      onChange?.(toPayload(merged));
    },
    [onChange]
  );

  /* ---------- CERT HANDLERS ---------- */
  const setCert = useCallback(
    (index, field, val) => {
      const list = Array.isArray(valueRef.current.certifications)
        ? valueRef.current.certifications
        : [];
      const next = list.slice();
      next[index] = { ...(next[index] ?? {}), [field]: val };
      set({ certifications: next });
    },
    [set]
  );

  const removeCert = useCallback(
    (index) => {
      const list = Array.isArray(valueRef.current.certifications)
        ? valueRef.current.certifications
        : [];
      const next = list.filter((_, i) => i !== index);
      set({ certifications: next });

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
    [set]
  );

  const duplicateCert = useCallback(
    (index) => {
      const list = Array.isArray(valueRef.current.certifications)
        ? valueRef.current.certifications
        : [];
      if (list.length >= LIMITS.maxCertifications) return;
      const src = list[index] ?? {};
      const copy = { ...src, _id: uid() };
      const next = list.slice();
      next.splice(index + 1, 0, copy);
      set({ certifications: next });
    },
    [set]
  );

  const moveCert = useCallback(
    (index, direction) => {
      const list = Array.isArray(valueRef.current.certifications)
        ? valueRef.current.certifications
        : [];
      const target = index + direction;
      if (target < 0 || target >= list.length) return;
      const next = list.slice();
      [next[index], next[target]] = [next[target], next[index]];
      set({ certifications: next });
    },
    [set]
  );

  const addCert = useCallback(() => {
    const list = Array.isArray(valueRef.current.certifications)
      ? valueRef.current.certifications
      : [];
    if (list.length >= LIMITS.maxCertifications) return;
    const newId = uid();
    pendingFocusRef.current = newId;
    set({
      certifications: [...list, { _id: newId, name: "", number: "" }],
    });
  }, [set]);

  useEffect(() => {
    if (!pendingFocusRef.current) return undefined;
    const id = pendingFocusRef.current;
    const raf = requestAnimationFrame(() => {
      const el = document.querySelector(`[data-cert-id="${id}"] input`);
      if (el && typeof el.focus === "function") el.focus();
      pendingFocusRef.current = null;
    });
    return () => cancelAnimationFrame(raf);
  }, [items.length]);

  const markBlur = useCallback((index, field) => {
    setTouched((prev) => ({ ...prev, [`${index}.${field}`]: true }));
  }, []);

  /* ---------- COMPLETION ---------- */
  const completion = useMemo(() => {
    const scalarFields = [
      "bis", "isi", "ce", "rohs", "fssai",
      "countryOfOrigin", "manufacturer", "importer", "license",
      "regulatoryInformation", "safetyInformation",
    ];
    const scalarFilled = scalarFields.filter((f) => has(value[f])).length;
    const certBonus = items.length > 0 ? 1 : 0;
    const total = scalarFields.length + 1;
    return Math.round(((scalarFilled + certBonus) / total) * 100);
  }, [value, items.length]);

  /* ---------- DIRTY ---------- */
  useEffect(() => {
    if (dirtyProp === false) {
      baselineRef.current = value;
      setInternalDirty(false);
    }
  }, [value, dirtyProp]);

  const isDirty = typeof dirtyProp === "boolean" ? dirtyProp : internalDirty;

  /* ---------- SAVE / CANCEL / RESET ---------- */
  const handleSave = useCallback(async () => {
    if (errorCount > 0) return;
    const payload = toPayload(valueRef.current);
    if (typeof onSave === "function") {
      const saved = await onSave({ value: payload });
      if (saved === false) return;
      baselineRef.current = valueRef.current;
      if (typeof dirtyProp !== "boolean") setInternalDirty(false);
      return;
    }
    baselineRef.current = valueRef.current;
    setInternalDirty(false);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("sjr:product-compliance:saved", { detail: { value: payload } })
      );
    }
  }, [onSave, errorCount, dirtyProp]);

  const handleCancel = useCallback(() => {
    if (typeof onCancel === "function") {
      onCancel();
    } else {
      onChange?.(toPayload(baselineRef.current));
      setInternalDirty(false);
    }
    setTouched({});
  }, [onCancel, onChange]);

  const handleReset = useCallback(() => {
    if (typeof onReset === "function") {
      onReset();
    } else {
      onChange?.(toPayload(baselineRef.current));
      setInternalDirty(false);
    }
    setTouched({});
  }, [onReset, onChange]);

  /* ---------- PRODUCT-TYPE HINTS ---------- */
  const showFood = FOOD_TYPES.has(productType);
  const showElectronics = ELECTRONICS_TYPES.has(productType);

  /* ---------- RENDER ---------- */
  return (
    <section
      aria-labelledby="product-compliance-heading"
      className="pc-fade-up relative w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,.04)] sm:rounded-3xl"
    >
      {/* Top action bar — md+ */}
      <div className="px-3 pt-4 sm:px-5 sm:pt-5 md:px-6">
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

      {/* HEADER */}
      <header className="relative flex flex-wrap items-start gap-3 border-b border-slate-100 px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
        <span
          aria-hidden="true"
          className="pc-ribbon pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-indigo-300 via-violet-500 to-indigo-300 bg-[length:200%_100%]"
        />

        <div
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25"
        >
          <IconShield className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-indigo-600">
              Trust
            </p>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-slate-500">
              Optional
            </span>
            {showFood && (
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-emerald-700">
                FSSAI recommended
              </span>
            )}
            {showElectronics && (
              <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-sky-700">
                BIS / CE / RoHS
              </span>
            )}
            {errorCount > 0 && showAllErrors && (
              <span className="pc-pop inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-rose-700">
                <IconAlert className="h-3 w-3" />
                {errorCount} issue{errorCount > 1 ? "s" : ""}
              </span>
            )}
          </div>
          <h2
            id="product-compliance-heading"
            className="mt-1 text-[15px] font-bold tracking-tight text-slate-900 sm:text-base"
          >
            Certifications & regulatory information
          </h2>
          <p className="mt-0.5 max-w-2xl text-[11.5px] font-medium leading-5 text-slate-500 sm:text-[12px]">
            Add any licences, marks or regulatory details that apply. Every
            field is optional — skip anything that doesn't apply.
          </p>
        </div>
      </header>

      {/* BODY */}
      <div className="space-y-5 px-4 py-5 pb-32 sm:space-y-6 sm:px-6 sm:py-6 md:pb-6">
        {/* ============ CERTIFICATIONS ============ */}
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
                Certifications
              </h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black tabular-nums text-slate-500">
                {items.length}/{LIMITS.maxCertifications}
              </span>
            </div>

            <button
              type="button"
              onClick={addCert}
              disabled={disabled || items.length >= LIMITS.maxCertifications}
              className={cx(
                "group inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl border px-3 text-[12px] font-bold transition active:scale-95",
                disabled || items.length >= LIMITS.maxCertifications
                  ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300"
                  : "border-indigo-300 bg-indigo-50 text-indigo-700 hover:border-indigo-400 hover:bg-indigo-100"
              )}
            >
              <IconPlus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
              Add certification
            </button>
          </div>

          {errors.root && showAllErrors && (
            <div className="pc-pop mb-3 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3">
              <IconAlert className="mt-px h-4 w-4 shrink-0 text-rose-600" />
              <p className="text-[11.5px] font-bold text-rose-700">{errors.root}</p>
            </div>
          )}

          {items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-8 text-center">
              <div className="pc-float mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white text-indigo-600 shadow-sm ring-1 ring-inset ring-slate-200">
                <IconAward className="h-6 w-6" />
              </div>
              <p className="mt-3 text-[13px] font-bold text-slate-700">
                No certifications yet
              </p>
              <p className="mt-1 text-[11.5px] font-medium leading-5 text-slate-500">
                Add certification marks (FSSAI, BIS, CE, RoHS, ISO…) with their
                reference number. Optional.
              </p>
              <button
                type="button"
                onClick={addCert}
                disabled={disabled}
                className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 text-[12px] font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:-translate-y-0.5 hover:from-indigo-600 hover:to-violet-700 active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <IconPlus className="h-4 w-4" />
                Add your first certification
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {items.map((cert, index) => (
                <div
                  key={cert._id || cert.id || `cert-${index}`}
                  data-cert-id={cert._id}
                >
                  <CertificationRow
                    cert={cert}
                    index={index}
                    total={items.length}
                    rowErrors={errors.items?.[index] || {}}
                    touched={touched}
                    disabled={disabled}
                    onChange={setCert}
                    onRemove={removeCert}
                    onDuplicate={duplicateCert}
                    onMove={moveCert}
                    onBlurField={markBlur}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ============ COMPLIANCE CODES ============ */}
        <div className="min-w-0">
          <h3 className="mb-3 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
            Compliance marks & codes
          </h3>

          <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { id: "bis", label: "BIS code", hint: "Bureau of Indian Standards", ph: "e.g. CM/L-1234567" },
              { id: "isi", label: "ISI code", hint: "Indian Standards Institution", ph: "e.g. IS 1234" },
              { id: "ce",  label: "CE code",  hint: "European conformity",         ph: "e.g. CE-0456" },
              { id: "rohs", label: "RoHS code", hint: "Hazardous substances compliance", ph: "e.g. ROHS-2024" },
              { id: "fssai", label: "FSSAI licence number", hint: "Required for food & grocery items", ph: "10012345678901" },
              { id: "license", label: "Licence / registration", hint: "Any trade or shop licence", ph: "e.g. GSTIN-22AAAAA0000A1Z5" },
            ].map((f, i) => (
              <Field
                key={f.id}
                id={`pc-${f.id}`}
                label={f.label}
                hint={f.hint}
                error={errors[f.id]}
                show={!!visible(f.id)}
                valid={isValid(f.id)}
                delay={i * 30}
                action={
                  <Counter
                    value={value[f.id]}
                    max={LIMITS[f.id].max}
                    min={LIMITS[f.id].min}
                  />
                }
              >
                <input
                  id={`pc-${f.id}`}
                  type="text"
                  value={value[f.id] ?? ""}
                  disabled={disabled}
                  maxLength={LIMITS[f.id].max}
                  onChange={(e) => set({ [f.id]: e.target.value.toUpperCase() })}
                  onBlur={() => markTouched(f.id)}
                  placeholder={f.ph}
                  aria-invalid={visible(f.id) ? "true" : undefined}
                  aria-describedby={visible(f.id) ? `pc-${f.id}-error` : `pc-${f.id}-hint`}
                  className={cx(
                    BASE_INPUT,
                    "font-mono uppercase tracking-wide",
                    visible(f.id) ? INPUT_BAD : INPUT_OK
                  )}
                />
              </Field>
            ))}
          </div>
        </div>

        {/* ============ ORIGIN & PARTIES ============ */}
        <div className="min-w-0">
          <h3 className="mb-3 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
            Origin & parties
          </h3>

          <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { id: "countryOfOrigin", label: "Country of origin", hint: "Where this product is made.", ph: "e.g. India" },
              { id: "manufacturer",    label: "Manufacturer / packer", hint: "Company that produces the product.", ph: "Manufacturer name" },
              { id: "importer",        label: "Importer", hint: "Importer of record (if imported).", ph: "Importer name (if any)" },
            ].map((f, i) => (
              <Field
                key={f.id}
                id={`pc-${f.id}`}
                label={f.label}
                hint={f.hint}
                error={errors[f.id]}
                show={!!visible(f.id)}
                valid={isValid(f.id)}
                delay={i * 30}
                action={
                  <Counter
                    value={value[f.id]}
                    max={LIMITS[f.id].max}
                    min={LIMITS[f.id].min}
                  />
                }
              >
                <input
                  id={`pc-${f.id}`}
                  type="text"
                  value={value[f.id] ?? ""}
                  disabled={disabled}
                  maxLength={LIMITS[f.id].max}
                  onChange={(e) => set({ [f.id]: e.target.value })}
                  onBlur={() => markTouched(f.id)}
                  placeholder={f.ph}
                  aria-invalid={visible(f.id) ? "true" : undefined}
                  aria-describedby={visible(f.id) ? `pc-${f.id}-error` : `pc-${f.id}-hint`}
                  className={cx(BASE_INPUT, visible(f.id) ? INPUT_BAD : INPUT_OK)}
                />
              </Field>
            ))}
          </div>
        </div>

        {/* ============ ADDITIONAL INFORMATION ============ */}
        <div className="min-w-0">
          <h3 className="mb-3 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
            Additional information
          </h3>

          <div className="grid grid-cols-1 gap-x-4 gap-y-2 lg:grid-cols-2">
            {[
              {
                id: "regulatoryInformation",
                label: "Regulatory information",
                hint: "Legal disclaimers, statutory warnings, or regulatory notes.",
                ph: "e.g. Not for medicinal use. Keep away from direct sunlight.",
              },
              {
                id: "safetyInformation",
                label: "Safety information",
                hint: "Warnings, handling or disposal instructions.",
                ph: "e.g. Store in a cool, dry place. Keep out of reach of children.",
              },
            ].map((f, i) => (
              <Field
                key={f.id}
                id={`pc-${f.id}`}
                label={f.label}
                hint={f.hint}
                error={errors[f.id]}
                show={!!visible(f.id)}
                valid={isValid(f.id)}
                delay={i * 30}
                action={
                  <Counter
                    value={value[f.id]}
                    max={LIMITS[f.id].max}
                    min={LIMITS[f.id].min}
                  />
                }
              >
                <textarea
                  id={`pc-${f.id}`}
                  rows={4}
                  value={value[f.id] ?? ""}
                  disabled={disabled}
                  maxLength={LIMITS[f.id].max}
                  onChange={(e) => set({ [f.id]: e.target.value })}
                  onBlur={() => markTouched(f.id)}
                  placeholder={f.ph}
                  aria-invalid={visible(f.id) ? "true" : undefined}
                  aria-describedby={visible(f.id) ? `pc-${f.id}-error` : `pc-${f.id}-hint`}
                  className={cx(
                    BASE_INPUT,
                    "resize-y leading-relaxed",
                    visible(f.id) ? INPUT_BAD : INPUT_OK
                  )}
                />
              </Field>
            ))}
          </div>
        </div>

        {/* ============ FOOT NOTE ============ */}
        <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
          <span
            aria-hidden="true"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-indigo-700 ring-1 ring-inset ring-slate-200"
          >
            <IconInfo className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[11.5px] font-bold text-slate-700 sm:text-[12px]">
              Everything in this section is optional
            </p>
            <p className="mt-0.5 text-[11px] font-medium leading-5 text-slate-500 sm:text-[11.5px]">
              Each certification needs both a name (e.g. ISO 9001) and a
              number (e.g. IN-9001-2024-001). Duplicate name + number pairs
              are rejected. Multiline text is allowed in the info blocks.
            </p>
          </div>
        </div>
      </div>

      {/* MOBILE DOCK */}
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

/* Re-export for consumers that want to validate outside the component */
export { LIMITS as COMPLIANCE_LIMITS };