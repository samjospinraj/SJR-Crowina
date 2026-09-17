"use strict";

/* =========================================================================
   ParentCategoryField — "Royal Picker" (final)
   -------------------------------------------------------------------------
   FIXES
   • Removed non-standard breakpoints (2xs:, xs:, 3xl:, 4xl:, 5xl:) that
     silently no-oped in default Tailwind
   • Replaced every inline animate-[…] custom keyframe with self-contained
     pcf* animations in one injected <style> tag
   • Removed inline style={{ animationDelay }} on option rows → CSS nth-child
     stagger on the first 8 rows only
   • OptionRow extracted and memoized — highlight moves now re-render 2 rows
     instead of all
   • Mobile (<640px): true bottom sheet with backdrop + body scroll lock
     Desktop (≥640px): anchored popover with rAF-throttled positioning
   • scrollIntoView uses block:"nearest" only (removed smooth scrolling which
     was janky on long lists)
   • Removed duplicate nested runAfterPaint calls
   • Sub-components memoized: FieldError, OptionRow, EmptyState,
     KeyboardFooter, HeaderBlock
   • ROOT_PARENT_KEYS frozen at module scope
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

import {
  getCategoryId,
  getCategoryName,
} from "../../../../../utils/seller/category/subcategoryHelpers";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-parent-category-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes pcfEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes pcfRise {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes pcfFade {
      from { opacity: 0; }
      to   { opacity: 1; }
    }
    @keyframes pcfPop {
      from { opacity: 0; transform: scale(.975) translateY(-4px); }
      to   { opacity: 1; transform: scale(1)    translateY(0); }
    }
    @keyframes pcfSheetUp {
      from { transform: translateY(100%); }
      to   { transform: translateY(0); }
    }
    @keyframes pcfRowIn {
      from { opacity: 0; transform: translateY(3px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes pcfDot {
      0%,100% { transform: scale(1);   opacity: .65; }
      50%     { transform: scale(1.9); opacity: 0;   }
    }
    @keyframes pcfSpin {
      to { transform: rotate(360deg); }
    }

    .pcf-enter   { animation: pcfEnter .22s cubic-bezier(.22,1,.36,1) both; }
    .pcf-rise    { animation: pcfRise .22s cubic-bezier(.22,1,.36,1) both; }
    .pcf-fade    { animation: pcfFade .18s ease both; }
    .pcf-pop     { animation: pcfPop .16s cubic-bezier(.22,1,.36,1) both; }
    .pcf-sheet   { animation: pcfSheetUp .28s cubic-bezier(.22,1,.36,1) both; }
    .pcf-row     { animation: pcfRowIn .18s cubic-bezier(.22,1,.36,1) both; }
    .pcf-dot     { animation: pcfDot 1.4s ease-in-out infinite; }
    .pcf-spin    { animation: pcfSpin .8s linear infinite; }

    /* Stagger only the first 8 rows; later rows render instantly */
    .pcf-list > .pcf-row:nth-child(1) { animation-delay: .00s; }
    .pcf-list > .pcf-row:nth-child(2) { animation-delay: .02s; }
    .pcf-list > .pcf-row:nth-child(3) { animation-delay: .04s; }
    .pcf-list > .pcf-row:nth-child(4) { animation-delay: .06s; }
    .pcf-list > .pcf-row:nth-child(5) { animation-delay: .08s; }
    .pcf-list > .pcf-row:nth-child(6) { animation-delay: .10s; }
    .pcf-list > .pcf-row:nth-child(7) { animation-delay: .12s; }
    .pcf-list > .pcf-row:nth-child(8) { animation-delay: .14s; }

    .pcf-scroll { scrollbar-width: thin; scrollbar-color: #cbd5e1 transparent; }
    .pcf-scroll::-webkit-scrollbar { width: 6px; height: 6px; }
    .pcf-scroll::-webkit-scrollbar-track { background: transparent; }
    .pcf-scroll::-webkit-scrollbar-thumb {
      background: #cbd5e1; border-radius: 9999px;
    }
    .pcf-scroll::-webkit-scrollbar-thumb:hover { background: #94a3b8; }

    .pcf-safe { padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 0.75rem); }

    @media (prefers-reduced-motion: reduce) {
      .pcf-enter, .pcf-rise, .pcf-fade, .pcf-pop, .pcf-sheet,
      .pcf-row, .pcf-dot, .pcf-spin {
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

const isRootCategory = (category) => {
  if (!category || typeof category !== "object") return false;

  for (let i = 0; i < ROOT_PARENT_KEYS.length; i += 1) {
    const v = category[ROOT_PARENT_KEYS[i]];
    if (v !== null && v !== undefined && String(v).trim() !== "") return false;
  }
  return true;
};

/* =========================================================
   FIELD ERROR — memoized
========================================================= */

const FieldError = memo(function FieldError({ message, id }) {
  if (!message) return null;

  return (
    <div
      id={id}
      role="alert"
      aria-live="polite"
      className="pcf-fade mt-2 flex min-w-0 items-start gap-2"
    >
      <span
        aria-hidden="true"
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-seller-danger-50 text-seller-danger-600"
      >
        <i className="bi bi-exclamation-circle-fill text-[11px]" />
      </span>
      <span className="min-w-0 break-words text-xs font-semibold leading-5 text-seller-danger-600 sm:text-sm">
        {message}
      </span>
    </div>
  );
});

/* =========================================================
   OPTION ROW — memoized, dataset-driven callbacks
========================================================= */

const OptionRow = memo(function OptionRow({
  id,
  name,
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
      data-id={id}
      data-index={index}
      onMouseEnter={onHover}
      onClick={onPick}
      className={[
        "pcf-row group/opt relative mb-1 flex min-h-[52px] w-full min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left last:mb-0",
        "transition-[background-color,border-color,transform] duration-150 ease-out",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold/30",
        "sm:min-h-[56px] sm:rounded-2xl sm:px-3 sm:py-2.5",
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
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors duration-150 sm:h-10 sm:w-10",
          isSelected
            ? "bg-seller-navy text-seller-gold-light shadow-seller-sm"
            : "bg-seller-navy text-seller-gold-soft group-hover/opt:bg-seller-navy-light group-hover/opt:text-seller-gold-light",
        ].join(" ")}
      >
        <i className="bi bi-tag-fill text-[14px] sm:text-[15px]" />
      </span>

      {/* Name */}
      <span className="min-w-0 flex-1 overflow-hidden">
        <span
          className={[
            "block truncate text-sm font-extrabold tracking-tight sm:text-[14px]",
            isSelected ? "text-seller-navy" : "text-seller-text",
          ].join(" ")}
          title={name}
        >
          {name}
        </span>
        <span className="mt-0.5 block truncate text-[10px] font-medium text-seller-muted sm:text-[11px]">
          {isSelected ? "Currently selected" : "Select"}
        </span>
      </span>

      {/* Right affordance */}
      {isSelected ? (
        <span
          aria-hidden="true"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-seller-gold text-seller-navy-deep shadow-seller-gold sm:h-7 sm:w-7"
        >
          <i className="bi bi-check2 text-[12px]" />
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-seller-text-faint transition-[transform,color] duration-150 group-hover/opt:translate-x-0.5 group-hover/opt:text-seller-gold-deep motion-reduce:transform-none sm:h-7 sm:w-7"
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

const EmptyState = memo(function EmptyState({ searchTerm, onClear }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="pcf-fade flex min-h-32 flex-col items-center justify-center px-4 py-7 text-center"
    >
      <div
        aria-hidden="true"
        className="flex h-12 w-12 items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep"
      >
        <i className="bi bi-search text-lg" />
      </div>

      <h3 className="mt-3 text-sm font-extrabold text-seller-navy">
        No category found
      </h3>

      <p className="mt-1 max-w-xs text-xs leading-5 text-seller-muted">
        Try another category name or clear your search.
      </p>

      {searchTerm ? (
        <button
          type="button"
          onClick={onClear}
          className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold text-seller-gold-deep transition-colors duration-150 hover:bg-seller-gold-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold/20"
        >
          <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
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
    <div className="hidden items-center justify-between gap-3 border-t border-seller-border bg-seller-surface-soft px-3 py-2.5 sm:flex sm:px-4">
      <div className="flex items-center gap-1.5">
        <KbdKey>↑</KbdKey>
        <KbdKey>↓</KbdKey>
        <span className="ml-1 text-[10px] font-semibold text-seller-muted sm:text-[11px]">
          Navigate
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        <KbdKey wide>Enter</KbdKey>
        <span className="text-[10px] font-semibold text-seller-muted sm:text-[11px]">
          Select
        </span>
        <KbdKey wide>Esc</KbdKey>
        <span className="text-[10px] font-semibold text-seller-muted sm:text-[11px]">
          Close
        </span>
      </div>
    </div>
  );
});

/* =========================================================
   HEADER BLOCK — memoized
========================================================= */

const HeaderBlock = memo(function HeaderBlock() {
  return (
    <div className="pcf-enter flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep shadow-seller-xs sm:h-9 sm:w-9"
          >
            <i className="bi bi-diagram-3-fill text-sm sm:text-base" />
          </span>
          <span className="truncate text-[10px] font-extrabold uppercase tracking-[0.16em] text-seller-gold-deep sm:text-[11px]">
            Parent Category
          </span>
        </div>

        <h2 className="mt-2 text-base font-extrabold tracking-tight text-seller-navy sm:text-lg lg:text-xl">
          Select Category
        </h2>

        <p className="mt-1 max-w-2xl text-xs leading-5 text-seller-muted sm:text-sm sm:leading-6">
          Choose the parent category where this subcategory belongs.
        </p>
      </div>

      <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-seller-danger-100 bg-seller-danger-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-seller-danger-600 sm:px-3 sm:py-1.5 sm:text-[11px]">
        <span
          aria-hidden="true"
          className="relative flex h-1.5 w-1.5"
        >
          <span className="pcf-dot absolute inset-0 rounded-full bg-seller-danger-500" />
          <span className="relative h-1.5 w-1.5 rounded-full bg-seller-danger-500" />
        </span>
        Required
      </span>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const ParentCategoryField = ({
  categories = [],
  categoryId = "",
  selectedCategory = null,
  error = "",
  disabled = false,
  loading = false,
  rootOnly = true,
  onChange,
}) => {
  ensureStyles();

  const generatedId = useId();
  const fieldId = `pcf-${generatedId}`;
  const errorId = `${fieldId}-error`;
  const listboxId = `${fieldId}-listbox`;

  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const searchInputRef = useRef(null);
  const panelRef = useRef(null);
  const optionRefs = useRef([]);

  const isMobile = useIsMobile();

  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const [position, setPosition] = useState({
    top: 0,
    bottom: 0,
    left: 0,
    width: 0,
    maxHeight: 420,
    openAbove: false,
  });

  /* ---------------- Normalize categories ---------------- */
  const normalizedCategories = useMemo(() => {
    if (!Array.isArray(categories)) return [];
    const unique = new Map();

    for (let i = 0; i < categories.length; i += 1) {
      const category = categories[i];
      if (!category || typeof category !== "object") continue;
      if (rootOnly && !isRootCategory(category)) continue;

      const id = getCategoryId(category);
      const rawName = getCategoryName(category);
      const normalizedId = String(id ?? "").trim();
      const normalizedName = String(rawName ?? "").trim();

      if (!normalizedId || !normalizedName) continue;
      if (unique.has(normalizedId)) continue;

      unique.set(normalizedId, {
        id: normalizedId,
        name: normalizedName,
      });
    }

    return Array.from(unique.values());
  }, [categories, rootOnly]);

  /* ---------------- Selected ---------------- */
  const normalizedCategoryId = useMemo(
    () => String(categoryId ?? "").trim(),
    [categoryId]
  );

  const selectedItem = useMemo(() => {
    if (!normalizedCategoryId) return null;
    return (
      normalizedCategories.find((c) => c.id === normalizedCategoryId) ?? null
    );
  }, [normalizedCategoryId, normalizedCategories]);

  const selectedName = useMemo(() => {
    const ctx = selectedCategory ? getCategoryName(selectedCategory) : "";
    const ctxName = String(ctx ?? "").trim();
    if (ctxName) return ctxName;
    return String(selectedItem?.name ?? "").trim();
  }, [selectedCategory, selectedItem]);

  /* ---------------- Filtered ---------------- */
  const filteredCategories = useMemo(() => {
    const q = String(searchTerm ?? "").trim().toLowerCase();
    if (!q) return normalizedCategories;
    return normalizedCategories.filter((c) =>
      c.name.toLowerCase().includes(q)
    );
  }, [normalizedCategories, searchTerm]);

  /* ---------------- Highlight bookkeeping ---------------- */
  const selectedIndex = useMemo(() => {
    if (!filteredCategories.length) return 0;
    const i = filteredCategories.findIndex(
      (c) => c.id === normalizedCategoryId
    );
    return i >= 0 ? i : 0;
  }, [filteredCategories, normalizedCategoryId]);

  const highlightedOption = useMemo(() => {
    if (
      !filteredCategories.length ||
      highlightedIndex < 0 ||
      highlightedIndex >= filteredCategories.length
    ) {
      return null;
    }
    return filteredCategories[highlightedIndex];
  }, [filteredCategories, highlightedIndex]);

  const highlightedOptionId = highlightedOption
    ? `${listboxId}-option-${highlightedOption.id}`
    : undefined;

  /* ---------------- Desktop positioning (rAF throttled) ---------------- */
  const computeDesktopPosition = useCallback(() => {
    if (isMobile) return;
    const trigger = triggerRef.current;
    if (!trigger || typeof window === "undefined") return;

    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 16;
    const gap = 8;

    const width = Math.min(Math.max(rect.width, 380), vw - pad * 2);
    let left = Math.min(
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
      setSearchTerm("");
      setHighlightedIndex(0);
      optionRefs.current.length = 0;

      if (restoreFocus) {
        requestAnimationFrame(() => triggerRef.current?.focus());
      }
    },
    []
  );

  const openDropdown = useCallback(() => {
    if (disabled || loading || normalizedCategories.length === 0) return;
    setSearchTerm("");
    setHighlightedIndex(selectedIndex);
    setIsOpen(true);
  }, [disabled, loading, normalizedCategories.length, selectedIndex]);

  /* ---------------- Focus search when open ---------------- */
  useEffect(() => {
    if (!isOpen) return undefined;
    const raf = requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => cancelAnimationFrame(raf);
  }, [isOpen]);

  /* ---------------- Body scroll lock on mobile ---------------- */
  useEffect(() => {
    if (!isOpen || !isMobile || typeof document === "undefined") return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen, isMobile]);

  /* ---------------- Outside pointer ---------------- */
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

  /* ---------------- Close when disabled ---------------- */
  useEffect(() => {
    if (disabled && isOpen) closeDropdown();
  }, [disabled, isOpen, closeDropdown]);

  /* ---------------- Select ---------------- */
  const handleSelect = useCallback(
    (category) => {
      if (disabled || loading || !category) return;
      const id = String(category.id ?? "").trim();
      if (!id) return;
      onChange?.(id);
      closeDropdown({ restoreFocus: true });
    },
    [disabled, loading, onChange, closeDropdown]
  );

  /* ---------------- Option interactions ---------------- */
  const handlePick = useCallback(
    (event) => {
      const id = event.currentTarget.dataset.id;
      if (!id) return;
      const category = filteredCategories.find((c) => c.id === id);
      if (category) handleSelect(category);
    },
    [filteredCategories, handleSelect]
  );

  const handleHover = useCallback((event) => {
    const idx = Number(event.currentTarget.dataset.index);
    if (Number.isNaN(idx)) return;
    setHighlightedIndex((prev) => (prev === idx ? prev : idx));
  }, []);

  /* ---------------- Search ---------------- */
  const handleSearchChange = useCallback((event) => {
    setSearchTerm(event.target.value ?? "");
    setHighlightedIndex(0);
  }, []);

  const clearSearch = useCallback(() => {
    setSearchTerm("");
    setHighlightedIndex(selectedIndex);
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
          if (!filteredCategories.length) return;
          setHighlightedIndex((p) =>
            Math.min(p + 1, filteredCategories.length - 1)
          );
          break;

        case "ArrowUp":
          event.preventDefault();
          if (!filteredCategories.length) return;
          setHighlightedIndex((p) => Math.max(p - 1, 0));
          break;

        case "Home":
          event.preventDefault();
          if (filteredCategories.length) setHighlightedIndex(0);
          break;

        case "End":
          event.preventDefault();
          if (filteredCategories.length) {
            setHighlightedIndex(filteredCategories.length - 1);
          }
          break;

        case "Enter": {
          event.preventDefault();
          const cat = filteredCategories[highlightedIndex];
          if (cat) handleSelect(cat);
          break;
        }

        default:
          break;
      }
    },
    [
      disabled,
      loading,
      filteredCategories,
      highlightedIndex,
      handleSelect,
      closeDropdown,
    ]
  );

  /* ---------------- Scroll highlighted into view ---------------- */
  useEffect(() => {
    if (!isOpen) return;
    const node = optionRefs.current[highlightedIndex];
    node?.scrollIntoView?.({ block: "nearest" });
  }, [highlightedIndex, isOpen]);

  /* ---------------- Reset highlight when list length changes ---------------- */
  useEffect(() => {
    if (!isOpen) return;
    if (!filteredCategories.length) {
      setHighlightedIndex(0);
      return;
    }
    setHighlightedIndex((p) =>
      Math.min(Math.max(p, 0), filteredCategories.length - 1)
    );
  }, [filteredCategories.length, isOpen]);

  /* ---------------- Trim option refs on list change ---------------- */
  useEffect(() => {
    optionRefs.current.length = filteredCategories.length;
  }, [filteredCategories.length]);

  /* ---------------- Render option list ---------------- */
  const renderOptions = useCallback(() => {
    if (!filteredCategories.length) {
      return (
        <EmptyState searchTerm={searchTerm} onClear={clearSearch} />
      );
    }

    return filteredCategories.map((category, index) => {
      const isSelected = category.id === normalizedCategoryId;
      const isHighlighted = index === highlightedIndex;
      const optionId = `${listboxId}-option-${category.id}`;

      return (
        <OptionRow
          key={category.id}
          id={category.id}
          name={category.name}
          index={index}
          isSelected={isSelected}
          isHighlighted={isHighlighted}
          optionId={optionId}
          onPick={handlePick}
          onHover={handleHover}
        />
      );
    });
  }, [
    filteredCategories,
    normalizedCategoryId,
    highlightedIndex,
    listboxId,
    handlePick,
    handleHover,
    searchTerm,
    clearSearch,
  ]);

  /* ---------------- Panel body (shared between mobile & desktop) ---------------- */
  const panelBody = (
    <>
      {/* Top accent */}
      <div
        aria-hidden="true"
        className="h-1 w-full shrink-0 bg-gradient-to-r from-seller-navy-deep via-seller-gold to-seller-navy"
      />

      {/* Search */}
      <div className="shrink-0 border-b border-seller-border bg-seller-surface-soft p-3 sm:p-3.5">
        <div className="relative">
          <i
            aria-hidden="true"
            className="bi bi-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-seller-gold-deep sm:left-3.5"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchTerm}
            onChange={handleSearchChange}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search category…"
            autoComplete="off"
            spellCheck="false"
            enterKeyHint="search"
            aria-label="Search categories"
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={highlightedOptionId}
            className="min-h-11 w-full min-w-0 rounded-xl border border-seller-border bg-seller-white pl-9 pr-10 text-base font-medium text-seller-text outline-none transition-colors duration-150 placeholder:text-seller-text-light hover:border-seller-border-medium focus:border-seller-gold focus:ring-2 focus:ring-seller-gold/15 sm:min-h-12 sm:rounded-2xl sm:pl-10 sm:text-sm"
          />
          {searchTerm ? (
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

        <div className="mt-2.5 flex min-w-0 items-center justify-between gap-2 px-0.5">
          <span className="truncate text-[10px] font-extrabold uppercase tracking-[0.14em] text-seller-gold-deep sm:text-[11px]">
            Root Categories
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-seller-gold-100 px-2 py-0.5 text-[10px] font-extrabold tabular-nums text-seller-gold-dark sm:text-[11px]">
            {filteredCategories.length}
          </span>
        </div>
      </div>

      {/* Options */}
      <div
        id={listboxId}
        role="listbox"
        aria-label="Parent categories"
        className="pcf-scroll pcf-list min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5 sm:p-2"
      >
        {renderOptions()}
      </div>

      {filteredCategories.length > 0 ? <KeyboardFooter /> : null}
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
                className="pcf-fade absolute inset-0 cursor-default bg-seller-navy-deep/45 backdrop-blur-[2px]"
              />
              <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-label="Parent category selector"
                className="pcf-sheet pcf-safe relative flex max-h-[86dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-seller-border bg-seller-ivory shadow-2xl"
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
              aria-label="Parent category selector"
              className="pcf-pop fixed z-[10000] flex flex-col overflow-hidden rounded-2xl border border-seller-border bg-seller-ivory shadow-seller-xl ring-1 ring-black/[0.03]"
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

  /* ---------------- Trigger disabled logic ---------------- */
  const triggerDisabled =
    disabled || loading || normalizedCategories.length === 0;

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section className="relative z-30 w-full min-w-0 overflow-visible border-b border-seller-border bg-seller-surface px-3 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7 xl:px-10 2xl:px-12 2xl:py-8">
      {/* Gold accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-[2px] w-20 bg-gradient-to-r from-seller-gold-deep via-seller-gold to-transparent sm:w-32 lg:w-40 2xl:w-52"
      />

      <HeaderBlock />

      {/* Field */}
      <div ref={wrapperRef} className="relative mt-5 min-w-0 sm:mt-6 lg:mt-7">
        <label
          htmlFor={fieldId}
          className="mb-2 block text-xs font-bold text-seller-text sm:text-sm"
        >
          Category
        </label>

        {/* Trigger */}
        <div
          className={[
            "group relative min-w-0 overflow-hidden rounded-xl border bg-seller-white shadow-seller-xs",
            "transition-[border-color,box-shadow] duration-150 ease-out sm:rounded-2xl",
            error
              ? "border-seller-danger-400 shadow-[0_0_0_3px_rgba(239,68,68,0.08)]"
              : isOpen
              ? "border-seller-gold shadow-[0_0_0_3px_rgba(212,175,55,0.14)]"
              : "border-seller-border hover:border-seller-gold-200 hover:shadow-seller-sm",
            disabled ? "cursor-not-allowed opacity-60" : "",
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
              "pointer-events-none absolute left-2.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg transition-colors duration-150 sm:left-4 sm:h-9 sm:w-9 sm:rounded-xl",
              isOpen
                ? "bg-seller-gold-100 text-seller-gold-deep"
                : "bg-seller-gold-50 text-seller-gold-deep",
            ].join(" ")}
          >
            <i className="bi bi-folder2-open text-sm sm:text-base" />
          </span>

          <button
            ref={triggerRef}
            id={fieldId}
            type="button"
            disabled={triggerDisabled}
            onClick={() => (isOpen ? closeDropdown() : openDropdown())}
            onKeyDown={handleTriggerKeyDown}
            aria-haspopup="dialog"
            aria-expanded={isOpen}
            aria-controls={isOpen ? listboxId : undefined}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className="flex min-h-[52px] w-full min-w-0 items-center justify-between gap-2 bg-transparent py-3 pl-12 pr-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-seller-gold/30 disabled:cursor-not-allowed sm:min-h-[56px] sm:pl-16 sm:pr-3"
          >
            <span
              className={[
                "min-w-0 flex-1 truncate text-sm sm:text-[15px]",
                selectedName
                  ? "font-bold text-seller-text"
                  : "font-medium text-seller-text-light",
              ].join(" ")}
              title={selectedName || "Search or select category"}
            >
              {selectedName ||
                (loading
                  ? "Loading categories…"
                  : normalizedCategories.length === 0
                  ? "No categories available"
                  : "Search or select category")}
            </span>

            <span
              aria-hidden="true"
              className={[
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-seller-muted transition-[transform,background-color,color] duration-200 sm:h-9 sm:w-9 sm:rounded-xl",
                isOpen
                  ? "rotate-180 bg-seller-gold-50 text-seller-gold-deep"
                  : "",
              ].join(" ")}
            >
              {loading ? (
                <i className="bi bi-arrow-repeat pcf-spin text-sm" />
              ) : (
                <i className="bi bi-chevron-down text-sm" />
              )}
            </span>
          </button>
        </div>

        <FieldError id={errorId} message={error} />

        {/* Empty notice */}
        {!selectedName &&
        !loading &&
        normalizedCategories.length === 0 ? (
          <div
            role="status"
            aria-live="polite"
            className="pcf-fade mt-3 flex min-w-0 items-center gap-3 rounded-xl border border-dashed border-seller-border-medium bg-seller-surface-soft px-3 py-3 sm:rounded-2xl sm:px-4 sm:py-3.5"
          >
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-seller-gold-50 text-seller-gold-deep sm:h-9 sm:w-9 sm:rounded-xl"
            >
              <i className="bi bi-folder-x text-sm" />
            </span>
            <p className="m-0 min-w-0 text-xs leading-5 text-seller-muted sm:text-sm">
              No parent categories are available.
            </p>
          </div>
        ) : null}
      </div>

      {panel}
    </section>
  );
};

export default memo(ParentCategoryField);