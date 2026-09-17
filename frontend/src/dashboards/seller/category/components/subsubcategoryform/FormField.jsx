"use strict";

import React, { memo } from "react";
import FieldError from "./FieldError";

const FormField = ({
  label,
  required,
  count,
  max,
  error,
  icon,
  children,
  textarea = false,
}) => {
  // Determine if the field has an error
  const hasError = Boolean(error);

  // Generate a unique ID for accessibility (htmlFor)
  const fieldId = React.useId();
  const errorId = `${fieldId}-error`;

  // Safely merge child classes with our injected styles
  const childClassName = [
    children.props.className || "",
    "min-w-0 flex-1 resize-y border-0 bg-transparent px-4 py-3.5 text-sm leading-relaxed text-seller-navy outline-none placeholder:text-seller-muted disabled:cursor-not-allowed disabled:opacity-60",
    textarea ? "min-h-[120px] sm:min-h-[140px]" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section className="group/field mb-7 animate-seller-fade-up">
      
      {/* LABEL & COUNTER ROW */}
      <div className="mb-2 flex items-end justify-between gap-4">
        <label
          htmlFor={fieldId}
          className="flex items-center gap-1.5 text-sm font-bold text-seller-navy transition-colors duration-200 group-focus-within/field:text-seller-gold-deep"
        >
          {label}
          {required && (
            <span className="text-seller-gold-deep animate-seller-pulse-soft">*</span>
          )}
        </label>

        {/* Character Counter */}
        {typeof count === "number" && typeof max === "number" && (
          <span
            className={`
              rounded-md px-2 py-0.5 text-[11px] font-semibold tracking-wide transition-colors duration-200
              ${
                count > max
                  ? "bg-red-50 text-red-600"
                  : "bg-seller-surface-soft text-seller-muted group-focus-within/field:bg-seller-gold-50 group-focus-within/field:text-seller-gold-deep"
              }
            `}
          >
            {count} / {max}
          </span>
        )}
      </div>

      {/* INPUT CONTAINER */}
      <div
        className={`
          relative flex w-full items-start overflow-hidden rounded-xl border bg-seller-white shadow-sm transition-all duration-300 ease-out
          ${
            hasError
              ? "border-red-300 ring-2 ring-red-100 focus-within:border-red-400 focus-within:ring-red-200"
              : "border-seller-border hover:border-seller-gold/50 focus-within:border-seller-gold focus-within:ring-2 focus-within:ring-seller-gold-100 focus-within:shadow-md"
          }
        `}
      >
        {/* Icon Panel */}
        {icon && (
          <div
            className={`
              flex shrink-0 items-center justify-center self-stretch border-r px-4 transition-colors duration-300
              ${
                hasError
                  ? "border-red-100 bg-red-50 text-red-500"
                  : "border-seller-border-light bg-seller-surface-soft text-seller-muted group-focus-within/field:border-seller-gold-100 group-focus-within/field:bg-seller-gold-50 group-focus-within/field:text-seller-gold-deep"
              }
              ${textarea ? "pt-4 items-start" : ""}
            `}
          >
            <i className={`bi ${icon} text-lg`} aria-hidden="true" />
          </div>
        )}

        {/* Injected Child Input */}
        {React.cloneElement(children, {
          id: fieldId,
          className: childClassName,
          "aria-invalid": hasError,
          "aria-describedby": hasError ? errorId : undefined,
          disabled: children.props.disabled, // Ensure disabled state is passed through
        })}
      </div>

      {/* ERROR MESSAGE */}
      {hasError && (
        <div id={errorId} className="animate-seller-fade-in">
          <FieldError message={error} />
        </div>
      )}
    </section>
  );
};

// Wrap in React.memo to prevent unnecessary re-renders.
// This is critical for forms with many fields.
export default memo(FormField);