"use strict";

/* =========================================================================
   CategoryHierarchyForm — "Connected Rail" redesign
   -------------------------------------------------------------------------
   • Selection lives inside the dropdown trigger (thumb + name + clear ×)
   • Left vertical rail with numbered nodes; gold as levels complete
   • Actionable empty states (create straight from the dropdown)
   • Actionable "Add new" text-button under each trigger
   • Fast: memoized rows, deferred search, rAF throttling, no per-item
     entrance animations, content-visibility on cards
   • All devices: bottom-sheet on mobile, popover on desktop
   ========================================================================= */

import React, {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";

import "bootstrap-icons/font/bootstrap-icons.css";

import {
  fetchRootCategories,
  fetchCategoryChildren,
  fetchCategory,
  fetchCategoryPath,
  createCategory,
  updateCategory,
  selectRootCategories,
  selectChildrenMap,
  selectCategoryById,
  selectCreateLoading,
  selectUpdateLoading,
} from "../../../../redux/seller/categorySlice";

import {
  normalizeId,
  getId,
  getName,
  getImage,
} from "../../../../utils/seller/category/subsubcategoryHelpers";

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_NAME = 80;
const MAX_DESCRIPTION = 1000;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const MOBILE_BREAKPOINT = 640;
const EMPTY_ARRAY = [];

/* =========================================================
   HELPERS
========================================================= */

const getSafeId = (item) => {
  if (!item || typeof item !== "object") return "";
  const id = item.id ?? item._id ?? item.categoryId ?? "";
  return String(id).trim();
};

const getSafeName = (item) => {
  if (!item || typeof item !== "object") return "";
  const name = item.name ?? item.categoryName ?? item.title ?? "";
  return String(name).trim();
};

const getSafeDescription = (item) => {
  if (!item || typeof item !== "object") return "";
  return String(item.description ?? "").trim();
};

const getErrorMessage = (error) => {
  if (!error) return "Something went wrong.";
  if (typeof error === "string") return error;
  if (typeof error?.message === "string" && error.message.trim())
    return error.message;
  if (typeof error?.data?.message === "string") return error.data.message;
  if (typeof error?.payload?.message === "string") return error.payload.message;
  return "Something went wrong.";
};

const extractNewId = (result) => {
  if (!result) return null;
  if (typeof result === "string" || typeof result === "number")
    return String(result).trim();
  const c = [
    result.id,
    result._id,
    result.categoryId,
    result.category?._id,
    result.category?.id,
    result.data?.id,
    result.data?._id,
    result.data?.categoryId,
    result.data?.category?._id,
    result.data?.category?.id,
    result.payload?.id,
    result.payload?._id,
  ];
  for (const v of c) {
    if (v !== undefined && v !== null && String(v).trim() !== "")
      return String(v).trim();
  }
  return null;
};

/* =========================================================
   MOTION STYLES — lean, GPU-friendly
========================================================= */

const MotionStyles = memo(function MotionStyles() {
  return (
    <style>{`
      @keyframes hxSheetUp{from{transform:translateY(100%)}to{transform:translateY(0)}}
      @keyframes hxPop{from{opacity:0;transform:scale(.97) translateY(-4px)}to{opacity:1;transform:scale(1) translateY(0)}}
      @keyframes hxRise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
      @keyframes hxFade{from{opacity:0}to{opacity:1}}
      @keyframes hxRing{0%{box-shadow:0 0 0 0 rgba(212,175,55,.45)}100%{box-shadow:0 0 0 12px rgba(212,175,55,0)}}
      @keyframes hxDrawCheck{from{stroke-dashoffset:24}to{stroke-dashoffset:0}}
      @keyframes hxShimmer{0%{background-position:-200% 0}100%{background-position:200% 0}}

      .hx-sheet{animation:hxSheetUp .28s cubic-bezier(.22,1,.36,1) both}
      .hx-pop{animation:hxPop .16s cubic-bezier(.22,1,.36,1) both}
      .hx-rise{animation:hxRise .3s cubic-bezier(.22,1,.36,1) both}
      .hx-fade{animation:hxFade .18s ease both}
      .hx-ring{animation:hxRing .7s ease-out both}
      .hx-check{stroke-dasharray:24;animation:hxDrawCheck .35s ease-out both}
      .hx-shimmer{background:linear-gradient(90deg,transparent,#f1f5f9,transparent);background-size:200% 100%;animation:hxShimmer 1.4s linear infinite}

      .hx-scroll{scrollbar-width:thin;scrollbar-color:#cbd5e1 transparent}
      .hx-scroll::-webkit-scrollbar{width:6px;height:6px}
      .hx-scroll::-webkit-scrollbar-track{background:transparent}
      .hx-scroll::-webkit-scrollbar-thumb{background:#cbd5e1;border-radius:9999px}
      .hx-scroll::-webkit-scrollbar-thumb:hover{background:#94a3b8}

      .hx-safe{padding-bottom:calc(env(safe-area-inset-bottom,0px) + 0.75rem)}

      .hx-contain{content-visibility:auto;contain-intrinsic-size:auto 200px}

      @media (prefers-reduced-motion: reduce){
        .hx-sheet,.hx-pop,.hx-rise,.hx-fade,.hx-ring,.hx-check,.hx-shimmer{animation:none!important}
      }
    `}</style>
  );
});

/* =========================================================
   useIsMobile
========================================================= */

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
   DROPDOWN SURFACE
========================================================= */

const DropdownSurface = ({ isOpen, onClose, anchorRef, children, width = 520 }) => {
  const panelRef = useRef(null);
  const isMobile = useIsMobile();

  const [pos, setPos] = useState({
    top: 0,
    bottom: 0,
    left: 0,
    width: 0,
    maxHeight: 420,
    openAbove: false,
  });

  const compute = useCallback(() => {
    const el = anchorRef.current;
    if (!el || typeof window === "undefined") return;

    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 16;
    const gap = 8;

    const finalWidth = Math.min(Math.max(width, rect.width), vw - pad * 2);
    const left = Math.min(
      Math.max(pad, rect.left),
      Math.max(pad, vw - pad - finalWidth)
    );

    const spaceBelow = vh - rect.bottom - gap - pad;
    const spaceAbove = rect.top - gap - pad;
    const preferred = Math.min(vh * 0.62, 460);
    const openAbove = spaceBelow < preferred && spaceAbove > spaceBelow;
    const available = Math.max(200, openAbove ? spaceAbove : spaceBelow);

    setPos({
      top: rect.bottom + gap,
      bottom: vh - rect.top + gap,
      left,
      width: finalWidth,
      maxHeight: Math.min(preferred, available),
      openAbove,
    });
  }, [anchorRef, width]);

  useEffect(() => {
    if (!isOpen || isMobile) return undefined;
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        compute();
      });
    };
    compute();
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, [isOpen, isMobile, compute]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onPointerDown = (event) => {
      const t = event.target;
      if (panelRef.current?.contains(t)) return;
      if (anchorRef.current?.contains(t)) return;
      onClose();
    };
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown, { passive: true });
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen, onClose, anchorRef]);

  useEffect(() => {
    if (!isOpen || !isMobile) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen, isMobile]);

  if (!isOpen || typeof document === "undefined") return null;

  if (isMobile) {
    return createPortal(
      <div className="fixed inset-0 z-[10000] flex flex-col justify-end">
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="hx-fade absolute inset-0 cursor-default bg-seller-navy-deep/40 backdrop-blur-[2px]"
        />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          className="
            hx-sheet hx-safe relative flex max-h-[86dvh] w-full
            flex-col overflow-hidden rounded-t-3xl border-t
            border-seller-border bg-seller-white shadow-2xl
          "
        >
          <div className="flex shrink-0 justify-center pb-1 pt-2.5">
            <span className="h-1.5 w-11 rounded-full bg-slate-300" />
          </div>
          {children}
        </div>
      </div>,
      document.body
    );
  }

  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      className="
        hx-pop fixed z-[10000] flex flex-col overflow-hidden
        rounded-2xl border border-seller-border bg-seller-white
        shadow-2xl ring-1 ring-black/[0.03]
      "
      style={{
        top: pos.openAbove ? "auto" : `${pos.top}px`,
        bottom: pos.openAbove ? `${pos.bottom}px` : "auto",
        left: `${pos.left}px`,
        width: `${pos.width}px`,
        maxHeight: `${pos.maxHeight}px`,
        transformOrigin: pos.openAbove ? "bottom center" : "top center",
      }}
    >
      {children}
    </div>,
    document.body
  );
};

/* =========================================================
   OPTION ROW
========================================================= */

const OptionRow = memo(function OptionRow({
  option,
  index,
  selected,
  focused,
  onPick,
  onHover,
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      data-index={index}
      data-id={option.id}
      onMouseEnter={onHover}
      onClick={onPick}
      className={`
        relative flex w-full items-center gap-3 rounded-xl border px-3 py-2.5
        text-left transition-colors
        ${
          selected
            ? "border-seller-gold-200 bg-seller-gold-50"
            : focused
            ? "border-seller-border bg-seller-surface-hover"
            : "border-transparent bg-seller-surface-soft hover:border-seller-border hover:bg-seller-surface-hover"
        }
      `}
    >
      <span
        className={`
          flex h-9 w-9 shrink-0 items-center justify-center rounded-lg
          ${
            selected
              ? "bg-seller-navy text-seller-gold-light"
              : "bg-seller-navy/90 text-seller-gold-soft"
          }
        `}
      >
        <i className={`bi ${option.icon} text-sm`} />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={`block truncate text-sm font-extrabold ${
            selected ? "text-seller-navy" : "text-seller-text"
          }`}
        >
          {option.name}
        </span>
        {option.description ? (
          <span className="mt-0.5 block truncate text-[11px] text-seller-muted">
            {option.description}
          </span>
        ) : null}
      </span>
      {selected ? (
        <i className="bi bi-check-circle-fill shrink-0 text-seller-gold" />
      ) : null}
    </button>
  );
});

/* =========================================================
   HIERARCHY DROPDOWN
========================================================= */

const HierarchyDropdown = ({
  placeholder,
  options,
  value,
  selectedItem,
  onSelect,
  onClear,
  disabled = false,
  loading = false,
  headerLabel = "Options",
  emptyText = "Nothing here yet.",
  icon = "bi-folder-fill",
  stepNumber,
  addLabel,
  onAddNew,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [imgError, setImgError] = useState(false);

  const triggerRef = useRef(null);
  const searchRef = useRef(null);
  const listRef = useRef(null);
  const deferredQuery = useDeferredValue(query);

  const normalizedOptions = useMemo(() => {
    const source = Array.isArray(options) ? options : EMPTY_ARRAY;
    const out = [];
    const seen = new Set();
    for (let i = 0; i < source.length; i += 1) {
      const raw = source[i];
      if (!raw) continue;
      const id = getSafeId(raw);
      const name = getSafeName(raw);
      if (!id || !name || seen.has(id)) continue;
      seen.add(id);
      out.push({
        id,
        name,
        description: getSafeDescription(raw),
        icon: raw.icon || icon,
      });
    }
    return out;
  }, [options, icon]);

  const selected = useMemo(() => {
    if (!value) return null;
    const t = String(value).trim();
    if (!t) return null;
    return normalizedOptions.find((o) => o.id === t) || null;
  }, [normalizedOptions, value]);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        (o.description && o.description.toLowerCase().includes(q))
    );
  }, [normalizedOptions, deferredQuery]);

  const selectedImage = selectedItem ? getImage(selectedItem) : "";
  const selectedDescription = selectedItem
    ? getSafeDescription(selectedItem)
    : "";

  useEffect(() => {
    setImgError(false);
  }, [selectedImage]);

  const closeDropdown = useCallback(() => {
    setIsOpen(false);
    setQuery("");
    setFocusedIndex(0);
  }, []);

  const openDropdown = useCallback(() => {
    if (disabled || loading) return;
    setQuery("");
    setFocusedIndex(0);
    setIsOpen(true);
  }, [disabled, loading]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const raf = requestAnimationFrame(() => searchRef.current?.focus());
    return () => cancelAnimationFrame(raf);
  }, [isOpen]);

  useEffect(() => {
    setFocusedIndex((prev) => (prev < filtered.length ? prev : 0));
  }, [filtered.length]);

  useEffect(() => {
    if ((disabled || loading) && isOpen) closeDropdown();
  }, [disabled, loading, isOpen, closeDropdown]);

  const handlePick = useCallback(
    (event) => {
      const id = event.currentTarget.dataset.id;
      if (!id) return;
      onSelect?.(id);
      closeDropdown();
      triggerRef.current?.focus({ preventScroll: true });
    },
    [onSelect, closeDropdown]
  );

  const handleHover = useCallback((event) => {
    const index = Number(event.currentTarget.dataset.index);
    if (Number.isNaN(index)) return;
    setFocusedIndex((prev) => (prev === index ? prev : index));
  }, []);

  const handleQueryChange = useCallback((event) => {
    setQuery(event.target.value);
    setFocusedIndex(0);
  }, []);

  const clearQuery = useCallback(() => {
    setQuery("");
    setFocusedIndex(0);
    searchRef.current?.focus();
  }, []);

  const handleKeyDown = useCallback(
    (event) => {
      const { key } = event;
      if (!isOpen) {
        if (key === "Enter" || key === " " || key === "ArrowDown") {
          event.preventDefault();
          openDropdown();
        }
        return;
      }
      switch (key) {
        case "Escape":
          event.preventDefault();
          closeDropdown();
          triggerRef.current?.focus({ preventScroll: true });
          break;
        case "Tab":
          closeDropdown();
          break;
        case "ArrowDown":
          event.preventDefault();
          setFocusedIndex((prev) =>
            filtered.length === 0
              ? 0
              : Math.min(prev + 1, filtered.length - 1)
          );
          break;
        case "ArrowUp":
          event.preventDefault();
          setFocusedIndex((prev) => Math.max(prev - 1, 0));
          break;
        case "Home":
          event.preventDefault();
          setFocusedIndex(0);
          break;
        case "End":
          event.preventDefault();
          setFocusedIndex(Math.max(filtered.length - 1, 0));
          break;
        case "Enter": {
          event.preventDefault();
          const option = filtered[focusedIndex];
          if (option) {
            onSelect?.(option.id);
            closeDropdown();
            triggerRef.current?.focus({ preventScroll: true });
          }
          break;
        }
        default:
          break;
      }
    },
    [isOpen, filtered, focusedIndex, openDropdown, closeDropdown, onSelect]
  );

  useEffect(() => {
    if (!isOpen) return;
    const list = listRef.current;
    if (!list) return;
    const node = list.querySelector(`[data-index="${focusedIndex}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [focusedIndex, isOpen]);

  const displayName = selected ? selected.name : loading ? "Loading…" : placeholder;
  const hasSelection = Boolean(selected);

  return (
    <div className="w-full">
      <div className="relative" ref={triggerRef}>
        <button
          type="button"
          onClick={() => (isOpen ? closeDropdown() : openDropdown())}
          onKeyDown={handleKeyDown}
          disabled={disabled || loading}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          className={`
            group flex w-full items-center justify-between gap-3 rounded-xl border
            bg-seller-white px-3 py-2.5 text-left
            transition-[border-color,box-shadow] duration-200
            sm:px-3.5 sm:py-3
            ${
              isOpen
                ? "border-seller-gold shadow-[0_0_0_4px_rgba(212,175,55,0.12)]"
                : hasSelection
                ? "border-seller-gold-200 hover:border-seller-gold"
                : "border-seller-border hover:border-seller-gold"
            }
            ${
              disabled || loading
                ? "cursor-not-allowed opacity-60"
                : "cursor-pointer"
            }
          `}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2.5">
            {/* Thumbnail / icon */}
            <span
              className={`
                flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border
                ${
                  hasSelection
                    ? "border-seller-gold-200 bg-seller-gold-50"
                    : "border-seller-border bg-seller-surface-soft"
                }
              `}
            >
              {hasSelection && selectedImage && !imgError ? (
                <img
                  src={selectedImage}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  onError={() => setImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <i
                  className={`bi ${icon} text-sm ${
                    hasSelection
                      ? "text-seller-gold-deep"
                      : "text-seller-muted"
                  }`}
                />
              )}
            </span>

            <span className="min-w-0 flex-1">
              <span
                className={`block truncate text-sm ${
                  hasSelection
                    ? "font-bold text-seller-navy"
                    : "font-medium text-seller-muted"
                }`}
              >
                {displayName}
              </span>
              {hasSelection && selectedDescription ? (
                <span className="mt-0.5 block truncate text-[10px] text-seller-muted sm:text-[11px]">
                  {selectedDescription}
                </span>
              ) : null}
            </span>
          </span>

          <span className="flex shrink-0 items-center gap-1">
            {hasSelection && typeof onClear === "function" ? (
              <span
                role="button"
                tabIndex={-1}
                aria-label="Clear selection"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onClear();
                }}
                className="
                  flex h-6 w-6 items-center justify-center rounded-md
                  text-seller-muted transition-colors
                  hover:bg-seller-surface-hover hover:text-red-500
                "
              >
                <i className="bi bi-x-lg text-[11px]" />
              </span>
            ) : null}
            <i
              className={`
                bi bi-chevron-down text-sm text-seller-muted
                transition-transform duration-200
                ${isOpen ? "rotate-180 text-seller-gold-deep" : ""}
              `}
            />
          </span>
        </button>

        <DropdownSurface
          isOpen={isOpen}
          onClose={closeDropdown}
          anchorRef={triggerRef}
        >
          <div className="h-1 w-full shrink-0 bg-gradient-to-r from-seller-navy-deep via-seller-gold to-seller-navy" />

          <div className="shrink-0 border-b border-seller-border bg-seller-surface-soft p-3 sm:p-4">
            <div className="relative">
              <i className="bi bi-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-seller-gold-deep" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={handleQueryChange}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                autoComplete="off"
                enterKeyHint="search"
                spellCheck={false}
                className="
                  h-11 w-full rounded-xl border border-seller-border bg-seller-white
                  pl-10 pr-10 text-sm font-medium text-seller-text outline-none
                  transition-colors placeholder:text-seller-muted
                  focus:border-seller-gold
                "
              />
              {query ? (
                <button
                  type="button"
                  onClick={clearQuery}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-seller-muted transition-colors hover:bg-seller-surface-hover hover:text-seller-navy"
                >
                  <i className="bi bi-x-lg text-xs" />
                </button>
              ) : null}
            </div>

            <div className="mt-2.5 flex items-center justify-between px-1">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-seller-gold-deep">
                {headerLabel}
              </span>
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-seller-gold-100 px-2 text-[10px] font-extrabold tabular-nums text-seller-gold-dark">
                {filtered.length}
              </span>
            </div>
          </div>

          <div
            ref={listRef}
            role="listbox"
            aria-label={headerLabel}
            className="hx-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 sm:p-3"
          >
            {filtered.length === 0 ? (
              <div className="flex min-h-[170px] flex-col items-center justify-center px-4 py-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep">
                  <i className="bi bi-folder-plus text-lg" />
                </div>
                <h3 className="mt-3 text-sm font-extrabold text-seller-navy">
                  {emptyText}
                </h3>
                {typeof onAddNew === "function" ? (
                  <button
                    type="button"
                    onClick={() => {
                      closeDropdown();
                      onAddNew();
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-seller-navy px-3.5 py-2 text-xs font-bold text-seller-white transition-colors hover:bg-seller-navy-hover"
                  >
                    <i className="bi bi-plus-lg" />
                    {addLabel}
                  </button>
                ) : null}
              </div>
            ) : (
              filtered.map((option, index) => (
                <OptionRow
                  key={option.id}
                  option={option}
                  index={index}
                  selected={selected ? option.id === selected.id : false}
                  focused={index === focusedIndex}
                  onPick={handlePick}
                  onHover={handleHover}
                />
              ))
            )}
          </div>
        </DropdownSurface>
      </div>
    </div>
  );
};

/* =========================================================
   STEP NODE — the numbered circle on the rail
========================================================= */

const StepNode = memo(function StepNode({ number, completed }) {
  return (
    <span
      className={`
        relative z-10 flex h-9 w-9 items-center justify-center rounded-full
        border-2 text-xs font-extrabold shadow-sm transition-colors duration-300
        sm:h-10 sm:w-10 sm:text-sm
        ${
          completed
            ? "border-seller-gold bg-seller-gold text-seller-navy-deep"
            : "border-seller-border bg-seller-white text-seller-muted"
        }
      `}
    >
      {completed ? (
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4 sm:h-5 sm:w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path className="hx-check" d="M5 13l4 4L19 7" />
        </svg>
      ) : (
        number
      )}
    </span>
  );
});

/* =========================================================
   STEP CARD
========================================================= */

const StepCard = memo(function StepCard({
  stepNumber,
  title,
  subtitle,
  icon,
  options,
  value,
  selectedItem,
  onSelect,
  onClear,
  onAddNew,
  addLabel,
  emptyText,
  completed,
  disabled,
  flash = false,
  delay = 0,
}) {
  return (
    <section
      className="hx-rise hx-contain relative flex gap-3 sm:gap-4"
      style={{ animationDelay: `${delay}ms` }}
    >
      {/* Left rail node */}
      <div className="relative flex shrink-0 flex-col items-center">
        <StepNode number={stepNumber} completed={completed} />
      </div>

      {/* Card */}
      <div className="min-w-0 flex-1 pb-4 sm:pb-5">
        <div
          className={`
            relative overflow-hidden rounded-2xl border bg-seller-white
            shadow-seller-sm transition-shadow duration-200
            hover:shadow-seller-md sm:rounded-3xl
            ${completed ? "border-seller-gold-200" : "border-seller-border"}
          `}
        >
          {/* Top accent */}
          <span
            className={`pointer-events-none absolute inset-x-0 top-0 h-0.5 transition-colors duration-300 ${
              completed ? "bg-seller-gold" : "bg-transparent"
            }`}
          />

          {/* Header */}
          <header className="flex items-start gap-3 px-4 pb-3 pt-4 sm:px-5 sm:pb-3 sm:pt-5">
            <div
              className={`
                flex h-9 w-9 shrink-0 items-center justify-center rounded-lg
                ${
                  completed
                    ? "bg-seller-gold text-seller-navy-deep"
                    : "bg-seller-gold-50 text-seller-gold-deep"
                }
              `}
            >
              <i className={`bi ${icon} text-sm`} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-sm font-extrabold text-seller-navy sm:text-base">
                {title}
              </h3>
              {subtitle ? (
                <p className="mt-0.5 line-clamp-1 text-[11px] text-seller-muted sm:text-xs">
                  {subtitle}
                </p>
              ) : null}
            </div>
            {completed ? (
              <span className="hidden shrink-0 rounded-full border border-seller-gold-200 bg-seller-gold-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-seller-gold-deep sm:inline-flex">
                Done
              </span>
            ) : null}
          </header>

          {/* Body */}
          <div className="px-4 pb-4 sm:px-5 sm:pb-5">
            <div className={flash ? "hx-ring rounded-xl" : ""}>
              <HierarchyDropdown
                placeholder={`Search ${title.toLowerCase()}…`}
                options={options}
                value={value}
                selectedItem={selectedItem}
                onSelect={onSelect}
                onClear={onClear}
                disabled={disabled}
                emptyText={emptyText}
                icon={icon}
                stepNumber={stepNumber}
                addLabel={addLabel}
                onAddNew={onAddNew}
              />
            </div>

            {/* Secondary "Add new" — only when there ARE options.
                When empty, the dropdown itself shows the CTA. */}
            {options.length > 0 ? (
              <button
                type="button"
                onClick={onAddNew}
                disabled={disabled}
                className="
                  group mt-2 inline-flex items-center gap-1.5 rounded-lg
                  px-2 py-1 text-[11px] font-bold text-seller-gold-deep
                  transition-colors hover:bg-seller-gold-50
                  disabled:cursor-not-allowed disabled:opacity-50
                  sm:text-xs
                "
              >
                <i className="bi bi-plus-lg text-[10px] transition-transform group-hover:rotate-90" />
                {addLabel}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
});

/* =========================================================
   HIERARCHY SUMMARY
========================================================= */

const SUMMARY_LEVELS = [
  { key: "category", label: "Category", icon: "bi-grid-3x3-gap-fill" },
  { key: "subcategory", label: "Subcategory", icon: "bi-diagram-3-fill" },
  { key: "subSubcategory", label: "Sub-Subcategory", icon: "bi-diagram-2-fill" },
];

const HierarchySummary = memo(function HierarchySummary({
  category,
  subcategory,
  subSubcategory,
}) {
  const items = useMemo(
    () =>
      [
        { level: SUMMARY_LEVELS[0], item: category },
        { level: SUMMARY_LEVELS[1], item: subcategory },
        { level: SUMMARY_LEVELS[2], item: subSubcategory },
      ].filter((e) => Boolean(e.item)),
    [category, subcategory, subSubcategory]
  );

  if (items.length === 0) return null;

  return (
    <section className="hx-rise overflow-hidden rounded-2xl border border-seller-navy/20 bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light p-4 shadow-seller-xl sm:rounded-3xl sm:p-6">
      <div className="mb-4 flex items-center gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-seller-gold text-seller-navy-deep">
          <i className="bi bi-diagram-3-fill text-base" />
        </div>
        <div className="min-w-0">
          <span className="block text-[10px] font-extrabold uppercase tracking-[0.2em] text-seller-gold">
            Your hierarchy
          </span>
          <h3 className="truncate text-sm font-extrabold text-white sm:text-base">
            {items.length === 3
              ? "Ready to save"
              : `${items.length} of 3 levels selected`}
          </h3>
        </div>
      </div>

      <ol className="relative space-y-1.5">
        {items.map((entry, index) => {
          const name = getSafeName(entry.item);
          const description = getSafeDescription(entry.item);
          const isLast = index === items.length - 1;
          return (
            <li
              key={entry.level.key}
              className="relative flex items-start gap-2.5"
            >
              {!isLast ? (
                <span
                  aria-hidden="true"
                  className="absolute left-[13px] top-7 h-[calc(100%+0.375rem)] w-px bg-gradient-to-b from-seller-gold/60 to-seller-gold/10"
                />
              ) : null}
              <span className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-seller-gold/40 bg-seller-navy text-seller-gold">
                <i className={`bi ${entry.level.icon} text-[11px]`} />
              </span>
              <div className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2">
                <span className="block text-[9px] font-bold uppercase tracking-[0.16em] text-seller-gold/80">
                  {entry.level.label}
                </span>
                <strong className="mt-0.5 block truncate text-[13px] font-extrabold text-white">
                  {name}
                </strong>
                {description ? (
                  <p className="mt-0.5 line-clamp-1 text-[10px] leading-4 text-slate-300/80">
                    {description}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
});

/* =========================================================
   CREATE MODAL CONFIG
========================================================= */

const CREATE_MODAL_CONFIG = {
  category: {
    title: "Create New Category",
    subtitle: "Add a top-level category to your product tree.",
    submitLabel: "Create Category",
    namePlaceholder: "Example: Electronics",
    descriptionPlaceholder:
      "Describe the products that belong to this category…",
    parentLabel: null,
    icon: "bi-grid-3x3-gap-fill",
  },
  subcategory: {
    title: "Create New Subcategory",
    subtitle: "Add a subcategory under the selected category.",
    submitLabel: "Create Subcategory",
    namePlaceholder: "Example: Mobiles",
    descriptionPlaceholder:
      "Describe the products that belong to this subcategory…",
    parentLabel: "Parent Category",
    icon: "bi-diagram-3-fill",
  },
  subsubcategory: {
    title: "Create New Sub-Subcategory",
    subtitle: "Add a sub-subcategory under the selected subcategory.",
    submitLabel: "Create Sub-Subcategory",
    namePlaceholder: "Example: Smartphones",
    descriptionPlaceholder:
      "Describe the products that belong to this sub-subcategory…",
    parentLabel: "Parent Subcategory",
    icon: "bi-diagram-2-fill",
  },
};

/* =========================================================
   CREATE ENTITY MODAL
========================================================= */

const CreateEntityModal = memo(function CreateEntityModal({
  isOpen,
  onClose,
  onSubmit,
  config,
  parentItem,
  submitting,
  serverError,
}) {
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    image: "",
    isActive: true,
  });
  const [imageFile, setImageFile] = useState(null);
  const [errors, setErrors] = useState({});

  const fileInputRef = useRef(null);
  const objectUrlRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormData({ name: "", description: "", image: "", isActive: true });
    setImageFile(null);
    setErrors({});
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [isOpen]);

  useEffect(
    () => () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    },
    []
  );

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onClose, submitting]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  const handleChange = useCallback((event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => (prev[name] ? { ...prev, [name]: "" } : prev));
  }, []);

  const handleToggleActive = useCallback(() => {
    setFormData((prev) => ({ ...prev, isActive: !prev.isActive }));
  }, []);

  const handleImage = useCallback((event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setErrors((p) => ({
        ...p,
        image: "Only JPG, JPEG, PNG, WEBP and GIF images are allowed.",
      }));
      event.target.value = "";
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setErrors((p) => ({ ...p, image: "Image size must be 5 MB or less." }));
      event.target.value = "";
      return;
    }
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setImageFile(file);
    setFormData((p) => ({ ...p, image: url }));
    setErrors((p) => ({ ...p, image: "" }));
  }, []);

  const handleRemoveImage = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setFormData((p) => ({ ...p, image: "" }));
    setImageFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setErrors((p) => ({ ...p, image: "" }));
  }, []);

  const handleSubmit = useCallback(
    (event) => {
      event.preventDefault();
      if (submitting) return;

      const name = formData.name.trim();
      const description = formData.description.trim();
      const next = {};

      if (!name) next.name = "Name is required.";
      else if (name.length > MAX_NAME)
        next.name = `Name cannot exceed ${MAX_NAME} characters.`;

      if (!description) next.description = "Description is required.";
      else if (description.length > MAX_DESCRIPTION)
        next.description = `Description cannot exceed ${MAX_DESCRIPTION} characters.`;

      setErrors(next);
      if (Object.keys(next).length > 0) return;

      onSubmit?.({
        name,
        description,
        isActive: Boolean(formData.isActive),
        imageFile: imageFile || null,
      });
    },
    [formData, imageFile, onSubmit, submitting]
  );

  if (!isOpen || typeof document === "undefined") return null;

  const parentName = parentItem ? getSafeName(parentItem) : "";
  const parentImage = parentItem ? getImage(parentItem) : "";

  return createPortal(
    <div className="fixed inset-0 z-[11000] flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label="Close"
        onClick={submitting ? undefined : onClose}
        className="hx-fade absolute inset-0 cursor-default bg-seller-navy-deep/50 backdrop-blur-sm"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={config.title}
        className="
          hx-sheet relative flex w-full flex-col overflow-hidden
          rounded-t-3xl border-t border-seller-border bg-seller-white
          shadow-2xl max-h-[92dvh]
          sm:hx-pop sm:max-h-[88dvh] sm:max-w-lg sm:rounded-3xl sm:border
        "
      >
        <div className="h-1 w-full shrink-0 bg-gradient-to-r from-seller-navy-deep via-seller-gold to-seller-navy" />

        <div className="flex shrink-0 items-start gap-3 p-4 sm:p-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-seller-navy text-seller-gold-light">
            <i className={`bi ${config.icon} text-lg`} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-extrabold text-seller-navy">
              {config.title}
            </h2>
            <p className="mt-0.5 text-xs text-seller-muted">{config.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-seller-muted transition-colors hover:bg-seller-surface-hover hover:text-seller-navy disabled:opacity-50"
          >
            <i className="bi bi-x-lg text-sm" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="hx-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-4 sm:px-5 sm:pb-5">
            {parentItem ? (
              <div className="mb-4 flex items-center gap-3 rounded-xl border border-seller-gold-200/60 bg-seller-gold-50/50 p-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-seller-border bg-seller-white">
                  {parentImage ? (
                    <img
                      src={parentImage}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <i className="bi bi-folder-fill text-seller-gold-deep" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block text-[9px] font-bold uppercase tracking-[0.14em] text-seller-gold-deep">
                    {config.parentLabel}
                  </span>
                  <strong className="block truncate text-sm font-extrabold text-seller-navy">
                    {parentName}
                  </strong>
                </div>
              </div>
            ) : null}

            {serverError ? (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                <i className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0" />
                <span className="leading-5">{serverError}</span>
              </div>
            ) : null}

            <div className="mb-4">
              <div className="mb-2 flex items-center gap-2">
                <label
                  htmlFor="cem-name"
                  className="text-xs font-bold text-seller-text"
                >
                  <span className="mr-1 text-seller-gold-deep">*</span>
                  Name
                </label>
                <span className="ml-auto text-[11px] font-semibold tabular-nums text-seller-muted">
                  {formData.name.length}/{MAX_NAME}
                </span>
              </div>
              <div
                className={`relative rounded-xl border bg-seller-white transition-colors ${
                  errors.name
                    ? "border-red-400 ring-2 ring-red-100"
                    : "border-seller-border focus-within:border-seller-gold"
                }`}
              >
                <i className="bi bi-tag pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-seller-gold-deep" />
                <input
                  id="cem-name"
                  name="name"
                  value={formData.name}
                  maxLength={MAX_NAME}
                  placeholder={config.namePlaceholder}
                  autoComplete="off"
                  autoFocus
                  onChange={handleChange}
                  className="w-full bg-transparent px-11 py-3.5 text-sm text-seller-text outline-none placeholder:text-seller-muted"
                />
              </div>
              {errors.name ? (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600">
                  <i className="bi bi-exclamation-circle-fill" />
                  {errors.name}
                </p>
              ) : null}
            </div>

            <div className="mb-4">
              <div className="mb-2 flex items-center gap-2">
                <label
                  htmlFor="cem-desc"
                  className="text-xs font-bold text-seller-text"
                >
                  <span className="mr-1 text-seller-gold-deep">*</span>
                  Description
                </label>
                <span className="ml-auto text-[11px] font-semibold tabular-nums text-seller-muted">
                  {formData.description.length}/{MAX_DESCRIPTION}
                </span>
              </div>
              <div
                className={`relative rounded-xl border bg-seller-white transition-colors ${
                  errors.description
                    ? "border-red-400 ring-2 ring-red-100"
                    : "border-seller-border focus-within:border-seller-gold"
                }`}
              >
                <i className="bi bi-file-text pointer-events-none absolute left-4 top-4 text-sm text-seller-gold-deep" />
                <textarea
                  id="cem-desc"
                  name="description"
                  value={formData.description}
                  maxLength={MAX_DESCRIPTION}
                  rows={4}
                  placeholder={config.descriptionPlaceholder}
                  onChange={handleChange}
                  className="w-full resize-none bg-transparent px-11 py-3.5 text-sm text-seller-text outline-none placeholder:text-seller-muted"
                />
              </div>
              {errors.description ? (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600">
                  <i className="bi bi-exclamation-circle-fill" />
                  {errors.description}
                </p>
              ) : null}
            </div>

            <div className="mb-4">
              <label className="mb-2 block text-xs font-bold text-seller-text">
                Image
              </label>
              {formData.image ? (
                <div className="flex flex-col gap-3 rounded-2xl border border-seller-border bg-seller-cream p-3 sm:flex-row sm:items-center">
                  <div className="h-32 w-full shrink-0 overflow-hidden rounded-xl border border-seller-border bg-seller-white sm:h-20 sm:w-28">
                    <img
                      src={formData.image}
                      alt="Preview"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex flex-1 flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-seller-border bg-seller-white px-3.5 py-2 text-xs font-bold text-seller-navy transition-all hover:border-seller-gold hover:bg-seller-gold-50 sm:flex-none"
                    >
                      <i className="bi bi-arrow-repeat" />
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveImage}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-600 transition-all hover:bg-red-100 sm:flex-none"
                    >
                      <i className="bi bi-trash3" />
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="group flex min-h-[130px] w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-seller-border bg-seller-cream px-6 py-6 text-center transition-colors hover:border-seller-gold hover:bg-seller-gold-50"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-seller-white text-seller-gold-deep shadow-sm">
                    <i className="bi bi-cloud-arrow-up text-xl" />
                  </span>
                  <strong className="mt-3 text-sm font-bold text-seller-navy">
                    Upload Image
                  </strong>
                  <span className="mt-1 text-[11px] text-seller-muted">
                    JPG, PNG, WEBP or GIF · Max 5 MB
                  </span>
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
                hidden
                onChange={handleImage}
              />
              {errors.image ? (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600">
                  <i className="bi bi-exclamation-circle-fill" />
                  {errors.image}
                </p>
              ) : null}
            </div>

            <button
              type="button"
              onClick={handleToggleActive}
              aria-pressed={formData.isActive}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-seller-border bg-seller-surface-soft px-4 py-3 text-left transition-colors hover:border-seller-gold"
            >
              <span className="min-w-0">
                <span className="block text-xs font-bold text-seller-text">
                  Active
                </span>
                <span className="mt-0.5 block text-[11px] text-seller-muted">
                  Visible to buyers in the catalogue.
                </span>
              </span>
              <span
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-300 ${
                  formData.isActive ? "bg-seller-gold" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-300 ${
                    formData.isActive ? "translate-x-5" : "translate-x-0.5"
                  }`}
                />
              </span>
            </button>
          </div>

          <div className="hx-safe flex shrink-0 flex-col-reverse gap-2.5 border-t border-seller-border bg-seller-surface-soft px-4 pt-3 sm:flex-row sm:items-center sm:justify-end sm:gap-3 sm:px-5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-seller-border bg-seller-white px-5 py-3 text-sm font-semibold text-seller-navy transition-all hover:border-seller-gold hover:bg-seller-gold-50 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              <i className="bi bi-x-lg" />
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-6 py-3 text-sm font-bold text-seller-white shadow-seller-button transition-all hover:bg-seller-navy-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {submitting ? (
                <>
                  <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-seller-white/30 border-t-seller-white" />
                  Saving…
                </>
              ) : (
                <>
                  <i className="bi bi-check-lg" />
                  {config.submitLabel}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryHierarchyForm = ({
  mode = "add",
  initialIds = { categoryId: "", subcategoryId: "", subSubcategoryId: "" },
  onSaved,
  onCancel,
}) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const rootCategories = useSelector(selectRootCategories);
  const childrenMap = useSelector(selectChildrenMap);
  const categoryById = useSelector(selectCategoryById);
  const createLoading = useSelector(selectCreateLoading);
  const updateLoading = useSelector(selectUpdateLoading);

  const isEditMode = mode === "edit";
  const submitting = createLoading || updateLoading;

  /* ---------------- STATE ---------------- */
  const [categoryId, setCategoryId] = useState(
    () => normalizeId(initialIds.categoryId) || ""
  );
  const [subcategoryId, setSubcategoryId] = useState(
    () => normalizeId(initialIds.subcategoryId) || ""
  );
  const [subSubcategoryId, setSubSubcategoryId] = useState(
    () => normalizeId(initialIds.subSubcategoryId) || ""
  );

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    isActive: true,
  });
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [createModal, setCreateModal] = useState({ type: null, parentId: null });
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [flashKey, setFlashKey] = useState(0);

  /* ---------------- DEDUP REFS ---------------- */
  const rootFetchedRef = useRef(false);
  const fetchedChildrenRef = useRef(new Set());
  const pathFetchedRef = useRef(false);
  const pendingSelectRef = useRef(null);

  /* ---------------- ROOT LOAD ---------------- */
  useEffect(() => {
    if (rootFetchedRef.current) return;
    rootFetchedRef.current = true;
    dispatch(fetchRootCategories());
  }, [dispatch]);

  /* ---------------- CHILDREN CASCADE ---------------- */
  useEffect(() => {
    if (!categoryId) return;
    const id = normalizeId(categoryId);
    if (!id || fetchedChildrenRef.current.has(id)) return;
    fetchedChildrenRef.current.add(id);
    dispatch(fetchCategoryChildren(id));
  }, [dispatch, categoryId]);

  useEffect(() => {
    if (!subcategoryId) return;
    const id = normalizeId(subcategoryId);
    if (!id || fetchedChildrenRef.current.has(id)) return;
    fetchedChildrenRef.current.add(id);
    dispatch(fetchCategoryChildren(id));
  }, [dispatch, subcategoryId]);

  /* ---------------- EDIT MODE ---------------- */
  const currentSubSubcategory = useMemo(() => {
    if (!subSubcategoryId) return null;
    const id = normalizeId(subSubcategoryId);
    if (!id) return null;
    return categoryById?.[id] || null;
  }, [subSubcategoryId, categoryById]);

  useEffect(() => {
    if (!isEditMode || !subSubcategoryId) return;
    if (currentSubSubcategory || pathFetchedRef.current) return;
    pathFetchedRef.current = true;
    dispatch(fetchCategoryPath(subSubcategoryId));
    dispatch(fetchCategory(subSubcategoryId));
  }, [isEditMode, subSubcategoryId, currentSubSubcategory, dispatch]);

  useEffect(() => {
    if (!isEditMode || !currentSubSubcategory) return;
    setFormData({
      name: getName(currentSubSubcategory),
      description: currentSubSubcategory.description || "",
      isActive: currentSubSubcategory.isActive !== false,
    });
  }, [isEditMode, currentSubSubcategory]);

  /* ---------------- CHILD LISTS ---------------- */
  const categoryChildren = useMemo(() => {
    if (!categoryId) return EMPTY_ARRAY;
    return childrenMap?.[normalizeId(categoryId)] || EMPTY_ARRAY;
  }, [childrenMap, categoryId]);

  const subcategoryChildren = useMemo(() => {
    if (!subcategoryId) return EMPTY_ARRAY;
    return childrenMap?.[normalizeId(subcategoryId)] || EMPTY_ARRAY;
  }, [childrenMap, subcategoryId]);

  /* ---------------- OPTIONS ---------------- */
  const categoryOptions = useMemo(
    () =>
      rootCategories.map((c) => ({
        id: getId(c),
        name: getName(c),
        description: c.description || "",
        icon: "bi-grid-3x3-gap-fill",
      })),
    [rootCategories]
  );

  const subcategoryOptions = useMemo(
    () =>
      categoryChildren.map((s) => ({
        id: getId(s),
        name: getName(s),
        description: s.description || "",
        icon: "bi-diagram-3-fill",
      })),
    [categoryChildren]
  );

  const subSubcategoryOptions = useMemo(
    () =>
      subcategoryChildren.map((ss) => ({
        id: getId(ss),
        name: getName(ss),
        description: ss.description || "",
        icon: "bi-diagram-2-fill",
      })),
    [subcategoryChildren]
  );

  /* ---------------- SELECTED ITEMS ---------------- */
  const selectedCategory = useMemo(() => {
    if (!categoryId) return null;
    const id = normalizeId(categoryId);
    return (
      rootCategories.find((c) => normalizeId(getId(c)) === id) ||
      categoryById?.[id] ||
      null
    );
  }, [categoryId, rootCategories, categoryById]);

  const selectedSubcategory = useMemo(() => {
    if (!subcategoryId) return null;
    const id = normalizeId(subcategoryId);
    return (
      subcategoryOptions.find((s) => s.id === id) ||
      categoryById?.[id] ||
      null
    );
  }, [subcategoryId, subcategoryOptions, categoryById]);

  const selectedSubSubcategory = useMemo(() => {
    if (!subSubcategoryId) return null;
    const id = normalizeId(subSubcategoryId);
    return (
      subSubcategoryOptions.find((s) => s.id === id) ||
      categoryById?.[id] ||
      null
    );
  }, [subSubcategoryId, subSubcategoryOptions, categoryById]);

  /* ---------------- PENDING AUTO-SELECT ---------------- */
  useEffect(() => {
    const pending = pendingSelectRef.current;
    if (!pending) return;

    const source =
      pending.type === "category"
        ? categoryOptions
        : pending.type === "subcategory"
        ? subcategoryOptions
        : subSubcategoryOptions;

    const target = pending.name.trim().toLowerCase();
    if (!target) return;

    const match = source.find((o) => o.name.trim().toLowerCase() === target);
    if (!match) return;

    pendingSelectRef.current = null;
    setFlashKey((k) => k + 1);

    if (pending.type === "category") {
      setCategoryId(match.id);
      setSubcategoryId("");
      setSubSubcategoryId("");
    } else if (pending.type === "subcategory") {
      setSubcategoryId(match.id);
      setSubSubcategoryId("");
    } else if (pending.type === "subsubcategory") {
      setSubSubcategoryId(match.id);
    }

    dispatch(fetchCategory(match.id));
  }, [categoryOptions, subcategoryOptions, subSubcategoryOptions, dispatch]);

  /* ---------------- HANDLERS ---------------- */
  const resetDetails = useCallback(() => {
    setFormData({ name: "", description: "", isActive: true });
    setErrors({});
  }, []);

  const handleCategorySelect = useCallback(
    (value) => {
      setCategoryId(value);
      setSubcategoryId("");
      setSubSubcategoryId("");
      resetDetails();
    },
    [resetDetails]
  );

  const handleSubcategorySelect = useCallback(
    (value) => {
      setSubcategoryId(value);
      setSubSubcategoryId("");
      resetDetails();
    },
    [resetDetails]
  );

  const handleSubSubcategorySelect = useCallback((value) => {
    setSubSubcategoryId(value);
    setErrors((prev) => ({ ...prev, subSubcategory: "", submit: "" }));
  }, []);

  const handleClearCategory = useCallback(() => {
    setCategoryId("");
    setSubcategoryId("");
    setSubSubcategoryId("");
    resetDetails();
  }, [resetDetails]);

  const handleClearSubcategory = useCallback(() => {
    setSubcategoryId("");
    setSubSubcategoryId("");
    resetDetails();
  }, [resetDetails]);

  const handleClearSubSubcategory = useCallback(() => {
    setSubSubcategoryId("");
  }, []);

  const handleFieldChange = useCallback((event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) =>
      prev[name] || prev.submit ? { ...prev, [name]: "", submit: "" } : prev
    );
  }, []);

  const handleToggleActive = useCallback(() => {
    setFormData((prev) => ({ ...prev, isActive: !prev.isActive }));
  }, []);

  const validate = useCallback(() => {
    const next = {};
    const name = formData.name.trim();
    const description = formData.description.trim();

    if (!name) next.name = "Name is required.";
    else if (name.length > MAX_NAME)
      next.name = `Name cannot exceed ${MAX_NAME} characters.`;

    if (!description) next.description = "Description is required.";
    else if (description.length > MAX_DESCRIPTION)
      next.description = `Description cannot exceed ${MAX_DESCRIPTION} characters.`;

    setErrors(next);
    return Object.keys(next).length === 0;
  }, [formData]);

  const handleSubmit = useCallback(
    async (event) => {
      if (event?.preventDefault) event.preventDefault();
      if (!isEditMode) return;
      if (submitting || isSubmitting) return;
      if (!subSubcategoryId) return;
      if (!validate()) return;

      setIsSubmitting(true);
      try {
        await dispatch(
          updateCategory({
            categoryId: subSubcategoryId,
            name: formData.name.trim(),
            description: formData.description.trim(),
            isActive: Boolean(formData.isActive),
          })
        ).unwrap();

        dispatch(fetchRootCategories());
        if (categoryId) dispatch(fetchCategoryChildren(categoryId));
        if (subcategoryId) dispatch(fetchCategoryChildren(subcategoryId));

        if (onSaved) onSaved();
        else navigate("/seller/categories", { replace: true });
      } catch (err) {
        setErrors({ submit: getErrorMessage(err) });
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      submitting,
      isSubmitting,
      validate,
      isEditMode,
      subSubcategoryId,
      formData,
      subcategoryId,
      categoryId,
      dispatch,
      navigate,
      onSaved,
    ]
  );

  const handleCancel = useCallback(() => {
    if (onCancel) onCancel();
    else navigate("/seller/categories");
  }, [navigate, onCancel]);

  /* ---------------- CREATE MODAL ---------------- */
  const handleOpenCreateCategory = useCallback(() => {
    setCreateError("");
    setCreateModal({ type: "category", parentId: null });
  }, []);

  const handleOpenCreateSubcategory = useCallback(() => {
    if (!categoryId) return;
    setCreateError("");
    setCreateModal({ type: "subcategory", parentId: categoryId });
  }, [categoryId]);

  const handleOpenCreateSubSubcategory = useCallback(() => {
    if (!subcategoryId) return;
    setCreateError("");
    setCreateModal({ type: "subsubcategory", parentId: subcategoryId });
  }, [subcategoryId]);

  const handleCloseCreateModal = useCallback(() => {
    if (isCreating) return;
    setCreateModal({ type: null, parentId: null });
    setCreateError("");
  }, [isCreating]);

  const handleCreateSubmit = useCallback(
    async (payload) => {
      if (isCreating) return;
      setIsCreating(true);
      setCreateError("");

      const { type, parentId } = createModal;
      const trimmedName = payload.name.trim();

      try {
        const result = await dispatch(
          createCategory({
            parentId: parentId || undefined,
            name: trimmedName,
            description: payload.description,
            isActive: payload.isActive,
            imageFile: payload.imageFile || null,
          })
        ).unwrap();

        const newId = extractNewId(result);

        dispatch(fetchRootCategories());
        if (parentId) {
          const normalizedParent = normalizeId(parentId);
          fetchedChildrenRef.current.add(normalizedParent);
          dispatch(fetchCategoryChildren(parentId));
        }

        if (newId) {
          setFlashKey((k) => k + 1);
          if (type === "category") {
            setCategoryId(newId);
            setSubcategoryId("");
            setSubSubcategoryId("");
          } else if (type === "subcategory") {
            setSubcategoryId(newId);
            setSubSubcategoryId("");
          } else if (type === "subsubcategory") {
            setSubSubcategoryId(newId);
          }
          dispatch(fetchCategory(newId));
          pendingSelectRef.current = null;
        } else {
          pendingSelectRef.current = { type, parentId, name: trimmedName };
        }

        setCreateModal({ type: null, parentId: null });
      } catch (err) {
        pendingSelectRef.current = null;
        setCreateError(getErrorMessage(err));
      } finally {
        setIsCreating(false);
      }
    },
    [createModal, dispatch, isCreating]
  );

  /* ---------------- DERIVED ---------------- */
  const completedSteps = useMemo(
    () => [categoryId, subcategoryId, subSubcategoryId].filter(Boolean).length,
    [categoryId, subcategoryId, subSubcategoryId]
  );

  const showEditDetails = isEditMode && Boolean(subSubcategoryId);
  const busy = submitting || isSubmitting;

  const createModalParentItem = useMemo(() => {
    if (!createModal.type || !createModal.parentId) return null;
    if (createModal.type === "subcategory") return selectedCategory;
    if (createModal.type === "subsubcategory") return selectedSubcategory;
    return null;
  }, [createModal, selectedCategory, selectedSubcategory]);

  const createModalConfig =
    CREATE_MODAL_CONFIG[createModal.type] || CREATE_MODAL_CONFIG.category;

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section className="relative min-h-screen bg-gradient-to-b from-seller-cream via-white to-seller-cream">
      <MotionStyles />

      <div className="mx-auto w-full max-w-3xl px-3 pb-32 pt-5 sm:px-6 sm:pt-8">
        {/* HEADER */}
        <header className="hx-rise mb-5 sm:mb-7">
          <div className="rounded-2xl border border-seller-border bg-seller-white p-4 shadow-seller-sm sm:rounded-3xl sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-seller-navy text-seller-white shadow-seller-button sm:h-12 sm:w-12">
                <i
                  className={`bi ${
                    isEditMode ? "bi-pencil-square" : "bi-diagram-3-fill"
                  } text-lg`}
                />
              </div>
              <div className="min-w-0 flex-1">
                <span className="block text-[10px] font-extrabold uppercase tracking-[0.2em] text-seller-gold-deep sm:text-xs">
                  Category Management
                </span>
                <h1 className="mt-0.5 text-lg font-extrabold leading-tight tracking-tight text-seller-navy sm:text-2xl">
                  {isEditMode ? "Edit Sub-Subcategory" : "Create Hierarchy"}
                </h1>
                <p className="mt-1.5 text-xs leading-5 text-seller-muted sm:text-sm sm:leading-6">
                  {isEditMode
                    ? "Update the selected sub-subcategory information."
                    : "Complete each level to build a category. Create new items any time with the “Add new” buttons."}
                </p>
              </div>
            </div>

            {/* Progress bars */}
            <div className="mt-4 flex items-center gap-2 sm:mt-5">
              {[0, 1, 2].map((index) => {
                const active = completedSteps > index;
                return (
                  <span
                    key={index}
                    className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${
                      active ? "bg-seller-gold" : "bg-seller-border"
                    }`}
                  />
                );
              })}
              <span className="ml-1 text-[10px] font-extrabold tabular-nums text-seller-gold-deep">
                {completedSteps}/3
              </span>
            </div>
          </div>
        </header>

        {/* STEPS with left rail */}
        <div className="relative">
          {/* Continuous rail */}
          <div
            aria-hidden="true"
            className="
              pointer-events-none absolute left-[17px] top-9 bottom-6 w-px
              bg-gradient-to-b from-seller-border via-seller-border to-transparent
              sm:left-[19px]
            "
          />

          <StepCard
            stepNumber="1"
            title="Category"
            subtitle="Choose the top-level product group"
            icon="bi-grid-3x3-gap-fill"
            options={categoryOptions}
            value={categoryId}
            selectedItem={selectedCategory}
            onSelect={handleCategorySelect}
            onClear={handleClearCategory}
            onAddNew={handleOpenCreateCategory}
            addLabel="Add new category"
            emptyText="No categories yet"
            completed={Boolean(categoryId)}
            flash={flashKey}
            delay={0}
          />

          {categoryId ? (
            <StepCard
              stepNumber="2"
              title="Subcategory"
              subtitle={`Under "${getSafeName(selectedCategory) || "category"}"`}
              icon="bi-diagram-3-fill"
              options={subcategoryOptions}
              value={subcategoryId}
              selectedItem={selectedSubcategory}
              onSelect={handleSubcategorySelect}
              onClear={handleClearSubcategory}
              onAddNew={handleOpenCreateSubcategory}
              addLabel="Add new subcategory"
              emptyText="No subcategories yet"
              completed={Boolean(subcategoryId)}
              flash={flashKey}
              delay={60}
            />
          ) : null}

          {subcategoryId ? (
            <StepCard
              stepNumber="3"
              title="Sub-Subcategory"
              subtitle={`Under "${
                getSafeName(selectedSubcategory) || "subcategory"
              }"`}
              icon="bi-diagram-2-fill"
              options={subSubcategoryOptions}
              value={subSubcategoryId}
              selectedItem={selectedSubSubcategory}
              onSelect={handleSubSubcategorySelect}
              onClear={handleClearSubSubcategory}
              onAddNew={handleOpenCreateSubSubcategory}
              addLabel="Add new sub-subcategory"
              emptyText="No sub-subcategories yet"
              completed={Boolean(subSubcategoryId)}
              flash={flashKey}
              delay={120}
            />
          ) : null}
        </div>

        {/* EDIT DETAILS (edit mode only) */}
        {showEditDetails ? (
          <form onSubmit={handleSubmit} noValidate className="mt-5">
            {errors.submit ? (
              <div className="hx-pop mb-3 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <i className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0" />
                <span className="leading-6">{errors.submit}</span>
              </div>
            ) : null}

            <section className="hx-rise rounded-2xl border border-seller-border bg-seller-white p-4 shadow-seller-sm sm:rounded-3xl sm:p-6">
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-seller-gold-100 text-seller-gold-deep">
                  <i className="bi bi-pencil-square" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-seller-navy sm:text-base">
                    Sub-Subcategory Details
                  </h2>
                  <p className="mt-0.5 text-[11px] text-seller-muted sm:text-xs">
                    Update name, description and status.
                  </p>
                </div>
              </div>

              <div className="mb-4">
                <div className="mb-2 flex items-center gap-2">
                  <label
                    htmlFor="hx-name"
                    className="text-xs font-bold text-seller-text"
                  >
                    <span className="mr-1 text-seller-gold-deep">*</span>
                    Name
                  </label>
                  <span className="ml-auto text-[11px] font-semibold tabular-nums text-seller-muted">
                    {formData.name.length}/{MAX_NAME}
                  </span>
                </div>
                <div
                  className={`relative rounded-xl border bg-seller-white transition-colors ${
                    errors.name
                      ? "border-red-400 ring-2 ring-red-100"
                      : "border-seller-border focus-within:border-seller-gold"
                  }`}
                >
                  <i className="bi bi-tag pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-seller-gold-deep" />
                  <input
                    id="hx-name"
                    name="name"
                    value={formData.name}
                    maxLength={MAX_NAME}
                    placeholder="Example: Smartphones"
                    autoComplete="off"
                    onChange={handleFieldChange}
                    className="w-full bg-transparent px-11 py-3.5 text-sm text-seller-text outline-none placeholder:text-seller-muted"
                  />
                </div>
                {errors.name ? (
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600">
                    <i className="bi bi-exclamation-circle-fill" />
                    {errors.name}
                  </p>
                ) : null}
              </div>

              <div className="mb-4">
                <div className="mb-2 flex items-center gap-2">
                  <label
                    htmlFor="hx-description"
                    className="text-xs font-bold text-seller-text"
                  >
                    <span className="mr-1 text-seller-gold-deep">*</span>
                    Description
                  </label>
                  <span className="ml-auto text-[11px] font-semibold tabular-nums text-seller-muted">
                    {formData.description.length}/{MAX_DESCRIPTION}
                  </span>
                </div>
                <div
                  className={`relative rounded-xl border bg-seller-white transition-colors ${
                    errors.description
                      ? "border-red-400 ring-2 ring-red-100"
                      : "border-seller-border focus-within:border-seller-gold"
                  }`}
                >
                  <i className="bi bi-file-text pointer-events-none absolute left-4 top-4 text-sm text-seller-gold-deep" />
                  <textarea
                    id="hx-description"
                    name="description"
                    value={formData.description}
                    maxLength={MAX_DESCRIPTION}
                    rows={4}
                    placeholder="Describe the products that belong to this sub-subcategory…"
                    onChange={handleFieldChange}
                    className="w-full resize-none bg-transparent px-11 py-3.5 text-sm text-seller-text outline-none placeholder:text-seller-muted"
                  />
                </div>
                {errors.description ? (
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600">
                    <i className="bi bi-exclamation-circle-fill" />
                    {errors.description}
                  </p>
                ) : null}
              </div>

              <button
                type="button"
                onClick={handleToggleActive}
                aria-pressed={formData.isActive}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-seller-border bg-seller-surface-soft px-4 py-3 text-left transition-colors hover:border-seller-gold"
              >
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-seller-text">
                    Active
                  </span>
                  <span className="mt-0.5 block text-[11px] text-seller-muted">
                    Visible to buyers in the catalogue.
                  </span>
                </span>
                <span
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-300 ${
                    formData.isActive ? "bg-seller-gold" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-300 ${
                      formData.isActive ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  />
                </span>
              </button>
            </section>
          </form>
        ) : null}

        {/* SUMMARY */}
        {completedSteps > 0 ? (
          <div className="mt-5">
            <HierarchySummary
              category={selectedCategory}
              subcategory={selectedSubcategory}
              subSubcategory={selectedSubSubcategory}
            />
          </div>
        ) : null}
      </div>

      {/* STICKY FOOTER */}
      <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-seller-border bg-seller-white/95 backdrop-blur-md">
        <div className="hx-safe mx-auto flex w-full max-w-3xl flex-col-reverse gap-2.5 px-3 pt-3 sm:flex-row sm:items-center sm:justify-end sm:gap-3 sm:px-6">
          <button
            type="button"
            disabled={busy}
            onClick={handleCancel}
            className="
              inline-flex w-full items-center justify-center gap-2 rounded-xl
              border border-seller-border bg-seller-white px-5 py-3 text-sm
              font-semibold text-seller-navy transition-all duration-200
              hover:border-seller-gold hover:bg-seller-gold-50
              active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50
              sm:w-auto
            "
          >
            <i className="bi bi-x-lg" />
            {isEditMode ? "Cancel" : "Done"}
          </button>

          {showEditDetails ? (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={busy}
              className="
                inline-flex w-full items-center justify-center gap-2 rounded-xl
                bg-seller-navy px-6 py-3 text-sm font-bold text-seller-white
                shadow-seller-button transition-all duration-200
                hover:bg-seller-navy-hover active:scale-[0.98]
                disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto
              "
            >
              {busy ? (
                <>
                  <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-seller-white/30 border-t-seller-white" />
                  Saving…
                </>
              ) : (
                <>
                  <i className="bi bi-check-lg" />
                  Update
                </>
              )}
            </button>
          ) : null}
        </div>
      </footer>

      {/* CREATE MODAL */}
      <CreateEntityModal
        isOpen={Boolean(createModal.type)}
        onClose={handleCloseCreateModal}
        onSubmit={handleCreateSubmit}
        config={createModalConfig}
        parentItem={createModalParentItem}
        submitting={isCreating}
        serverError={createError}
      />
    </section>
  );
};

export default memo(CategoryHierarchyForm);