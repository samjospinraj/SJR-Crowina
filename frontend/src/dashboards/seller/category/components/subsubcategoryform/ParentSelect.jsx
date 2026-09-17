"use strict";

import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  memo,
  useId,
} from "react";

import { createPortal } from "react-dom";

import FieldError from "./FieldError";

/* =========================================================
   HELPERS
========================================================= */

const ROOT_PARENT_KEYS = [
  "parentId",
  "parent_id",
  "parentCategoryId",
  "parent_category_id",
  "parentSubcategoryId",
  "parent_subcategory_id",
];

const isRootCategory = (category) => {
  if (!category || typeof category !== "object") return false;

  for (let i = 0; i < ROOT_PARENT_KEYS.length; i++) {
    const value = category[ROOT_PARENT_KEYS[i]];
    if (value !== null && value !== undefined && String(value).trim() !== "") {
      return false;
    }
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
  return String(
    option.description ?? option.shortDescription ?? ""
  ).trim();
};

const getSafeIcon = (option) => {
  if (!option || typeof option !== "object") return "bi-folder-fill";
  return option.icon || "bi-folder-fill";
};

/* =========================================================
   COMPONENT
========================================================= */

const ParentSelect = ({
  eyebrow = "Parent Category",
  title = "Select Category",
  icon = "bi-folder2-open",

  value = "",

  error = "",

  disabled = false,
  loading = false,

  onChange,

  options = [],

  placeholder = "Search category...",

  headerLabel = "Root Categories",

  selectedOption = null,

  rootOnly = true,
}) => {
  /* =======================================================
     IDS
  ======================================================= */
  const generatedId = useId();
  const fieldId = `parent-select-${generatedId}`;
  const errorId = `${fieldId}-error`;
  const listboxId = `${fieldId}-listbox`;

  /* =======================================================
     REFS
  ======================================================= */
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const searchInputRef = useRef(null);
  const dropdownRef = useRef(null);
  const optionRefs = useRef([]);

  /* =======================================================
     STATE
  ======================================================= */
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [dropdownPosition, setDropdownPosition] = useState({
    top: 0,
    bottom: null,
    left: 0,
    width: 0,
  });
  const [openAbove, setOpenAbove] = useState(false);

  /* =======================================================
     NORMALIZE OPTIONS
  ======================================================= */
  const normalizedOptions = useMemo(() => {
    if (!Array.isArray(options)) return [];

    const unique = new Map();

    for (let i = 0; i < options.length; i++) {
      const option = options[i];
      if (!option || typeof option !== "object") continue;

      // Root-only filter
      if (rootOnly && !isRootCategory(option)) continue;

      const id = getSafeId(option);
      const name = getSafeName(option);

      if (!id || !name) continue;
      if (unique.has(id)) continue;

      unique.set(id, {
        id,
        name,
        description: getSafeDescription(option),
        icon: getSafeIcon(option),
        original: option,
      });
    }

    return Array.from(unique.values());
  }, [options, rootOnly]);

  /* =======================================================
     NORMALIZE VALUE
  ======================================================= */
  const normalizedValue = useMemo(() => {
    if (value === null || value === undefined) return "";
    return String(value).trim();
  }, [value]);

  /* =======================================================
     RESOLVE SELECTED OPTION
     - Trust selectedOption first (edit mode)
     - Fall back to lookup inside normalized options
  ======================================================= */
  const resolvedSelectedOption = useMemo(() => {
    if (selectedOption && typeof selectedOption === "object") {
      const sid = getSafeId(selectedOption);
      const sname = getSafeName(selectedOption);
      if (sid && sname) {
        return {
          id: sid,
          name: sname,
          description: getSafeDescription(selectedOption),
          icon: getSafeIcon(selectedOption),
          original: selectedOption,
        };
      }
    }

    if (normalizedValue) {
      const found = normalizedOptions.find(
        (option) => option.id === normalizedValue
      );
      if (found) return found;
    }

    return null;
  }, [selectedOption, normalizedValue, normalizedOptions]);

  /* =======================================================
     FILTER
  ======================================================= */
  const filteredOptions = useMemo(() => {
    const query = String(searchQuery || "").trim().toLowerCase();
    if (!query) return normalizedOptions;

    return normalizedOptions.filter((option) => {
      const name = option.name.toLowerCase();
      const description = option.description
        ? option.description.toLowerCase()
        : "";
      return name.includes(query) || description.includes(query);
    });
  }, [normalizedOptions, searchQuery]);

  /* =======================================================
     SELECTED INDEX
  ======================================================= */
  const selectedIndex = useMemo(() => {
    if (!filteredOptions.length) return 0;
    const idx = filteredOptions.findIndex(
      (option) => option.id === normalizedValue
    );
    return idx >= 0 ? idx : 0;
  }, [filteredOptions, normalizedValue]);

  /* =======================================================
     KEEP FOCUS VALID WHEN FILTER CHANGES
  ======================================================= */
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

  /* =======================================================
     UPDATE DROPDOWN POSITION
  ======================================================= */
  const updateDropdownPosition = useCallback(() => {
    if (typeof window === "undefined" || !triggerRef.current) return;

    const rect = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const isMobile = vw < 640;
    const isTablet = vw >= 640 && vw < 1024;

    const hPad = isMobile ? 8 : isTablet ? 16 : 24;
    const gap = isMobile ? 6 : 8;
    const estimatedHeight = isMobile ? 360 : isTablet ? 440 : 480;

    const spaceBelow = vh - rect.bottom;
    const spaceAbove = rect.top;
    const shouldOpenAbove =
      spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

    setOpenAbove(shouldOpenAbove);

    if (isMobile) {
      const availableWidth = vw - hPad * 2;
      const width = Math.min(availableWidth, 560);
      const left = Math.max(hPad, (vw - width) / 2);

      setDropdownPosition({
        top: shouldOpenAbove ? 0 : rect.bottom + gap,
        bottom: shouldOpenAbove ? Math.max(0, vh - rect.top + gap) : null,
        left,
        width,
      });
      return;
    }

    const maxAvailableWidth = vw - hPad * 2;
    const minWidth = isTablet ? 320 : 380;
    const maxWidth = isTablet ? 500 : 620;
    const width = Math.min(
      Math.max(rect.width, minWidth),
      maxWidth,
      maxAvailableWidth
    );

    let left = rect.left;
    if (left + width > vw - hPad) left = vw - hPad - width;
    left = Math.max(hPad, left);

    setDropdownPosition({
      top: shouldOpenAbove ? 0 : rect.bottom + gap,
      bottom: shouldOpenAbove ? Math.max(0, vh - rect.top + gap) : null,
      left,
      width,
    });
  }, []);

  /* =======================================================
     UPDATE POSITION WHEN OPEN
  ======================================================= */
  useEffect(() => {
    if (!isOpen) return undefined;

    updateDropdownPosition();

    const handleViewportChange = () => updateDropdownPosition();

    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);

    return () => {
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [isOpen, updateDropdownPosition]);

  /* =======================================================
     CLOSE / OPEN
  ======================================================= */
  const closeDropdown = useCallback(({ restoreFocus = false } = {}) => {
    setIsOpen(false);
    setSearchQuery("");
    setFocusedIndex(0);
    optionRefs.current = [];

    if (restoreFocus && typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  const openDropdown = useCallback(() => {
    if (disabled || loading || normalizedOptions.length === 0) return;

    setIsOpen(true);
    setSearchQuery("");
    setFocusedIndex(selectedIndex);

    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        updateDropdownPosition();
        window.requestAnimationFrame(() => {
          searchInputRef.current?.focus();
        });
      });
    }
  }, [
    disabled,
    loading,
    normalizedOptions.length,
    selectedIndex,
    updateDropdownPosition,
  ]);

  /* =======================================================
     SELECT
  ======================================================= */
  const handleSelect = useCallback(
    (option) => {
      if (disabled || loading || !option) return;

      const id = String(option.id ?? "").trim();
      if (!id) return;

      onChange?.(id);

      setIsOpen(false);
      setSearchQuery("");
      setFocusedIndex(0);
      optionRefs.current = [];

      if (typeof window !== "undefined") {
        window.requestAnimationFrame(() => {
          triggerRef.current?.focus();
        });
      }
    },
    [disabled, loading, onChange]
  );

  /* =======================================================
     OUTSIDE CLICK
  ======================================================= */
  useEffect(() => {
    if (!isOpen) return undefined;

    const handlePointerDown = (event) => {
      const target = event.target;
      const insideTrigger = wrapperRef.current?.contains(target);
      const insideDropdown = dropdownRef.current?.contains(target);

      if (!insideTrigger && !insideDropdown) {
        closeDropdown();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown, {
      passive: true,
    });

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [isOpen, closeDropdown]);

  /* =======================================================
     CLOSE WHEN DISABLED
  ======================================================= */
  useEffect(() => {
    if (disabled && isOpen) closeDropdown();
  }, [disabled, isOpen, closeDropdown]);

  /* =======================================================
     KEYBOARD — TRIGGER
  ======================================================= */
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

  /* =======================================================
     KEYBOARD — SEARCH
  ======================================================= */
  const handleSearchKeyDown = useCallback(
    (event) => {
      if (disabled || loading) return;

      if (event.key === "Escape") {
        event.preventDefault();
        closeDropdown({ restoreFocus: true });
        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        if (!filteredOptions.length) return;
        setFocusedIndex((prev) =>
          Math.min(prev + 1, filteredOptions.length - 1)
        );
        return;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        if (!filteredOptions.length) return;
        setFocusedIndex((prev) => Math.max(prev - 1, 0));
        return;
      }

      if (event.key === "Home") {
        event.preventDefault();
        if (filteredOptions.length) setFocusedIndex(0);
        return;
      }

      if (event.key === "End") {
        event.preventDefault();
        if (filteredOptions.length) {
          setFocusedIndex(filteredOptions.length - 1);
        }
        return;
      }

      if (event.key === "Enter") {
        event.preventDefault();
        const option = filteredOptions[focusedIndex];
        if (option) handleSelect(option);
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

  /* =======================================================
     SCROLL HIGHLIGHTED INTO VIEW
  ======================================================= */
  useEffect(() => {
    if (!isOpen) return;
    const option = optionRefs.current[focusedIndex];
    option?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }, [focusedIndex, isOpen]);

  /* =======================================================
     SEARCH
  ======================================================= */
  const handleSearchChange = useCallback((event) => {
    setSearchQuery(event.target.value ?? "");
    setFocusedIndex(0);
  }, []);

  const clearSearch = useCallback(() => {
    setSearchQuery("");
    setFocusedIndex(selectedIndex);
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    }
  }, [selectedIndex]);

  /* =======================================================
     RENDER
  ======================================================= */
  const isDisabled =
    disabled || loading || normalizedOptions.length === 0;

  const triggerDisplayName = resolvedSelectedOption
    ? resolvedSelectedOption.name
    : loading
      ? "Loading categories..."
      : normalizedOptions.length === 0
        ? "No categories available"
        : placeholder;

  /* =======================================================
     PORTAL DROPDOWN
  ======================================================= */
  const dropdownContent =
    isOpen && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={dropdownRef}
            role="dialog"
            aria-label={title}
            className="
              fixed z-[10000] min-w-0 max-w-[calc(100vw_-_16px)]
              overflow-hidden rounded-2xl border border-seller-border
              bg-seller-white shadow-seller-xl
              motion-safe:animate-[seller-pop-in_0.16s_cubic-bezier(.22,1,.36,1)_both]
              motion-reduce:animate-none
              sm:rounded-3xl
            "
            style={{
              top: openAbove ? "auto" : `${dropdownPosition.top}px`,
              bottom: openAbove ? `${dropdownPosition.bottom}px` : "auto",
              left: `${dropdownPosition.left}px`,
              width: `${dropdownPosition.width}px`,
              transformOrigin: openAbove ? "bottom center" : "top center",
            }}
          >
            {/* TOP GOLD LINE */}
            <div
              aria-hidden="true"
              className="h-1 w-full bg-gradient-to-r from-seller-navy-deep via-seller-gold to-seller-navy"
            />

            {/* SEARCH AREA */}
            <div className="border-b border-seller-border bg-seller-surface-soft p-3 sm:p-4">
              <div className="relative">
                <i
                  className="bi bi-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-seller-gold-deep sm:left-4"
                  aria-hidden="true"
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
                  aria-label="Search categories"
                  aria-controls={listboxId}
                  aria-autocomplete="list"
                  className="
                    min-h-11 w-full min-w-0 rounded-xl border
                    border-seller-border bg-seller-white
                    pl-9 pr-10 text-sm font-medium text-seller-text
                    outline-none transition-all duration-150
                    placeholder:text-seller-muted
                    hover:border-seller-border-medium
                    focus:border-seller-gold focus:ring-2 focus:ring-seller-gold/15
                    sm:min-h-12 sm:rounded-2xl sm:pl-10 sm:text-base
                  "
                />

                {searchQuery && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label="Clear search"
                    className="
                      absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2
                      items-center justify-center rounded-lg text-seller-muted
                      transition-all duration-150
                      hover:bg-seller-gold-50 hover:text-seller-gold-deep
                      focus:outline-none focus:ring-2 focus:ring-seller-gold/20
                    "
                  >
                    <i className="bi bi-x-lg text-xs" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* META ROW — badge uses filtered count */}
              <div className="mt-3 flex min-w-0 items-center justify-between gap-2 px-0.5">
                <span className="truncate text-[10px] font-extrabold uppercase tracking-[0.14em] text-seller-gold-deep sm:text-[11px]">
                  {headerLabel}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-seller-gold-100 px-2 py-0.5 text-[10px] font-extrabold text-seller-gold-dark tabular-nums sm:text-[11px]">
                  {filteredOptions.length}
                </span>
              </div>
            </div>

            {/* OPTIONS LIST */}
            <div
              id={listboxId}
              role="listbox"
              aria-label={title}
              className="
                max-h-[min(48dvh,20rem)] overflow-x-hidden overflow-y-auto
                overscroll-contain p-2 [scrollbar-width:thin]
                sm:max-h-[min(52dvh,24rem)] sm:p-3
              "
            >
              {filteredOptions.length > 0 ? (
                filteredOptions.map((option, index) => {
                  const isSelected = option.id === normalizedValue;
                  const isHighlighted = index === focusedIndex;
                  const optionId = `${listboxId}-option-${option.id}`;

                  return (
                    <button
                      key={option.id}
                      id={optionId}
                      ref={(el) => {
                        optionRefs.current[index] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setFocusedIndex(index)}
                      onClick={() => handleSelect(option)}
                      style={{
                        animationDelay: `${Math.min(index, 14) * 12}ms`,
                      }}
                      className={`
                        group/option relative mb-1 flex min-h-[52px] w-full
                        min-w-0 items-center gap-2.5 rounded-xl border
                        px-3 py-2.5 text-left
                        transition-all duration-150 ease-out
                        last:mb-0
                        focus:outline-none
                        focus-visible:ring-2 focus-visible:ring-seller-gold/30
                        motion-safe:animate-[seller-row-reveal_0.20s_cubic-bezier(.22,1,.36,1)_both]
                        motion-reduce:animate-none
                        sm:min-h-[56px] sm:rounded-2xl sm:px-4 sm:py-3
                        ${
                          isSelected
                            ? "border-seller-gold-200 bg-seller-gold-50 shadow-sm"
                            : isHighlighted
                              ? "border-seller-border bg-seller-surface-hover shadow-sm"
                              : "border-transparent bg-seller-surface-soft hover:border-seller-border hover:bg-seller-surface-hover"
                        }
                      `}
                    >
                      {/* LEFT ACCENT for selected */}
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="
                            pointer-events-none absolute left-0 top-1/2
                            h-8 w-[3px] -translate-y-1/2 rounded-r-full
                            bg-gradient-to-b from-seller-gold-light
                            via-seller-gold to-seller-gold-deep
                          "
                        />
                      )}

                      {/* ICON */}
                      <span
                        className={`
                          flex h-10 w-10 shrink-0 items-center justify-center
                          rounded-lg transition-all duration-200
                          sm:h-11 sm:w-11 sm:rounded-xl
                          ${
                            isSelected
                              ? "bg-seller-navy text-seller-gold-light shadow-md"
                              : "bg-seller-navy text-seller-gold-soft group-hover/option:bg-seller-navy-light group-hover/option:text-seller-gold-light"
                          }
                        `}
                      >
                        <i
                          className={`bi ${option.icon} text-base sm:text-lg`}
                          aria-hidden="true"
                        />
                      </span>

                      {/* NAME + DESCRIPTION */}
                      <span className="min-w-0 flex-1 overflow-hidden">
                        <span
                          className={`
                            block truncate text-sm font-extrabold tracking-tight
                            sm:text-[15px]
                            ${
                              isSelected
                                ? "text-seller-navy"
                                : "text-seller-text"
                            }
                          `}
                          title={option.name}
                        >
                          {option.name}
                        </span>

                        {option.description && (
                          <span className="mt-0.5 block truncate text-[10px] font-medium text-seller-muted sm:text-[11px]">
                            {option.description}
                          </span>
                        )}
                      </span>

                      {/* RIGHT AFFORDANCE */}
                      {isSelected ? (
                        <span
                          className="
                            flex h-6 w-6 shrink-0 items-center justify-center
                            rounded-full bg-seller-gold text-seller-navy-deep
                            shadow-sm sm:h-7 sm:w-7
                          "
                          aria-hidden="true"
                        >
                          <i className="bi bi-check2 text-[12px]" />
                        </span>
                      ) : (
                        <span
                          className="
                            flex h-6 w-6 shrink-0 items-center justify-center
                            rounded-full text-seller-muted/60
                            transition-all duration-150
                            group-hover/option:text-seller-gold-deep
                            group-hover/option:translate-x-0.5
                            sm:h-7 sm:w-7
                          "
                          aria-hidden="true"
                        >
                          <i className="bi bi-chevron-right text-[11px]" />
                        </span>
                      )}
                    </button>
                  );
                })
              ) : (
                /* EMPTY STATE */
                <div
                  role="status"
                  aria-live="polite"
                  className="
                    flex min-h-32 flex-col items-center justify-center
                    px-4 py-7 text-center
                  "
                >
                  <div
                    className="
                      flex h-12 w-12 items-center justify-center rounded-2xl
                      border border-seller-gold-200 bg-seller-gold-50
                      text-seller-gold-deep
                    "
                    aria-hidden="true"
                  >
                    <i className="bi bi-search text-lg" />
                  </div>

                  <h3 className="mt-3 text-sm font-extrabold text-seller-navy">
                    No categories found
                  </h3>

                  <p className="mt-1 max-w-xs text-xs leading-5 text-seller-muted">
                    Try another name or clear your search.
                  </p>

                  {searchQuery && (
                    <button
                      type="button"
                      onClick={clearSearch}
                      className="
                        mt-3 inline-flex min-h-9 items-center gap-1.5
                        rounded-lg px-3 py-2 text-xs font-bold
                        text-seller-gold-deep
                        transition-all duration-150
                        hover:bg-seller-gold-50
                        focus:outline-none focus:ring-2 focus:ring-seller-gold/20
                      "
                    >
                      <i
                        className="bi bi-arrow-counterclockwise"
                        aria-hidden="true"
                      />
                      Clear search
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* KEYBOARD FOOTER */}
            {filteredOptions.length > 0 && (
              <div
                className="
                  hidden items-center justify-between gap-3
                  border-t border-seller-border bg-seller-surface-soft
                  px-4 py-2.5 sm:flex sm:px-5
                "
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="
                      inline-flex h-5 w-5 items-center justify-center rounded-md
                      border border-seller-border-medium bg-seller-white
                      text-[10px] font-bold text-seller-text-secondary
                      shadow-sm
                    "
                    aria-hidden="true"
                  >
                    ↑
                  </span>
                  <span
                    className="
                      inline-flex h-5 w-5 items-center justify-center rounded-md
                      border border-seller-border-medium bg-seller-white
                      text-[10px] font-bold text-seller-text-secondary
                      shadow-sm
                    "
                    aria-hidden="true"
                  >
                    ↓
                  </span>
                  <span className="ml-1 text-[11px] font-semibold text-seller-muted">
                    Navigate
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className="
                      inline-flex h-5 items-center justify-center rounded-md
                      border border-seller-border-medium bg-seller-white px-1.5
                      text-[10px] font-bold text-seller-text-secondary
                      shadow-sm sm:text-[11px]
                    "
                    aria-hidden="true"
                  >
                    Enter
                  </span>
                  <span className="text-[11px] font-semibold text-seller-muted">
                    Select
                  </span>
                  <span
                    className="
                      ml-1 inline-flex h-5 items-center justify-center rounded-md
                      border border-seller-border-medium bg-seller-white px-1.5
                      text-[10px] font-bold text-seller-text-secondary
                      shadow-sm sm:text-[11px]
                    "
                    aria-hidden="true"
                  >
                    Esc
                  </span>
                  <span className="text-[11px] font-semibold text-seller-muted">
                    Close
                  </span>
                </div>
              </div>
            )}
          </div>,
          document.body
        )
      : null;

  /* =======================================================
     MAIN RENDER
  ======================================================= */
  return (
    <section
      className={`
        relative z-30 w-full min-w-0 overflow-visible
        border-b border-seller-border bg-seller-surface
        px-4 py-5
        sm:px-6 sm:py-6
        lg:px-8 lg:py-7
        animate-seller-fade-up
        ${isOpen ? "z-50" : "z-30"}
      `}
    >
      {/* GOLD ACCENT LINE */}
      <div
        aria-hidden="true"
        className="
          pointer-events-none absolute left-0 top-0 h-[2px] w-20
          bg-gradient-to-r from-seller-gold-deep via-seller-gold to-transparent
          sm:w-32 lg:w-40
        "
      />

      {/* HEADER */}
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="
                flex h-8 w-8 shrink-0 items-center justify-center rounded-xl
                border border-seller-gold-200 bg-seller-gold-50
                text-seller-gold-deep shadow-sm sm:h-9 sm:w-9
              "
              aria-hidden="true"
            >
              <i className="bi bi-diagram-3-fill text-sm sm:text-base" />
            </span>
            <span
              className="
                truncate text-[10px] font-extrabold uppercase
                tracking-[0.16em] text-seller-gold-deep
                sm:text-[11px] sm:tracking-[0.2em]
              "
            >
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

        {/* REQUIRED BADGE */}
        <span
          className="
            inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full
            border border-red-100 bg-red-50 px-2.5 py-1
            text-[10px] font-bold uppercase tracking-wide text-red-600
            sm:px-3 sm:py-1.5 sm:text-[11px]
          "
        >
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-500 animate-pulse"
            aria-hidden="true"
          />
          Required
        </span>
      </div>

      {/* FIELD */}
      <div ref={wrapperRef} className="relative mt-5 min-w-0 sm:mt-6 lg:mt-7">
        <label
          htmlFor={fieldId}
          className="mb-2 block text-xs font-bold text-seller-text sm:text-sm"
        >
          Category
        </label>

        {/* TRIGGER */}
        <div
          className={`
            group relative min-w-0 overflow-hidden rounded-xl border
            bg-seller-white shadow-sm
            transition-all duration-200 ease-out
            sm:rounded-2xl
            ${
              error
                ? "border-red-400 ring-2 ring-red-100"
                : isOpen
                  ? "border-seller-gold ring-2 ring-seller-gold-100"
                  : "border-seller-border hover:border-seller-gold hover:shadow-md"
            }
            ${disabled || loading || normalizedOptions.length === 0 ? "cursor-not-allowed opacity-75" : ""}
          `}
        >
          {/* ACTIVE GOLD SWEEP */}
          <span
            aria-hidden="true"
            className={`
              pointer-events-none absolute left-1/2 top-0 z-10 h-[2px] w-1/2
              -translate-x-1/2 origin-center rounded-full
              bg-gradient-to-r from-transparent via-seller-gold to-transparent
              transition-all duration-200
              ${isOpen ? "scale-x-100 opacity-100" : "scale-x-0 opacity-0"}
            `}
          />

          {/* LEFT ICON */}
          <span
            className={`
              pointer-events-none absolute left-3 top-1/2 z-10 flex
              h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg
              transition-all duration-150 sm:left-4 sm:h-9 sm:w-9 sm:rounded-xl
              ${
                isOpen
                  ? "bg-seller-gold-100 text-seller-gold-deep"
                  : "bg-seller-gold-50 text-seller-gold-deep"
              }
            `}
            aria-hidden="true"
          >
            <i className={`bi ${icon} text-sm sm:text-base`} />
          </span>

          {/* BUTTON */}
          <button
            ref={triggerRef}
            id={fieldId}
            type="button"
            disabled={isDisabled}
            onClick={() => {
              if (isOpen) closeDropdown();
              else openDropdown();
            }}
            onKeyDown={handleTriggerKeyDown}
            aria-haspopup="dialog"
            aria-expanded={isOpen}
            aria-controls={isOpen ? listboxId : undefined}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className="
              flex min-h-[52px] w-full min-w-0 items-center justify-between
              gap-2 bg-transparent py-3 pl-12 pr-3 text-left outline-none
              focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-seller-gold/30
              disabled:cursor-not-allowed
              sm:min-h-[56px] sm:pl-16
            "
          >
            <span
              className={`
                min-w-0 flex-1 truncate text-sm sm:text-[15px]
                ${
                  resolvedSelectedOption
                    ? "font-bold text-seller-text"
                    : "font-medium text-seller-muted"
                }
              `}
              title={triggerDisplayName}
            >
              {triggerDisplayName}
            </span>

            <span
              className={`
                flex h-8 w-8 shrink-0 items-center justify-center rounded-lg
                text-seller-muted transition-all duration-200
                sm:h-9 sm:w-9 sm:rounded-xl
                ${isOpen ? "rotate-180 bg-seller-gold-50 text-seller-gold-deep" : ""}
              `}
              aria-hidden="true"
            >
              {loading ? (
                <i className="bi bi-arrow-repeat animate-spin text-sm" />
              ) : (
                <i className="bi bi-chevron-down text-sm" />
              )}
            </span>
          </button>
        </div>

        {/* ERROR */}
        {error && <FieldError id={errorId} message={error} />}
      </div>

      {/* PORTAL DROPDOWN */}
      {dropdownContent}
    </section>
  );
};

export default memo(ParentSelect);