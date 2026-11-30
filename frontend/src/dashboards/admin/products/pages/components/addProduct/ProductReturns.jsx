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
   PRODUCT RETURN POLICY  ·  v2
   ---------------------------------------------------------
   Mirrors models/seller/product/ProductReturnPolicy.js

   THREE INDEPENDENT BLOCKS
     • Cancellation — toggle + policy (required if enabled)
     • Returns      — toggle + returnWindow + policy +
                      conditions + refundMethod
     • Replacement  — toggle (only meaningful when returnable)
     • Refund       — toggle + processing time (when available)

   MODEL-ALIGNED FIELDS
     cancellationAvailable  BOOLEAN  (default true)
     cancellationPolicy     TEXT     (required when available)
     returnable             BOOLEAN  (default false)
     returnWindow           INTEGER  (1–365, required when returnable)
     returnPolicy           TEXT     (required when returnable)
     returnConditions       TEXT     (required when returnable)
     refundMethod           STRING   (2–100, required when returnable)
     replacementAvailable   BOOLEAN
     refundAvailable        BOOLEAN
     refundProcessingTime   STRING   (required when refundAvailable)
     nonReturnableConditions TEXT    (optional)

   NOTE — `returnUntil` is NOT part of this model.
     It's computed at delivery:
       returnUntil = deliveredAt + returnWindow days
     and stored on the OrderItem (order-scoped).

   NEW IN v2
   ---------------------------------------------------------
   • Save / Cancel / Reset moved to a STICKY TOP ACTION BAR
     (desktop) + FLOATING BOTTOM DOCK (mobile).
   • Model-aligned: added returnWindow, refundAvailable,
     refundProcessingTime, nonReturnableConditions.
   • Removed returnUntil (order-scoped, not product-scoped).
   • Internal dirty tracking with optional parent override.
   • Rich 2026 animations.
========================================================= */

/* =========================================================
   LIMITS  (mirrors backend)
========================================================= */
const LIMITS = Object.freeze({
  policyText: { min: 2, max: 5000 },
  refundMethod: { min: 2, max: 100 },
  refundProcessingTime: { min: 2, max: 100 },
  returnWindow: { min: 1, max: 365 },
});

const CTRL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

const REFUND_METHOD_SUGGESTIONS = [
  "Original payment method",
  "Store credit",
  "Bank transfer",
  "UPI refund",
  "Replacement only",
];

/* =========================================================
   VALIDATOR  (mirrors model validators)
========================================================= */
export function validateReturnPolicy(v = {}) {
  const errors = {};
  const has = (x) =>
    x !== undefined && x !== null && String(x).trim() !== "";

  const cancellationAvailable = v.cancellationAvailable !== false;
  const returnable = v.returnable === true;
  const replacementAvailable = v.replacementAvailable === true;
  const refundAvailable = v.refundAvailable === true;

  /* ---------------- cancellation ---------------- */
  if (cancellationAvailable) {
    const s = String(v.cancellationPolicy ?? "").trim();
    if (!s) {
      errors.cancellationPolicy = "Cancellation policy is required.";
    } else if (s.length < LIMITS.policyText.min) {
      errors.cancellationPolicy = `Must be at least ${LIMITS.policyText.min} characters.`;
    } else if (s.length > LIMITS.policyText.max) {
      errors.cancellationPolicy = `Must not exceed ${LIMITS.policyText.max} characters.`;
    } else if (CTRL_RE.test(s)) {
      errors.cancellationPolicy = "Contains invalid characters.";
    }
  } else if (has(v.cancellationPolicy)) {
    errors.cancellationPolicy =
      "Remove the policy text or turn cancellation back on.";
  }

  /* ---------------- returns ---------------- */
  if (returnable) {
    /* returnWindow */
    const rw = v.returnWindow;
    if (rw === undefined || rw === null || rw === "") {
      errors.returnWindow = "Return window is required.";
    } else if (
      typeof rw !== "number" ||
      !Number.isFinite(rw) ||
      !Number.isInteger(rw)
    ) {
      errors.returnWindow = "Must be a whole number of days.";
    } else if (rw < LIMITS.returnWindow.min) {
      errors.returnWindow = `Must be at least ${LIMITS.returnWindow.min} day.`;
    } else if (rw > LIMITS.returnWindow.max) {
      errors.returnWindow = `Cannot exceed ${LIMITS.returnWindow.max} days.`;
    }

    /* returnPolicy */
    const rp = String(v.returnPolicy ?? "").trim();
    if (!rp) errors.returnPolicy = "Return policy is required.";
    else if (rp.length < LIMITS.policyText.min)
      errors.returnPolicy = `Must be at least ${LIMITS.policyText.min} characters.`;
    else if (rp.length > LIMITS.policyText.max)
      errors.returnPolicy = `Must not exceed ${LIMITS.policyText.max} characters.`;
    else if (CTRL_RE.test(rp))
      errors.returnPolicy = "Contains invalid characters.";

    /* returnConditions */
    const rc = String(v.returnConditions ?? "").trim();
    if (!rc) errors.returnConditions = "Return conditions are required.";
    else if (rc.length < LIMITS.policyText.min)
      errors.returnConditions = `Must be at least ${LIMITS.policyText.min} characters.`;
    else if (rc.length > LIMITS.policyText.max)
      errors.returnConditions = `Must not exceed ${LIMITS.policyText.max} characters.`;
    else if (CTRL_RE.test(rc))
      errors.returnConditions = "Contains invalid characters.";

    /* refundMethod */
    const rm = String(v.refundMethod ?? "").trim();
    if (!rm) errors.refundMethod = "Refund method is required.";
    else if (rm.length < LIMITS.refundMethod.min)
      errors.refundMethod = `Must be at least ${LIMITS.refundMethod.min} characters.`;
    else if (rm.length > LIMITS.refundMethod.max)
      errors.refundMethod = `Must not exceed ${LIMITS.refundMethod.max} characters.`;
    else if (CTRL_RE.test(rm))
      errors.refundMethod = "Contains invalid characters.";
  } else {
    /* Orphan text when returnable is off */
    if (has(v.returnPolicy)) errors.returnPolicy = "Not allowed when returns are off.";
    if (has(v.returnConditions)) errors.returnConditions = "Not allowed when returns are off.";
    if (has(v.refundMethod)) errors.refundMethod = "Not allowed when returns are off.";
    if (has(v.returnWindow) && v.returnWindow !== "" && v.returnWindow !== 0) {
      errors.returnWindow = "Not allowed when returns are off.";
    }
    if (replacementAvailable) {
      errors.replacementAvailable =
        "Replacement is only meaningful when returns are allowed.";
    }
  }

  /* ---------------- refund ---------------- */
  if (refundAvailable) {
    const rpt = String(v.refundProcessingTime ?? "").trim();
    if (!rpt) {
      errors.refundProcessingTime = "Refund processing time is required.";
    } else if (rpt.length < LIMITS.refundProcessingTime.min) {
      errors.refundProcessingTime = `Must be at least ${LIMITS.refundProcessingTime.min} characters.`;
    } else if (rpt.length > LIMITS.refundProcessingTime.max) {
      errors.refundProcessingTime = `Must not exceed ${LIMITS.refundProcessingTime.max} characters.`;
    } else if (CTRL_RE.test(rpt)) {
      errors.refundProcessingTime = "Contains invalid characters.";
    }
  } else if (has(v.refundProcessingTime)) {
    errors.refundProcessingTime =
      "Remove the text or turn refund back on.";
  }

  /* ---------------- nonReturnableConditions (always optional) ---------------- */
  if (has(v.nonReturnableConditions)) {
    const nrc = String(v.nonReturnableConditions).trim();
    if (nrc.length < LIMITS.policyText.min) {
      errors.nonReturnableConditions = `Must be at least ${LIMITS.policyText.min} characters.`;
    } else if (nrc.length > LIMITS.policyText.max) {
      errors.nonReturnableConditions = `Must not exceed ${LIMITS.policyText.max} characters.`;
    } else if (CTRL_RE.test(nrc)) {
      errors.nonReturnableConditions = "Contains invalid characters.";
    }
  }

  return errors;
}

/* =========================================================
   MOTION CSS
========================================================= */
const MOTION_CSS = `
@keyframes pr-fade-up{from{opacity:0;transform:translate3d(0,14px,0)}to{opacity:1;transform:none}}
@keyframes pr-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.05)}100%{opacity:1;transform:scale(1)}}
@keyframes pr-chip{from{opacity:0;transform:scale(.85) translateY(4px)}to{opacity:1;transform:none}}
@keyframes pr-spin{to{transform:rotate(360deg)}}
@keyframes pr-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
@keyframes pr-breathe{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes pr-dock-in{from{opacity:0;transform:translateY(100%)}to{opacity:1;transform:translateY(0)}}
@keyframes pr-ribbon{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes pr-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
@keyframes pr-slide-open{from{opacity:0;transform:translate3d(0,-6px,0)}to{opacity:1;transform:none}}

.pr-fade-up{animation:pr-fade-up .45s cubic-bezier(.16,1,.3,1) both}
.pr-pop{animation:pr-pop .25s cubic-bezier(.16,1,.3,1) both}
.pr-chip{animation:pr-chip .22s cubic-bezier(.16,1,.3,1) both}
.pr-spin{animation:pr-spin .9s linear infinite}
.pr-shake{animation:pr-shake .35s ease-in-out}
.pr-breathe{animation:pr-breathe 2.4s ease-in-out infinite}
.pr-dock-in{animation:pr-dock-in .4s cubic-bezier(.16,1,.3,1) both}
.pr-ribbon{background-size:200% 100%;animation:pr-ribbon 7s ease-in-out infinite}
.pr-float{animation:pr-float 4s ease-in-out infinite}
.pr-slide-open{animation:pr-slide-open .3s cubic-bezier(.16,1,.3,1) both}

.pr-glass{
  background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(255,255,255,.82));
  backdrop-filter:blur(18px) saturate(180%);
  -webkit-backdrop-filter:blur(18px) saturate(180%);
}

.pr-safe-bottom{padding-bottom:max(env(safe-area-inset-bottom), .5rem)}

@media (prefers-reduced-motion: reduce){
  .pr-fade-up,.pr-pop,.pr-chip,.pr-spin,.pr-shake,.pr-breathe,.pr-dock-in,.pr-ribbon,.pr-float,.pr-slide-open{
    animation:none!important
  }
  *{transition-duration:.01ms!important}
}
`;

const STYLE_ID = "sjr-product-returns-v2";
let styleInjected = false;

function useReturnStyles() {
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
   ICONS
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

const IconRotate = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M3 12a9 9 0 1 0 3-6.7M3 3v5h5" />
  </svg>
));

const IconInfo = memo((p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9 9a1 1 0 012 0v5a1 1 0 11-2 0V9zm1-4a1 1 0 100 2 1 1 0 000-2z" clipRule="evenodd" />
  </svg>
));

const IconX = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" {...p}>
    <path d="M6 6l8 8M14 6l-8 8" />
  </svg>
));

const IconCheck = memo((p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path fillRule="evenodd" d="M16.7 5.3a1 1 0 010 1.4l-7.5 7.5a1 1 0 01-1.4 0l-3.5-3.5a1 1 0 011.4-1.4l2.8 2.8 6.8-6.8a1 1 0 011.4 0z" clipRule="evenodd" />
  </svg>
));

const IconSwap = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M7 4v13l-3-3M17 20V7l3 3" />
  </svg>
));

const IconCash = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <rect x="3" y="6" width="18" height="12" rx="2" />
    <circle cx="12" cy="12" r="2.5" />
    <path d="M6 10h.01M18 14h.01" />
  </svg>
));

const IconCalendar = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <rect x="3" y="4.5" width="14" height="12" rx="2" />
    <path d="M3 8.5h14M7 3.5v2M13 3.5v2" />
  </svg>
));

const IconShield = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M12 3l7 3v6c0 4.5-3 8-7 9-4-1-7-4.5-7-9V6z" />
    <path d="m9 12 2 2 4-4" />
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
      aria-label={`Return policy completion ${clamped}%`}
    >
      <svg viewBox="0 0 40 40" className="-rotate-90" style={{ width: size, height: size }}>
        <circle cx="20" cy="20" r={r} strokeWidth="4" className="fill-none stroke-slate-200/80" />
        <circle
          cx="20" cy="20" r={r} strokeWidth="4" strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * clamped) / 100}
          className={cx(
            "fill-none transition-[stroke-dashoffset] duration-700 ease-out",
            done ? "stroke-emerald-500" : "stroke-emerald-500"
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
  id, label, required, hint, error, show, className, delay = 0,
  action, valid, children,
}) {
  return (
    <div
      className={cx("pr-fade-up group", className)}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <label
          htmlFor={id}
          className="flex items-center gap-2 text-[12.5px] font-semibold tracking-tight text-slate-700 transition-colors duration-200 group-focus-within:text-emerald-700 sm:text-[13px]"
        >
          <span>{label}</span>
          {required && <span className="text-rose-500" aria-hidden="true">*</span>}
          {valid && !show && (
            <span className="pr-pop grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-white">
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
            className="pr-pop flex items-start gap-1.5 text-[11.5px] font-medium leading-tight text-rose-600 sm:text-[12px]"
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
   RULE TOGGLE
========================================================= */
const RuleToggle = memo(function RuleToggle({
  enabled, onToggle, disabled, icon, title, subtitle,
  tone = "emerald", badge,
}) {
  const tones = {
    emerald: {
      on: "border-emerald-300 bg-gradient-to-br from-emerald-50 via-white to-white shadow-[0_8px_24px_-20px_rgba(16,185,129,.7)]",
      icon: "bg-gradient-to-br from-emerald-500 to-emerald-600 text-white ring-emerald-300",
      track: "bg-emerald-500",
    },
    amber: {
      on: "border-amber-300 bg-gradient-to-br from-amber-50 via-white to-white shadow-[0_8px_24px_-20px_rgba(245,158,11,.7)]",
      icon: "bg-gradient-to-br from-amber-500 to-amber-600 text-white ring-amber-300",
      track: "bg-amber-500",
    },
    violet: {
      on: "border-violet-300 bg-gradient-to-br from-violet-50 via-white to-white shadow-[0_8px_24px_-20px_rgba(139,92,246,.7)]",
      icon: "bg-gradient-to-br from-violet-500 to-violet-600 text-white ring-violet-300",
      track: "bg-violet-500",
    },
    sky: {
      on: "border-sky-300 bg-gradient-to-br from-sky-50 via-white to-white shadow-[0_8px_24px_-20px_rgba(56,189,248,.7)]",
      icon: "bg-gradient-to-br from-sky-500 to-sky-600 text-white ring-sky-300",
      track: "bg-sky-500",
    },
  };

  const t = tones[tone] || tones.emerald;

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
          ? t.on
          : "border-slate-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/40"
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "grid h-10 w-10 shrink-0 place-items-center rounded-2xl ring-1 ring-inset transition-all duration-300",
          enabled ? t.icon : "bg-slate-100 text-slate-500 ring-slate-200"
        )}
      >
        {icon}
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-bold text-slate-900 sm:text-sm">
            {title}
          </span>
          {badge && (
            <span
              className={cx(
                "rounded-full border px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide",
                enabled
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-slate-50 text-slate-500"
              )}
            >
              {badge}
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-[11px] font-medium leading-5 text-slate-500 sm:text-[11.5px]">
          {subtitle}
        </span>
      </span>

      <span
        aria-hidden="true"
        className={cx(
          "relative h-7 w-12 shrink-0 rounded-full transition-colors duration-300",
          enabled ? t.track : "bg-slate-300"
        )}
      >
        <span
          className={cx(
            "absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-md transition-all duration-300 ease-out",
            enabled ? "left-[22px]" : "left-0.5"
          )}
        />
      </span>
    </button>
  );
});

/* =========================================================
   LIVE POLICY SUMMARY
========================================================= */
const PolicySummary = memo(function PolicySummary({
  cancellationAvailable, cancellationPolicy,
  returnable, returnWindow, returnPolicy, refundMethod,
  replacementAvailable, refundAvailable, refundProcessingTime,
}) {
  const showCancel = cancellationAvailable !== false;
  const showReturn = returnable === true;
  const showReplace = replacementAvailable === true && showReturn;
  const showRefund = refundAvailable === true;

  const active = showCancel || showReturn || showReplace || showRefund;

  return (
    <div
      aria-hidden="true"
      className={cx(
        "relative overflow-hidden rounded-2xl border p-4 transition-all duration-300 sm:p-5",
        active
          ? "border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-white"
          : "border-slate-200 bg-slate-50/70"
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cx(
            "grid h-8 w-8 place-items-center rounded-xl ring-1 ring-inset transition",
            active
              ? "bg-emerald-100 text-emerald-700 ring-emerald-200"
              : "bg-white text-slate-400 ring-slate-200"
          )}
        >
          <IconRotate className="h-4 w-4" />
        </span>
        <p
          className={cx(
            "text-[10px] font-black uppercase tracking-[0.14em]",
            active ? "text-emerald-700" : "text-slate-400"
          )}
        >
          Customer sees
        </p>
      </div>

      <div className="mt-3 space-y-3">
        {/* Cancellation */}
        <SummaryRow
          active={showCancel}
          title="Cancellation"
          description={
            showCancel && cancellationPolicy
              ? cancellationPolicy
              : showCancel
                ? "Policy text will appear here"
                : "Cancellation not allowed"
          }
        />

        {/* Returns */}
        <SummaryRow
          active={showReturn}
          title="Returns"
          badge={
            showReturn && Number.isInteger(returnWindow) && returnWindow > 0
              ? `${returnWindow} days`
              : null
          }
          description={
            showReturn && returnPolicy
              ? returnPolicy
              : showReturn
                ? "Return policy text will appear here"
                : "Returns not allowed"
          }
          footnote={
            showReturn && refundMethod
              ? `Refund via ${refundMethod}`
              : null
          }
        />

        {/* Refund */}
        <SummaryRow
          active={showRefund}
          title="Refund"
          badge={showRefund && refundProcessingTime ? "Automatic" : null}
          description={
            showRefund && refundProcessingTime
              ? `Processed in ${refundProcessingTime}`
              : showRefund
                ? "Refund processing time will appear here"
                : "Refund not offered"
          }
        />

        {/* Replacement */}
        <SummaryRow
          active={showReplace}
          title="Replacement"
          description={
            showReplace
              ? "Defective items will be replaced."
              : "Replacement not offered"
          }
        />
      </div>
    </div>
  );
});

const SummaryRow = memo(function SummaryRow({
  active, title, badge, description, footnote,
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        className={cx(
          "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-white transition-colors duration-300",
          active ? "bg-emerald-500" : "bg-slate-300"
        )}
      >
        {active ? <IconCheck className="h-3 w-3" /> : <IconX className="h-2.5 w-2.5" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-2">
          <p
            className={cx(
              "text-[12.5px] font-bold sm:text-[13px]",
              active ? "text-slate-900" : "text-slate-400"
            )}
          >
            {title}
          </p>
          {active && badge && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-emerald-700">
              {badge}
            </span>
          )}
        </div>
        <p className="mt-0.5 line-clamp-2 text-[11px] font-medium leading-4 text-slate-500 sm:text-[11.5px]">
          {description}
        </p>
        {active && footnote && (
          <p className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-700">
            <IconCash className="h-3 w-3" />
            {footnote}
          </p>
        )}
      </div>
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
        "pr-glass sticky top-2 z-30 mb-4 hidden rounded-2xl border px-5 py-3 shadow-[0_14px_40px_-20px_rgba(15,23,42,.18)] lg:block",
        hasBlockers
          ? "border-rose-200"
          : dirty
            ? "border-amber-200"
            : "border-slate-200/80"
      )}
      role="region"
      aria-label="Return policy actions"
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
                  ? "Unsaved policy changes"
                  : "All policies saved"}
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
              "inline-flex h-11 min-w-[10rem] items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-bold text-white shadow-lg transition-all duration-150",
              saving || disabled || !canSave
                ? "cursor-not-allowed bg-slate-300 shadow-none"
                : "bg-gradient-to-r from-emerald-500 to-teal-600 shadow-emerald-500/30 hover:from-emerald-600 hover:to-teal-700 hover:shadow-emerald-500/40 active:scale-[.98]"
            )}
            aria-busy={saving || undefined}
          >
            {saving ? (
              <IconLoader className="pr-spin h-4 w-4" />
            ) : (
              <IconSave className="h-4 w-4" />
            )}
            <span>{saving ? "Saving…" : "Save policies"}</span>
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
      className="pr-dock-in pr-glass pr-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 px-3 pt-3 lg:hidden"
      role="region"
      aria-label="Return policy actions"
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
              Unsaved policy changes
            </p>
          ) : (
            <p className="truncate text-[12px] font-bold text-emerald-700">
              All policies saved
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
              : "bg-gradient-to-r from-emerald-500 to-teal-600 shadow-emerald-500/30 hover:from-emerald-600 hover:to-teal-700 active:scale-[.98]"
          )}
          aria-busy={saving || undefined}
        >
          {saving ? <IconLoader className="pr-spin h-4 w-4" /> : <IconSave className="h-4 w-4" />}
          <span>{saving ? "Saving…" : "Save policies"}</span>
        </button>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */
export default function ProductReturnPolicy({
  value = {},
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
  useReturnStyles();

  const [touched, setTouched] = useState({});
  const [internalDirty, setInternalDirty] = useState(false);

  /* Always-fresh value ref */
  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);

  /* Baseline for reset / cancel */
  const baselineRef = useRef(value);

  /* ------------------------------------------------------
     DERIVED STATE
  ------------------------------------------------------ */
  const cancellationAvailable = value.cancellationAvailable !== false;
  const returnable = value.returnable === true;
  const replacementAvailable = value.replacementAvailable === true;
  const refundAvailable = value.refundAvailable === true;

  const errors = useMemo(() => validateReturnPolicy(value), [value]);
  const errorCount = useMemo(() => Object.keys(errors).length, [errors]);

  const visible = useCallback(
    (field) => (touched[field] || showAllErrors) && errors[field],
    [touched, showAllErrors, errors]
  );

  const isValid = useCallback(
    (field) => {
      const v = value[field];
      const hasV = v !== undefined && v !== null && String(v).trim() !== "";
      return hasV && !errors[field];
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
     TOGGLES
  ------------------------------------------------------ */
  const toggleCancellation = useCallback(() => {
    const next = !cancellationAvailable;
    set({
      cancellationAvailable: next,
      ...(next === false ? { cancellationPolicy: "" } : {}),
    });
  }, [cancellationAvailable, set]);

  const toggleReturnable = useCallback(() => {
    const next = !returnable;
    set({
      returnable: next,
      ...(next === false
        ? {
            returnWindow: "",
            returnPolicy: "",
            returnConditions: "",
            refundMethod: "",
            replacementAvailable: false,
            refundAvailable: false,
            refundProcessingTime: "",
          }
        : {}),
    });
  }, [returnable, set]);

  const toggleReplacement = useCallback(() => {
    set({ replacementAvailable: !replacementAvailable });
  }, [replacementAvailable, set]);

  const toggleRefund = useCallback(() => {
    set({ refundAvailable: !refundAvailable });
  }, [refundAvailable, set]);

  /* ------------------------------------------------------
     COMPLETION
  ------------------------------------------------------ */
  const completion = useMemo(() => {
    const checks = [];

    checks.push(!cancellationAvailable || !!String(value.cancellationPolicy ?? "").trim());

    if (!returnable) {
      checks.push(true);
    } else {
      checks.push(Number.isInteger(value.returnWindow) && value.returnWindow >= 1);
      checks.push(!!String(value.returnPolicy ?? "").trim());
      checks.push(!!String(value.returnConditions ?? "").trim());
      checks.push(!!String(value.refundMethod ?? "").trim());
    }

    checks.push(!refundAvailable || !!String(value.refundProcessingTime ?? "").trim());

    const done = checks.filter(Boolean).length;
    return Math.round((done / checks.length) * 100);
  }, [value, cancellationAvailable, returnable, refundAvailable]);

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
      baselineRef.current = { ...valueRef.current };
      if (typeof dirtyProp !== "boolean") setInternalDirty(false);
      return;
    }
    baselineRef.current = valueRef.current;
    setInternalDirty(false);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("sjr:product-return-policy:saved", { detail: { value: valueRef.current } })
      );
    }
  }, [onSave, errorCount, dirtyProp]);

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
     RENDER
  ------------------------------------------------------ */
  return (
    <section
      aria-labelledby="product-returns-heading"
      className="pr-fade-up relative rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,.04)] sm:rounded-3xl"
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
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-emerald-300 via-emerald-500 to-emerald-300 bg-[length:200%_100%] pr-ribbon"
        />

        <div
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/25"
        >
          <IconRotate className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-emerald-600">
              After-sales
            </p>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-slate-500">
              Optional
            </span>
            {errorCount > 0 && showAllErrors && (
              <span className="pr-pop inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-rose-700">
                <IconAlert className="h-3 w-3" />
                {errorCount} issue{errorCount > 1 ? "s" : ""}
              </span>
            )}
          </div>
          <h2
            id="product-returns-heading"
            className="mt-1 text-[15px] font-bold tracking-tight text-slate-900 sm:text-base"
          >
            Return, refund & cancellation
          </h2>
          <p className="mt-0.5 max-w-2xl text-[11.5px] font-medium leading-5 text-slate-500 sm:text-[12px]">
            Set clear expectations for what happens after a purchase. Each
            block is independent — enable only the policies that apply.
          </p>
        </div>
      </header>

      {/* ===================== BODY ===================== */}
      <div className="space-y-4 px-4 py-4 pb-32 sm:space-y-5 sm:px-6 sm:py-5 lg:pb-5">
        {/* LIVE SUMMARY */}
        <PolicySummary
          cancellationAvailable={cancellationAvailable}
          cancellationPolicy={value.cancellationPolicy}
          returnable={returnable}
          returnWindow={value.returnWindow}
          returnPolicy={value.returnPolicy}
          refundMethod={value.refundMethod}
          replacementAvailable={replacementAvailable}
          refundAvailable={refundAvailable}
          refundProcessingTime={value.refundProcessingTime}
        />

        {/* ============ 1 · CANCELLATION ============ */}
        <div className="pr-fade-up space-y-3 rounded-2xl border border-slate-200/80 bg-white p-3 sm:p-4">
          <RuleToggle
            enabled={cancellationAvailable}
            onToggle={toggleCancellation}
            disabled={disabled}
            icon={<IconX className="h-4 w-4" />}
            title="Allow cancellation"
            subtitle="Customers can cancel the order before it ships."
            tone="amber"
            badge={cancellationAvailable ? "On" : "Off"}
          />

          <div
            className={cx(
              "grid transition-all duration-500 ease-out",
              cancellationAvailable
                ? "grid-rows-[1fr] opacity-100"
                : "grid-rows-[0fr] opacity-0"
            )}
            aria-hidden={!cancellationAvailable}
          >
            <div className="overflow-hidden">
              <div className="pt-1">
                <Field
                  id="pr-cancellation-policy"
                  label="Cancellation policy"
                  required
                  error={errors.cancellationPolicy}
                  show={!!visible("cancellationPolicy")}
                  hint="Explain cutoffs, fees, and any exclusions."
                  valid={isValid("cancellationPolicy")}
                  action={
                    <Counter
                      value={value.cancellationPolicy}
                      max={LIMITS.policyText.max}
                      min={LIMITS.policyText.min}
                    />
                  }
                >
                  <textarea
                    id="pr-cancellation-policy"
                    rows={3}
                    value={value.cancellationPolicy ?? ""}
                    disabled={disabled}
                    maxLength={LIMITS.policyText.max}
                    onChange={(e) => set({ cancellationPolicy: e.target.value })}
                    onBlur={() => markTouched("cancellationPolicy")}
                    placeholder="e.g. Orders can be cancelled within 2 hours of placing, before dispatch."
                    aria-invalid={visible("cancellationPolicy") ? "true" : undefined}
                    aria-describedby={visible("cancellationPolicy") ? "pr-cancellation-policy-error" : "pr-cancellation-policy-hint"}
                    className={cx(
                      BASE_INPUT,
                      "resize-y leading-relaxed",
                      visible("cancellationPolicy") ? INPUT_BAD : INPUT_OK
                    )}
                  />
                </Field>
              </div>
            </div>
          </div>
        </div>

        {/* ============ 2 · RETURNS ============ */}
        <div className="pr-fade-up space-y-3 rounded-2xl border border-slate-200/80 bg-white p-3 sm:p-4">
          <RuleToggle
            enabled={returnable}
            onToggle={toggleReturnable}
            disabled={disabled}
            icon={<IconRotate className="h-4 w-4" />}
            title="Allow returns"
            subtitle="Customers can return the product within a window."
            tone="emerald"
            badge={returnable ? "On" : "Off"}
          />

          <div
            className={cx(
              "grid transition-all duration-500 ease-out",
              returnable
                ? "grid-rows-[1fr] opacity-100"
                : "grid-rows-[0fr] opacity-0"
            )}
            aria-hidden={!returnable}
          >
            <div className="overflow-hidden">
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
                  <Field
                    id="pr-return-window"
                    label="Return window (days)"
                    required
                    error={errors.returnWindow}
                    show={!!visible("returnWindow")}
                    hint={`Between ${LIMITS.returnWindow.min} and ${LIMITS.returnWindow.max} days.`}
                    valid={isValid("returnWindow")}
                  >
                    <input
                      id="pr-return-window"
                      type="number"
                      inputMode="numeric"
                      min={LIMITS.returnWindow.min}
                      max={LIMITS.returnWindow.max}
                      value={value.returnWindow ?? ""}
                      disabled={disabled}
                      onChange={(e) => {
                        const v = e.target.value;
                        set({ returnWindow: v === "" ? "" : Number(v) });
                      }}
                      onBlur={() => markTouched("returnWindow")}
                      placeholder="e.g. 7"
                      aria-invalid={visible("returnWindow") ? "true" : undefined}
                      aria-describedby={visible("returnWindow") ? "pr-return-window-error" : "pr-return-window-hint"}
                      className={cx(BASE_INPUT, visible("returnWindow") ? INPUT_BAD : INPUT_OK)}
                    />
                  </Field>

                  <Field
                    id="pr-refund-method"
                    label="Refund method"
                    required
                    error={errors.refundMethod}
                    show={!!visible("refundMethod")}
                    hint="e.g. Original payment method, Store credit"
                    valid={isValid("refundMethod")}
                  >
                    <div className="relative">
                      <input
                        id="pr-refund-method"
                        type="text"
                        value={value.refundMethod ?? ""}
                        disabled={disabled}
                        maxLength={LIMITS.refundMethod.max}
                        onChange={(e) => set({ refundMethod: e.target.value })}
                        onBlur={() => markTouched("refundMethod")}
                        placeholder="Original payment method"
                        aria-invalid={visible("refundMethod") ? "true" : undefined}
                        aria-describedby={visible("refundMethod") ? "pr-refund-method-error" : "pr-refund-method-hint"}
                        className={cx(BASE_INPUT, visible("refundMethod") ? INPUT_BAD : INPUT_OK)}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {REFUND_METHOD_SUGGESTIONS.slice(0, 4).map((s) => (
                        <button
                          key={s}
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            set({ refundMethod: s });
                            markTouched("refundMethod");
                          }}
                          className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10.5px] font-semibold text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 active:scale-95"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </Field>
                </div>

                <Field
                  id="pr-return-policy"
                  label="Return policy"
                  required
                  error={errors.returnPolicy}
                  show={!!visible("returnPolicy")}
                  hint="The main text customers see on the product page."
                  valid={isValid("returnPolicy")}
                  action={
                    <Counter
                      value={value.returnPolicy}
                      max={LIMITS.policyText.max}
                      min={LIMITS.policyText.min}
                    />
                  }
                >
                  <textarea
                    id="pr-return-policy"
                    rows={3}
                    value={value.returnPolicy ?? ""}
                    disabled={disabled}
                    maxLength={LIMITS.policyText.max}
                    onChange={(e) => set({ returnPolicy: e.target.value })}
                    onBlur={() => markTouched("returnPolicy")}
                    placeholder="e.g. Returns accepted within 7 days of delivery for unused items in original packaging."
                    aria-invalid={visible("returnPolicy") ? "true" : undefined}
                    aria-describedby={visible("returnPolicy") ? "pr-return-policy-error" : "pr-return-policy-hint"}
                    className={cx(
                      BASE_INPUT,
                      "resize-y leading-relaxed",
                      visible("returnPolicy") ? INPUT_BAD : INPUT_OK
                    )}
                  />
                </Field>

                <Field
                  id="pr-return-conditions"
                  label="Return conditions"
                  required
                  error={errors.returnConditions}
                  show={!!visible("returnConditions")}
                  hint="What must be true for a return to be accepted."
                  valid={isValid("returnConditions")}
                  action={
                    <Counter
                      value={value.returnConditions}
                      max={LIMITS.policyText.max}
                      min={LIMITS.policyText.min}
                    />
                  }
                >
                  <textarea
                    id="pr-return-conditions"
                    rows={3}
                    value={value.returnConditions ?? ""}
                    disabled={disabled}
                    maxLength={LIMITS.policyText.max}
                    onChange={(e) => set({ returnConditions: e.target.value })}
                    onBlur={() => markTouched("returnConditions")}
                    placeholder="e.g. Item must be unused, with tags, and in original packaging."
                    aria-invalid={visible("returnConditions") ? "true" : undefined}
                    aria-describedby={visible("returnConditions") ? "pr-return-conditions-error" : "pr-return-conditions-hint"}
                    className={cx(
                      BASE_INPUT,
                      "resize-y leading-relaxed",
                      visible("returnConditions") ? INPUT_BAD : INPUT_OK
                    )}
                  />
                </Field>
              </div>
            </div>
          </div>
        </div>

        {/* ============ 3 · REFUND ============ */}
        <div className="pr-fade-up space-y-3 rounded-2xl border border-slate-200/80 bg-white p-3 sm:p-4">
          <RuleToggle
            enabled={refundAvailable}
            onToggle={toggleRefund}
            disabled={disabled}
            icon={<IconCash className="h-4 w-4" />}
            title="Offer refunds"
            subtitle="Refund the buyer's money once a return is accepted."
            tone="sky"
            badge={refundAvailable ? "On" : "Off"}
          />

          <div
            className={cx(
              "grid transition-all duration-500 ease-out",
              refundAvailable
                ? "grid-rows-[1fr] opacity-100"
                : "grid-rows-[0fr] opacity-0"
            )}
            aria-hidden={!refundAvailable}
          >
            <div className="overflow-hidden">
              <div className="pt-1">
                <Field
                  id="pr-refund-processing-time"
                  label="Refund processing time"
                  required
                  error={errors.refundProcessingTime}
                  show={!!visible("refundProcessingTime")}
                  hint="e.g. 3-5 business days, Within 24 hours"
                  valid={isValid("refundProcessingTime")}
                  action={
                    <Counter
                      value={value.refundProcessingTime}
                      max={LIMITS.refundProcessingTime.max}
                      min={LIMITS.refundProcessingTime.min}
                    />
                  }
                >
                  <input
                    id="pr-refund-processing-time"
                    type="text"
                    value={value.refundProcessingTime ?? ""}
                    disabled={disabled}
                    maxLength={LIMITS.refundProcessingTime.max}
                    onChange={(e) => set({ refundProcessingTime: e.target.value })}
                    onBlur={() => markTouched("refundProcessingTime")}
                    placeholder="3-5 business days"
                    aria-invalid={visible("refundProcessingTime") ? "true" : undefined}
                    aria-describedby={visible("refundProcessingTime") ? "pr-refund-processing-time-error" : "pr-refund-processing-time-hint"}
                    className={cx(
                      BASE_INPUT,
                      visible("refundProcessingTime") ? INPUT_BAD : INPUT_OK
                    )}
                  />
                </Field>
              </div>
            </div>
          </div>
        </div>

        {/* ============ 4 · REPLACEMENT ============ */}
        <div className="pr-fade-up space-y-3 rounded-2xl border border-slate-200/80 bg-white p-3 sm:p-4">
          <RuleToggle
            enabled={replacementAvailable}
            onToggle={toggleReplacement}
            disabled={disabled || !returnable}
            icon={<IconSwap className="h-4 w-4" />}
            title="Offer replacement"
            subtitle={
              returnable
                ? "Send a replacement instead of a refund for defective items."
                : "Turn on returns first — replacement depends on it."
            }
            tone="violet"
            badge={
              !returnable
                ? "Requires returns"
                : replacementAvailable
                  ? "On"
                  : "Off"
            }
          />

          {errors.replacementAvailable && (
            <p
              role="alert"
              className="pr-pop flex items-start gap-1.5 text-[11.5px] font-medium text-rose-600 sm:text-[12px]"
            >
              <IconAlert className="mt-px h-3.5 w-3.5 shrink-0" />
              <span>{errors.replacementAvailable}</span>
            </p>
          )}
        </div>

        {/* ============ 5 · NON-RETURNABLE CONDITIONS (optional) ============ */}
        <div className="pr-fade-up rounded-2xl border border-slate-200/80 bg-white p-3 sm:p-4">
          <Field
            id="pr-non-returnable"
            label="Non-returnable conditions"
            error={errors.nonReturnableConditions}
            show={!!visible("nonReturnableConditions")}
            hint="Optional. List items that CANNOT be returned (e.g. perishables, personal care)."
            valid={isValid("nonReturnableConditions")}
            action={
              <Counter
                value={value.nonReturnableConditions}
                max={LIMITS.policyText.max}
                min={LIMITS.policyText.min}
              />
            }
          >
            <textarea
              id="pr-non-returnable"
              rows={3}
              value={value.nonReturnableConditions ?? ""}
              disabled={disabled}
              maxLength={LIMITS.policyText.max}
              onChange={(e) => set({ nonReturnableConditions: e.target.value })}
              onBlur={() => markTouched("nonReturnableConditions")}
              placeholder="e.g. Perishable goods, personal care items, and innerwear are non-returnable."
              aria-invalid={visible("nonReturnableConditions") ? "true" : undefined}
              aria-describedby={visible("nonReturnableConditions") ? "pr-non-returnable-error" : "pr-non-returnable-hint"}
              className={cx(
                BASE_INPUT,
                "resize-y leading-relaxed",
                visible("nonReturnableConditions") ? INPUT_BAD : INPUT_OK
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
              How the return window works
            </p>
            <p className="mt-0.5 text-[11px] font-medium leading-5 text-slate-500 sm:text-[11.5px]">
              The return window is measured in days from the delivery date. For
              example, if the window is 7 days and the order was delivered on
              Oct 1, the last return date is Oct 8. This is computed at order
              time, not stored on the product.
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