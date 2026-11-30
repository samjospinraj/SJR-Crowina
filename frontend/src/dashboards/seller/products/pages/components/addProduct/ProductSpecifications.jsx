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
   PRODUCT SPECIFICATIONS  ·  v2
   ---------------------------------------------------------
   Mirrors models/seller/product/ProductSpecification.js

   REQUIRED (*) per item
     key        2..120
     value      1..5000
     sortOrder  0..1000  (integer)

   OPTIONAL
     group      2..100

   HARD LIMITS
     • Up to 100 specs per product
     • Duplicate (group + key) is rejected — case-insensitive
     • sortOrder must be a real integer (numeric strings rejected)

   NEW IN v2
   ---------------------------------------------------------
   • Save / Cancel / Reset moved to a STICKY TOP ACTION BAR
     (desktop) + FLOATING BOTTOM DOCK (mobile).
   • Preserves user-set sortOrder — only auto-fills blanks.
   • Better duplicate error messages — mentions the key.
   • Focus management: new row's first input auto-focuses.
   • Internal dirty tracking with optional parent override.
   • Rich 2026 animations.
========================================================= */

/* =========================================================
   LIMITS
========================================================= */
const LIMITS = Object.freeze({
  maxSpecs: 100,
  group: { min: 2, max: 100 },
  key: { min: 2, max: 120 },
  value: { min: 1, max: 5000 },
  sortOrder: { min: 0, max: 1000 },
});

const CTRL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/* =========================================================
   VALIDATOR
========================================================= */
export function validateSpecifications(list = []) {
  const errors = { items: {}, root: null };

  if (!Array.isArray(list)) {
    errors.root = "Specifications must be a list.";
    return errors;
  }

  if (list.length > LIMITS.maxSpecs) {
    errors.root = `You can add up to ${LIMITS.maxSpecs} specifications.`;
  }

  const seen = new Map();

  list.forEach((item, i) => {
    const row = item ?? {};
    const rowErrors = {};

    /* ---------------- group ---------------- */
    const g = String(row.group ?? "").trim();
    if (g) {
      if (CTRL_RE.test(g)) rowErrors.group = "Contains invalid characters.";
      else if (g.length < LIMITS.group.min) rowErrors.group = `At least ${LIMITS.group.min} characters.`;
      else if (g.length > LIMITS.group.max) rowErrors.group = `Max ${LIMITS.group.max} characters.`;
    }

    /* ---------------- key (*) ---------------- */
    const k = String(row.key ?? "").trim();
    if (!k) rowErrors.key = "Key is required.";
    else if (CTRL_RE.test(k)) rowErrors.key = "Contains invalid characters.";
    else if (k.length < LIMITS.key.min) rowErrors.key = `At least ${LIMITS.key.min} characters.`;
    else if (k.length > LIMITS.key.max) rowErrors.key = `Max ${LIMITS.key.max} characters.`;

    /* ---------------- value (*) ---------------- */
    const v = String(row.value ?? "").trim();
    if (!v) rowErrors.value = "Value is required.";
    else if (CTRL_RE.test(v)) rowErrors.value = "Contains invalid characters.";
    else if (v.length < LIMITS.value.min) rowErrors.value = `At least ${LIMITS.value.min} characters.`;
    else if (v.length > LIMITS.value.max) rowErrors.value = `Max ${LIMITS.value.max} characters.`;

    /* ---------------- sortOrder (*) ---------------- */
    const s = row.sortOrder;
    if (s === undefined || s === null || s === "") {
      rowErrors.sortOrder = "Sort order is required.";
    } else if (typeof s !== "number" || !Number.isFinite(s)) {
      rowErrors.sortOrder = "Must be a number.";
    } else if (!Number.isInteger(s)) {
      rowErrors.sortOrder = "Must be a whole number.";
    } else if (s < LIMITS.sortOrder.min) {
      rowErrors.sortOrder = `Cannot be less than ${LIMITS.sortOrder.min}.`;
    } else if (s > LIMITS.sortOrder.max) {
      rowErrors.sortOrder = `Cannot exceed ${LIMITS.sortOrder.max}.`;
    }

    /* ---------------- duplicate (group + key) ---------------- */
    if (k && !rowErrors.key) {
      const dupKey = `${g.toLowerCase()}::${k.toLowerCase()}`;
      if (seen.has(dupKey)) {
        rowErrors.key = `"${k}" is already used${g ? ` in group "${g}"` : ""}.`;
      } else {
        seen.set(dupKey, i);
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
@keyframes sp-fade-up{from{opacity:0;transform:translate3d(0,14px,0)}to{opacity:1;transform:none}}
@keyframes sp-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.05)}100%{opacity:1;transform:scale(1)}}
@keyframes sp-slide-in{from{opacity:0;transform:translate3d(0,-6px,0)}to{opacity:1;transform:none}}
@keyframes sp-spin{to{transform:rotate(360deg)}}
@keyframes sp-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
@keyframes sp-breathe{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes sp-dock-in{from{opacity:0;transform:translateY(100%)}to{opacity:1;transform:translateY(0)}}
@keyframes sp-ribbon{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes sp-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}

.sp-fade-up{animation:sp-fade-up .45s cubic-bezier(.16,1,.3,1) both}
.sp-pop{animation:sp-pop .25s cubic-bezier(.16,1,.3,1) both}
.sp-slide-in{animation:sp-slide-in .25s cubic-bezier(.16,1,.3,1) both}
.sp-spin{animation:sp-spin .9s linear infinite}
.sp-shake{animation:sp-shake .35s ease-in-out}
.sp-breathe{animation:sp-breathe 2.4s ease-in-out infinite}
.sp-dock-in{animation:sp-dock-in .4s cubic-bezier(.16,1,.3,1) both}
.sp-ribbon{background-size:200% 100%;animation:sp-ribbon 7s ease-in-out infinite}
.sp-float{animation:sp-float 4s ease-in-out infinite}

.sp-glass{
  background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(255,255,255,.82));
  backdrop-filter:blur(18px) saturate(180%);
  -webkit-backdrop-filter:blur(18px) saturate(180%);
}

.sp-safe-bottom{padding-bottom:max(env(safe-area-inset-bottom), .5rem)}

@media (prefers-reduced-motion: reduce){
  .sp-fade-up,.sp-pop,.sp-slide-in,.sp-spin,.sp-shake,.sp-breathe,.sp-dock-in,.sp-ribbon,.sp-float{
    animation:none!important
  }
  *{transition-duration:.01ms!important}
}
`;

const STYLE_ID = "sjr-product-specifications-v2";
let styleInjected = false;

function useSpecStyles() {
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

let seq = 0;
const uid = () =>
  `sp_${Date.now().toString(36)}_${(seq++).toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;

/* =========================================================
   ICONS
========================================================= */
const IconAlert = memo((p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm0-13a1 1 0 011 1v4a1 1 0 11-2 0V6a1 1 0 011-1zm0 9a1.25 1.25 0 100-2.5A1.25 1.25 0 0010 14z" clipRule="evenodd" />
  </svg>
));

const IconList = memo((p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M4 5.5a1.5 1.5 0 113 0 1.5 1.5 0 01-3 0zm0 6.5a1.5 1.5 0 113 0 1.5 1.5 0 01-3 0zm0 6.5a1.5 1.5 0 113 0 1.5 1.5 0 01-3 0zM9.5 5.5A.75.75 0 0110.25 4.75h9a.75.75 0 010 1.5h-9A.75.75 0 019.5 5.5zm0 6.5a.75.75 0 01.75-.75h9a.75.75 0 010 1.5h-9A.75.75 0 019.5 12zm0 6.5a.75.75 0 01.75-.75h9a.75.75 0 010 1.5h-9A.75.75 0 019.5 18.5z" />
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
      aria-label={`Specifications completion ${clamped}%`}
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
        <p className="sp-pop mt-1 flex items-start gap-1 text-[10.5px] font-medium leading-tight text-rose-600">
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
   SPEC ROW
========================================================= */
const SpecRow = memo(function SpecRow({
  row, index, total, errors = {}, touched = {}, disabled,
  onChange, onRemove, onDuplicate, onMove, onBlurField,
  firstInputRef,
}) {
  const showErr = useCallback(
    (field) => touched[`${index}.${field}`] && errors[field],
    [touched, index, errors]
  );

  const setField = (field, value) => onChange(index, field, value);

  /* sortOrder — accepts numeric strings, converts to Number */
  const handleSortOrder = (raw) => {
    if (raw === "") {
      setField("sortOrder", "");
      return;
    }
    const n = Number(raw);
    setField("sortOrder", Number.isFinite(n) ? n : raw);
  };

  /* Live key validity for green check */
  const keyValid = (() => {
    const k = String(row.key ?? "").trim();
    return (
      k.length >= LIMITS.key.min &&
      k.length <= LIMITS.key.max &&
      !errors.key
    );
  })();

  return (
    <div
      style={{ animationDelay: `${Math.min(index, 8) * 25}ms` }}
      className="sp-slide-in group/row relative rounded-2xl border border-slate-200/80 bg-white p-3 transition-shadow duration-200 hover:shadow-[0_8px_24px_-20px_rgba(15,23,42,.4)] sm:p-3.5"
    >
      {/* Row number chip + actions */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-black tabular-nums text-slate-500">
          <span
            aria-hidden="true"
            className="grid h-4 w-4 place-items-center rounded-full bg-white text-[9px]"
          >
            {index + 1}
          </span>
          <span className="truncate max-w-[10rem]">
            {row.group ? row.group : "Ungrouped"}
          </span>
          {keyValid && (
            <span className="sp-pop grid h-3.5 w-3.5 place-items-center rounded-full bg-emerald-500 text-white">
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

      {/* Inputs grid: 12 cols desktop, stacked on mobile */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <InlineField
          label="Group"
          className="sm:col-span-3"
          error={errors.group}
          show={!!showErr("group")}
          hint="Optional · e.g. Dimensions"
        >
          <input
            type="text"
            value={row.group ?? ""}
            disabled={disabled}
            maxLength={LIMITS.group.max}
            onChange={(e) => setField("group", e.target.value)}
            onBlur={() => onBlurField(index, "group")}
            placeholder="Group"
            aria-invalid={showErr("group") ? "true" : undefined}
            className={cx(
              BASE_INPUT,
              "min-h-[40px] py-2 text-[13px]",
              showErr("group") ? INPUT_BAD : INPUT_OK
            )}
          />
        </InlineField>

        <InlineField
          label="Key *"
          className="sm:col-span-4"
          error={errors.key}
          show={!!showErr("key")}
          hint="e.g. Weight"
        >
          <input
            ref={firstInputRef}
            type="text"
            value={row.key ?? ""}
            disabled={disabled}
            maxLength={LIMITS.key.max}
            onChange={(e) => setField("key", e.target.value)}
            onBlur={() => onBlurField(index, "key")}
            placeholder="Key"
            aria-invalid={showErr("key") ? "true" : undefined}
            className={cx(
              BASE_INPUT,
              "min-h-[40px] py-2 text-[13px] font-semibold",
              showErr("key") ? INPUT_BAD : INPUT_OK
            )}
          />
        </InlineField>

        <InlineField
          label="Value *"
          className="sm:col-span-3"
          error={errors.value}
          show={!!showErr("value")}
          hint="e.g. 1.2 kg"
        >
          <input
            type="text"
            value={row.value ?? ""}
            disabled={disabled}
            maxLength={LIMITS.value.max}
            onChange={(e) => setField("value", e.target.value)}
            onBlur={() => onBlurField(index, "value")}
            placeholder="Value"
            aria-invalid={showErr("value") ? "true" : undefined}
            className={cx(
              BASE_INPUT,
              "min-h-[40px] py-2 text-[13px]",
              showErr("value") ? INPUT_BAD : INPUT_OK
            )}
          />
        </InlineField>

        <InlineField
          label="Sort *"
          className="sm:col-span-2"
          error={errors.sortOrder}
          show={!!showErr("sortOrder")}
          hint="0–1000"
        >
          <input
            type="number"
            inputMode="numeric"
            min={LIMITS.sortOrder.min}
            max={LIMITS.sortOrder.max}
            step="1"
            value={row.sortOrder ?? ""}
            disabled={disabled}
            onChange={(e) => handleSortOrder(e.target.value)}
            onBlur={() => onBlurField(index, "sortOrder")}
            placeholder={String(index)}
            aria-invalid={showErr("sortOrder") ? "true" : undefined}
            className={cx(
              BASE_INPUT,
              "min-h-[40px] py-2 text-[13px] tabular-nums",
              showErr("sortOrder") ? INPUT_BAD : INPUT_OK
            )}
          />
        </InlineField>
      </div>
    </div>
  );
});

/* =========================================================
   LIVE PREVIEW PANE
========================================================= */
const SpecPreview = memo(function SpecPreview({ items = [] }) {
  const grouped = useMemo(() => {
    const sorted = items
      .map((it, i) => ({ ...it, _i: i }))
      .filter((it) => String(it.key ?? "").trim() !== "")
      .sort((a, b) => {
        const sa = Number.isFinite(a.sortOrder) ? a.sortOrder : 9999;
        const sb = Number.isFinite(b.sortOrder) ? b.sortOrder : 9999;
        if (sa !== sb) return sa - sb;
        return a._i - b._i;
      });

    const buckets = new Map();
    for (const s of sorted) {
      const g = String(s.group ?? "").trim() || "";
      if (!buckets.has(g)) buckets.set(g, []);
      buckets.get(g).push(s);
    }
    return Array.from(buckets.entries());
  }, [items]);

  const total = grouped.reduce((acc, [, arr]) => acc + arr.length, 0);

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
            <IconList className="h-3.5 w-3.5" />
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
          {total} {total === 1 ? "spec" : "specs"}
        </span>
      </div>

      {total === 0 ? (
        <p className="px-4 py-6 text-center text-[11.5px] font-medium leading-5 text-slate-400">
          Add at least one specification to see how it will appear on the
          product page.
        </p>
      ) : (
        <div className="max-h-64 space-y-3 overflow-y-auto px-4 py-3.5 sm:max-h-80">
          {grouped.map(([group, rows]) => (
            <div key={group || "__ungrouped"}>
              {group && (
                <p className="mb-1.5 text-[10px] font-black uppercase tracking-[0.1em] text-slate-500">
                  {group}
                </p>
              )}
              <div className="space-y-1">
                {rows.map((r) => (
                  <div
                    key={r._i}
                    className="flex items-start justify-between gap-3 rounded-xl bg-white px-3 py-1.5 text-[12.5px] ring-1 ring-inset ring-slate-100"
                  >
                    <span className="font-bold text-slate-500">{r.key}</span>
                    <span className="min-w-0 truncate text-right font-bold text-slate-900">
                      {r.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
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
        "sp-glass sticky top-2 z-30 mb-4 hidden rounded-2xl border px-5 py-3 shadow-[0_14px_40px_-20px_rgba(15,23,42,.18)] lg:block",
        hasBlockers
          ? "border-rose-200"
          : dirty
            ? "border-amber-200"
            : "border-slate-200/80"
      )}
      role="region"
      aria-label="Specifications actions"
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
                  ? "Unsaved specifications"
                  : "Specifications saved"}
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
              <IconLoader className="sp-spin h-4 w-4" />
            ) : (
              <IconSave className="h-4 w-4" />
            )}
            <span>{saving ? "Saving…" : "Save specs"}</span>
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
      className="sp-dock-in sp-glass sp-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 px-3 pt-3 lg:hidden"
      role="region"
      aria-label="Specifications actions"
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
              Unsaved specifications
            </p>
          ) : (
            <p className="truncate text-[12px] font-bold text-emerald-700">
              Specifications saved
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
          {saving ? <IconLoader className="sp-spin h-4 w-4" /> : <IconSave className="h-4 w-4" />}
          <span>{saving ? "Saving…" : "Save specs"}</span>
        </button>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */
export default function ProductSpecifications({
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
  useSpecStyles();

  const [touched, setTouched] = useState({});
  const [internalDirty, setInternalDirty] = useState(false);

  /* Always-fresh value ref */
  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);

  /* Baseline for reset / cancel */
  const baselineRef = useRef(value);

  /* Ref to the newly-added row's first input */
  const pendingFocusRef = useRef(null);

  /* ------------------------------------------------------
     STATE
  ------------------------------------------------------ */
  const items = useMemo(
    () => (Array.isArray(value) ? value : []),
    [value]
  );

  const errors = useMemo(() => validateSpecifications(items), [items]);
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

  const removeRow = useCallback(
    (index) => {
      const current = valueRef.current;
      const list = Array.isArray(current) ? current : [];
      const next = list.filter((_, i) => i !== index);
      commit(next);

      /* Clean touched keys */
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
      if (list.length >= LIMITS.maxSpecs) return;
      const src = list[index] ?? {};
      const copy = { ...src, id: uid() };
      const next = list.slice();
      next.splice(index + 1, 0, copy);
      commit(next);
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
      /* Reset sort orders to match new positions */
      commit(next.map((r, i) => ({ ...r, sortOrder: i })));
    },
    [commit]
  );

  const addRow = useCallback(() => {
    const current = valueRef.current;
    const list = Array.isArray(current) ? current : [];
    if (list.length >= LIMITS.maxSpecs) return;
    const last = list[list.length - 1];
    const nextGroup = last?.group ?? "";
    const newId = uid();
    pendingFocusRef.current = newId;
    const next = [
      ...list,
      {
        id: newId,
        group: nextGroup,
        key: "",
        value: "",
        sortOrder: list.length,
      },
    ];
    commit(next);
  }, [commit]);

  /* Auto-focus newly added row */
  useEffect(() => {
    if (!pendingFocusRef.current) return undefined;
    const t = setTimeout(() => {
      const el = document.querySelector(
        `[data-row-id="${pendingFocusRef.current}"] input`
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
    items.length === 0
      ? 0
      : Math.round((validRows / items.length) * 100);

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
        new CustomEvent("sjr:product-specifications:saved", {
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
      aria-labelledby="product-specifications-heading"
      className="sp-fade-up relative rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,.04)] sm:rounded-3xl"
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
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-indigo-300 via-violet-500 to-indigo-300 bg-[length:200%_100%] sp-ribbon"
        />

        <div
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25"
        >
          <IconList className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-indigo-600">
              Specifications
            </p>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-slate-500">
              {items.length}/{LIMITS.maxSpecs}
            </span>
            {errorCount > 0 && showAllErrors && (
              <span className="sp-pop inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-rose-700">
                <IconAlert className="h-3 w-3" />
                {errorCount} issue{errorCount > 1 ? "s" : ""}
              </span>
            )}
          </div>
          <h2
            id="product-specifications-heading"
            className="mt-1 text-[15px] font-bold tracking-tight text-slate-900 sm:text-base"
          >
            Product specifications
          </h2>
          <p className="mt-0.5 max-w-2xl text-[11.5px] font-medium leading-5 text-slate-500 sm:text-[12px]">
            Key-value pairs describing measurable or factual attributes. Group
            them (e.g. Dimensions, Material, Power) to keep the page tidy.
          </p>
        </div>
      </header>

      {/* ===================== BODY ===================== */}
      <div className="space-y-5 px-4 py-5 pb-32 sm:space-y-5 sm:px-6 sm:py-6 lg:pb-6">
        {/* Live preview */}
        <SpecPreview items={items} />

        {/* Root error */}
        {showAllErrors && errors.root && (
          <div className="sp-pop flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3">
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
              Rows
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
            disabled={disabled || items.length >= LIMITS.maxSpecs}
            className={cx(
              "group inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-[12px] font-bold transition active:scale-95",
              disabled || items.length >= LIMITS.maxSpecs
                ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300"
                : "border-indigo-300 bg-indigo-50 text-indigo-700 hover:border-indigo-400 hover:bg-indigo-100"
            )}
          >
            <IconPlus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
            Add row
          </button>
        </div>

        {/* Empty state */}
        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center sm:py-14">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-3xl bg-white text-indigo-600 shadow-sm ring-1 ring-inset ring-slate-200 sp-float">
              <IconList className="h-6 w-6" />
            </div>
            <p className="mt-3 text-[13.5px] font-bold text-slate-700">
              No specifications yet
            </p>
            <p className="mx-auto mt-1 max-w-md text-[11.5px] font-medium leading-5 text-slate-500">
              Add measurable or factual attributes like Weight, Material,
              Warranty. Leave the group blank if you want everything in one
              list.
            </p>
            <button
              type="button"
              onClick={addRow}
              disabled={disabled}
              className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 text-[12px] font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:-translate-y-0.5 hover:from-indigo-600 hover:to-violet-700 active:translate-y-0 active:scale-[0.98]"
            >
              <IconPlus className="h-4 w-4" />
              Add your first specification
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((row, index) => (
              <div
                key={row.id || index}
                data-row-id={row.id}
              >
                <SpecRow
                  row={row}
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
              How duplicates work
            </p>
            <p className="mt-0.5 text-[11px] font-medium leading-5 text-slate-500 sm:text-[11.5px]">
              The same <b>key</b> is only allowed once per group. So you can
              have <b>Dimensions → Width</b> and <b>Technical → Width</b>, but
              not two <b>Dimensions → Width</b> rows.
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