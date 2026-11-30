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
   PRODUCT DETAILS  ·  v2
   ---------------------------------------------------------
   Mirrors controllers/seller/product/productDetailController.js

   Text   — ingredients, benefits, usage, careInstructions,
            safetyWarning, whatsInTheBox, materials,
            importantInformation
   Arrays — highlights[] (max 20), features[] (max 30)

   NEW IN v2
   ---------------------------------------------------------
   • Save / Cancel / Reset moved to a STICKY TOP ACTION BAR
     (desktop) + FLOATING BOTTOM DOCK (mobile).
   • Always-visible bar — even without parent onSave.
   • Internal dirty tracking with optional parent override.
   • Save disabled until at least one detail is filled.
   • Rich 2026 animations: fade-up, pop, chip, shake, dock-in,
     breathe.
   • SVG icons replace emoji for consistent cross-OS rendering.
   • Stale-closure fix via valueRef.
========================================================= */

/* =========================================================
   LIMITS  (mirrors backend LIMITS)
========================================================= */
const LIMITS = Object.freeze({
  ingredients: { min: 2, max: 10000 },
  benefits: { min: 2, max: 10000 },
  usage: { min: 2, max: 10000 },
  careInstructions: { min: 2, max: 10000 },
  safetyWarning: { min: 2, max: 10000 },
  whatsInTheBox: { min: 2, max: 10000 },
  materials: { min: 2, max: 2000 },
  importantInformation: { min: 2, max: 10000 },

  highlights: { minItems: 1, maxItems: 20, itemMin: 2, itemMax: 200 },
  features: { minItems: 1, maxItems: 30, itemMin: 2, itemMax: 200 },
});

const CTRL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/* =========================================================
   PRODUCT-TYPE AWARE HINTS
========================================================= */
const FOOD_TYPES = new Set(["FOOD_DAIRY", "GROCERY", "PET"]);
const ELECTRONICS_TYPES = new Set([
  "ELECTRONICS",
  "MOBILES",
  "DIGITAL",
  "AUTOMOTIVE",
]);
const FASHION_TYPES = new Set(["FASHION", "JEWELLERY", "BEAUTY"]);
const HOME_TYPES = new Set(["FURNITURE", "GARDEN", "TOYS"]);

/* =========================================================
   VALIDATOR
========================================================= */
export function validateDetails(v = {}) {
  const errors = {};

  const checkText = (field, label, limits) => {
    const val = v[field];
    if (val === undefined || val === null) return;
    if (typeof val !== "string") {
      errors[field] = `${label} must be text.`;
      return;
    }
    const s = val.trim();
    if (s.length === 0) return;
    if (CTRL_RE.test(val)) {
      errors[field] = `${label} contains invalid characters.`;
    } else if (s.length < limits.min) {
      errors[field] = `${label} must be at least ${limits.min} characters.`;
    } else if (s.length > limits.max) {
      errors[field] = `${label} must not exceed ${limits.max} characters.`;
    }
  };

  checkText("ingredients", "Ingredients", LIMITS.ingredients);
  checkText("benefits", "Benefits", LIMITS.benefits);
  checkText("usage", "Usage", LIMITS.usage);
  checkText("careInstructions", "Care instructions", LIMITS.careInstructions);
  checkText("safetyWarning", "Safety warning", LIMITS.safetyWarning);
  checkText("whatsInTheBox", "What's in the box", LIMITS.whatsInTheBox);
  checkText("materials", "Materials", LIMITS.materials);
  checkText(
    "importantInformation",
    "Important information",
    LIMITS.importantInformation
  );

  const checkArray = (field, label, cfg) => {
    const arr = v[field];
    if (arr === undefined || arr === null) return;
    if (!Array.isArray(arr)) {
      errors[field] = `${label} must be a list.`;
      return;
    }
    if (arr.length > cfg.maxItems) {
      errors[field] = `You can add up to ${cfg.maxItems} ${label.toLowerCase()}.`;
      return;
    }
    const seen = new Set();
    for (let i = 0; i < arr.length; i += 1) {
      const raw = String(arr[i] ?? "");
      const s = raw.trim();
      if (!s) {
        errors[field] = `${label} item ${i + 1} cannot be empty.`;
        return;
      }
      if (CTRL_RE.test(raw)) {
        errors[field] = `${label} item ${i + 1} contains invalid characters.`;
        return;
      }
      if (s.length < cfg.itemMin) {
        errors[field] = `Each ${label.toLowerCase().replace(/s$/, "")} must be at least ${cfg.itemMin} characters.`;
        return;
      }
      if (s.length > cfg.itemMax) {
        errors[field] = `Each ${label.toLowerCase().replace(/s$/, "")} must not exceed ${cfg.itemMax} characters.`;
        return;
      }
      const k = s.toLowerCase();
      if (seen.has(k)) {
        errors[field] = `Duplicate ${label.toLowerCase().replace(/s$/, "")} "${s}" is not allowed.`;
        return;
      }
      seen.add(k);
    }
  };

  checkArray("highlights", "Highlights", LIMITS.highlights);
  checkArray("features", "Features", LIMITS.features);

  return errors;
}

/* =========================================================
   HAS AT LEAST ONE VALID DETAIL
========================================================= */
export function hasAtLeastOneDetail(v = {}) {
  const text = [
    "ingredients",
    "benefits",
    "usage",
    "careInstructions",
    "safetyWarning",
    "whatsInTheBox",
    "materials",
    "importantInformation",
  ];
  for (const f of text) {
    if (v[f] !== undefined && v[f] !== null && String(v[f]).trim() !== "") {
      return true;
    }
  }
  if (Array.isArray(v.highlights) && v.highlights.length > 0) return true;
  if (Array.isArray(v.features) && v.features.length > 0) return true;
  return false;
}

/* =========================================================
   MOTION CSS
========================================================= */
const MOTION_CSS = `
@keyframes pd-fade-up{from{opacity:0;transform:translate3d(0,14px,0)}to{opacity:1;transform:none}}
@keyframes pd-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.05)}100%{opacity:1;transform:scale(1)}}
@keyframes pd-chip{from{opacity:0;transform:scale(.85) translateY(4px)}to{opacity:1;transform:none}}
@keyframes pd-spin{to{transform:rotate(360deg)}}
@keyframes pd-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
@keyframes pd-breathe{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes pd-dock-in{from{opacity:0;transform:translateY(100%)}to{opacity:1;transform:translateY(0)}}

.pd-fade-up{animation:pd-fade-up .45s cubic-bezier(.16,1,.3,1) both}
.pd-pop{animation:pd-pop .25s cubic-bezier(.16,1,.3,1) both}
.pd-chip{animation:pd-chip .22s cubic-bezier(.16,1,.3,1) both}
.pd-spin{animation:pd-spin .9s linear infinite}
.pd-shake{animation:pd-shake .35s ease-in-out}
.pd-breathe{animation:pd-breathe 2.4s ease-in-out infinite}
.pd-dock-in{animation:pd-dock-in .4s cubic-bezier(.16,1,.3,1) both}

.pd-glass{
  background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(255,255,255,.82));
  backdrop-filter:blur(18px) saturate(180%);
  -webkit-backdrop-filter:blur(18px) saturate(180%);
}

.pd-safe-bottom{padding-bottom:max(env(safe-area-inset-bottom), .5rem)}

@media (prefers-reduced-motion: reduce){
  .pd-fade-up,.pd-pop,.pd-chip,.pd-spin,.pd-shake,.pd-breathe,.pd-dock-in{
    animation:none!important
  }
  *{transition-duration:.01ms!important}
}
`;

const STYLE_ID = "sjr-product-details-v2";
let styleInjected = false;

function useDetailsStyles() {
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
  "border-slate-200/80 shadow-[0_1px_0_rgba(255,255,255,.8)_inset,0_1px_2px_rgba(15,23,42,.03)] focus:border-indigo-400 focus:ring-indigo-500/10";

const INPUT_BAD =
  "border-rose-300 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/10";

/* =========================================================
   ICONS (SVG, consistent cross-OS)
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

const IconBook = memo((p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M4.5 4.75A2.25 2.25 0 016.75 2.5h10.5A2.25 2.25 0 0119.5 4.75v14.5a.75.75 0 01-1.13.65L12 16.35l-6.37 3.55A.75.75 0 014.5 19.25V4.75zM7 5.5a.75.75 0 000 1.5h8a.75.75 0 000-1.5H7zm0 3.25a.75.75 0 000 1.5h5.5a.75.75 0 000-1.5H7z" />
  </svg>
));

const IconSpark = memo((p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M12 2l1.9 5.6L19.5 9l-5.6 1.9L12 16.5l-1.9-5.6L4.5 9l5.6-1.4L12 2z" />
  </svg>
));

const IconInfo = memo((p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9 9a1 1 0 012 0v5a1 1 0 11-2 0V9zm1-4a1 1 0 100 2 1 1 0 000-2z" clipRule="evenodd" />
  </svg>
));

const IconFlask = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M9 3h6M10 3v6.5L4.5 18a2 2 0 001.7 3h11.6a2 2 0 001.7-3L14 9.5V3" />
    <path d="M7.5 15h9" />
  </svg>
));

const IconCompass = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="m14.5 9.5-1.6 4.4L8.5 15.5l1.6-4.4z" />
  </svg>
));

const IconPackage = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M3 7l9-4 9 4-9 4-9-4z" />
    <path d="M3 7v10l9 4 9-4V7M12 11v10" />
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
      aria-label={`Details completion ${clamped}%`}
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
      className={cx("pd-fade-up group", className)}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <label
          htmlFor={id}
          className="flex items-center gap-2 text-[12.5px] font-semibold tracking-tight text-slate-700 transition-colors duration-200 group-focus-within:text-indigo-600 sm:text-[13px]"
        >
          <span>{label}</span>
          {valid && !show && (
            <span className="pd-pop grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-white">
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
            className="pd-pop flex items-start gap-1.5 text-[11.5px] font-medium leading-tight text-rose-600 sm:text-[12px]"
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
   TAG ARRAY INPUT
========================================================= */
const TagArrayInput = memo(function TagArrayInput({
  id, tags = [], onChange, onBlur, disabled, hasError,
  maxItems, itemMax, itemMin, placeholder, describedBy,
}) {
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState("");
  const inputRef = useRef(null);

  const add = useCallback(
    (raw) => {
      const s = String(raw ?? "").trim();
      if (!s) return;
      if (CTRL_RE.test(s)) {
        setDraftError("Contains invalid characters.");
        return;
      }
      if (s.length < itemMin) {
        setDraftError(`At least ${itemMin} characters.`);
        return;
      }
      if (s.length > itemMax) {
        setDraftError(`Maximum ${itemMax} characters.`);
        return;
      }
      if (tags.some((t) => String(t).toLowerCase() === s.toLowerCase())) {
        setDraftError("Already added.");
        return;
      }
      if (tags.length >= maxItems) {
        setDraftError(`Limit of ${maxItems} reached.`);
        return;
      }
      onChange([...tags, s]);
      setDraft("");
      setDraftError("");
    },
    [tags, maxItems, itemMax, itemMin, onChange]
  );

  const remove = (index) => onChange(tags.filter((_, i) => i !== index));

  const handleKeyDown = (ev) => {
    if (ev.key === "Enter" || ev.key === ",") {
      ev.preventDefault();
      add(draft);
    } else if (ev.key === "Backspace" && !draft && tags.length) {
      remove(tags.length - 1);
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
            : "border-slate-200/80 shadow-[0_1px_0_rgba(255,255,255,.8)_inset,0_1px_2px_rgba(15,23,42,.03)] hover:border-slate-300 focus-within:border-indigo-400 focus-within:ring-indigo-500/10"
        )}
      >
        {tags.map((t, i) => (
          <span
            key={`${t}-${i}`}
            style={{ animationDelay: `${Math.min(i, 10) * 22}ms` }}
            className="pd-chip inline-flex max-w-full items-center gap-1 rounded-xl bg-gradient-to-br from-indigo-50 to-violet-50 px-2.5 py-1 text-[11.5px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200/70 transition-all duration-150 hover:from-indigo-100 hover:to-violet-100 sm:text-[12px]"
          >
            <span className="truncate">{t}</span>
            <button
              type="button"
              tabIndex={-1}
              onClick={(ev) => {
                ev.stopPropagation();
                remove(i);
              }}
              aria-label={`Remove ${t}`}
              className="rounded-full p-0.5 text-indigo-400 transition-all duration-150 hover:scale-110 hover:bg-indigo-200/60 hover:text-indigo-700"
            >
              <IconClose className="h-3 w-3" />
            </button>
          </span>
        ))}

        <input
          id={id}
          ref={inputRef}
          value={draft}
          disabled={disabled || tags.length >= maxItems}
          onChange={(ev) => {
            setDraft(ev.target.value);
            setDraftError("");
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (draft.trim()) add(draft);
            onBlur?.();
          }}
          aria-describedby={describedBy}
          aria-invalid={hasError ? "true" : undefined}
          placeholder={
            tags.length === 0
              ? placeholder
              : tags.length >= maxItems
              ? `Limit of ${maxItems} reached`
              : "Add another…"
          }
          className="h-8 min-w-[9rem] flex-1 bg-transparent px-1.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
        />
      </div>

      {draftError && (
        <p
          role="alert"
          className="pd-pop mt-1.5 flex items-center gap-1.5 text-[11.5px] font-medium text-rose-600 sm:text-[12px]"
        >
          <IconAlert className="h-3.5 w-3.5 shrink-0" />
          <span>{draftError}</span>
        </p>
      )}
    </div>
  );
});

/* =========================================================
   GROUP CARD
========================================================= */
const Group = memo(function Group({
  id, icon, title, subtitle, badge, children, delay = 0,
}) {
  return (
    <section
      aria-labelledby={`${id}-heading`}
      className="pd-fade-up rounded-2xl border border-slate-200/70 bg-white p-4 sm:p-5 lg:p-6"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="mb-4 flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-50 text-indigo-600 ring-1 ring-inset ring-indigo-200/70"
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              id={`${id}-heading`}
              className="text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm"
            >
              {title}
            </h3>
            {badge}
          </div>
          {subtitle && (
            <p className="mt-0.5 text-[11.5px] font-medium leading-5 text-slate-500 sm:text-[12px]">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-x-4 gap-y-2">{children}</div>
    </section>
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
        "pd-glass sticky top-2 z-30 mb-4 hidden rounded-2xl border px-5 py-3 shadow-[0_14px_40px_-20px_rgba(15,23,42,.18)] lg:block",
        hasBlockers
          ? "border-rose-200"
          : dirty
            ? "border-amber-200"
            : "border-slate-200/80"
      )}
      role="region"
      aria-label="Details actions"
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
                  ? "Unsaved details"
                  : "All details saved"}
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
                : "bg-gradient-to-r from-indigo-500 to-violet-600 shadow-indigo-500/30 hover:from-indigo-600 hover:to-violet-700 hover:shadow-indigo-500/40 active:scale-[.98]"
            )}
            aria-busy={saving || undefined}
          >
            {saving ? (
              <IconLoader className="pd-spin h-4 w-4" />
            ) : (
              <IconSave className="h-4 w-4" />
            )}
            <span>{saving ? "Saving…" : "Save details"}</span>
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
      className="pd-dock-in pd-glass pd-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 px-3 pt-3 lg:hidden"
      role="region"
      aria-label="Details actions"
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
              Unsaved details
            </p>
          ) : (
            <p className="truncate text-[12px] font-bold text-emerald-700">
              All details saved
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
              : "bg-gradient-to-r from-indigo-500 to-violet-600 shadow-indigo-500/30 hover:from-indigo-600 hover:to-violet-700 active:scale-[.98]"
          )}
          aria-busy={saving || undefined}
        >
          {saving ? <IconLoader className="pd-spin h-4 w-4" /> : <IconSave className="h-4 w-4" />}
          <span>{saving ? "Saving…" : "Save details"}</span>
        </button>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */
export default function ProductDetails({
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
  useDetailsStyles();

  const [touched, setTouched] = useState({});
  const [internalDirty, setInternalDirty] = useState(false);

  /* Always-fresh value ref for handlers — kills stale closures */
  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);

  /* Baseline for reset / cancel */
  const baselineRef = useRef(value);

  /* ------------------------------------------------------
     STATE-DERIVED
  ------------------------------------------------------ */
  const errors = useMemo(() => validateDetails(value), [value]);
  const errorCount = useMemo(() => Object.keys(errors).length, [errors]);
  const anyFieldFilled = useMemo(() => hasAtLeastOneDetail(value), [value]);

  const visible = useCallback(
    (field) => (touched[field] || showAllErrors) && errors[field],
    [touched, showAllErrors, errors]
  );

  const isValid = useCallback(
    (field) => {
      const v = value[field];
      const has =
        Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && String(v).trim() !== "";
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
     COMPLETION
  ------------------------------------------------------ */
  const completion = useMemo(() => {
    const textFields = [
      "ingredients",
      "benefits",
      "usage",
      "careInstructions",
      "safetyWarning",
      "whatsInTheBox",
      "materials",
      "importantInformation",
    ];

    let filled = 0;
    const total = textFields.length + 2;

    for (const f of textFields) {
      const v = value[f];
      if (v !== undefined && v !== null && String(v).trim() !== "") filled += 1;
    }
    if (Array.isArray(value.highlights) && value.highlights.length > 0) filled += 1;
    if (Array.isArray(value.features) && value.features.length > 0) filled += 1;

    return Math.round((filled / total) * 100);
  }, [value]);

  /* ------------------------------------------------------
     DIRTY TRACKING
  ------------------------------------------------------ */
  useEffect(() => {
    const nextKey = JSON.stringify(value ?? {});
    if (dirtyProp === false) {
      baselineRef.current = value;
      setInternalDirty(false);
      return;
    }
  }, [value, dirtyProp]);

  const isDirty = typeof dirtyProp === "boolean" ? dirtyProp : internalDirty;

  /* ------------------------------------------------------
     SAVE / CANCEL / RESET
  ------------------------------------------------------ */
  const handleSave = useCallback(async () => {
    if (errorCount > 0 || !anyFieldFilled) return;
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
        new CustomEvent("sjr:product-details:saved", { detail: { value: valueRef.current } })
      );
    }
  }, [onSave, errorCount, anyFieldFilled, dirtyProp]);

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
     CATEGORY HINTS
  ------------------------------------------------------ */
  const isFood = FOOD_TYPES.has(productType);
  const isElectronics = ELECTRONICS_TYPES.has(productType);
  const isFashion = FASHION_TYPES.has(productType);
  const isHome = HOME_TYPES.has(productType);

  /* ------------------------------------------------------
     RENDER
  ------------------------------------------------------ */
  return (
    <section
      aria-labelledby="product-details-heading"
      className="pd-fade-up relative rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,.04)] sm:rounded-3xl"
    >
      {/* Desktop top action bar */}
      <div className="hidden px-5 pt-5 lg:block sm:px-6">
        <TopActionBar
          dirty={isDirty}
          saving={saving}
          errorCount={errorCount}
          showAllErrors={showAllErrors}
          hasContent={anyFieldFilled}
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
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-indigo-300 via-violet-500 to-indigo-300 bg-[length:200%_100%]"
        />

        <div
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25"
        >
          <IconBook className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-indigo-600">
              Story
            </p>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-slate-500">
              Optional
            </span>
            {errorCount > 0 && showAllErrors && (
              <span className="pd-pop inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-rose-700">
                <IconAlert className="h-3 w-3" />
                {errorCount} issue{errorCount > 1 ? "s" : ""}
              </span>
            )}
          </div>
          <h2
            id="product-details-heading"
            className="mt-1 text-[15px] font-bold tracking-tight text-slate-900 sm:text-base"
          >
            Product details & highlights
          </h2>
          <p className="mt-0.5 max-w-2xl text-[11.5px] font-medium leading-5 text-slate-500 sm:text-[12px]">
            Everything on this section is optional — but if you save, at least
            one field must be filled. Add as many or as few as you like.
          </p>
        </div>
      </header>

      {/* ===================== STATUS BANNER ===================== */}
      <div className="px-4 pt-4 sm:px-6 sm:pt-5">
        <div
          className={cx(
            "flex items-start gap-3 rounded-2xl border p-3.5 transition-colors duration-300 sm:p-4",
            anyFieldFilled
              ? "border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-white"
              : "border-amber-200 bg-gradient-to-br from-amber-50 via-white to-white"
          )}
        >
          <span
            aria-hidden="true"
            className={cx(
              "grid h-8 w-8 shrink-0 place-items-center rounded-xl",
              anyFieldFilled
                ? "bg-emerald-100 text-emerald-700"
                : "bg-amber-100 text-amber-700"
            )}
          >
            {anyFieldFilled ? (
              <IconCheck className="h-4 w-4" />
            ) : (
              <IconAlert className="h-4 w-4" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p
              className={cx(
                "text-[12.5px] font-bold sm:text-[13px]",
                anyFieldFilled ? "text-emerald-800" : "text-amber-800"
              )}
            >
              {anyFieldFilled
                ? "You've added some details"
                : "Add at least one detail to save"}
            </p>
            <p
              className={cx(
                "mt-0.5 text-[11px] font-medium leading-5 sm:text-[11.5px]",
                anyFieldFilled ? "text-emerald-700/80" : "text-amber-800/80"
              )}
            >
              {anyFieldFilled
                ? "Feel free to add more or move on to the next section."
                : "Pick any field below — highlights, features, ingredients, usage, and more."}
            </p>
          </div>
        </div>
      </div>

      {/* ===================== BODY ===================== */}
      <div className="space-y-4 px-4 py-5 pb-32 sm:space-y-5 sm:px-6 sm:py-6 lg:pb-6">
        {/* GROUP A — HIGHLIGHTS & FEATURES */}
        <Group
          id="pd-highlights"
          icon={<IconSpark className="h-4 w-4" />}
          title="Highlights & features"
          subtitle="Short, punchy bullet points shown at the top of the product page."
          badge={
            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-indigo-700">
              Recommended
            </span>
          }
          delay={0}
        >
          <Field
            id="pd-highlights-input"
            label="Highlights"
            error={errors.highlights}
            show={!!visible("highlights")}
            hint="Press Enter or comma · up to 20 · 2–200 chars each"
            valid={isValid("highlights")}
            action={
              <span
                className={cx(
                  "tabular-nums text-[10.5px] font-semibold sm:text-[11px]",
                  (value.highlights?.length ?? 0) >= LIMITS.highlights.maxItems
                    ? "text-rose-500"
                    : "text-slate-400"
                )}
              >
                {value.highlights?.length ?? 0}/{LIMITS.highlights.maxItems}
              </span>
            }
          >
            <TagArrayInput
              id="pd-highlights-input"
              tags={Array.isArray(value.highlights) ? value.highlights : []}
              onChange={(next) => set({ highlights: next })}
              onBlur={() => markTouched("highlights")}
              disabled={disabled}
              hasError={!!visible("highlights")}
              describedBy={visible("highlights") ? "pd-highlights-input-error" : "pd-highlights-input-hint"}
              maxItems={LIMITS.highlights.maxItems}
              itemMin={LIMITS.highlights.itemMin}
              itemMax={LIMITS.highlights.itemMax}
              placeholder="e.g. 100% organic cotton, Free delivery, 1-year warranty…"
            />
          </Field>

          <Field
            id="pd-features-input"
            label="Features"
            error={errors.features}
            show={!!visible("features")}
            hint="Press Enter or comma · up to 30 · 2–200 chars each"
            valid={isValid("features")}
            action={
              <span
                className={cx(
                  "tabular-nums text-[10.5px] font-semibold sm:text-[11px]",
                  (value.features?.length ?? 0) >= LIMITS.features.maxItems
                    ? "text-rose-500"
                    : "text-slate-400"
                )}
              >
                {value.features?.length ?? 0}/{LIMITS.features.maxItems}
              </span>
            }
          >
            <TagArrayInput
              id="pd-features-input"
              tags={Array.isArray(value.features) ? value.features : []}
              onChange={(next) => set({ features: next })}
              onBlur={() => markTouched("features")}
              disabled={disabled}
              hasError={!!visible("features")}
              describedBy={visible("features") ? "pd-features-input-error" : "pd-features-input-hint"}
              maxItems={LIMITS.features.maxItems}
              itemMin={LIMITS.features.itemMin}
              itemMax={LIMITS.features.itemMax}
              placeholder="e.g. Adjustable strap, Machine washable, Blister resistant…"
            />
          </Field>
        </Group>

        {/* GROUP B — COMPOSITION / BENEFITS */}
        <Group
          id="pd-composition"
          icon={<IconFlask className="h-4 w-4" />}
          title="Composition & benefits"
          subtitle={
            isFood
              ? "Ingredients and health benefits matter most for food items."
              : "What is this product made of and how does it help the customer?"
          }
          delay={40}
        >
          <div className="grid grid-cols-1 gap-x-4 gap-y-2 lg:grid-cols-2">
            <Field
              id="pd-ingredients"
              label="Ingredients"
              error={errors.ingredients}
              show={!!visible("ingredients")}
              hint={
                isFood
                  ? "List ingredients in descending order."
                  : "Optional · for consumables or blends."
              }
              valid={isValid("ingredients")}
              action={
                <Counter value={value.ingredients} max={LIMITS.ingredients.max} />
              }
            >
              <textarea
                id="pd-ingredients"
                rows={4}
                value={value.ingredients ?? ""}
                disabled={disabled}
                maxLength={LIMITS.ingredients.max}
                onChange={(ev) => set({ ingredients: ev.target.value })}
                onBlur={() => markTouched("ingredients")}
                placeholder="e.g. Whole wheat flour, oats, honey, sea salt…"
                aria-invalid={visible("ingredients") ? "true" : undefined}
                aria-describedby={visible("ingredients") ? "pd-ingredients-error" : "pd-ingredients-hint"}
                className={cx(
                  BASE_INPUT,
                  "resize-y leading-relaxed",
                  visible("ingredients") ? INPUT_BAD : INPUT_OK
                )}
              />
            </Field>

            <Field
              id="pd-benefits"
              label="Benefits"
              error={errors.benefits}
              show={!!visible("benefits")}
              hint="What the customer gets out of it."
              valid={isValid("benefits")}
              action={<Counter value={value.benefits} max={LIMITS.benefits.max} />}
            >
              <textarea
                id="pd-benefits"
                rows={4}
                value={value.benefits ?? ""}
                disabled={disabled}
                maxLength={LIMITS.benefits.max}
                onChange={(ev) => set({ benefits: ev.target.value })}
                onBlur={() => markTouched("benefits")}
                placeholder="e.g. Rich in fibre, supports digestion, no added sugar…"
                aria-invalid={visible("benefits") ? "true" : undefined}
                aria-describedby={visible("benefits") ? "pd-benefits-error" : "pd-benefits-hint"}
                className={cx(
                  BASE_INPUT,
                  "resize-y leading-relaxed",
                  visible("benefits") ? INPUT_BAD : INPUT_OK
                )}
              />
            </Field>

            <Field
              id="pd-materials"
              label="Materials"
              error={errors.materials}
              show={!!visible("materials")}
              hint={
                isFashion
                  ? "Fabric, blend, finish — important for fashion."
                  : isHome
                  ? "Wood, metal, upholstery, finish."
                  : "Optional · primary material composition."
              }
              valid={isValid("materials")}
              className="lg:col-span-2"
              action={<Counter value={value.materials} max={LIMITS.materials.max} />}
            >
              <textarea
                id="pd-materials"
                rows={3}
                value={value.materials ?? ""}
                disabled={disabled}
                maxLength={LIMITS.materials.max}
                onChange={(ev) => set({ materials: ev.target.value })}
                onBlur={() => markTouched("materials")}
                placeholder="e.g. 100% organic cotton, teak wood with PU finish…"
                aria-invalid={visible("materials") ? "true" : undefined}
                aria-describedby={visible("materials") ? "pd-materials-error" : "pd-materials-hint"}
                className={cx(
                  BASE_INPUT,
                  "resize-y leading-relaxed",
                  visible("materials") ? INPUT_BAD : INPUT_OK
                )}
              />
            </Field>
          </div>
        </Group>

        {/* GROUP C — USAGE & CARE */}
        <Group
          id="pd-usage"
          icon={<IconCompass className="h-4 w-4" />}
          title="Usage & care"
          subtitle="Help the customer get the most out of this product."
          delay={80}
        >
          <div className="grid grid-cols-1 gap-x-4 gap-y-2 lg:grid-cols-2">
            <Field
              id="pd-usage"
              label="How to use"
              error={errors.usage}
              show={!!visible("usage")}
              hint="Steps, dosage, or suggested routine."
              valid={isValid("usage")}
              action={<Counter value={value.usage} max={LIMITS.usage.max} />}
            >
              <textarea
                id="pd-usage"
                rows={4}
                value={value.usage ?? ""}
                disabled={disabled}
                maxLength={LIMITS.usage.max}
                onChange={(ev) => set({ usage: ev.target.value })}
                onBlur={() => markTouched("usage")}
                placeholder="e.g. Mix one scoop with 200ml warm water. Consume once daily."
                aria-invalid={visible("usage") ? "true" : undefined}
                aria-describedby={visible("usage") ? "pd-usage-error" : "pd-usage-hint"}
                className={cx(
                  BASE_INPUT,
                  "resize-y leading-relaxed",
                  visible("usage") ? INPUT_BAD : INPUT_OK
                )}
              />
            </Field>

            <Field
              id="pd-care"
              label="Care instructions"
              error={errors.careInstructions}
              show={!!visible("careInstructions")}
              hint={
                isFashion || isHome
                  ? "Washing, storage, or handling tips."
                  : "Optional · any maintenance guidance."
              }
              valid={isValid("careInstructions")}
              action={
                <Counter value={value.careInstructions} max={LIMITS.careInstructions.max} />
              }
            >
              <textarea
                id="pd-care"
                rows={4}
                value={value.careInstructions ?? ""}
                disabled={disabled}
                maxLength={LIMITS.careInstructions.max}
                onChange={(ev) => set({ careInstructions: ev.target.value })}
                onBlur={() => markTouched("careInstructions")}
                placeholder="e.g. Machine wash cold, tumble dry low, do not bleach…"
                aria-invalid={visible("careInstructions") ? "true" : undefined}
                aria-describedby={visible("careInstructions") ? "pd-care-error" : "pd-care-hint"}
                className={cx(
                  BASE_INPUT,
                  "resize-y leading-relaxed",
                  visible("careInstructions") ? INPUT_BAD : INPUT_OK
                )}
              />
            </Field>
          </div>
        </Group>

        {/* GROUP D — PACKAGE & SAFETY */}
        <Group
          id="pd-package"
          icon={<IconPackage className="h-4 w-4" />}
          title="Package & safety"
          subtitle={
            isElectronics
              ? "What ships in the box and any safety guidelines."
              : "Optional package contents and safety information."
          }
          delay={120}
        >
          <div className="grid grid-cols-1 gap-x-4 gap-y-2 lg:grid-cols-2">
            <Field
              id="pd-box"
              label="What's in the box"
              error={errors.whatsInTheBox}
              show={!!visible("whatsInTheBox")}
              hint="List each item shipped with the product."
              valid={isValid("whatsInTheBox")}
              action={
                <Counter value={value.whatsInTheBox} max={LIMITS.whatsInTheBox.max} />
              }
            >
              <textarea
                id="pd-box"
                rows={4}
                value={value.whatsInTheBox ?? ""}
                disabled={disabled}
                maxLength={LIMITS.whatsInTheBox.max}
                onChange={(ev) => set({ whatsInTheBox: ev.target.value })}
                onBlur={() => markTouched("whatsInTheBox")}
                placeholder="e.g. 1 unit, USB-C cable, wall adapter, user manual…"
                aria-invalid={visible("whatsInTheBox") ? "true" : undefined}
                aria-describedby={visible("whatsInTheBox") ? "pd-box-error" : "pd-box-hint"}
                className={cx(
                  BASE_INPUT,
                  "resize-y leading-relaxed",
                  visible("whatsInTheBox") ? INPUT_BAD : INPUT_OK
                )}
              />
            </Field>

            <Field
              id="pd-safety"
              label="Safety warnings"
              error={errors.safetyWarning}
              show={!!visible("safetyWarning")}
              hint="Any handling, storage, or disposal warnings."
              valid={isValid("safetyWarning")}
              action={
                <Counter value={value.safetyWarning} max={LIMITS.safetyWarning.max} />
              }
            >
              <textarea
                id="pd-safety"
                rows={4}
                value={value.safetyWarning ?? ""}
                disabled={disabled}
                maxLength={LIMITS.safetyWarning.max}
                onChange={(ev) => set({ safetyWarning: ev.target.value })}
                onBlur={() => markTouched("safetyWarning")}
                placeholder="e.g. Keep away from children. Do not expose to direct sunlight."
                aria-invalid={visible("safetyWarning") ? "true" : undefined}
                aria-describedby={visible("safetyWarning") ? "pd-safety-error" : "pd-safety-hint"}
                className={cx(
                  BASE_INPUT,
                  "resize-y leading-relaxed",
                  visible("safetyWarning") ? INPUT_BAD : INPUT_OK
                )}
              />
            </Field>
          </div>
        </Group>

        {/* GROUP E — IMPORTANT INFORMATION */}
        <Group
          id="pd-info"
          icon={<IconInfo className="h-4 w-4" />}
          title="Important information"
          subtitle="Anything else the customer must know — warranty, storage, legal notes."
          delay={160}
        >
          <Field
            id="pd-important"
            label="Important information"
            error={errors.importantInformation}
            show={!!visible("importantInformation")}
            hint="Long-form notes for the bottom of the product page."
            valid={isValid("importantInformation")}
            action={
              <Counter value={value.importantInformation} max={LIMITS.importantInformation.max} />
            }
          >
            <textarea
              id="pd-important"
              rows={5}
              value={value.importantInformation ?? ""}
              disabled={disabled}
              maxLength={LIMITS.importantInformation.max}
              onChange={(ev) => set({ importantInformation: ev.target.value })}
              onBlur={() => markTouched("importantInformation")}
              placeholder="Warranty terms, storage instructions, disclaimer, legal notes…"
              aria-invalid={visible("importantInformation") ? "true" : undefined}
              aria-describedby={visible("importantInformation") ? "pd-important-error" : "pd-important-hint"}
              className={cx(
                BASE_INPUT,
                "resize-y leading-relaxed",
                visible("importantInformation") ? INPUT_BAD : INPUT_OK
              )}
            />
          </Field>
        </Group>

        {/* FOOT NOTE */}
        <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
          <span
            aria-hidden="true"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-indigo-600 ring-1 ring-inset ring-slate-200"
          >
            <IconInfo className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[11.5px] font-bold text-slate-700 sm:text-[12px]">
              Every field is optional
            </p>
            <p className="mt-0.5 text-[11px] font-medium leading-5 text-slate-500 sm:text-[11.5px]">
              As long as at least one field has content, you can save this
              section. Highlights and features reject duplicates automatically.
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
        hasContent={anyFieldFilled}
        onSave={handleSave}
        onCancel={handleCancel}
        disabled={disabled}
        completion={completion}
      />
    </section>
  );
}