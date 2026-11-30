"use strict";

/* =========================================================================
   ParentSelect — "Royal Picker" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every inline `animate-seller-*` custom keyframe with a single
     self-contained `ps*` animation set injected once per page
   • Replaced Tailwind `animate-pulse` on the required dot with a subtler
     `psDot` pulse
   • Raw `red-*` palette → `seller-danger-*` for brand consistency
   • Narrowed `transition-all` to specific properties everywhere
   • Removed inline `style={{ animationDelay }}` on option rows → CSS
     nth-child stagger for the first 8 rows only
   • OptionRow extracted + memoized → highlight moves re-render 2 rows
     instead of all
   • Mobile (<640px): true bottom sheet with backdrop + scroll lock
     Desktop (≥640px): anchored popover with rAF-throttled positioning
   • Removed `behavior: "smooth"` scrollIntoView (janky on long lists)
   • Removed double-nested requestAnimationFrame in openDropdown
   • Fixed z-index: single dynamic `isOpen ? z-50 : z-30`
   • Extracted: HeaderBlock, RequiredBadge, TriggerButton, SearchBar,
     OptionRow, EmptyState, KeyboardFooter
   • ROOT_PARENT_KEYS frozen at module scope
   • Only standard breakpoints (sm / md / lg / xl / 2xl)
   ========================================================================= */

import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { createPortal } from "react-dom";

import FieldError from "./FieldError";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-parent-select-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes psEnter {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes psPop {
      from { opacity: 0; transform: scale(.975) translateY(-4px); }
      to   { opacity: 1; transform: scale(1)    translateY(0); }
    }
    @keyframes psSheet {
      from { transform: translateY(100%); }
      to   { transform: translateY(0); }
    }
    @keyframes psFade {
      from { opacity: 0; }
      to   { opacity: 1; }
    }
    @keyframes psRow {
      from { opacity: 0; transform: translateY(3px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes psDot {
      0%,100% { transform: scale(1);   opacity: .65; }
      50%     { transform: scale(1.9); opacity: 0;   }
    }
    @keyframes psSpin {
      to { transform: rotate(360deg); }
    }

    .ps-enter { animation: psEnter .20s cubic-bezier(.22,1,.36,1) both; }
    .ps-pop   { animation: psPop .16s cubic-bezier(.22,1,.36,1) both; }
    .ps-sheet { animation: psSheet .28s cubic-bezier(.22,1,.36,1) both; }
    .ps-fade  { animation: psFade .18s ease both; }
    .ps-row   { animation: psRow .18s cubic-bezier(.22,1,.36,1) both; }
    .ps-dot   { animation: psDot 1.6s ease-in-out infinite; }
    .ps-spin  { animation: psSpin .8s linear infinite; }

    /* Stagger only the first 8 rows — later rows render instantly */
    .ps-list > .ps-row:nth-child(1) { animation-delay: .00s; }
    .ps-list > .ps-row:nth-child(2) { animation-delay: .02s; }
    .ps-list > .ps-row:nth-child(3) { animation-delay: .04s; }
    .ps-list > .ps-row:nth-child(4) { animation-delay: .06s; }
    .ps-list > .ps-row:nth-child(5) { animation-delay: .08s; }
    .ps-list > .ps-row:nth-child(6) { animation-delay: .10s; }
    .ps-list > .ps-row:nth-child(7) { animation-delay: .12s; }
    .ps-list > .ps-row:nth-child(8) { animation-delay: .14s; }

    .ps-scroll { scrollbar-width: thin; scrollbar-color: #cbd5e1 transparent; }
    .ps-scroll::-webkit-scrollbar { width: 6px; height: 6px; }
    .ps-scroll::-webkit-scrollbar-track { background: transparent; }
    .ps-scroll::-webkit-scrollbar-thumb {
      background: #cbd5e1; border-radius: 9999px;
    }
    .ps-scroll::-webkit-scrollbar-thumb:hover { background: #94a3b8; }

    .ps-safe { padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 0.75rem); }

    @media (prefers-reduced-motion: reduce) {
      .ps-enter, .ps-pop, .ps-sheet, .ps-fade,
      .ps-row, .ps-dot, .ps-spin {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   useIsMobile
========================================================= */

const MOBILE_BREAKPOINT = 640;

const useIsMobile = (breakpoint = MOBILE_BREAKPOINT) => {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth < breakpoint;
  });

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const mq = window.matchMedia(`(max-width:${breakpoint - 1}px)`);
    const onChange = (e) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [breakpoint]);

  return isMobile;
};

/* =========================================================
   CONSTANTS — frozen at module scope
========================================================= */

const ROOT_PARENT_KEYS = Object.freeze([
  "parentId",
  "parent_id",
  "parentCategoryId",
  "parent_category_id",
  "parentSubcategoryId",
  "parent_subcategory_id",
]);

/* =========================================================
   HELPERS — pure, no allocations
========================================================= */

const isRootCategory = (category) => {
  if (!category || typeof category !== "object") return false;
  for (let i = 0; i < ROOT_PARENT_KEYS.length; i += 1) {
    const v = category[ROOT_PARENT_KEYS[i]];
    if (v !== null && v !== undefined && String(v).trim() !== "") return false;
  }
  return true;
};

const getSafeId = (option) => {
  if (!option || typeof option !== "object") return "";
  const id =
    option.id ??
    option._id ??
    option.categoryId ??
    option.category_id ??
    option.value ??
    "";
  return String(id).trim();
};

const getSafeName = (option) => {
  if (!option || typeof option !== "object") return "";
  const name =
    option.name ??
    option.categoryName ??
    option.category_name ??
    option.title ??
    option.label ??
    "";
  return String(name).trim();
};

const getSafeDescription = (option) => {
  if (!option || typeof option !== "object") return "";
  return String(option.description ?? option.shortDescription ?? "").trim();
};

const getSafeIcon = (option) => {
  if (!option || typeof option !== "object") return "bi-folder-fill";
  return option.icon || "bi-folder-fill";
};

const normalizeOption = (option) => ({
  id: getSafeId(option),
  name: getSafeName(option),
  description: getSafeDescription(option),
  icon: getSafeIcon(option),
});

/* =========================================================
   HEADER BLOCK — memoized
========================================================= */

const HeaderBlock = memo(function HeaderBlock({ eyebrow, title }) {
  return (
    <div className="ps-enter flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep shadow-seller-xs sm:h-9 sm:w-9"
          >
            <i className="bi bi-diagram-3-fill text-sm sm:text-base" />
          </span>
          <span className="truncate text-[10px] font-extrabold uppercase tracking-[0.16em] text-seller-gold-deep sm:text-[11px] sm:tracking-[0.2em]">
            {eyebrow}
          </span>
        </div>

        <h2 className="mt-2 text-base font-extrabold tracking-tight text-seller-navy sm:text-lg lg:text-xl">
          {title}
        </h2>

        <p className="mt-1 max-w-2xl text-xs leading-5 text-seller-muted sm:text-sm sm:leading-6">
          Choose the parent category where this subcategory belongs.
        </p>
      </div>
    </div>
  );
});

/* =========================================================
   REQUIRED BADGE — memoized
========================================================= */

const RequiredBadge = memo(function RequiredBadge() {
  return (
    <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-seller-danger-200 bg-seller-danger-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-seller-danger-600 sm:px-3 sm:py-1.5 sm:text-[11px]">
      <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
        <span className="ps-dot absolute inset-0 rounded-full bg-seller-danger-500" />
        <span className="relative h-1.5 w-1.5 rounded-full bg-seller-danger-500" />
      </span>
      Required
    </span>
  );
});

/* =========================================================
   TRIGGER BUTTON — memoized
========================================================= */

const TriggerButton = memo(function TriggerButton({
  id,
  isOpen,
  disabled,
  loading,
  error,
  icon,
  displayName,
  listboxId,
  errorId,
  onClick,
  onKeyDown,
  triggerRef,
}) {
  const hasError = Boolean(error);

  return (
    <div
      className={[
        "group relative min-w-0 overflow-hidden rounded-xl border bg-seller-white shadow-seller-xs transition-[border-color,box-shadow] duration-150 ease-out sm:rounded-2xl",
        hasError
          ? "border-seller-danger-400 ring-2 ring-seller-danger-100"
          : isOpen
          ? "border-seller-gold ring-2 ring-seller-gold-100"
          : "border-seller-border hover:border-seller-gold hover:shadow-seller-sm",
        disabled ? "cursor-not-allowed opacity-75" : "",
      ].join(" ")}
    >
      {/* Active gold sweep */}
      <span
        aria-hidden="true"
        className={[
          "pointer-events-none absolute left-1/2 top-0 z-10 h-[2px] w-1/2 -translate-x-1/2 origin-center rounded-full bg-gradient-to-r from-transparent via-seller-gold to-transparent transition-[opacity,transform] duration-200",
          isOpen ? "scale-x-100 opacity-100" : "scale-x-0 opacity-0",
        ].join(" ")}
      />

      {/* Left icon */}
      <span
        aria-hidden="true"
        className={[
          "pointer-events-none absolute left-3 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg transition-colors duration-150 sm:left-4 sm:h-9 sm:w-9 sm:rounded-xl",
          isOpen
            ? "bg-seller-gold-100 text-seller-gold-deep"
            : "bg-seller-gold-50 text-seller-gold-deep",
        ].join(" ")}
      >
        <i className={`bi ${icon} text-sm sm:text-base`} />
      </span>

      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        onClick={onClick}
        onKeyDown={onKeyDown}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-invalid={hasError ? "true" : "false"}
        aria-describedby={hasError ? errorId : undefined}
        className="flex min-h-[52px] w-full min-w-0 items-center justify-between gap-2 bg-transparent py-3 pl-12 pr-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-seller-gold/30 disabled:cursor-not-allowed sm:min-h-[56px] sm:pl-16"
      >
        <span
          className={[
            "min-w-0 flex-1 truncate text-sm sm:text-[15px]",
            displayName.isPlaceholder
              ? "font-medium text-seller-muted"
              : "font-bold text-seller-text",
          ].join(" ")}
          title={displayName.text}
        >
          {displayName.text}
        </span>

        <span
          aria-hidden="true"
          className={[
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-seller-muted transition-[transform,background-color,color] duration-200 sm:h-9 sm:w-9 sm:rounded-xl",
            isOpen ? "rotate-180 bg-seller-gold-50 text-seller-gold-deep" : "",
          ].join(" ")}
        >
          {loading ? (
            <i className="bi bi-arrow-repeat ps-spin text-sm" />
          ) : (
            <i className="bi bi-chevron-down text-sm" />
          )}
        </span>
      </button>
    </div>
  );
});

/* =========================================================
   OPTION ROW — memoized
========================================================= */

const OptionRow = memo(function OptionRow({
  option,
  index,
  isSelected,
  isHighlighted,
  optionId,
  onPick,
  onHover,
}) {
  return (
    <button
      id={optionId}
      type="button"
      role="option"
      aria-selected={isSelected}
      data-id={option.id}
      data-index={index}
      onMouseEnter={onHover}
      onClick={onPick}
      className={[
        "ps-row group/opt relative mb-1 flex min-h-[52px] w-full min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left last:mb-0",
        "transition-[border-color,background-color,transform] duration-150 ease-out",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold/30",
        "sm:min-h-[56px] sm:rounded-2xl sm:px-4 sm:py-3",
        isSelected
          ? "border-seller-gold-200 bg-seller-gold-50 shadow-seller-xs"
          : isHighlighted
          ? "border-seller-border bg-seller-surface-hover shadow-seller-xs -translate-y-px motion-reduce:transform-none"
          : "border-transparent bg-seller-surface-soft hover:border-seller-border hover:bg-seller-surface-hover",
      ].join(" ")}
    >
      {/* Left accent for selected */}
      {isSelected ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-1/2 h-8 w-[3px] -translate-y-1/2 rounded-r-full bg-gradient-to-b from-seller-gold-light via-seller-gold to-seller-gold-deep"
        />
      ) : null}

      {/* Icon */}
      <span
        aria-hidden="true"
        className={[
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 sm:h-11 sm:w-11 sm:rounded-xl",
          isSelected
            ? "bg-seller-navy text-seller-gold-light shadow-seller-sm"
            : "bg-seller-navy text-seller-gold-soft group-hover/opt:bg-seller-navy-light group-hover/opt:text-seller-gold-light",
        ].join(" ")}
      >
        <i className={`bi ${option.icon} text-base sm:text-lg`} />
      </span>

      {/* Name + description */}
      <span className="min-w-0 flex-1 overflow-hidden">
        <span
          className={[
            "block truncate text-sm font-extrabold tracking-tight sm:text-[15px]",
            isSelected ? "text-seller-navy" : "text-seller-text",
          ].join(" ")}
          title={option.name}
        >
          {option.name}
        </span>
        {option.description ? (
          <span className="mt-0.5 block truncate text-[10px] font-medium text-seller-muted sm:text-[11px]">
            {option.description}
          </span>
        ) : null}
      </span>

      {/* Right affordance */}
      {isSelected ? (
        <span
          aria-hidden="true"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-seller-gold text-seller-navy-deep shadow-seller-sm sm:h-7 sm:w-7"
        >
          <i className="bi bi-check2 text-[12px]" />
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-seller-muted/60 transition-[transform,color] duration-150 group-hover/opt:translate-x-0.5 group-hover/opt:text-seller-gold-deep motion-reduce:transform-none sm:h-7 sm:w-7"
        >
          <i className="bi bi-chevron-right text-[11px]" />
        </span>
      )}
    </button>
  );
});

/* =========================================================
   EMPTY STATE — memoized
========================================================= */

const EmptyState = memo(function EmptyState({ searchQuery, onClear }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="ps-fade flex min-h-32 flex-col items-center justify-center px-4 py-7 text-center"
    >
      <div
        aria-hidden="true"
        className="flex h-12 w-12 items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep"
      >
        <i className="bi bi-search text-lg" />
      </div>
      <h3 className="mt-3 text-sm font-extrabold text-seller-navy">
        No categories found
      </h3>
      <p className="mt-1 max-w-xs text-xs leading-5 text-seller-muted">
        Try another name or clear your search.
      </p>
      {searchQuery ? (
        <button
          type="button"
          onClick={onClear}
          className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold text-seller-gold-deep transition-colors duration-150 hover:bg-seller-gold-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold/20"
        >
          <i aria-hidden="true" className="bi bi-arrow-counterclockwise" />
          Clear search
        </button>
      ) : null}
    </div>
  );
});

/* =========================================================
   KEYBOARD FOOTER — memoized
========================================================= */

const KbdKey = memo(function KbdKey({ children, wide = false }) {
  return (
    <span
      aria-hidden="true"
      className={[
        "inline-flex h-5 items-center justify-center rounded-md border border-seller-border bg-white text-[10px] font-bold text-seller-text shadow-seller-xs sm:text-[11px]",
        wide ? "px-1.5" : "w-5",
      ].join(" ")}
    >
      {children}
    </span>
  );
});

const KeyboardFooter = memo(function KeyboardFooter() {
  return (
    <div className="hidden items-center justify-between gap-3 border-t border-seller-border bg-seller-surface-soft px-4 py-2.5 sm:flex sm:px-5">
      <div className="flex items-center gap-1.5">
        <KbdKey>↑</KbdKey>
        <KbdKey>↓</KbdKey>
        <span className="ml-1 text-[11px] font-semibold text-seller-muted">
          Navigate
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <KbdKey wide>Enter</KbdKey>
        <span className="text-[11px] font-semibold text-seller-muted">
          Select
        </span>
        <KbdKey wide>Esc</KbdKey>
        <span className="text-[11px] font-semibold text-seller-muted">
          Close
        </span>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const ParentSelect = memo(function ParentSelect({
  eyebrow = "Parent Category",
  title = "Select Category",
  icon = "bi-folder2-open",
  value = "",
  error = "",
  disabled = false,
  loading = false,
  onChange,
  options = [],
  placeholder = "Search category…",
  headerLabel = "Root Categories",
  selectedOption = null,
  rootOnly = true,
}) {
  ensureStyles();

  const generatedId = useId();
  const fieldId = `parent-select-${generatedId}`;
  const errorId = `${fieldId}-error`;
  const listboxId = `${fieldId}-listbox`;

  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const searchInputRef = useRef(null);
  const panelRef = useRef(null);
  const optionRefs = useRef([]);

  const isMobile = useIsMobile();

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [focusedIndex, setFocusedIndex] = useState(0);

  const [position, setPosition] = useState({
    top: 0,
    bottom: 0,
    left: 0,
    width: 0,
    maxHeight: 440,
    openAbove: false,
  });

  /* ---------------- Normalize options ---------------- */
  const normalizedOptions = useMemo(() => {
    if (!Array.isArray(options)) return [];
    const unique = new Map();
    for (let i = 0; i < options.length; i += 1) {
      const option = options[i];
      if (!option || typeof option !== "object") continue;
      if (rootOnly && !isRootCategory(option)) continue;

      const normalized = normalizeOption(option);
      if (!normalized.id || !normalized.name) continue;
      if (unique.has(normalized.id)) continue;

      unique.set(normalized.id, normalized);
    }
    return Array.from(unique.values());
  }, [options, rootOnly]);

  /* ---------------- Normalize value ---------------- */
  const normalizedValue = useMemo(() => {
    if (value === null || value === undefined) return "";
    return String(value).trim();
  }, [value]);

  /* ---------------- Resolve selected ---------------- */
  const resolvedSelectedOption = useMemo(() => {
    if (selectedOption && typeof selectedOption === "object") {
      const normalized = normalizeOption(selectedOption);
      if (normalized.id && normalized.name) return normalized;
    }
    if (normalizedValue) {
      return (
        normalizedOptions.find((o) => o.id === normalizedValue) || null
      );
    }
    return null;
  }, [selectedOption, normalizedValue, normalizedOptions]);

  /* ---------------- Filter ---------------- */
  const filteredOptions = useMemo(() => {
    const q = String(searchQuery || "").trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        (o.description && o.description.toLowerCase().includes(q))
    );
  }, [normalizedOptions, searchQuery]);

  /* ---------------- Selected index ---------------- */
  const selectedIndex = useMemo(() => {
    if (!filteredOptions.length) return 0;
    const idx = filteredOptions.findIndex((o) => o.id === normalizedValue);
    return idx >= 0 ? idx : 0;
  }, [filteredOptions, normalizedValue]);

  /* ---------------- Keep focus valid when filter changes ---------------- */
  useEffect(() => {
    if (!isOpen) return;
    if (!filteredOptions.length) {
      setFocusedIndex(0);
      return;
    }
    setFocusedIndex((prev) =>
      Math.min(Math.max(prev, 0), filteredOptions.length - 1)
    );
  }, [filteredOptions.length, isOpen]);

  /* ---------------- Desktop positioning (rAF throttled) ---------------- */
  const computeDesktopPosition = useCallback(() => {
    if (isMobile) return;
    const el = triggerRef.current;
    if (!el || typeof window === "undefined") return;

    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 16;
    const gap = 8;

    const width = Math.min(Math.max(rect.width, 380), 620, vw - pad * 2);
    const left = Math.min(
      Math.max(pad, rect.left),
      Math.max(pad, vw - pad - width)
    );

    const spaceBelow = vh - rect.bottom - gap - pad;
    const spaceAbove = rect.top - gap - pad;
    const preferred = Math.min(vh * 0.6, 480);
    const openAbove = spaceBelow < preferred && spaceAbove > spaceBelow;
    const available = Math.max(220, openAbove ? spaceAbove : spaceBelow);

    setPosition({
      top: rect.bottom + gap,
      bottom: vh - rect.top + gap,
      left,
      width,
      maxHeight: Math.min(preferred, available),
      openAbove,
    });
  }, [isMobile]);

  useEffect(() => {
    if (!isOpen || isMobile) return undefined;
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        computeDesktopPosition();
      });
    };

    computeDesktopPosition();
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, [isOpen, isMobile, computeDesktopPosition]);

  /* ---------------- Close / open ---------------- */
  const closeDropdown = useCallback(
    ({ restoreFocus = false } = {}) => {
      setIsOpen(false);
      setSearchQuery("");
      setFocusedIndex(0);
      optionRefs.current.length = 0;
      if (restoreFocus) {
        requestAnimationFrame(() => triggerRef.current?.focus());
      }
    },
    []
  );

  const openDropdown = useCallback(() => {
    if (disabled || loading || normalizedOptions.length === 0) return;
    setSearchQuery("");
    setFocusedIndex(selectedIndex);
    setIsOpen(true);
  }, [disabled, loading, normalizedOptions.length, selectedIndex]);

  /* Focus search when open */
  useEffect(() => {
    if (!isOpen) return undefined;
    const raf = requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => cancelAnimationFrame(raf);
  }, [isOpen]);

  /* Body scroll lock on mobile */
  useEffect(() => {
    if (!isOpen || !isMobile || typeof document === "undefined") return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen, isMobile]);

  /* Outside pointer */
  useEffect(() => {
    if (!isOpen) return undefined;
    const onPointerDown = (event) => {
      const target = event.target;
      const insideTrigger = wrapperRef.current?.contains(target);
      const insidePanel = panelRef.current?.contains(target);
      if (!insideTrigger && !insidePanel) closeDropdown();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen, closeDropdown]);

  /* Close when disabled */
  useEffect(() => {
    if (disabled && isOpen) closeDropdown();
  }, [disabled, isOpen, closeDropdown]);

  /* ---------------- Select ---------------- */
  const handleSelect = useCallback(
    (option) => {
      if (disabled || loading || !option) return;
      const id = String(option.id ?? "").trim();
      if (!id) return;
      onChange?.(id);
      closeDropdown({ restoreFocus: true });
    },
    [disabled, loading, onChange, closeDropdown]
  );

  const handlePick = useCallback(
    (event) => {
      const id = event.currentTarget.dataset.id;
      if (!id) return;
      const option = filteredOptions.find((o) => o.id === id);
      if (option) handleSelect(option);
    },
    [filteredOptions, handleSelect]
  );

  const handleHover = useCallback((event) => {
    const idx = Number(event.currentTarget.dataset.index);
    if (Number.isNaN(idx)) return;
    setFocusedIndex((prev) => (prev === idx ? prev : idx));
  }, []);

  /* ---------------- Search ---------------- */
  const handleSearchChange = useCallback((event) => {
    setSearchQuery(event.target.value ?? "");
    setFocusedIndex(0);
  }, []);

  const clearSearch = useCallback(() => {
    setSearchQuery("");
    setFocusedIndex(selectedIndex);
    requestAnimationFrame(() => searchInputRef.current?.focus());
  }, [selectedIndex]);

  /* ---------------- Keyboard — trigger ---------------- */
  const handleTriggerKeyDown = useCallback(
    (event) => {
      if (disabled || loading) return;
      if (
        event.key === "Enter" ||
        event.key === " " ||
        event.key === "ArrowDown" ||
        event.key === "ArrowUp"
      ) {
        event.preventDefault();
        if (!isOpen) openDropdown();
        return;
      }
      if (event.key === "Escape" && isOpen) {
        event.preventDefault();
        closeDropdown({ restoreFocus: true });
      }
    },
    [disabled, loading, isOpen, openDropdown, closeDropdown]
  );

  /* ---------------- Keyboard — search ---------------- */
  const handleSearchKeyDown = useCallback(
    (event) => {
      if (disabled || loading) return;

      switch (event.key) {
        case "Escape":
          event.preventDefault();
          closeDropdown({ restoreFocus: true });
          break;
        case "ArrowDown":
          event.preventDefault();
          if (!filteredOptions.length) return;
          setFocusedIndex((p) =>
            Math.min(p + 1, filteredOptions.length - 1)
          );
          break;
        case "ArrowUp":
          event.preventDefault();
          if (!filteredOptions.length) return;
          setFocusedIndex((p) => Math.max(p - 1, 0));
          break;
        case "Home":
          event.preventDefault();
          if (filteredOptions.length) setFocusedIndex(0);
          break;
        case "End":
          event.preventDefault();
          if (filteredOptions.length) {
            setFocusedIndex(filteredOptions.length - 1);
          }
          break;
        case "Enter": {
          event.preventDefault();
          const option = filteredOptions[focusedIndex];
          if (option) handleSelect(option);
          break;
        }
        default:
          break;
      }
    },
    [
      disabled,
      loading,
      filteredOptions,
      focusedIndex,
      handleSelect,
      closeDropdown,
    ]
  );

  /* ---------------- Scroll highlighted into view ---------------- */
  useEffect(() => {
    if (!isOpen) return;
    const node = optionRefs.current[focusedIndex];
    node?.scrollIntoView?.({ block: "nearest" });
  }, [focusedIndex, isOpen]);

  /* ---------------- Trim option refs on list length change ---------------- */
  useEffect(() => {
    optionRefs.current.length = filteredOptions.length;
  }, [filteredOptions.length]);

  /* ---------------- Derived ---------------- */
  const isDisabled =
    disabled || loading || normalizedOptions.length === 0;

  const displayName = resolvedSelectedOption
    ? { text: resolvedSelectedOption.name, isPlaceholder: false }
    : loading
    ? { text: "Loading categories…", isPlaceholder: true }
    : normalizedOptions.length === 0
    ? { text: "No categories available", isPlaceholder: true }
    : { text: placeholder, isPlaceholder: true };

  /* ---------------- Render options list ---------------- */
  const renderOptions = () => {
    if (!filteredOptions.length) {
      return (
        <EmptyState searchQuery={searchQuery} onClear={clearSearch} />
      );
    }
    return filteredOptions.map((option, index) => {
      const isSelected = option.id === normalizedValue;
      const isHighlighted = index === focusedIndex;
      const optionId = `${listboxId}-option-${option.id}`;
      return (
        <OptionRow
          key={option.id}
          option={option}
          index={index}
          isSelected={isSelected}
          isHighlighted={isHighlighted}
          optionId={optionId}
          onPick={handlePick}
          onHover={handleHover}
        />
      );
    });
  };

  /* ---------------- Panel body ---------------- */
  const panelBody = (
    <>
      <div
        aria-hidden="true"
        className="h-1 w-full shrink-0 bg-gradient-to-r from-seller-navy-deep via-seller-gold to-seller-navy"
      />

      {/* Search */}
      <div className="shrink-0 border-b border-seller-border bg-seller-surface-soft p-3 sm:p-4">
        <div className="relative">
          <i
            aria-hidden="true"
            className="bi bi-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-seller-gold-deep sm:left-4"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={handleSearchChange}
            onKeyDown={handleSearchKeyDown}
            placeholder={placeholder}
            autoComplete="off"
            spellCheck="false"
            enterKeyHint="search"
            aria-label="Search categories"
            aria-controls={listboxId}
            aria-autocomplete="list"
            className="min-h-11 w-full min-w-0 rounded-xl border border-seller-border bg-seller-white pl-9 pr-10 text-sm font-medium text-seller-text outline-none transition-colors duration-150 placeholder:text-seller-muted hover:border-seller-border-medium focus:border-seller-gold focus:ring-2 focus:ring-seller-gold/15 sm:min-h-12 sm:rounded-2xl sm:pl-10 sm:text-base"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={clearSearch}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-seller-muted transition-colors duration-150 hover:bg-seller-gold-50 hover:text-seller-gold-deep focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold/20"
            >
              <i className="bi bi-x-lg text-xs" />
            </button>
          ) : null}
        </div>

        <div className="mt-3 flex min-w-0 items-center justify-between gap-2 px-0.5">
          <span className="truncate text-[10px] font-extrabold uppercase tracking-[0.14em] text-seller-gold-deep sm:text-[11px]">
            {headerLabel}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-seller-gold-100 px-2 py-0.5 text-[10px] font-extrabold tabular-nums text-seller-gold-dark sm:text-[11px]">
            {filteredOptions.length}
          </span>
        </div>
      </div>

      {/* Options */}
      <div
        id={listboxId}
        role="listbox"
        aria-label={title}
        className="ps-scroll ps-list min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 sm:p-3"
      >
        {renderOptions()}
      </div>

      {filteredOptions.length > 0 ? <KeyboardFooter /> : null}
    </>
  );

  /* ---------------- Portal panel ---------------- */
  const panel =
    isOpen && typeof document !== "undefined"
      ? createPortal(
          isMobile ? (
            <div className="fixed inset-0 z-[10000] flex flex-col justify-end">
              <button
                type="button"
                aria-label="Close"
                onClick={() => closeDropdown()}
                className="ps-fade absolute inset-0 cursor-default bg-seller-navy-deep/45 backdrop-blur-[2px]"
              />
              <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-label={title}
                className="ps-sheet ps-safe relative flex max-h-[86dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-seller-border bg-seller-white shadow-2xl"
              >
                <div className="flex shrink-0 justify-center pb-1 pt-2.5">
                  <span className="h-1.5 w-11 rounded-full bg-slate-300" />
                </div>
                {panelBody}
              </div>
            </div>
          ) : (
            <div
              ref={panelRef}
              role="dialog"
              aria-label={title}
              className="ps-pop fixed z-[10000] flex flex-col overflow-hidden rounded-2xl border border-seller-border bg-seller-white shadow-seller-xl ring-1 ring-black/[0.03] sm:rounded-3xl"
              style={{
                top: position.openAbove ? "auto" : `${position.top}px`,
                bottom: position.openAbove ? `${position.bottom}px` : "auto",
                left: `${position.left}px`,
                width: `${position.width}px`,
                maxHeight: `${position.maxHeight}px`,
                transformOrigin: position.openAbove
                  ? "bottom center"
                  : "top center",
              }}
            >
              {panelBody}
            </div>
          ),
          document.body
        )
      : null;

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section
      className={[
        "ps-enter relative w-full min-w-0 overflow-visible border-b border-seller-border bg-seller-surface px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7",
        isOpen ? "z-50" : "z-30",
      ].join(" ")}
    >
      {/* Top gold accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-[2px] w-20 bg-gradient-to-r from-seller-gold-deep via-seller-gold to-transparent sm:w-32 lg:w-40"
      />

      <HeaderBlock eyebrow={eyebrow} title={title} />

      <div ref={wrapperRef} className="relative mt-5 min-w-0 sm:mt-6 lg:mt-7">
        <label
          htmlFor={fieldId}
          className="mb-2 block text-xs font-bold text-seller-text sm:text-sm"
        >
          Category
        </label>

        <TriggerButton
          id={fieldId}
          triggerRef={triggerRef}
          isOpen={isOpen}
          disabled={isDisabled}
          loading={loading}
          error={error}
          icon={icon}
          displayName={displayName}
          listboxId={listboxId}
          errorId={errorId}
          onClick={() => (isOpen ? closeDropdown() : openDropdown())}
          onKeyDown={handleTriggerKeyDown}
        />

        {error ? <FieldError id={errorId} message={error} /> : null}
      </div>

      {panel}
    </section>
  );
});

export default ParentSelect;