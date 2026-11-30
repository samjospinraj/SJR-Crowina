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
   PRODUCT REWARD  ·  v2
   ---------------------------------------------------------
   Mirrors models/seller/product/ProductReward.js

   REQUIRED (*)
     enabled                BOOLEAN  (default false)
     coinsEarned            INTEGER  0..1,000,000,000 (default 0)
     coinsRequiredToRedeem  INTEGER  0..1,000,000,000 (default 0)
     maximumCoinsRedeemable INTEGER  0..1,000,000,000 (default 0)

   OPTIONAL
     eligibilityRules       TEXT 2..5000

   STRICT RULES
     • enabled must be a real boolean
     • Coin fields must be finite integers within range
     • When enabled = true → coinsEarned > 0
     • When coinsRequiredToRedeem > 0 → maximumCoinsRedeemable > 0
     • maximumCoinsRedeemable ≥ coinsRequiredToRedeem (0 = disabled)

   NEW IN v2
   ---------------------------------------------------------
   • Save / Cancel / Reset moved to a STICKY TOP ACTION BAR
     (desktop) + FLOATING BOTTOM DOCK (mobile).
   • Internal dirty tracking with optional parent override.
   • Save disabled when validation errors.
   • Toggle off clears coin fields (matches model semantics).
   • hasError boolean fix (was passing a string).
   • Live formatted coin count next to inputs.
   • Stale-closure fix via valueRef.
   • Rich 2026 animations.
========================================================= */

/* =========================================================
   LIMITS  (mirrors backend)
========================================================= */
const LIMITS = Object.freeze({
  coins: { min: 0, max: 1000000000 },
  eligibilityRules: { min: 2, max: 5000 },
});

const CTRL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

const NUMBER_FORMAT = new Intl.NumberFormat("en-IN");

/* =========================================================
   VALIDATOR
========================================================= */
export function validateReward(v = {}) {
  const errors = {};

  const enabled = v.enabled === true;
  const earn = v.coinsEarned;
  const required = v.coinsRequiredToRedeem;
  const maxRedeem = v.maximumCoinsRedeemable;

  /* ---------------- enabled ---------------- */
  if (typeof v.enabled !== "boolean") {
    errors.enabled = "Enabled must be true or false.";
  }

  /* ---------------- integer helper ---------------- */
  const checkInt = (field, label, value) => {
    if (value === undefined || value === null || value === "") {
      errors[field] = `${label} is required.`;
      return;
    }
    if (typeof value !== "number" || !Number.isFinite(value)) {
      errors[field] = `${label} must be a number.`;
      return;
    }
    if (!Number.isInteger(value)) {
      errors[field] = `${label} must be a whole number.`;
      return;
    }
    if (value < LIMITS.coins.min) {
      errors[field] = `${label} cannot be less than ${LIMITS.coins.min}.`;
      return;
    }
    if (value > LIMITS.coins.max) {
      errors[field] = `${label} cannot exceed ${NUMBER_FORMAT.format(LIMITS.coins.max)}.`;
      return;
    }
  };

  checkInt("coinsEarned", "Coins earned", earn);
  checkInt("coinsRequiredToRedeem", "Coins required to redeem", required);
  checkInt("maximumCoinsRedeemable", "Maximum coins redeemable", maxRedeem);

  /* ---------------- business rules ---------------- */
  if (
    Number.isInteger(maxRedeem) &&
    Number.isInteger(required) &&
    required > 0 &&
    maxRedeem > 0 &&
    maxRedeem < required
  ) {
    errors.maximumCoinsRedeemable =
      "Maximum redeemable cannot be less than the coins required.";
  }

  if (enabled && Number.isInteger(earn) && earn <= 0) {
    errors.coinsEarned = "An enabled reward must award at least 1 coin.";
  }

  if (
    Number.isInteger(required) &&
    required > 0 &&
    Number.isInteger(maxRedeem) &&
    maxRedeem === 0
  ) {
    errors.maximumCoinsRedeemable =
      "Set a maximum greater than 0 when coins required is configured.";
  }

  /* ---------------- eligibility rules ---------------- */
  const rules = v.eligibilityRules;
  if (rules !== undefined && rules !== null && String(rules).trim() !== "") {
    if (typeof rules !== "string") {
      errors.eligibilityRules = "Eligibility rules must be text.";
    } else {
      const s = rules.trim();
      if (CTRL_RE.test(s)) {
        errors.eligibilityRules = "Contains invalid characters.";
      } else if (s.length < LIMITS.eligibilityRules.min) {
        errors.eligibilityRules = `Must be at least ${LIMITS.eligibilityRules.min} characters.`;
      } else if (s.length > LIMITS.eligibilityRules.max) {
        errors.eligibilityRules = `Must not exceed ${LIMITS.eligibilityRules.max} characters.`;
      }
    }
  }

  return errors;
}

/* =========================================================
   MOTION CSS
========================================================= */
const MOTION_CSS = `
@keyframes rw-fade-up{from{opacity:0;transform:translate3d(0,14px,0)}to{opacity:1;transform:none}}
@keyframes rw-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.05)}100%{opacity:1;transform:scale(1)}}
@keyframes rw-coin{0%{opacity:0;transform:scale(.6) rotate(-25deg)}70%{transform:scale(1.15) rotate(8deg)}100%{opacity:1;transform:scale(1) rotate(0)}}
@keyframes rw-spin{to{transform:rotate(360deg)}}
@keyframes rw-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
@keyframes rw-breathe{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes rw-dock-in{from{opacity:0;transform:translateY(100%)}to{opacity:1;transform:translateY(0)}}
@keyframes rw-ribbon{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes rw-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}

.rw-fade-up{animation:rw-fade-up .45s cubic-bezier(.16,1,.3,1) both}
.rw-pop{animation:rw-pop .25s cubic-bezier(.16,1,.3,1) both}
.rw-coin{animation:rw-coin .35s cubic-bezier(.16,1,.3,1) both}
.rw-spin{animation:rw-spin .9s linear infinite}
.rw-shake{animation:rw-shake .35s ease-in-out}
.rw-breathe{animation:rw-breathe 2.4s ease-in-out infinite}
.rw-dock-in{animation:rw-dock-in .4s cubic-bezier(.16,1,.3,1) both}
.rw-ribbon{background-size:200% 100%;animation:rw-ribbon 7s ease-in-out infinite}
.rw-float{animation:rw-float 4s ease-in-out infinite}

.rw-glass{
  background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(255,255,255,.82));
  backdrop-filter:blur(18px) saturate(180%);
  -webkit-backdrop-filter:blur(18px) saturate(180%);
}

.rw-safe-bottom{padding-bottom:max(env(safe-area-inset-bottom), .5rem)}

@media (prefers-reduced-motion: reduce){
  .rw-fade-up,.rw-pop,.rw-coin,.rw-spin,.rw-shake,.rw-breathe,.rw-dock-in,.rw-ribbon,.rw-float{
    animation:none!important
  }
  *{transition-duration:.01ms!important}
}
`;

const STYLE_ID = "sjr-product-reward-v2";
let styleInjected = false;

function useRewardStyles() {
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
  "border-slate-200/80 shadow-[0_1px_0_rgba(255,255,255,.8)_inset,0_1px_2px_rgba(15,23,42,.03)] focus:border-amber-400 focus:ring-amber-500/10";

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

const IconCoin = memo((p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M12 2.5a9.5 9.5 0 100 19 9.5 9.5 0 000-19zM8.75 12h6.5a.75.75 0 010 1.5h-6.5a.75.75 0 010-1.5zm0-3.5h6.5a.75.75 0 010 1.5h-6.5a.75.75 0 010-1.5z" />
  </svg>
));

const IconInfo = memo((p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9 9a1 1 0 012 0v5a1 1 0 11-2 0V9zm1-4a1 1 0 100 2 1 1 0 000-2z" clipRule="evenodd" />
  </svg>
));

const IconSpark = memo((p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M12 2l1.9 5.6L19.5 9l-5.6 1.9L12 16.5l-1.9-5.6L4.5 9l5.6-1.4L12 2z" />
  </svg>
));

const IconGift = memo((p) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <rect x="3" y="8" width="18" height="4" rx="1" />
    <path d="M12 8v13M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
    <path d="M7.5 8a2.5 2.5 0 010-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 010 5" />
  </svg>
));

const IconLock = memo((p) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <rect x="4" y="8" width="12" height="9" rx="2" />
    <path d="M6.5 8V6a3.5 3.5 0 017 0v2" />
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
      aria-label={`Reward completion ${clamped}%`}
    >
      <svg viewBox="0 0 40 40" className="-rotate-90" style={{ width: size, height: size }}>
        <circle cx="20" cy="20" r={r} strokeWidth="4" className="fill-none stroke-slate-200/80" />
        <circle
          cx="20" cy="20" r={r} strokeWidth="4" strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * clamped) / 100}
          className={cx(
            "fill-none transition-[stroke-dashoffset] duration-700 ease-out",
            done ? "stroke-emerald-500" : "stroke-amber-500"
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
      className={cx("rw-fade-up group", className)}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <label
          htmlFor={id}
          className="flex items-center gap-2 text-[12.5px] font-semibold tracking-tight text-slate-700 transition-colors duration-200 group-focus-within:text-amber-700 sm:text-[13px]"
        >
          <span>{label}</span>
          {required && <span className="text-rose-500" aria-hidden="true">*</span>}
          {valid && !show && (
            <span className="rw-pop grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-white">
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
            className="rw-pop flex items-start gap-1.5 text-[11.5px] font-medium leading-tight text-rose-600 sm:text-[12px]"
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
   MASTER TOGGLE
========================================================= */
const MasterToggle = memo(function MasterToggle({
  enabled, onToggle, disabled,
}) {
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
          ? "border-amber-300 bg-gradient-to-br from-amber-50 via-white to-white shadow-[0_8px_24px_-20px_rgba(245,158,11,.7)]"
          : "border-slate-200 bg-white hover:border-amber-300 hover:bg-amber-50/40"
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "grid h-10 w-10 shrink-0 place-items-center rounded-2xl ring-1 ring-inset transition-all duration-300",
          enabled
            ? "bg-gradient-to-br from-amber-500 to-amber-600 text-white ring-amber-300 shadow-md shadow-amber-500/25"
            : "bg-slate-100 text-slate-500 ring-slate-200"
        )}
      >
        <IconCoin className="h-5 w-5" />
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-bold text-slate-900 sm:text-sm">
            {enabled ? "Rewards active" : "Turn on product rewards"}
          </span>
          {enabled && (
            <span className="rw-pop inline-flex items-center gap-1 rounded-full border border-amber-200 bg-white px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-amber-700">
              <IconCheck className="h-2.5 w-2.5" />
              Enabled
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-[11px] font-medium leading-5 text-slate-500 sm:text-[11.5px]">
          {enabled
            ? "Customers earn and redeem coins on this product."
            : "Optional — turn on to reveal the reward builder."}
        </span>
      </span>

      <span
        aria-hidden="true"
        className={cx(
          "relative h-7 w-12 shrink-0 rounded-full transition-colors duration-300",
          enabled ? "bg-amber-500" : "bg-slate-300"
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
   LIVE REWARD PREVIEW
========================================================= */
const RewardPreview = memo(function RewardPreview({
  enabled, coinsEarned, coinsRequiredToRedeem, maximumCoinsRedeemable,
}) {
  const earn = Number(coinsEarned) || 0;
  const required = Number(coinsRequiredToRedeem) || 0;
  const max = Number(maximumCoinsRedeemable) || 0;

  const progressPct =
    required > 0 && max > 0
      ? Math.min(100, Math.round((max / required) * 100))
      : 0;

  return (
    <div
      aria-hidden="true"
      className={cx(
        "relative overflow-hidden rounded-2xl border p-4 transition-all duration-300 sm:p-5",
        enabled
          ? "border-amber-200 bg-gradient-to-br from-amber-50 via-white to-white"
          : "border-slate-200 bg-slate-50/70"
      )}
    >
      {/* Decorative coins */}
      <div className="pointer-events-none absolute -right-4 -top-4 flex">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={cx(
              "rw-coin -ml-3 grid h-12 w-12 place-items-center rounded-full text-[11px] font-bold ring-2 ring-white",
              enabled
                ? "bg-gradient-to-br from-amber-300 to-amber-500 text-white shadow-lg shadow-amber-500/20"
                : "bg-slate-200 text-slate-400"
            )}
            style={{ animationDelay: `${i * 80}ms` }}
          >
            ¢
          </span>
        ))}
      </div>

      <div className="relative flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1">
          <p
            className={cx(
              "text-[10px] font-black uppercase tracking-[0.14em]",
              enabled ? "text-amber-700" : "text-slate-400"
            )}
          >
            Rewards on this product
          </p>
          <p
            className={cx(
              "mt-1 text-[16px] font-bold tracking-tight transition-colors sm:text-[17px]",
              enabled ? "text-slate-900" : "text-slate-400"
            )}
          >
            {enabled
              ? earn > 0
                ? `Earn ${NUMBER_FORMAT.format(earn)} coins per purchase`
                : "Set how many coins to award"
              : "Rewards are off for this product"}
          </p>

          {enabled && (
            <div className="mt-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold sm:text-[11.5px]">
                <span className="text-slate-500">
                  Redeem at{" "}
                  <b className="text-slate-900">
                    {NUMBER_FORMAT.format(required)}
                  </b>{" "}
                  coins
                </span>
                {max > 0 && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-amber-700">
                    max {NUMBER_FORMAT.format(max)}
                  </span>
                )}
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-amber-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-600 transition-[width] duration-500 ease-out"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

/* =========================================================
   COIN FIELD
========================================================= */
const CoinField = memo(function CoinField({
  id, label, value, onChange, onBlur, disabled, hasError,
  hint, required, tone = "amber", icon, valid,
}) {
  const tones = {
    amber: "bg-amber-100 text-amber-700 ring-amber-200",
    emerald: "bg-emerald-100 text-emerald-700 ring-emerald-200",
    violet: "bg-violet-100 text-violet-700 ring-violet-200",
  };
  const t = tones[tone] || tones.amber;

  /* Live formatted preview */
  const displayFormatted = useMemo(() => {
    if (typeof value !== "number" || !Number.isFinite(value)) return "";
    return NUMBER_FORMAT.format(value);
  }, [value]);

  return (
    <Field
      id={id}
      label={label}
      required={required}
      hint={hint}
      show={!!hasError}
      error={hasError}
      valid={valid}
    >
      <div className="relative">
        <span
          aria-hidden="true"
          className={cx(
            "pointer-events-none absolute left-3.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-xl ring-1 ring-inset",
            t
          )}
        >
          {icon || <IconCoin className="h-4 w-4" />}
        </span>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={LIMITS.coins.min}
          max={LIMITS.coins.max}
          step="1"
          value={value ?? ""}
          disabled={disabled}
          onChange={(e) => {
            const v = e.target.value;
            onChange(v === "" ? "" : Number(v));
          }}
          onBlur={onBlur}
          placeholder="0"
          aria-invalid={hasError ? "true" : undefined}
          aria-describedby={hasError ? `${id}-error` : `${id}-hint`}
          className={cx(
            BASE_INPUT,
            "pl-12 pr-3 tabular-nums font-bold",
            hasError ? INPUT_BAD : INPUT_OK
          )}
        />
        {displayFormatted && (
          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[10.5px] font-bold tabular-nums text-slate-400">
            {displayFormatted}
          </span>
        )}
      </div>
    </Field>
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
        "rw-glass sticky top-2 z-30 mb-4 hidden rounded-2xl border px-5 py-3 shadow-[0_14px_40px_-20px_rgba(15,23,42,.18)] lg:block",
        hasBlockers
          ? "border-rose-200"
          : dirty
            ? "border-amber-200"
            : "border-slate-200/80"
      )}
      role="region"
      aria-label="Reward actions"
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
                  ? "Unsaved reward changes"
                  : "Reward saved"}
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
                : "bg-gradient-to-r from-amber-500 to-orange-500 shadow-amber-500/30 hover:from-amber-600 hover:to-orange-600 hover:shadow-amber-500/40 active:scale-[.98]"
            )}
            aria-busy={saving || undefined}
          >
            {saving ? (
              <IconLoader className="rw-spin h-4 w-4" />
            ) : (
              <IconSave className="h-4 w-4" />
            )}
            <span>{saving ? "Saving…" : "Save reward"}</span>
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
      className="rw-dock-in rw-glass rw-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 px-3 pt-3 lg:hidden"
      role="region"
      aria-label="Reward actions"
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
              Unsaved reward changes
            </p>
          ) : (
            <p className="truncate text-[12px] font-bold text-emerald-700">
              Reward saved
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
              : "bg-gradient-to-r from-amber-500 to-orange-500 shadow-amber-500/30 hover:from-amber-600 hover:to-orange-600 active:scale-[.98]"
          )}
          aria-busy={saving || undefined}
        >
          {saving ? <IconLoader className="rw-spin h-4 w-4" /> : <IconSave className="h-4 w-4" />}
          <span>{saving ? "Saving…" : "Save reward"}</span>
        </button>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */
export default function ProductReward({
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
  useRewardStyles();

  const [touched, setTouched] = useState({});
  const [internalDirty, setInternalDirty] = useState(false);

  /* Always-fresh value ref */
  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);

  /* Baseline for reset / cancel */
  const baselineRef = useRef(value);

  /* ------------------------------------------------------
     STATE
  ------------------------------------------------------ */
  const enabled = value.enabled === true;

  const errors = useMemo(() => validateReward(value), [value]);
  const errorCount = useMemo(() => Object.keys(errors).length, [errors]);

  const visible = useCallback(
    (field) => (touched[field] || showAllErrors) && errors[field],
    [touched, showAllErrors, errors]
  );

  const isValid = useCallback(
    (field) => {
      const v = value[field];
      const hasV =
        typeof v === "number"
          ? Number.isFinite(v)
          : v !== undefined && v !== null && String(v).trim() !== "";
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
     TOGGLE
  ------------------------------------------------------ */
  const toggleEnabled = useCallback(() => {
    const next = !valueRef.current.enabled;
    if (next) {
      /* Enabling: seed only if truly empty, keep model defaults as hints */
      const cur = valueRef.current;
      set({
        enabled: true,
        coinsEarned:
          cur.coinsEarned === undefined || cur.coinsEarned === "" || cur.coinsEarned === null
            ? 10
            : cur.coinsEarned,
        coinsRequiredToRedeem:
          cur.coinsRequiredToRedeem === undefined ||
          cur.coinsRequiredToRedeem === "" ||
          cur.coinsRequiredToRedeem === null
            ? 100
            : cur.coinsRequiredToRedeem,
        maximumCoinsRedeemable:
          cur.maximumCoinsRedeemable === undefined ||
          cur.maximumCoinsRedeemable === "" ||
          cur.maximumCoinsRedeemable === null
            ? 100
            : cur.maximumCoinsRedeemable,
      });
    } else {
      /* Disabling: clear the coin fields so no orphans persist */
      set({
        enabled: false,
        coinsEarned: 0,
        coinsRequiredToRedeem: 0,
        maximumCoinsRedeemable: 0,
        eligibilityRules: "",
      });
    }
  }, [set]);

  /* ------------------------------------------------------
     COMPLETION
  ------------------------------------------------------ */
  const completion = useMemo(() => {
    if (!enabled) return 0;

    const fields = [
      "coinsEarned",
      "coinsRequiredToRedeem",
      "maximumCoinsRedeemable",
    ];
    let filled = 0;
    for (const f of fields) {
      const v = value[f];
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) filled += 1;
    }
    const rules = String(value.eligibilityRules ?? "").trim();
    const rulesBonus = rules.length > 0 ? 1 : 0;
    return Math.round(((filled + rulesBonus) / 4) * 100);
  }, [value, enabled]);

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
        new CustomEvent("sjr:product-reward:saved", { detail: { value: valueRef.current } })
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
      aria-labelledby="product-reward-heading"
      className="rw-fade-up relative rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,.04)] sm:rounded-3xl"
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
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-amber-300 via-amber-500 to-amber-300 bg-[length:200%_100%] rw-ribbon"
        />

        <div
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-lg shadow-amber-500/25"
        >
          <IconCoin className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-amber-600">
              Loyalty
            </p>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-slate-500">
              Optional
            </span>
            {errorCount > 0 && showAllErrors && (
              <span className="rw-pop inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-rose-700">
                <IconAlert className="h-3 w-3" />
                {errorCount} issue{errorCount > 1 ? "s" : ""}
              </span>
            )}
          </div>
          <h2
            id="product-reward-heading"
            className="mt-1 text-[15px] font-bold tracking-tight text-slate-900 sm:text-base"
          >
            Reward coins
          </h2>
          <p className="mt-0.5 max-w-2xl text-[11.5px] font-medium leading-5 text-slate-500 sm:text-[12px]">
            Let customers earn coins when they buy this product and redeem them
            later. Entirely optional — leave it off if there's no reward.
          </p>
        </div>
      </header>

      {/* ===================== MASTER TOGGLE ===================== */}
      <div className="px-4 pt-4 sm:px-6 sm:pt-5">
        <MasterToggle
          enabled={enabled}
          onToggle={toggleEnabled}
          disabled={disabled}
        />
      </div>

      {/* ===================== EXPANDING FORM ===================== */}
      <div
        className={cx(
          "grid transition-all duration-500 ease-out",
          enabled ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        )}
        aria-hidden={!enabled}
      >
        <div className="overflow-hidden">
          <div className="space-y-5 px-4 py-5 pb-32 sm:space-y-6 sm:px-6 sm:py-6 lg:pb-6">
            <RewardPreview
              enabled={enabled}
              coinsEarned={value.coinsEarned}
              coinsRequiredToRedeem={value.coinsRequiredToRedeem}
              maximumCoinsRedeemable={value.maximumCoinsRedeemable}
            />

            {/* COIN SETTINGS */}
            <div>
              <h3 className="mb-3 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
                Coin settings
              </h3>

              <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                <CoinField
                  id="rw-earned"
                  label="Coins earned"
                  required
                  value={value.coinsEarned}
                  onChange={(v) => set({ coinsEarned: v })}
                  onBlur={() => markTouched("coinsEarned")}
                  disabled={disabled}
                  hasError={visible("coinsEarned")}
                  valid={isValid("coinsEarned")}
                  hint="Awarded per purchase when the reward is enabled."
                  tone="amber"
                  icon={<IconSpark className="h-4 w-4" />}
                />

                <CoinField
                  id="rw-required"
                  label="Coins required to redeem"
                  required
                  value={value.coinsRequiredToRedeem}
                  onChange={(v) => set({ coinsRequiredToRedeem: v })}
                  onBlur={() => markTouched("coinsRequiredToRedeem")}
                  disabled={disabled}
                  hasError={visible("coinsRequiredToRedeem")}
                  valid={isValid("coinsRequiredToRedeem")}
                  hint="Balance the customer needs to unlock redemption."
                  tone="emerald"
                  icon={<IconLock className="h-4 w-4" />}
                />

                <CoinField
                  id="rw-max"
                  label="Maximum coins redeemable"
                  required
                  value={value.maximumCoinsRedeemable}
                  onChange={(v) => set({ maximumCoinsRedeemable: v })}
                  onBlur={() => markTouched("maximumCoinsRedeemable")}
                  disabled={disabled}
                  hasError={visible("maximumCoinsRedeemable")}
                  valid={isValid("maximumCoinsRedeemable")}
                  hint="Cap per redemption — cannot be less than the required amount."
                  tone="violet"
                  icon={<IconGift className="h-4 w-4" />}
                />
              </div>
            </div>

            {/* ELIGIBILITY RULES */}
            <div>
              <h3 className="mb-3 text-[13.5px] font-bold tracking-tight text-slate-900 sm:text-sm">
                Eligibility rules
              </h3>

              <Field
                id="rw-rules"
                label="Who can earn and redeem"
                error={errors.eligibilityRules}
                show={!!visible("eligibilityRules")}
                hint="Optional — e.g. minimum order value, first purchase, registered users."
                valid={isValid("eligibilityRules")}
                action={
                  <Counter
                    value={value.eligibilityRules}
                    max={LIMITS.eligibilityRules.max}
                    min={LIMITS.eligibilityRules.min}
                  />
                }
              >
                <textarea
                  id="rw-rules"
                  rows={4}
                  value={value.eligibilityRules ?? ""}
                  disabled={disabled}
                  maxLength={LIMITS.eligibilityRules.max}
                  onChange={(e) => set({ eligibilityRules: e.target.value })}
                  onBlur={() => markTouched("eligibilityRules")}
                  placeholder="e.g. Available to signed-in customers only. Coins expire 90 days after they are earned."
                  aria-invalid={visible("eligibilityRules") ? "true" : undefined}
                  aria-describedby={visible("eligibilityRules") ? "rw-rules-error" : "rw-rules-hint"}
                  className={cx(
                    BASE_INPUT,
                    "resize-y leading-relaxed",
                    visible("eligibilityRules") ? INPUT_BAD : INPUT_OK
                  )}
                />
              </Field>
            </div>

            {/* FOOT NOTE */}
            <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
              <span
                aria-hidden="true"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-amber-700 ring-1 ring-inset ring-slate-200"
              >
                <IconInfo className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[11.5px] font-bold text-slate-700 sm:text-[12px]">
                  How rewards behave
                </p>
                <p className="mt-0.5 text-[11px] font-medium leading-5 text-slate-500 sm:text-[11.5px]">
                  Enabled rewards must award more than 0 coins. The maximum
                  redeemable cannot be less than the coins required to redeem.
                  Coins required must be greater than 0 when a maximum is set.
                </p>
              </div>
            </div>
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