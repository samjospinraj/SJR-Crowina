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
   PRODUCT USAGE STEPS  ·  v2
   ---------------------------------------------------------
   Mirrors models/seller/product/ProductUsageStep.js

   REQUIRED (*) per step
     stepNumber   INTEGER 1..100
     title        STRING  2..150
     description  TEXT    5..5000

   HARD LIMITS
     • Up to 100 usage steps per product
     • stepNumber must be unique across the product
     • Replace semantics: sending [] clears all steps

   NEW IN v2
   ---------------------------------------------------------
   • Save / Cancel / Reset moved to a STICKY TOP ACTION BAR
     (desktop) + FLOATING BOTTOM DOCK (mobile).
   • Model-aligned: removed instruction, image, icon.
   • Corrected limits: stepNumber 1..100, title 2..150.
   • Preserves user-typed stepNumber on edit; auto-renumbers
     only on structural changes.
   • Focus management: new step's title auto-focuses.
   • Internal dirty tracking with optional parent override.
   • Rich 2026 animations.
========================================================= */

/* =========================================================
   LIMITS  (mirrors model)
========================================================= */
const LIMITS = Object.freeze({
  maxSteps: 100,
  stepNumber: { min: 1, max: 100 },
  title: { min: 2, max: 150 },
  description: { min: 5, max: 5000 },
});

const CTRL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

let seq = 0;
const uid = () =>
  `us_${Date.now().toString(36)}_${(seq++).toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;

/* =========================================================
   VALIDATOR
========================================================= */
export function validateUsageSteps(list = []) {
  const errors = { items: {}, root: null };

  if (!Array.isArray(list)) {
    errors.root = "Usage steps must be a list.";
    return errors;
  }

  if (list.length > LIMITS.maxSteps) {
    errors.root = `You can add up to ${LIMITS.maxSteps} usage steps.`;
  }

  const seenNumbers = new Set();

  list.forEach((step, i) => {
    const s = step ?? {};
    const rowErrors = {};

    /* ---------------- title (*) ---------------- */
    const title = String(s.title ?? "").trim();
    if (!title) rowErrors.title = "Title is required.";
    else if (CTRL_RE.test(title)) rowErrors.title = "Contains invalid characters.";
    else if (title.length < LIMITS.title.min) rowErrors.title = `At least ${LIMITS.title.min} characters.`;
    else if (title.length > LIMITS.title.max) rowErrors.title = `Max ${LIMITS.title.max} characters.`;

    /* ---------------- description (*) ---------------- */
    const desc = String(s.description ?? "").trim();
    if (!desc) rowErrors.description = "Description is required.";
    else if (CTRL_RE.test(desc)) rowErrors.description = "Contains invalid characters.";
    else if (desc.length < LIMITS.description.min) rowErrors.description = `At least ${LIMITS.description.min} characters.`;
    else if (desc.length > LIMITS.description.max) rowErrors.description = `Max ${LIMITS.description.max} characters.`;

    /* ---------------- stepNumber (*) ---------------- */
    const num = s.stepNumber;
    if (num === undefined || num === null || num === "") {
      rowErrors.stepNumber = "Step number is required.";
    } else if (typeof num !== "number" || !Number.isFinite(num)) {
      rowErrors.stepNumber = "Must be a number.";
    } else if (!Number.isInteger(num)) {
      rowErrors.stepNumber = "Must be a whole number.";
    } else if (num < LIMITS.stepNumber.min || num > LIMITS.stepNumber.max) {
      rowErrors.stepNumber = `Must be between ${LIMITS.stepNumber.min} and ${LIMITS.stepNumber.max}.`;
    } else if (seenNumbers.has(num)) {
      rowErrors.stepNumber = `Step number ${num} is already used.`;
    } else {
      seenNumbers.add(num);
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
@keyframes us-fade-up{from{opacity:0;transform:translate3d(0,14px,0)}to{opacity:1;transform:none}}
@keyframes us-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.05)}100%{opacity:1;transform:scale(1)}}
@keyframes us-slide-in{from{opacity:0;transform:translate3d(0,-6px,0)}to{opacity:1;transform:none}}
@keyframes us-spin{to{transform:rotate(360deg)}}
@keyframes us-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
@keyframes us-breathe{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes us-dock-in{from{opacity:0;transform:translateY(100%)}to{opacity:1;transform:translateY(0)}}
@keyframes us-ribbon{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes us-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
@keyframes us-pulse{0%,100%{box-shadow:0 0 0 0 rgba(99,102,241,.35)}50%{box-shadow:0 0 0 8px rgba(99,102,241,0)}}

.us-fade-up{animation:us-fade-up .45s cubic-bezier(.16,1,.3,1) both}
.us-pop{animation:us-pop .25s cubic-bezier(.16,1,.3,1) both}
.us-slide-in{animation:us-slide-in .25s cubic-bezier(.16,1,.3,1) both}
.us-spin{animation:us-spin .9s linear infinite}
.us-shake{animation:us-shake .35s ease-in-out}
.us-breathe{animation:us-breathe 2.4s ease-in-out infinite}
.us-dock-in{animation:us-dock-in .4s cubic-bezier(.16,1,.3,1) both}
.us-ribbon{background-size:200% 100%;animation:us-ribbon 7s ease-in-out infinite}
.us-float{animation:us-float 4s ease-in-out infinite}
.us-pulse{animation:us-pulse 2.6s ease-in-out infinite}

.us-glass{
  background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(255,255,255,.82));
  backdrop-filter:blur(18px) saturate(180%);
  -webkit-backdrop-filter:blur(18px) saturate(180%);
}

.us-safe-bottom{padding-bottom:max(env(safe-area-inset-bottom), .5rem)}

@media (prefers-reduced-motion: reduce){
  .us-fade-up,.us-pop,.us-slide-in,.us-spin,.us-shake,.us-breathe,.us-dock-in,.us-ribbon,.us-float,.us-pulse{
    animation:none!important
  }
  *{transition-duration:.01ms!important}
}
`;

const STYLE_ID = "sjr-product-usage-step-v2";
let styleInjected = false;

function useUsageStyles() {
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
   ICONS
========================================================= */
const IconAlert = memo((p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm0-13a1 1 0 011 1v4a1 1 0 11-2 0V6a1 1 0 011-1zm0 9a1.25 1.25 0 100-2.5A1.25 1.25 0 0010 14z" clipRule="evenodd" />
  </svg>
));

const IconSteps = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M4 6h6v6h6v6h4" />
    <circle cx="4" cy="6" r="1.5" fill="currentColor" />
    <circle cx="10" cy="12" r="1.5" fill="currentColor" />
    <circle cx="16" cy="18" r="1.5" fill="currentColor" />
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

const IconInfo = memo((p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9 9a1 1 0 012 0v5a1 1 0 11-2 0V9zm1-4a1 1 0 100 2 1 1 0 000-2z" clipRule="evenodd" />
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

const IconClose = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" {...p}>
    <path d="M6 6l8 8M14 6l-8 8" />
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
      aria-label={`Steps completion ${clamped}%`}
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
   INLINE FIELD
========================================================= */
const InlineField = memo(function InlineField({
  label, hint, error, show, className, children,
}) {
  return (
    <div className={cx("min-w-0", className)}>
      <label className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-400">
        {label}
      </label>
      {children}
      {show && error ? (
        <p className="us-pop mt-1 flex items-start gap-1 text-[10.5px] font-medium leading-tight text-rose-600">
          <IconAlert className="mt-px h-3 w-3 shrink-0" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p className="mt-1 text-[10.5px] leading-tight text-slate-400">{hint}</p>
      ) : null}
    </div>
  );
});

/* =========================================================
   ICON BUTTON
========================================================= */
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

/* =========================================================
   STEP CARD
========================================================= */
const StepCard = memo(function StepCard({
  step, index, total, errors = {}, touched = {}, disabled,
  onChange, onRemove, onDuplicate, onMove, onBlurField,
  firstInputRef,
}) {
  const showErr = useCallback(
    (field) => touched[`${index}.${field}`] && errors[field],
    [touched, index, errors]
  );

  const setField = (field, value) => onChange(index, field, value);

  /* Numbered badge from stepNumber (or position fallback) */
  const number = Number.isInteger(step.stepNumber) ? step.stepNumber : index + 1;
  const hasErrors = Object.keys(errors).length > 0;

  /* Live title validity */
  const titleValid = (() => {
    const t = String(step.title ?? "").trim();
    return (
      t.length >= LIMITS.title.min &&
      t.length <= LIMITS.title.max &&
      !errors.title
    );
  })();

  return (
    <div
      style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}
      className="us-slide-in group/step relative"
    >
      {/* Timeline connector */}
      {index < total - 1 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[26px] top-[60px] bottom-[-16px] w-px bg-gradient-to-b from-indigo-300/60 to-transparent sm:left-[30px]"
        />
      )}

      <div className="relative flex items-start gap-3 sm:gap-4">
        {/* Number badge */}
        <div
          className={cx(
            "grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl border-2 text-lg font-black tabular-nums transition-all duration-300",
            hasErrors
              ? "border-rose-300 bg-rose-50 text-rose-700"
              : "border-indigo-300 bg-white text-indigo-700 shadow-sm us-pulse"
          )}
        >
          {number}
        </div>

        {/* Card body */}
        <div className="min-w-0 flex-1 rounded-2xl border border-slate-200/80 bg-white p-3 transition-shadow duration-200 hover:shadow-[0_10px_28px_-22px_rgba(15,23,42,.5)] sm:p-4">
          {/* Row toolbar */}
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-500">
              Step {number}
              {titleValid && (
                <span className="us-pop grid h-3.5 w-3.5 place-items-center rounded-full bg-emerald-500 text-white">
                  <IconCheck className="h-2 w-2" />
                </span>
              )}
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

          {/* Fields: title + stepNumber + description */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <InlineField
              label="Title *"
              className="sm:col-span-8"
              error={errors.title}
              show={!!showErr("title")}
              hint="Short, action-oriented"
            >
              <input
                ref={firstInputRef}
                type="text"
                value={step.title ?? ""}
                disabled={disabled}
                maxLength={LIMITS.title.max}
                onChange={(e) => setField("title", e.target.value)}
                onBlur={() => onBlurField(index, "title")}
                placeholder="e.g. Open the package"
                aria-invalid={showErr("title") ? "true" : undefined}
                className={cx(
                  BASE_INPUT,
                  "min-h-[42px] py-2 text-[13px] font-semibold",
                  showErr("title") ? INPUT_BAD : INPUT_OK
                )}
              />
            </InlineField>

            <InlineField
              label="Step # *"
              className="sm:col-span-4"
              error={errors.stepNumber}
              show={!!showErr("stepNumber")}
              hint="Auto — renumber on reorder"
            >
              <input
                type="number"
                inputMode="numeric"
                min={LIMITS.stepNumber.min}
                max={LIMITS.stepNumber.max}
                step="1"
                value={step.stepNumber ?? ""}
                disabled={disabled}
                onChange={(e) => {
                  const raw = e.target.value;
                  setField("stepNumber", raw === "" ? "" : Number(raw));
                }}
                onBlur={() => onBlurField(index, "stepNumber")}
                aria-invalid={showErr("stepNumber") ? "true" : undefined}
                className={cx(
                  BASE_INPUT,
                  "min-h-[42px] py-2 text-[13px] font-bold tabular-nums",
                  showErr("stepNumber") ? INPUT_BAD : INPUT_OK
                )}
              />
            </InlineField>

            <InlineField
              label="Description *"
              className="sm:col-span-12"
              error={errors.description}
              show={!!showErr("description")}
              hint="What the customer should do, and why."
            >
              <textarea
                rows={3}
                value={step.description ?? ""}
                disabled={disabled}
                maxLength={LIMITS.description.max}
                onChange={(e) => setField("description", e.target.value)}
                onBlur={() => onBlurField(index, "description")}
                placeholder="Explain the step in detail…"
                aria-invalid={showErr("description") ? "true" : undefined}
                className={cx(
                  BASE_INPUT,
                  "resize-y leading-relaxed",
                  showErr("description") ? INPUT_BAD : INPUT_OK
                )}
              />
            </InlineField>
          </div>
        </div>
      </div>
    </div>
  );
});

/* =========================================================
   LIVE PREVIEW PANE
========================================================= */
const StepPreview = memo(function StepPreview({ items = [] }) {
  const sorted = useMemo(
    () =>
      items
        .map((s, i) => ({ ...s, _i: i }))
        .filter((s) => String(s.title ?? "").trim() !== "")
        .sort((a, b) => {
          const na = Number.isInteger(a.stepNumber) ? a.stepNumber : 9999;
          const nb = Number.isInteger(b.stepNumber) ? b.stepNumber : 9999;
          if (na !== nb) return na - nb;
          return a._i - b._i;
        }),
    [items]
  );

  const total = sorted.length;

  return (
    <div
      aria-hidden="true"
      className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-50 via-white to-white"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span
            className={cx(
              "grid h-7 w-7 place-items-center rounded-xl ring-1 ring-inset",
              total > 0
                ? "bg-indigo-100 text-indigo-700 ring-indigo-200"
                : "bg-white text-slate-400 ring-slate-200"
            )}
          >
            <IconSteps className="h-3.5 w-3.5" />
          </span>
          <p
            className={cx(
              "text-[10px] font-black uppercase tracking-[0.14em]",
              total > 0 ? "text-indigo-700" : "text-slate-400"
            )}
          >
            Customer sees
          </p>
        </div>
        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-black tabular-nums text-slate-500 ring-1 ring-inset ring-slate-200">
          {total} {total === 1 ? "step" : "steps"}
        </span>
      </div>

      {total === 0 ? (
        <p className="px-4 py-6 text-center text-[11.5px] font-medium leading-5 text-slate-400">
          Add at least one step to see how the walkthrough will appear to
          customers.
        </p>
      ) : (
        <ol className="max-h-[22rem] space-y-3 overflow-y-auto px-4 py-3.5">
          {sorted.map((s, i) => (
            <li key={s._i} className="relative flex items-start gap-3">
              {i < sorted.length - 1 && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-[13px] top-7 bottom-[-12px] w-px bg-gradient-to-b from-indigo-300/60 to-transparent"
                />
              )}
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-indigo-500 text-[10.5px] font-black text-white shadow-sm ring-2 ring-white">
                {Number.isInteger(s.stepNumber) ? s.stepNumber : i + 1}
              </span>
              <div className="min-w-0 flex-1 pb-1">
                <p className="truncate text-[12.5px] font-bold text-slate-900">
                  {s.title}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[11px] font-medium leading-4 text-slate-500">
                  {s.description}
                </p>
              </div>
            </li>
          ))}
        </ol>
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
        "us-glass sticky top-2 z-30 mb-4 hidden rounded-2xl border px-5 py-3 shadow-[0_14px_40px_-20px_rgba(15,23,42,.18)] lg:block",
        hasBlockers
          ? "border-rose-200"
          : dirty
            ? "border-amber-200"
            : "border-slate-200/80"
      )}
      role="region"
      aria-label="Usage step actions"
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
                  ? "Unsaved steps"
                  : "All steps saved"}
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
            disabled={saving || disabled || !canSave}
            title={!canSave ? "Fix validation errors first" : undefined}
            className={cx(
              "inline-flex h-11 min-w-[11rem] items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-bold text-white shadow-lg transition-all duration-150",
              saving || disabled || !canSave
                ? "cursor-not-allowed bg-slate-300 shadow-none"
                : "bg-gradient-to-r from-indigo-500 to-violet-600 shadow-indigo-500/30 hover:from-indigo-600 hover:to-violet-700 hover:shadow-indigo-500/40 active:scale-[.98]"
            )}
            aria-busy={saving || undefined}
          >
            {saving ? (
              <IconLoader className="us-spin h-4 w-4" />
            ) : (
              <IconSave className="h-4 w-4" />
            )}
            <span>{saving ? "Saving…" : "Save steps"}</span>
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
      className="us-dock-in us-glass us-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 px-3 pt-3 lg:hidden"
      role="region"
      aria-label="Usage step actions"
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
              Unsaved steps
            </p>
          ) : (
            <p className="truncate text-[12px] font-bold text-emerald-700">
              All steps saved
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
          {saving ? <IconLoader className="us-spin h-4 w-4" /> : <IconSave className="h-4 w-4" />}
          <span>{saving ? "Saving…" : "Save steps"}</span>
        </button>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */
export default function ProductUsageStep({
  value = [],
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
  useUsageStyles();

  const [touched, setTouched] = useState({});
  const [internalDirty, setInternalDirty] = useState(false);

  /* Always-fresh value ref */
  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);

  /* Baseline for reset / cancel */
  const baselineRef = useRef(value);

  /* Pending focus target */
  const pendingFocusRef = useRef(null);

  /* ------------------------------------------------------
     STATE
  ------------------------------------------------------ */
  const items = useMemo(
    () => (Array.isArray(value) ? value : []),
    [value]
  );

  const errors = useMemo(() => validateUsageSteps(items), [items]);
  const errorCount = useMemo(
    () =>
      Object.values(errors.items || {}).reduce(
        (acc, row) => acc + Object.keys(row).length,
        0
      ) + (errors.root ? 1 : 0),
    [errors]
  );

  /* ------------------------------------------------------
     HELPERS
  ------------------------------------------------------ */
  const commit = useCallback(
    (next) => {
      setInternalDirty(true);
      onChange?.(next);
    },
    [onChange]
  );

  const setRow = useCallback(
    (index, field, val) => {
      const current = valueRef.current;
      const list = Array.isArray(current) ? current : [];
      const next = list.slice();
      next[index] = { ...(next[index] ?? {}), [field]: val };
      commit(next);
    },
    [commit]
  );

  /* Structural changes renumber steps 1..N */
  const renumber = (list) => list.map((s, i) => ({ ...s, stepNumber: i + 1 }));

  const removeRow = useCallback(
    (index) => {
      const current = valueRef.current;
      const list = Array.isArray(current) ? current : [];
      const next = renumber(list.filter((_, i) => i !== index));
      commit(next);

      /* Renumber touched keys */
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
    [commit]
  );

  const duplicateRow = useCallback(
    (index) => {
      const current = valueRef.current;
      const list = Array.isArray(current) ? current : [];
      if (list.length >= LIMITS.maxSteps) return;
      const src = list[index] ?? {};
      const copy = { ...src, id: uid() };
      const next = list.slice();
      next.splice(index + 1, 0, copy);
      commit(renumber(next));
    },
    [commit]
  );

  const moveRow = useCallback(
    (index, direction) => {
      const current = valueRef.current;
      const list = Array.isArray(current) ? current : [];
      const target = index + direction;
      if (target < 0 || target >= list.length) return;
      const next = list.slice();
      [next[index], next[target]] = [next[target], next[index]];
      commit(renumber(next));
    },
    [commit]
  );

  const addRow = useCallback(() => {
    const current = valueRef.current;
    const list = Array.isArray(current) ? current : [];
    if (list.length >= LIMITS.maxSteps) return;
    const newId = uid();
    pendingFocusRef.current = newId;
    const next = [
      ...list,
      {
        id: newId,
        stepNumber: list.length + 1,
        title: "",
        description: "",
      },
    ];
    commit(renumber(next));
  }, [commit]);

  /* Auto-focus newly added row's title */
  useEffect(() => {
    if (!pendingFocusRef.current) return undefined;
    const t = setTimeout(() => {
      const el = document.querySelector(
        `[data-step-id="${pendingFocusRef.current}"] input`
      );
      if (el && typeof el.focus === "function") el.focus();
      pendingFocusRef.current = null;
    }, 60);
    return () => clearTimeout(t);
  }, [items.length]);

  const markBlur = useCallback((index, field) => {
    setTouched((prev) => ({
      ...prev,
      [`${index}.${field}`]: true,
    }));
  }, []);

  /* ------------------------------------------------------
     COMPLETION
  ------------------------------------------------------ */
  const validRows = useMemo(
    () => items.length - Object.keys(errors.items || {}).length,
    [items.length, errors.items]
  );

  const completion =
    items.length === 0 ? 0 : Math.round((validRows / items.length) * 100);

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
    if (errorCount > 0) return;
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
        new CustomEvent("sjr:product-usage-steps:saved", {
          detail: { value: valueRef.current },
        })
      );
    }
  }, [onSave, errorCount, dirtyProp]);

  const handleCancel = useCallback(() => {
    if (typeof onCancel === "function") {
      onCancel();
    } else {
      onChange?.(baselineRef.current);
      setInternalDirty(false);
    }
    setTouched({});
  }, [onCancel, onChange]);

  const handleReset = useCallback(() => {
    if (typeof onReset === "function") {
      onReset();
    } else {
      onChange?.(baselineRef.current);
      setInternalDirty(false);
    }
    setTouched({});
  }, [onReset, onChange]);

  /* ------------------------------------------------------
     RENDER
  ------------------------------------------------------ */
  return (
    <section
      aria-labelledby="product-usage-step-heading"
      className="us-fade-up relative rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,.04)] sm:rounded-3xl"
    >
      {/* Desktop top action bar */}
      <div className="hidden px-5 pt-5 lg:block sm:px-6">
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

      {/* ===================== HEADER ===================== */}
      <header className="relative flex flex-wrap items-start gap-3 border-b border-slate-100 px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-indigo-300 via-violet-500 to-indigo-300 bg-[length:200%_100%] us-ribbon"
        />

        <div
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25"
        >
          <IconSteps className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-indigo-600">
              Walkthrough
            </p>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-slate-500">
              {items.length}/{LIMITS.maxSteps}
            </span>
            {errorCount > 0 && showAllErrors && (
              <span className="us-pop inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-rose-700">
                <IconAlert className="h-3 w-3" />
                {errorCount} issue{errorCount > 1 ? "s" : ""}
              </span>
            )}
          </div>
          <h2
            id="product-usage-step-heading"
            className="mt-1 text-[15px] font-bold tracking-tight text-slate-900 sm:text-base"
          >
            Product usage steps
          </h2>
          <p className="mt-0.5 max-w-2xl text-[11.5px] font-medium leading-5 text-slate-500 sm:text-[12px]">
            Guide the customer through setup, preparation, or care. Every step
            appears as a numbered block on the product page.
          </p>
        </div>
      </header>

      {/* ===================== BODY ===================== */}
      <div className="space-y-5 px-4 py-5 pb-32 sm:space-y-5 sm:px-6 sm:py-6 lg:pb-6">
        {/* Live preview */}
        <StepPreview items={items} />

        {/* Root error */}
        {showAllErrors && errors.root && (
          <div className="us-pop flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3">
            <IconAlert className="mt-px h-4 w-4 shrink-0 text-rose-600" />
            <p className="text-[11.5px] font-bold text-rose-700">
              {errors.root}
            </p>
          </div>
        )}

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
              Steps
            </h3>
            {items.length > 0 && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black tabular-nums text-slate-500">
                {validRows}/{items.length} valid
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={addRow}
            disabled={disabled || items.length >= LIMITS.maxSteps}
            className={cx(
              "group inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-[12px] font-bold transition active:scale-95",
              disabled || items.length >= LIMITS.maxSteps
                ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300"
                : "border-indigo-300 bg-indigo-50 text-indigo-700 hover:border-indigo-400 hover:bg-indigo-100"
            )}
          >
            <IconPlus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
            Add step
          </button>
        </div>

        {/* Empty state */}
        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center sm:py-14">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-3xl bg-white text-indigo-600 shadow-sm ring-1 ring-inset ring-slate-200 us-float">
              <IconSteps className="h-6 w-6" />
            </div>
            <p className="mt-3 text-[13.5px] font-bold text-slate-700">
              No usage steps yet
            </p>
            <p className="mx-auto mt-1 max-w-md text-[11.5px] font-medium leading-5 text-slate-500">
              Walk customers through the first thing they should do — unpack,
              assemble, prepare, or apply the product.
            </p>
            <button
              type="button"
              onClick={addRow}
              disabled={disabled}
              className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 text-[12px] font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:-translate-y-0.5 hover:from-indigo-600 hover:to-violet-700 active:translate-y-0 active:scale-[0.98]"
            >
              <IconPlus className="h-4 w-4" />
              Add your first step
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((step, index) => (
              <div key={step.id || index} data-step-id={step.id}>
                <StepCard
                  step={step}
                  index={index}
                  total={items.length}
                  errors={errors.items?.[index] || {}}
                  touched={touched}
                  disabled={disabled}
                  onChange={setRow}
                  onRemove={removeRow}
                  onDuplicate={duplicateRow}
                  onMove={moveRow}
                  onBlurField={markBlur}
                />
              </div>
            ))}
          </div>
        )}

        {/* Foot note */}
        <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
          <span
            aria-hidden="true"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-indigo-700 ring-1 ring-inset ring-slate-200"
          >
            <IconInfo className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[11.5px] font-bold text-slate-700 sm:text-[12px]">
              Step numbers auto-renumber
            </p>
            <p className="mt-0.5 text-[11px] font-medium leading-5 text-slate-500 sm:text-[11.5px]">
              When you add, reorder, or delete a step, every step's number is
              recalculated from its position. Editing the number field directly
              keeps your value until a structural change occurs.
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
        onSave={handleSave}
        onCancel={handleCancel}
        disabled={disabled}
        completion={completion}
      />
    </section>
  );
}