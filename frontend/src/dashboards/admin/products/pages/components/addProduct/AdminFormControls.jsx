"use strict";

/* =========================================================
   SJR CROWNIA ADMIN
   FORM CONTROLS v1
   ---------------------------------------------------------
   Reusable form controls with admin colors.
========================================================= */

import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { AdminIcon, cx, useAdminStyles } from "./AdminTheme";

const T = {
  inputBase:
    "peer w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm leading-6 text-slate-900 shadow-[0_1px_2px_rgba(7,21,47,.04)] outline-none transition-[border-color,box-shadow,background-color] duration-200 ease-out placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400",
  inputOk:
    "border-slate-200 hover:border-slate-300 focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10",
  inputBad:
    "border-rose-300 bg-rose-50/40 focus:border-rose-500 focus:ring-4 focus:ring-rose-500/10",
  inputRead:
    "border-slate-200 bg-slate-50 text-slate-600 cursor-not-allowed select-none",
};

export function Field({
  id,
  label,
  path,
  required = false,
  hint,
  error,
  showError = true,
  className = "",
  delay = 0,
  action,
  description,
  children,
}) {
  useAdminStyles();

  const generatedId = useId();
  const fieldId =
    id ||
    (path
      ? `fc-${path.replace(/[^a-z0-9]/gi, "-")}`
      : `fc-${generatedId.replace(/:/g, "")}`);
  const errId = `${fieldId}-error`;
  const hintId = `${fieldId}-hint`;
  const descId = `${fieldId}-desc`;

  const hasError = Boolean(error) && showError;

  const decoratedChild = useMemo(() => {
    if (!children || typeof children !== "object" || Array.isArray(children)) {
      return children;
    }
    const existingProps = children.props || {};
    const describedBy = hasError
      ? errId
      : hint
      ? hintId
      : description
      ? descId
      : undefined;

    return {
      ...children,
      props: {
        ...existingProps,
        id: existingProps.id || fieldId,
        "aria-invalid": hasError ? "true" : undefined,
        "aria-describedby": describedBy,
      },
    };
  }, [children, fieldId, hasError, errId, hintId, descId, hint, description]);

  return (
    <div
      className={cx("admin-fade-up group/field", className)}
      style={{ animationDelay: `${delay}ms` }}
      data-path={path || undefined}
    >
      {(label || action) && (
        <div className="mb-1.5 flex flex-wrap items-end justify-between gap-2">
          {label && (
            <label
              htmlFor={fieldId}
              className="text-[13px] font-semibold tracking-tight text-slate-700 transition-colors duration-200 group-focus-within/field:text-amber-700"
            >
              {label}
              {required && (
                <span className="ml-1 text-rose-500" aria-hidden="true">
                  *
                </span>
              )}
            </label>
          )}
          {action}
        </div>
      )}

      {description && (
        <p
          id={descId}
          className="mb-1.5 text-[12px] font-medium leading-4 text-slate-500"
        >
          {description}
        </p>
      )}

      <div className="relative">{decoratedChild}</div>

      <div className="mt-1.5 min-h-[18px]">
        {hasError ? (
          <p
            id={errId}
            role="alert"
            className="admin-pop flex items-start gap-1.5 text-[12px] font-medium leading-tight text-rose-600"
          >
            <AdminIcon name="alert" className="mt-px h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </p>
        ) : hint ? (
          <p
            id={hintId}
            className="flex items-start gap-1.5 text-[12px] leading-tight text-slate-500"
          >
            <AdminIcon name="info" className="mt-px h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>{hint}</span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

export const TextInput = forwardRef(function TextInput(
  { error, className = "", type = "text", ...rest },
  ref
) {
  return (
    <input
      ref={ref}
      type={type}
      aria-invalid={error ? "true" : undefined}
      className={cx(T.inputBase, error ? T.inputBad : T.inputOk, className)}
      {...rest}
    />
  );
});

export const PasswordInput = forwardRef(function PasswordInput(
  { error, className = "", disabled, ...rest },
  ref
) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        ref={ref}
        type={visible ? "text" : "password"}
        disabled={disabled}
        aria-invalid={error ? "true" : undefined}
        className={cx(
          T.inputBase,
          "pr-11",
          error ? T.inputBad : T.inputOk,
          className
        )}
        {...rest}
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        disabled={disabled}
        className="absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition-colors duration-200 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40"
      >
        {visible ? (
          <AdminIcon name="eyeOff" className="h-4 w-4" />
        ) : (
          <AdminIcon name="eye" className="h-4 w-4" />
        )}
      </button>
    </div>
  );
});

export const TextArea = forwardRef(function TextArea(
  { error, className = "", rows = 4, autoResize = false, ...rest },
  ref
) {
  const innerRef = useRef(null);

  const setRefs = useCallback(
    (node) => {
      innerRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref]
  );

  useEffect(() => {
    if (!autoResize || !innerRef.current) return;
    const el = innerRef.current;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [autoResize, rest.value]);

  return (
    <textarea
      ref={setRefs}
      rows={rows}
      aria-invalid={error ? "true" : undefined}
      className={cx(
        T.inputBase,
        "resize-y leading-relaxed",
        error ? T.inputBad : T.inputOk,
        className
      )}
      {...rest}
    />
  );
});

export const NumberInput = forwardRef(function NumberInput(
  {
    error,
    className = "",
    prefix,
    suffix,
    step = "1",
    min,
    max,
    inputMode = "decimal",
    ...rest
  },
  ref
) {
  const hasPrefix = Boolean(prefix);
  const hasSuffix = Boolean(suffix);

  return (
    <div className="relative">
      {hasPrefix && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[12px] font-bold text-slate-400"
        >
          {prefix}
        </span>
      )}
      <input
        ref={ref}
        type="number"
        inputMode={inputMode}
        step={step}
        min={min}
        max={max}
        aria-invalid={error ? "true" : undefined}
        className={cx(
          T.inputBase,
          "tabular-nums",
          hasPrefix && "pl-10",
          hasSuffix && "pr-10",
          error ? T.inputBad : T.inputOk,
          className
        )}
        {...rest}
      />
      {hasSuffix && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[12px] font-bold text-slate-400"
        >
          {suffix}
        </span>
      )}
    </div>
  );
});

function normalizeOptions(options = []) {
  return options.map((opt) => {
    if (opt === null || opt === undefined) return { value: "", label: "" };
    if (typeof opt === "string" || typeof opt === "number") {
      return { value: String(opt), label: String(opt) };
    }
    return {
      value: String(opt.value ?? opt.id ?? ""),
      label: String(opt.label ?? opt.name ?? opt.value ?? ""),
      disabled: Boolean(opt.disabled),
    };
  });
}

export const Select = forwardRef(function Select(
  {
    error,
    className = "",
    children,
    placeholder,
    options,
    onFocus: onFocusProp,
    onBlur: onBlurProp,
    disabled,
    ...rest
  },
  ref
) {
  const [focused, setFocused] = useState(false);
  const normalized = options ? normalizeOptions(options) : null;

  return (
    <div className="relative">
      <select
        ref={ref}
        disabled={disabled}
        aria-invalid={error ? "true" : undefined}
        onFocus={(e) => {
          setFocused(true);
          onFocusProp?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlurProp?.(e);
        }}
        className={cx(
          T.inputBase,
          "cursor-pointer appearance-none pr-10",
          error ? T.inputBad : T.inputOk,
          className
        )}
        {...rest}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {normalized
          ? normalized.map((opt, i) => (
              <option
                key={`${opt.value}-${i}`}
                value={opt.value}
                disabled={opt.disabled}
              >
                {opt.label}
              </option>
            ))
          : children}
      </select>
      <AdminIcon
        name="chevron"
        className={cx(
          "pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-transform duration-200",
          focused ? "rotate-180 text-amber-500" : "rotate-0"
        )}
      />
    </div>
  );
});

export const SelectInput = Select;

export function Toggle({
  checked = false,
  onChange,
  disabled = false,
  label,
  hint,
  id,
  className = "",
  size = "md",
}) {
  useAdminStyles();
  const generatedId = useId();
  const toggleId = id || `fc-toggle-${generatedId.replace(/:/g, "")}`;

  const sizes = {
    sm: { track: "h-5 w-9", knob: "h-4 w-4", on: "left-[18px]", off: "left-0.5" },
    md: { track: "h-6 w-11", knob: "h-5 w-5", on: "left-[22px]", off: "left-0.5" },
    lg: { track: "h-7 w-13", knob: "h-6 w-6", on: "left-[26px]", off: "left-0.5" },
  };
  const s = sizes[size] || sizes.md;

  return (
    <div className={cx("flex items-start gap-3", className)}>
      <button
        id={toggleId}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => !disabled && onChange?.(!checked)}
        className={cx(
          "relative shrink-0 rounded-full transition-colors duration-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-400/30",
          s.track,
          disabled && "cursor-not-allowed opacity-60",
          checked ? "bg-amber-500" : "bg-slate-300"
        )}
      >
        <span
          aria-hidden="true"
          className={cx(
            "absolute top-0.5 grid place-items-center rounded-full bg-white shadow-md transition-all duration-300 ease-out",
            s.knob,
            checked ? s.on : s.off
          )}
        >
          <span
            className={cx(
              "text-[0.55rem] font-black transition-colors duration-200",
              checked ? "text-amber-600" : "text-transparent"
            )}
          >
            ✓
          </span>
        </span>
      </button>

      {(label || hint) && (
        <label
          htmlFor={toggleId}
          className={cx(
            "min-w-0 select-none pt-0.5",
            disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
          )}
        >
          {label && (
            <span className="block text-sm font-semibold tracking-tight text-slate-900">
              {label}
            </span>
          )}
          {hint && (
            <span className="mt-0.5 block text-[12px] font-medium leading-4 text-slate-500">
              {hint}
            </span>
          )}
        </label>
      )}
    </div>
  );
}

export function Checkbox({
  checked = false,
  indeterminate = false,
  onChange,
  disabled = false,
  label,
  hint,
  id,
  className = "",
}) {
  useAdminStyles();
  const generatedId = useId();
  const boxId = id || `fc-check-${generatedId.replace(/:/g, "")}`;

  return (
    <div className={cx("flex items-start gap-2.5", className)}>
      <button
        id={boxId}
        type="button"
        role="checkbox"
        aria-checked={indeterminate ? "mixed" : checked}
        disabled={disabled}
        onClick={() => !disabled && onChange?.(!checked)}
        className={cx(
          "grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition-all duration-200 focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-400/30",
          disabled && "cursor-not-allowed opacity-60",
          checked || indeterminate
            ? "border-amber-500 bg-amber-500 text-white"
            : "border-slate-300 bg-white hover:border-amber-400"
        )}
      >
        {indeterminate ? (
          <span className="admin-pop h-0.5 w-2.5 rounded-full bg-white" />
        ) : checked ? (
          <AdminIcon name="check" className="admin-pop h-3 w-3" />
        ) : null}
      </button>

      {(label || hint) && (
        <label
          htmlFor={boxId}
          className={cx(
            "min-w-0 select-none pt-0.5",
            disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
          )}
        >
          {label && (
            <span className="block text-sm font-semibold text-slate-800">
              {label}
            </span>
          )}
          {hint && (
            <span className="mt-0.5 block text-[12px] font-medium leading-4 text-slate-500">
              {hint}
            </span>
          )}
        </label>
      )}
    </div>
  );
}

export function RadioGroup({
  value,
  onChange,
  options = [],
  disabled = false,
  name,
  className = "",
  direction = "vertical",
}) {
  useAdminStyles();
  const generatedId = useId();
  const groupName = name || `fc-radio-${generatedId.replace(/:/g, "")}`;
  const normalized = normalizeOptions(options);

  const dirCls =
    direction === "horizontal"
      ? "flex flex-wrap gap-2"
      : "grid gap-2";

  return (
    <div role="radiogroup" className={cx(dirCls, className)}>
      {normalized.map((opt, i) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled || opt.disabled}
            onClick={() => !disabled && onChange?.(opt.value)}
            style={{ animationDelay: `${i * 25}ms` }}
            className={cx(
              "admin-fade-up flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all duration-200 active:scale-[0.98]",
              direction === "horizontal" && "min-w-[140px] flex-1",
              disabled
                ? "cursor-not-allowed opacity-60"
                : "hover:-translate-y-0.5 hover:shadow-[0_8px_22px_-18px_rgba(7,21,47,.4)]",
              active
                ? "border-amber-400 bg-amber-50"
                : "border-slate-200 bg-white hover:border-amber-300"
            )}
          >
            <span
              aria-hidden="true"
              className={cx(
                "grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 transition-colors duration-200",
                active ? "border-amber-500 bg-white" : "border-slate-300 bg-white"
              )}
            >
              {active && (
                <span className="admin-pop h-2.5 w-2.5 rounded-full bg-amber-500" />
              )}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">
              {opt.label}
            </span>
          </button>
        );
      })}
      <input type="hidden" name={groupName} value={value ?? ""} />
    </div>
  );
}

export const CharacterCounter = memo(function CharacterCounter({
  value = "",
  min,
  max,
}) {
  const len = String(value ?? "").trim().length;
  const near = max && len > max * 0.85 && len <= max;
  const over = max && len > max;
  const under = min && len > 0 && len < min;

  return (
    <span
      className={cx(
        "tabular-nums text-[11px] font-bold transition-colors duration-200",
        over
          ? "text-rose-500"
          : near || under
          ? "text-amber-500"
          : "text-slate-400"
      )}
    >
      {len}
      {max && <span className="text-slate-300">/{max}</span>}
      {under && (
        <span className="ml-1 text-amber-500">min {min}</span>
      )}
    </span>
  );
});

export const TagInput = forwardRef(function TagInput(
  {
    id,
    tags = [],
    onChange,
    onBlur,
    disabled = false,
    hasError = false,
    maxItems = 20,
    itemMin = 1,
    itemMax = 40,
    placeholder = "Type and press Enter…",
    className = "",
  },
  ref
) {
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState("");
  const [shake, setShake] = useState(false);
  const inputRef = useRef(null);

  const setRefs = useCallback(
    (node) => {
      inputRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref]
  );

  const triggerShake = () => {
    setShake(true);
    window.setTimeout(() => setShake(false), 400);
  };

  const add = useCallback(
    (raw) => {
      const s = String(raw ?? "").trim();
      if (!s) return;
      if (s.length < itemMin) {
        setDraftError(`At least ${itemMin} characters.`);
        triggerShake();
        return;
      }
      if (s.length > itemMax) {
        setDraftError(`Maximum ${itemMax} characters.`);
        triggerShake();
        return;
      }
      if (tags.some((t) => String(t).toLowerCase() === s.toLowerCase())) {
        setDraftError("Already added.");
        triggerShake();
        return;
      }
      if (tags.length >= maxItems) {
        setDraftError(`Limit of ${maxItems} reached.`);
        triggerShake();
        return;
      }
      onChange?.([...tags, s]);
      setDraft("");
      setDraftError("");
    },
    [tags, maxItems, itemMax, itemMin, onChange]
  );

  const remove = (index) => onChange?.(tags.filter((_, i) => i !== index));

  const handleKeyDown = (ev) => {
    if (ev.key === "Enter" || ev.key === ",") {
      ev.preventDefault();
      add(draft);
    } else if (ev.key === "Backspace" && !draft && tags.length) {
      remove(tags.length - 1);
    }
  };

  return (
    <div className={className}>
      <div
        onClick={() => inputRef.current?.focus()}
        className={cx(
          "flex min-h-[46px] w-full cursor-text flex-wrap items-center gap-1.5 rounded-xl border bg-white px-2.5 py-2 shadow-[0_1px_2px_rgba(7,21,47,.04)] transition-all duration-200 ease-out focus-within:ring-4",
          shake && "admin-shake",
          hasError
            ? "border-rose-300 focus-within:border-rose-500 focus-within:ring-rose-500/10"
            : "border-slate-200 hover:border-amber-300 focus-within:border-amber-500 focus-within:ring-amber-500/10"
        )}
      >
        {tags.map((t, i) => (
          <span
            key={`${t}-${i}`}
            style={{ animationDelay: `${Math.min(i, 10) * 22}ms` }}
            className="admin-pop inline-flex max-w-full items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-[12px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200/70 transition-all duration-150 hover:bg-amber-100"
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
              className="rounded-full p-0.5 text-amber-500 transition-all duration-150 hover:scale-110 hover:bg-amber-200/60 hover:text-amber-800"
            >
              <AdminIcon name="close" className="h-3 w-3" />
            </button>
          </span>
        ))}

        <input
          id={id}
          ref={setRefs}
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
          placeholder={
            tags.length === 0
              ? placeholder
              : tags.length >= maxItems
              ? `Limit of ${maxItems} reached`
              : "Add another…"
          }
          className="h-8 min-w-[10rem] flex-1 bg-transparent px-1.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
        />
      </div>

      {draftError && (
        <p
          role="alert"
          className="admin-pop mt-1 flex items-center gap-1.5 text-[12px] font-medium text-rose-600"
        >
          <AdminIcon name="alert" className="h-3.5 w-3.5 shrink-0" />
          <span>{draftError}</span>
        </p>
      )}
    </div>
  );
});

export function ChipGroup({
  value = [],
  onChange,
  options = [],
  disabled = false,
  className = "",
}) {
  useAdminStyles();

  const normalized = options.map((opt) => {
    if (typeof opt === "string") return { value: opt, label: opt };
    return {
      value: String(opt.value ?? opt.id ?? ""),
      label: String(opt.label ?? opt.name ?? ""),
      icon: opt.icon,
    };
  });

  const toggle = (val) => {
    if (disabled) return;
    const set = new Set(value);
    if (set.has(val)) set.delete(val);
    else set.add(val);
    onChange?.(Array.from(set));
  };

  return (
    <div className={cx("flex flex-wrap gap-1.5", className)}>
      {normalized.map((opt, i) => {
        const active = value.includes(opt.value);
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => toggle(opt.value)}
            style={{ animationDelay: `${i * 20}ms` }}
            className={cx(
              "admin-pop inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-bold transition-all duration-200 active:scale-95",
              disabled
                ? "cursor-not-allowed opacity-60"
                : "hover:-translate-y-0.5",
              active
                ? "border-amber-400 bg-amber-50 text-amber-800 shadow-[0_6px_16px_-12px_rgba(212,175,55,.8)]"
                : "border-slate-200 bg-white text-slate-600 hover:border-amber-300"
            )}
          >
            {opt.icon && <span aria-hidden="true">{opt.icon}</span>}
            <span>{opt.label}</span>
            {active && <AdminIcon name="check" className="admin-pop h-3 w-3" />}
          </button>
        );
      })}
    </div>
  );
}

export const gridCls = "grid grid-cols-1 gap-3 sm:grid-cols-2";

export function FormRow({ children, columns = 2, gap = "md", className = "" }) {
  const gapCls = { sm: "gap-2.5", md: "gap-4", lg: "gap-5" }[gap] || "gap-4";
  const colsCls =
    {
      1: "grid-cols-1",
      2: "grid-cols-1 sm:grid-cols-2",
      3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
      4: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
    }[columns] || "grid-cols-1 sm:grid-cols-2";

  return <div className={cx("grid", colsCls, gapCls, className)}>{children}</div>;
}

export function FormGrid({ children, className = "" }) {
  return (
    <div
      className={cx(
        "grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-12",
        className
      )}
    >
      {children}
    </div>
  );
}

export const span = {
  full: "sm:col-span-2 lg:col-span-12",
  half: "lg:col-span-6",
  third: "lg:col-span-4",
  quarter: "lg:col-span-3",
  twoThirds: "lg:col-span-8",
};

export function FormActions({ children, align = "right", className = "" }) {
  const alignCls =
    {
      left: "justify-start",
      center: "justify-center",
      right: "justify-end",
      between: "justify-between",
    }[align] || "justify-end";

  return (
    <div
      className={cx(
        "mt-4 flex flex-wrap items-center gap-2.5",
        alignCls,
        className
      )}
    >
      {children}
    </div>
  );
}

export const IconBtn = memo(function IconBtn({
  label,
  children,
  onClick,
  disabled = false,
  tone = "slate",
  className = "",
  type = "button",
  ...rest
}) {
  const tones = {
    slate:
      "border-slate-200 bg-white text-slate-500 hover:border-amber-300 hover:text-amber-700 hover:bg-amber-50/40",
    rose:
      "border-rose-200 bg-rose-50 text-rose-600 hover:border-rose-300 hover:bg-rose-100",
    gold:
      "border-amber-300 bg-amber-50 text-amber-800 hover:border-amber-400 hover:bg-amber-100",
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cx(
        "grid h-9 w-9 shrink-0 place-items-center rounded-xl border transition-all duration-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50",
        tones[tone] || tones.slate,
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
});

export const IconButton = IconBtn;

export const AddButton = memo(function AddButton({
  children,
  onClick,
  disabled = false,
  className = "",
  type = "button",
  icon,
  ...rest
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "group/addbtn relative inline-flex min-h-[46px] w-full items-center justify-center gap-2 overflow-hidden rounded-xl border border-dashed transition-all duration-200",
        disabled
          ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400"
          : "border-amber-300 bg-amber-50 text-amber-800 hover:-translate-y-0.5 hover:border-amber-400 hover:bg-amber-100 hover:shadow-[0_10px_28px_-18px_rgba(212,175,55,.7)] focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-400/30 active:translate-y-0",
        className
      )}
      {...rest}
    >
      {!disabled && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 to-transparent group-hover/addbtn:animate-[admin-shimmer_1.2s_ease-out]"
        />
      )}
      <span className="relative inline-flex items-center justify-center gap-2">
        {icon || <AdminIcon name="plus" className="h-4 w-4" />}
        {children || "Add"}
      </span>
    </button>
  );
});

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  icon,
  children,
  className = "",
  disabled,
  type = "button",
  ...rest
}) {
  const sizes = {
    sm: "min-h-[36px] px-3 text-[12px]",
    md: "min-h-[44px] px-4 text-[13px]",
    lg: "min-h-[48px] px-5 text-sm",
  };

  const variants = {
    primary:
      "bg-gradient-to-r from-amber-400 to-amber-600 text-white shadow-[0_10px_24px_-14px_rgba(212,175,55,.95)] hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-14px_rgba(212,175,55,.95)]",
    secondary:
      "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300",
    ghost: "bg-transparent text-slate-600 hover:bg-slate-100",
    danger:
      "bg-rose-500 text-white shadow-[0_10px_24px_-14px_rgba(225,29,72,.9)] hover:bg-rose-600 hover:-translate-y-0.5",
    emerald:
      "bg-gradient-to-r from-emerald-500 to-emerald-600 text-white shadow-[0_10px_24px_-14px_rgba(16,185,129,.9)] hover:-translate-y-0.5",
    outline:
      "border border-amber-300 bg-white text-amber-800 hover:bg-amber-50",
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-xl font-bold tracking-tight transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60",
        sizes[size],
        variants[variant],
        className
      )}
      {...rest}
    >
      {loading ? (
        <>
          <AdminIcon name="loader" className="admin-spin h-4 w-4" />
          <span>Working…</span>
        </>
      ) : (
        <>
          {icon}
          {children}
        </>
      )}
    </button>
  );
}

export function FormErrorSummary({
  errors = {},
  title = "Fix these issues before continuing",
}) {
  const entries = useMemo(
    () =>
      Object.entries(errors).filter(
        ([, v]) => v !== undefined && v !== null && v !== ""
      ),
    [errors]
  );

  if (entries.length === 0) return null;

  return (
    <div
      role="alert"
      className="admin-pop relative overflow-hidden rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-50 via-white to-white p-4"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-700"
        >
          <AdminIcon name="alert" className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-rose-800">{title}</p>
          <ul className="mt-1.5 space-y-1 text-[12px] font-medium leading-5 text-rose-700">
            {entries.slice(0, 8).map(([field, msg]) => (
              <li key={field} className="flex items-start gap-1.5">
                <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-rose-400" />
                <span>
                  <b className="capitalize">{field}</b>
                  {typeof msg === "string" ? ` — ${msg}` : ""}
                </span>
              </li>
            ))}
            {entries.length > 8 && (
              <li className="text-rose-500">+{entries.length - 8} more…</li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}

export default {
  Field,
  TextInput,
  PasswordInput,
  TextArea,
  NumberInput,
  Select,
  SelectInput,
  Toggle,
  Checkbox,
  RadioGroup,
  CharacterCounter,
  TagInput,
  ChipGroup,
  FormRow,
  FormGrid,
  FormActions,
  IconBtn,
  IconButton,
  AddButton,
  Button,
  FormErrorSummary,
  gridCls,
  span,
};