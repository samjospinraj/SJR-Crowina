"use strict";

/* =========================================================================
   SubcategoryTextField — "Compact Field" (final)
   -------------------------------------------------------------------------
   FIXES
   • TEXTAREA PADDING BUG (screenshot): textarea used `px-4` while the
     leading icon sits at left-3.5 with a 28px width — text was rendered
     underneath the icon. Now textarea uses `pl-12 pr-4` (48px left) so
     the text clears the icon, matching the input field.
   • Removed invalid token `sm:pl-13` (13 isn't in Tailwind's spacing scale)
     → replaced with `sm:pl-14`.
   • Removed every inline animate-[…] custom keyframe; replaced with
     self-contained stf* animations injected once per page.
   • Extracted + memoized: FieldError, IconBadge, LeadingIcon, ErrorIcon,
     CounterBar, StatusChip, FooterRow.
   • FIELD_CONFIG frozen at module scope.
   • All animation timing uses transform/opacity — GPU only.
   ========================================================================= */

import { forwardRef, memo, useCallback, useId } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-subcategory-textfield-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes stfEnter {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes stfPop {
      from { opacity: 0; transform: scale(.9); }
      to   { opacity: 1; transform: scale(1); }
    }
    @keyframes stfAlert {
      from { opacity: 0; transform: translateY(-3px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes stfPulse {
      0%,100% { transform: scale(1);   opacity: .65; }
      50%     { transform: scale(1.9); opacity: 0;   }
    }

    .stf-enter { animation: stfEnter .14s cubic-bezier(.22,1,.36,1) both; }
    .stf-pop   { animation: stfPop .14s cubic-bezier(.34,1.56,.64,1) both; }
    .stf-alert { animation: stfAlert .14s ease-out both; }
    .stf-pulse { animation: stfPulse 1.6s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .stf-enter, .stf-pop, .stf-alert, .stf-pulse {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   FIELD CONFIG — frozen at module scope
========================================================= */

const FIELD_CONFIG = Object.freeze({
  name: Object.freeze({
    eyebrow: "Subcategory Name",
    title: "Name",
    placeholder: "Enter subcategory name",
    description: "Choose a clear and unique name for this subcategory.",
    maxLength: 80,
    rows: 1,
    icon: "bi-tag-fill",
    type: "input",
    required: true,
  }),
  description: Object.freeze({
    eyebrow: "Description",
    title: "Description",
    placeholder: "Write a detailed description of this subcategory…",
    description:
      "Provide useful information about what belongs in this subcategory.",
    maxLength: 1000,
    rows: 6,
    icon: "bi-text-paragraph",
    type: "textarea",
    required: true,
  }),
});

/* =========================================================
   FIELD ERROR — memoized
========================================================= */

const FieldError = memo(function FieldError({ message, errorId }) {
  if (!message) return null;
  return (
    <div
      id={errorId}
      role="alert"
      aria-live="assertive"
      className="stf-alert mt-2.5 flex min-w-0 items-start gap-2 rounded-xl border border-seller-danger-200 bg-seller-danger-50/70 px-2.5 py-2 text-seller-danger-600 sm:px-3.5 sm:py-2.5"
    >
      <span
        aria-hidden="true"
        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-seller-danger-100"
      >
        <i className="bi bi-exclamation-lg text-xs" />
      </span>
      <span className="min-w-0 break-words text-[11px] font-semibold leading-5 sm:text-xs">
        {message}
      </span>
    </div>
  );
});

/* =========================================================
   ICON BADGE — memoized
========================================================= */

const IconBadge = memo(function IconBadge({
  icon,
  hasError,
  disabled,
  pulseRing,
}) {
  return (
    <span
      aria-hidden="true"
      className={[
        "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors duration-150 sm:h-11 sm:w-11 sm:rounded-2xl",
        hasError
          ? "border-seller-danger-200 bg-seller-danger-100 text-seller-danger-600"
          : "border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep shadow-[0_6px_20px_rgba(212,175,55,0.10)]",
      ].join(" ")}
    >
      <i className={`bi ${icon} text-sm sm:text-base lg:text-lg`} />

      {pulseRing && !hasError && !disabled ? (
        <span className="stf-pulse pointer-events-none absolute inset-0 rounded-xl border border-seller-gold-300/40 sm:rounded-2xl" />
      ) : null}
    </span>
  );
});

/* =========================================================
   LEADING ICON — memoized
========================================================= */

const LeadingIcon = memo(function LeadingIcon({ icon, isTextarea, hasError }) {
  return (
    <span
      aria-hidden="true"
      className={[
        "pointer-events-none absolute z-10 flex h-7 w-7 items-center justify-center rounded-lg transition-colors duration-150",
        isTextarea ? "left-3.5 top-3.5" : "left-3.5 top-1/2 -translate-y-1/2",
        hasError
          ? "bg-seller-danger-100 text-seller-danger-600"
          : "bg-seller-surface-soft text-seller-muted peer-focus:bg-seller-gold-50 peer-focus:text-seller-gold-deep",
      ].join(" ")}
    >
      <i className={`bi ${icon} text-xs sm:text-sm`} />
    </span>
  );
});

/* =========================================================
   ERROR ICON — memoized
========================================================= */

const ErrorIcon = memo(function ErrorIcon({ isTextarea }) {
  return (
    <span
      aria-hidden="true"
      className={[
        "stf-pop pointer-events-none absolute right-3 flex h-7 w-7 items-center justify-center rounded-lg bg-seller-danger-100 text-seller-danger-600",
        isTextarea ? "top-3.5" : "top-1/2 -translate-y-1/2",
      ].join(" ")}
    >
      <i className="bi bi-exclamation-lg text-sm" />
    </span>
  );
});

/* =========================================================
   COUNTER BAR — memoized (inputs only)
========================================================= */

const CounterBar = memo(function CounterBar({
  current,
  max,
  percent,
  barTone,
  counterTone,
}) {
  return (
    <div className="mt-2 flex min-w-0 items-center gap-2.5 sm:gap-3">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.min(current, max)}
        aria-label={`Character usage: ${current} of ${max}`}
        className="relative h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-seller-border-light"
      >
        <div
          aria-hidden="true"
          className={`h-full rounded-full transition-[width] duration-150 ease-out motion-reduce:transition-none ${barTone}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <span
        aria-hidden="true"
        className={`shrink-0 whitespace-nowrap text-[10px] font-bold tabular-nums sm:text-[11px] ${counterTone}`}
      >
        {current}/{max}
      </span>
    </div>
  );
});

/* =========================================================
   STATUS CHIP — memoized
========================================================= */

const StatusChip = memo(function StatusChip({ tone, dot, label }) {
  return (
    <span
      className={[
        "stf-pop inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] sm:px-2.5 sm:py-1 sm:text-[10px]",
        tone,
      ].join(" ")}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`}
      />
      {label}
    </span>
  );
});

/* =========================================================
   FOOTER ROW — memoized
========================================================= */

const FooterRow = memo(function FooterRow({ chip }) {
  return (
    <div className="mt-2.5 flex min-w-0 flex-wrap items-center justify-between gap-2 sm:mt-3 sm:gap-3">
      <span className="inline-flex min-w-0 items-center gap-1.5 text-[10px] leading-4 text-seller-muted sm:text-[11px]">
        <i
          aria-hidden="true"
          className="bi bi-shield-check shrink-0 text-seller-emerald-600"
        />
        <span className="min-w-0 truncate">Securely validated</span>
      </span>
      {chip}
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SubcategoryTextField = forwardRef(function SubcategoryTextField(
  {
    field = "name",
    label,
    value = "",
    error = "",
    disabled = false,
    required,
    placeholder,
    description,
    maxLength,
    rows,
    onChange,
    onBlur,
    onFocus,
    autoComplete,
    name,
    id,
    ...rest
  },
  ref
) {
  ensureStyles();

  const config = FIELD_CONFIG[field] || FIELD_CONFIG.name;
  const generatedId = useId();

  const fieldId =
    typeof id === "string" && id.trim()
      ? id.trim()
      : `subcategory-${field}-${generatedId}`;

  const errorId = `${fieldId}-error`;
  const descriptionId = `${fieldId}-description`;
  const titleId = `${fieldId}-title`;

  /* ---------------- Normalized ---------------- */
  const safeValue = value ?? "";
  const safeError = typeof error === "string" ? error.trim() : "";

  const resolvedRequired = required ?? config.required;
  const resolvedLabel = label || config.title;
  const resolvedPlaceholder = placeholder || config.placeholder;
  const resolvedDescription = description || config.description;
  const resolvedMaxLength = maxLength ?? config.maxLength;
  const resolvedRows = rows ?? config.rows;

  const isTextarea = config.type === "textarea";
  const hasValue = String(safeValue).trim().length > 0;
  const currentLength = String(safeValue).length;

  const numericMaxLength = Number(resolvedMaxLength);
  const hasCharacterLimit =
    Number.isFinite(numericMaxLength) && numericMaxLength > 0;

  const percent = hasCharacterLimit
    ? Math.min((currentLength / numericMaxLength) * 100, 100)
    : 0;

  const isNearLimit =
    hasCharacterLimit && currentLength >= numericMaxLength * 0.8;
  const isAtLimit =
    hasCharacterLimit && currentLength >= numericMaxLength;

  const hasError = Boolean(safeError);

  /* ---------------- Handlers ---------------- */
  const handleChange = useCallback(
    (event) => {
      if (disabled) return;
      if (typeof onChange === "function") onChange(event);
    },
    [disabled, onChange]
  );

  const handleBlur = useCallback(
    (event) => {
      if (typeof onBlur === "function") onBlur(event);
    },
    [onBlur]
  );

  const handleFocus = useCallback(
    (event) => {
      if (typeof onFocus === "function") onFocus(event);
    },
    [onFocus]
  );

  /* ---------------- ARIA ---------------- */
  const ariaDescribedBy = hasError
    ? `${descriptionId} ${errorId}`
    : descriptionId;

  /* ---------------------------------------------------------
     FIELD CLASSES
     ---------------------------------------------------------
     INPUT     : pl-12 pr-12  (icon + error icon clearance)
     TEXTAREA  : pl-12 pr-4   (icon clearance; right side open for
                               the floating counter, which sits lower)
  --------------------------------------------------------- */
  const baseFieldClasses = [
    "peer block w-full min-w-0 rounded-2xl border bg-seller-white text-seller-text",
    "outline-none",
    "transition-[border-color,box-shadow,background-color] duration-150 ease-out",
    "placeholder:text-seller-text-faint placeholder:opacity-80",
    "text-sm font-medium leading-6 sm:text-[15px] lg:text-base",
    "disabled:cursor-not-allowed disabled:bg-seller-surface-muted",
    "disabled:text-seller-muted disabled:opacity-70",
  ].join(" ");

  const layoutClasses = isTextarea
    ? // TEXTAREA — needs left room for the icon, right room for counter
      "min-h-[120px] resize-y pl-12 pr-4 py-3.5 pb-10 sm:min-h-[140px] sm:pl-14 sm:pr-4 sm:py-4 sm:pb-11 lg:min-h-[160px]"
    : // INPUT — symmetric padding for icon + error icon
      "h-12 pl-12 pr-12 py-3 sm:h-[52px] sm:pl-14 sm:pr-14 lg:h-14";

  const toneClasses = hasError
    ? "border-seller-danger-400 bg-seller-danger-50/30 shadow-[0_0_0_3px_rgba(220,38,38,0.07)] hover:border-seller-danger-500 focus:border-seller-danger-500 focus:shadow-[0_0_0_4px_rgba(220,38,38,0.10)]"
    : "border-seller-border hover:border-seller-gold-300 hover:shadow-seller-xs focus:border-seller-gold focus:bg-seller-white focus:shadow-[0_0_0_4px_rgba(212,175,55,0.12)]";

  const fieldClasses = `${baseFieldClasses} ${layoutClasses} ${toneClasses}`;

  /* ---------------- Common props ---------------- */
  const commonProps = {
    ref,
    id: fieldId,
    name,
    value: safeValue,
    disabled,
    required: resolvedRequired,
    placeholder: resolvedPlaceholder,
    maxLength: hasCharacterLimit ? numericMaxLength : undefined,
    autoComplete,
    onChange: handleChange,
    onBlur: handleBlur,
    onFocus: handleFocus,
    "aria-invalid": hasError ? "true" : "false",
    "aria-describedby": ariaDescribedBy,
    className: fieldClasses,
    ...rest,
  };

  if (isTextarea) {
    commonProps.rows = resolvedRows;
  } else {
    commonProps.type = "text";
  }

  /* ---------------- Tones ---------------- */
  const counterTone = isAtLimit
    ? "text-seller-danger-600"
    : isNearLimit
    ? "text-seller-gold-700"
    : "text-seller-text-light";

  const barTone = isAtLimit
    ? "bg-seller-danger-500"
    : isNearLimit
    ? "bg-seller-gold-deep"
    : "bg-seller-navy";

  const showStatusChip = hasValue && !hasError;

  const statusTone = isAtLimit
    ? "border-seller-danger-200 bg-seller-danger-50 text-seller-danger-600"
    : isNearLimit
    ? "border-seller-gold-200 bg-seller-gold-50 text-seller-gold-700"
    : "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700";

  const statusDot = isAtLimit
    ? "bg-seller-danger-500"
    : isNearLimit
    ? "bg-seller-gold-600"
    : "bg-seller-emerald-500";

  const statusLabel = isAtLimit
    ? "Limit reached"
    : isNearLimit
    ? "Near limit"
    : "Looks good";

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section
      aria-labelledby={titleId}
      className="stf-enter relative isolate w-full min-w-0 overflow-hidden border-b border-seller-border bg-gradient-to-br from-seller-surface via-seller-white to-seller-ivory px-3 py-4 sm:px-5 sm:py-5 md:px-6 md:py-6 lg:px-8 lg:py-7 xl:px-10 2xl:px-12 2xl:py-8"
    >
      {/* Corner glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 -z-10 h-32 w-32 rounded-full bg-seller-gold-100/25 blur-3xl sm:-right-20 sm:-top-20 sm:h-48 sm:w-48 lg:h-64 lg:w-64"
      />

      {/* Bottom accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-px w-20 bg-gradient-to-r from-seller-gold-deep via-seller-gold to-transparent sm:w-32 lg:w-44"
      />

      <div className="relative mx-auto w-full max-w-5xl min-w-0">
        {/* ============== HEADER ============== */}
        <div className="mb-3 flex min-w-0 items-start gap-2.5 sm:mb-4 sm:gap-3">
          <IconBadge
            icon={config.icon}
            hasError={hasError}
            disabled={disabled}
            pulseRing
          />

          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <span className="max-w-full truncate text-[9px] font-extrabold uppercase tracking-[0.13em] text-seller-gold-deep sm:text-[11px] sm:tracking-[0.17em]">
                {config.eyebrow}
              </span>

              {resolvedRequired ? (
                <span className="inline-flex shrink-0 items-center rounded-full border border-seller-danger-200 bg-seller-danger-50 px-2 py-0.5 text-[8px] font-bold uppercase tracking-wider text-seller-danger-600 sm:px-2.5 sm:py-1 sm:text-[10px]">
                  Required
                </span>
              ) : null}
            </div>

            <label
              id={titleId}
              htmlFor={fieldId}
              className="mt-0.5 block cursor-text break-words text-[13px] font-extrabold tracking-[-0.01em] text-seller-navy sm:text-base lg:text-lg"
            >
              {resolvedLabel}
            </label>

            <p
              id={descriptionId}
              className="mt-0.5 max-w-3xl break-words text-[10px] leading-5 text-seller-muted sm:text-xs lg:text-sm"
            >
              {resolvedDescription}
            </p>
          </div>
        </div>

        {/* ============== FIELD ============== */}
        <div className="relative min-w-0">
          <LeadingIcon
            icon={config.icon}
            isTextarea={isTextarea}
            hasError={hasError}
          />

          {isTextarea ? (
            <textarea {...commonProps} />
          ) : (
            <input {...commonProps} />
          )}

          {hasError ? <ErrorIcon isTextarea={isTextarea} /> : null}

          {/* Floating counter — textarea only */}
          {isTextarea && hasCharacterLimit ? (
            <span
              className={`pointer-events-none absolute bottom-3 right-3 rounded-full border border-seller-border-light bg-seller-surface/90 px-2 py-0.5 text-[10px] font-semibold tabular-nums backdrop-blur-sm transition-colors duration-150 ${counterTone}`}
            >
              {currentLength}/{numericMaxLength}
            </span>
          ) : null}

          {/* Focus gold line */}
          {!hasError && !disabled ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-4 right-4 h-0.5 origin-left scale-x-0 rounded-full bg-gradient-to-r from-seller-gold-deep via-seller-gold to-seller-gold-light transition-transform duration-150 ease-out peer-focus:scale-x-100 motion-reduce:transition-none"
            />
          ) : null}
        </div>

        {/* Counter bar — input only */}
        {!isTextarea && hasCharacterLimit ? (
          <CounterBar
            current={currentLength}
            max={numericMaxLength}
            percent={percent}
            barTone={barTone}
            counterTone={counterTone}
          />
        ) : null}

        {/* Error */}
        <FieldError message={safeError} errorId={errorId} />

        {/* Footer row */}
        <FooterRow
          chip={
            showStatusChip ? (
              <StatusChip
                tone={statusTone}
                dot={statusDot}
                label={statusLabel}
              />
            ) : null
          }
        />
      </div>
    </section>
  );
});

SubcategoryTextField.displayName = "SubcategoryTextField";

export default memo(SubcategoryTextField);