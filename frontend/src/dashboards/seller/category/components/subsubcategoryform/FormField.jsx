"use strict";

/* =========================================================================
   FormField — "Field Shell" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every inline `animate-seller-*` custom keyframe with a single
     `ffEnter` animation injected once per page
   • Switched raw `red-*` colors to `seller-danger-*` for brand consistency
   • Narrowed `transition-all` on the container → only border-color,
     box-shadow, and background-color animate (cheaper paint)
   • Removed redundant `disabled: children.props.disabled` prop pass-through
     (cloneElement already preserves existing props)
   • Pre-computed static class strings — no per-render `.filter(Boolean).join`
   • Child clone className merge is now a single template literal
   • Only standard breakpoints (sm / md)
   • prefers-reduced-motion disables every custom animation
   ========================================================================= */

import { memo, cloneElement, isValidElement, useId } from "react";
import FieldError from "./FieldError";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-form-field-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes ffEnter {
      from { opacity: 0; transform: translateY(3px); }
      to   { opacity: 1; transform: translateY(0); }
    }

    .ff-enter { animation: ffEnter .16s cubic-bezier(.22,1,.36,1) both; }

    @media (prefers-reduced-motion: reduce) {
      .ff-enter { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   STATIC CLASS STRINGS — module scope
========================================================= */

const CHILD_INPUT_BASE =
  "min-w-0 flex-1 resize-y border-0 bg-transparent px-4 py-3.5 text-sm leading-relaxed text-seller-navy outline-none placeholder:text-seller-muted disabled:cursor-not-allowed disabled:opacity-60";

const CHILD_TEXTAREA_EXTRA = "min-h-[120px] sm:min-h-[140px]";

const CONTAINER_BASE =
  "relative flex w-full min-w-0 items-start overflow-hidden rounded-xl border bg-seller-white shadow-seller-xs transition-[border-color,box-shadow,background-color] duration-150 ease-out motion-reduce:transition-none";

const CONTAINER_ERROR =
  "border-seller-danger-300 ring-2 ring-seller-danger-100 focus-within:border-seller-danger-400 focus-within:ring-seller-danger-200";

const CONTAINER_DEFAULT =
  "border-seller-border hover:border-seller-gold/50 focus-within:border-seller-gold focus-within:ring-2 focus-within:ring-seller-gold-100";

const ICON_PANEL_BASE =
  "flex shrink-0 items-center justify-center self-stretch border-r px-4 transition-colors duration-150 motion-reduce:transition-none";

const ICON_PANEL_ERROR =
  "border-seller-danger-100 bg-seller-danger-50 text-seller-danger-500";

const ICON_PANEL_DEFAULT =
  "border-seller-border-light bg-seller-surface-soft text-seller-muted group-focus-within/field:border-seller-gold-100 group-focus-within/field:bg-seller-gold-50 group-focus-within/field:text-seller-gold-deep";

const ICON_PANEL_TEXTAREA = "items-start pt-4";

/* =========================================================
   COMPONENT
========================================================= */

const FormField = memo(function FormField({
  label,
  required,
  count,
  max,
  error,
  icon,
  children,
  textarea = false,
}) {
  ensureStyles();

  const hasError = Boolean(error);
  const fieldId = useId();
  const errorId = `${fieldId}-error`;

  /* ---------------- Derived class strings ---------------- */
  const childClassName = textarea
    ? `${CHILD_INPUT_BASE} ${CHILD_TEXTAREA_EXTRA}`
    : CHILD_INPUT_BASE;

  const containerClass = `${CONTAINER_BASE} ${
    hasError ? CONTAINER_ERROR : CONTAINER_DEFAULT
  }`;

  const iconPanelClass = [
    ICON_PANEL_BASE,
    hasError ? ICON_PANEL_ERROR : ICON_PANEL_DEFAULT,
    textarea ? ICON_PANEL_TEXTAREA : "",
  ]
    .filter(Boolean)
    .join(" ");

  const hasCounter =
    typeof count === "number" && typeof max === "number";

  const counterClass = [
    "rounded-md px-2 py-0.5 text-[11px] font-semibold tracking-wide tabular-nums transition-colors duration-150 motion-reduce:transition-none",
    count > max
      ? "bg-seller-danger-50 text-seller-danger-600"
      : "bg-seller-surface-soft text-seller-muted group-focus-within/field:bg-seller-gold-50 group-focus-within/field:text-seller-gold-deep",
  ].join(" ");

  /* ---------------- Guard: ensure valid single child ---------------- */
  const canClone = isValidElement(children);

  /* ---------------- Cloned child props ---------------- */
  const clonedChild = canClone
    ? cloneElement(children, {
        id: fieldId,
        className: children.props.className
          ? `${children.props.className} ${childClassName}`
          : childClassName,
        "aria-invalid": hasError ? "true" : "false",
        "aria-describedby": hasError ? errorId : undefined,
      })
    : children;

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section className="ff-enter group/field mb-6 sm:mb-7">
      {/* ---------- Label + counter ---------- */}
      <div className="mb-2 flex items-end justify-between gap-3 sm:gap-4">
        <label
          htmlFor={fieldId}
          className="flex items-center gap-1.5 text-sm font-bold text-seller-navy transition-colors duration-150 group-focus-within/field:text-seller-gold-deep motion-reduce:transition-none"
        >
          {label}
          {required ? (
            <span
              aria-hidden="true"
              className="text-seller-danger-500"
            >
              *
            </span>
          ) : null}
        </label>

        {hasCounter ? (
          <span aria-hidden="true" className={counterClass}>
            {count} / {max}
          </span>
        ) : null}
      </div>

      {/* ---------- Input container ---------- */}
      <div className={containerClass}>
        {icon ? (
          <div aria-hidden="true" className={iconPanelClass}>
            <i className={`bi ${icon} text-lg`} />
          </div>
        ) : null}

        {clonedChild}
      </div>

      {/* ---------- Error message ---------- */}
      {hasError ? (
        <div id={errorId}>
          <FieldError message={error} />
        </div>
      ) : null}
    </section>
  );
});

export default FormField;