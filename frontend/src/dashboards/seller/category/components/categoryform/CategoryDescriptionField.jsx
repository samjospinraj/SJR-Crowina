"use strict";

/* =========================================================================
   CategoryDescriptionField — "Status-Aware" redesign
   -------------------------------------------------------------------------
   • Live status dot (idle / typing / warning / limit / error)
   • Progress bar + floating counter pill with tone changes
   • Shake on error via a DOM class + ref  → NO re-render
   • Module-level style injection (one <style> tag, reused everywhere)
   • Memoized component, stable handlers, memoized derived values
   • Responsive rhythm: mobile → tablet → desktop → 4K friendly
   • Full reduced-motion + a11y support (aria-invalid, aria-describedby)
   ========================================================================= */

import React, {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
} from "react";

/* =========================================================
   CONFIG
========================================================= */

const MAX_DESCRIPTION = 1000;
const WARN_RATIO = 0.85;
const SHAKE_MS = 420;
const SHAKE_CLASS = "seller-desc-shake";
const STYLE_ID = "seller-desc-styles";

/* =========================================================
   STYLE INJECTION (once, lazy)
========================================================= */

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes sellerDescFadeUp {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sellerDescAlertIn {
      from { opacity: 0; transform: translateY(-3px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sellerDescShake {
      0%,100% { transform: translateX(0); }
      20%     { transform: translateX(-4px); }
      40%     { transform: translateX(4px); }
      60%     { transform: translateX(-3px); }
      80%     { transform: translateX(3px); }
    }
    @keyframes sellerDescPulse {
      0%,100% { opacity: .55; transform: scale(1); }
      50%     { opacity: 1;   transform: scale(1.25); }
    }

    .seller-desc-enter       { animation: sellerDescFadeUp .34s cubic-bezier(.22,1,.36,1) both; }
    .seller-desc-alert-enter { animation: sellerDescAlertIn .24s ease-out both; }
    .seller-desc-shake       { animation: sellerDescShake .42s ease-in-out; }
    .seller-desc-dot-live    { animation: sellerDescPulse 1.6s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .seller-desc-enter,
      .seller-desc-alert-enter,
      .seller-desc-shake,
      .seller-desc-dot-live { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   COMPONENT
========================================================= */

const CategoryDescriptionField = memo(function CategoryDescriptionField({
  value = "",
  error = "",
  disabled = false,
  onChange,
}) {
  ensureStyles();

  /* IDs */
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const textareaId = `cat-desc-${uid}`;
  const helpId = `cat-desc-help-${uid}`;
  const errorId = `cat-desc-error-${uid}`;

  /* Refs */
  const fieldRef = useRef(null);
  const previousError = useRef("");

  /* ---------------- SHAKE (DOM-only, no re-render) ---------------- */
  useEffect(() => {
    if (!error || error === previousError.current) return;
    previousError.current = error;

    const el = fieldRef.current;
    if (!el) return;

    el.classList.remove(SHAKE_CLASS);
    // Force reflow so the animation restarts even if it's already applied
    void el.offsetWidth;
    el.classList.add(SHAKE_CLASS);

    const t = window.setTimeout(
      () => el.classList.remove(SHAKE_CLASS),
      SHAKE_MS
    );
    return () => window.clearTimeout(t);
  }, [error]);

  /* ---------------- DERIVED (memoized) ---------------- */
  const {
    length,
    percent,
    isAtLimit,
    isNearLimit,
    hasError,
    status,
  } = useMemo(() => {
    const len = typeof value === "string" ? value.length : 0;
    const ratio = Math.min(len / MAX_DESCRIPTION, 1);
    const pct = Math.round(ratio * 100);
    const atLimit = len >= MAX_DESCRIPTION;
    const nearLimit = !atLimit && ratio >= WARN_RATIO;
    const err = Boolean(error);

    let key = "idle";
    if (err) key = "error";
    else if (atLimit) key = "limit";
    else if (nearLimit) key = "warn";
    else if (len > 0) key = "active";

    return {
      length: len,
      percent: pct,
      isAtLimit: atLimit,
      isNearLimit: nearLimit,
      hasError: err,
      status: key,
    };
  }, [value, error]);

  const describedBy = hasError ? errorId : helpId;

  /* ---------------- HANDLER ---------------- */
  const handleChange = useCallback(
    (event) => onChange?.(event),
    [onChange]
  );

  /* ---------------- TONE MAPS ---------------- */
  const fieldTone = hasError
    ? "border-seller-danger-400 bg-seller-danger-50/40 focus:border-seller-danger-500 focus:bg-white focus:shadow-[0_0_0_4px_rgba(239,68,68,0.12)]"
    : isAtLimit
    ? "border-seller-danger-300 bg-seller-danger-50/30 focus:border-seller-danger-400 focus:bg-white focus:shadow-[0_0_0_4px_rgba(239,68,68,0.10)]"
    : isNearLimit
    ? "border-seller-warning-300 bg-seller-warning-50/30 focus:border-seller-warning-400 focus:bg-white focus:shadow-[0_0_0_4px_rgba(245,158,11,0.12)]"
    : "border-seller-border bg-seller-surface-soft hover:border-seller-gold/50 focus:border-seller-gold focus:bg-white focus:shadow-[0_0_0_4px_rgba(212,175,55,0.14)]";

  const counterTone =
    hasError || isAtLimit
      ? "text-seller-danger-600 border-seller-danger-200 bg-white/95"
      : isNearLimit
      ? "text-seller-warning-700 border-seller-warning-200 bg-white/95"
      : "text-seller-text-light border-seller-border-light bg-white/95";

  const barTone =
    hasError || isAtLimit
      ? "from-seller-danger-500 via-seller-danger-400 to-seller-danger-300"
      : isNearLimit
      ? "from-seller-warning-500 via-seller-warning-400 to-seller-warning-300"
      : "from-seller-gold-deep via-seller-gold to-seller-gold-light";

  const dotTone =
    {
      idle: "bg-seller-border",
      active: "bg-seller-gold seller-desc-dot-live",
      warn: "bg-seller-warning-500",
      limit: "bg-seller-danger-500",
      error: "bg-seller-danger-500 seller-desc-dot-live",
    }[status] || "bg-seller-border";

  const iconTone = hasError
    ? "border-seller-danger-200 bg-gradient-to-br from-seller-danger-50 to-seller-danger-100 text-seller-danger-600"
    : "border-seller-gold/30 bg-gradient-to-br from-seller-gold-50 to-seller-gold-soft text-seller-gold-deep";

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section
      className={[
        "seller-desc-enter group relative isolate overflow-hidden rounded-2xl border bg-seller-surface",
        "shadow-seller-xs transition-[border-color,box-shadow] duration-200 ease-out",
        "hover:shadow-seller-sm sm:rounded-3xl",
        hasError ? "border-seller-danger-200" : "border-seller-border",
      ].join(" ")}
    >
      {/* Top accent */}
      <span
        aria-hidden="true"
        className={[
          "pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r to-transparent transition-opacity duration-200",
          hasError
            ? "from-seller-danger-500 via-seller-danger-300 opacity-90"
            : "from-seller-gold-deep via-seller-gold-light opacity-80 group-hover:opacity-100 group-focus-within:opacity-100",
        ].join(" ")}
      />

      {/* Ambient focus glow */}
      <span
        aria-hidden="true"
        className={[
          "pointer-events-none absolute -right-24 -top-24 h-48 w-48 rounded-full blur-3xl opacity-0 transition-opacity duration-500 group-focus-within:opacity-100",
          hasError ? "bg-seller-danger-500/10" : "bg-seller-gold/10",
        ].join(" ")}
      />

      <div className="relative p-4 sm:p-5 lg:p-6">
        {/* ---------------- HEADER ---------------- */}
        <header className="flex items-start gap-3 sm:gap-4">
          <span
            aria-hidden="true"
            className={[
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border shadow-seller-xs",
              "transition-transform duration-200 ease-out group-focus-within:scale-105",
              "sm:h-10 sm:w-10 sm:rounded-2xl",
              iconTone,
            ].join(" ")}
          >
            <i className="bi bi-card-text text-base sm:text-lg" />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 shrink-0 rounded-full transition-colors duration-300 ${dotTone}`}
              />
              <label
                htmlFor={textareaId}
                className="cursor-pointer text-sm font-bold tracking-[-0.01em] text-seller-navy sm:text-[15px] lg:text-base"
              >
                Description
              </label>

              <span className="inline-flex shrink-0 items-center rounded-full border border-seller-border-light bg-seller-surface-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-seller-muted sm:text-[11px]">
                Optional
              </span>
            </div>

            <p className="mt-1 text-[11px] leading-5 text-seller-muted sm:text-xs">
              A short summary buyers will see alongside this category.
            </p>
          </div>
        </header>

        {/* ---------------- FIELD ---------------- */}
        <div ref={fieldRef} className="relative mt-3.5 sm:mt-4">
          <div className="relative">
            <textarea
              id={textareaId}
              name="description"
              value={value}
              onChange={handleChange}
              disabled={disabled}
              maxLength={MAX_DESCRIPTION}
              rows={6}
              spellCheck="true"
              autoComplete="off"
              placeholder="Write a description for this category..."
              aria-invalid={hasError}
              aria-describedby={describedBy}
              className={[
                "block w-full resize-y rounded-xl border p-3.5 pb-10",
                "text-base leading-6 text-seller-text caret-seller-gold outline-none",
                "transition-[border-color,box-shadow,background-color] duration-150 ease-out",
                "placeholder:text-seller-text-faint",
                "disabled:cursor-not-allowed disabled:bg-seller-surface-muted disabled:opacity-70",
                "min-h-[9rem] sm:min-h-40 sm:rounded-2xl sm:p-4 sm:pb-11 sm:text-[15px]",
                "lg:min-h-44 lg:p-5 lg:pb-12 lg:text-base",
                fieldTone,
              ].join(" ")}
            />

            {/* Counter pill */}
            <span
              className={[
                "pointer-events-none absolute bottom-3 right-3",
                "rounded-full border px-2 py-0.5 text-[10px] font-semibold tabular-nums",
                "backdrop-blur-sm transition-colors duration-200",
                "sm:bottom-3.5 sm:right-3.5 sm:px-2.5 sm:text-[11px]",
                counterTone,
              ].join(" ")}
            >
              {length}/{MAX_DESCRIPTION}
            </span>
          </div>

          {/* Progress bar */}
          <div
            className="mt-2 h-1 w-full overflow-hidden rounded-full bg-seller-surface-muted"
            aria-hidden="true"
          >
            <div
              className={`h-full rounded-full bg-gradient-to-r transition-[width] duration-200 ease-out ${barTone}`}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>

        {/* ---------------- FOOTER ---------------- */}
        <div className="mt-3 flex items-start gap-2">
          {hasError ? (
            <p
              id={errorId}
              role="alert"
              className="seller-desc-alert-enter flex items-start gap-1.5 text-[11px] font-semibold leading-5 text-seller-danger-600 sm:text-xs"
            >
              <i className="bi bi-exclamation-circle-fill mt-[3px] shrink-0" />
              <span>{error}</span>
            </p>
          ) : (
            <p
              id={helpId}
              className="text-[11px] leading-5 text-seller-muted sm:text-xs"
            >
              {isAtLimit ? (
                <span className="font-semibold text-seller-danger-600">
                  Limit reached. Remove some text to continue.
                </span>
              ) : isNearLimit ? (
                <>
                  {MAX_DESCRIPTION - length} characters left.
                  <span className="ml-1 text-seller-warning-700">
                    You&apos;re close to the limit.
                  </span>
                </>
              ) : (
                <>
                  Up to {MAX_DESCRIPTION} characters.
                  {length > 0 ? (
                    <span className="ml-1 text-seller-text-light">
                      ({percent}% used)
                    </span>
                  ) : null}
                </>
              )}
            </p>
          )}
        </div>
      </div>
    </section>
  );
});

export default CategoryDescriptionField;