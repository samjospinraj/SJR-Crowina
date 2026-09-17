"use strict";

/* =========================================================================
   CategoryNameField — "Searchable Combobox" (final)
   -------------------------------------------------------------------------
   FIXES
   • Footer help text no longer implies "new name only" — it now clearly
     states that both choosing an existing category and entering a new
     name are supported.
   • Live state chip:  "Will create new" / "Matches existing" / "Search"
     so the user always knows what will happen on submit.
   • Placeholder & helper copy unified.
   • Kept: ARIA 1.2 combobox, <mark> highlight, memoized rows, single
     injected <style>, keyboard nav, scroll-lock, reduced motion.
   ========================================================================= */

import React, {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

/* =========================================================
   CONFIG
========================================================= */

const MAX_NAME_DEFAULT = 60;
const WARN_RATIO = 0.85;
const SHAKE_MS = 420;

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-name-field-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes cnfEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes cnfPop {
      from { opacity: 0; transform: scale(.9); }
      to   { opacity: 1; transform: scale(1); }
    }
    @keyframes cnfSlideDown {
      from { opacity: 0; transform: translateY(-4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes cnfShake {
      0%,100% { transform: translateX(0); }
      20%     { transform: translateX(-4px); }
      40%     { transform: translateX(4px); }
      60%     { transform: translateX(-3px); }
      80%     { transform: translateX(3px); }
    }
    @keyframes cnfPulse {
      0%,100% { transform: scale(1); opacity: .55; }
      50%     { transform: scale(1.6); opacity: 0; }
    }

    .cnf-enter  { animation: cnfEnter .3s cubic-bezier(.22,1,.36,1) both; }
    .cnf-pop    { animation: cnfPop .24s cubic-bezier(.34,1.56,.64,1) both; }
    .cnf-slide  { animation: cnfSlideDown .18s cubic-bezier(.22,1,.36,1) both; }
    .cnf-shake  { animation: cnfShake .42s ease-in-out; }
    .cnf-dot    { animation: cnfPulse 1.8s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .cnf-enter, .cnf-pop, .cnf-slide, .cnf-shake, .cnf-dot {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   HELPERS
========================================================= */

const normalizeId = (id) => {
  if (id === null || id === undefined || id === "") return null;
  return String(id).trim();
};

const normalizeCategory = (category) => {
  if (typeof category === "string") {
    const name = category.trim();
    if (!name) return null;
    return {
      id: name,
      name,
      normalizedName: name.toLowerCase(),
      isActive: true,
    };
  }
  if (!category || typeof category !== "object") return null;

  const id =
    category.id ??
    category._id ??
    category.categoryId ??
    category.category_id ??
    category.uuid ??
    null;

  const rawName =
    category.name ??
    category.title ??
    category.categoryName ??
    category.category_name ??
    "";
  const name = String(rawName).trim();
  if (!name) return null;

  return {
    ...category,
    id: id !== null && id !== undefined && id !== "" ? id : name,
    name,
    normalizedName: name.toLowerCase(),
    isActive: category.isActive ?? category.active ?? true,
  };
};

/* =========================================================
   HIGHLIGHT MATCH — returns JSX with <mark>
========================================================= */

const renderHighlightedName = (name, query) => {
  const text = String(name ?? "");
  if (!query) return text;

  const idx = text.toLowerCase().indexOf(query);
  if (idx === -1) return text;

  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + query.length);
  const after = text.slice(idx + query.length);

  return (
    <>
      {before}
      <mark className="rounded bg-seller-gold-100 px-0.5 font-extrabold text-seller-gold-700">
        {match}
      </mark>
      {after}
    </>
  );
};

/* =========================================================
   OPTION ROW — memoized
========================================================= */

const OptionRow = memo(function OptionRow({
  option,
  index,
  isHighlighted,
  query,
  onPick,
  onHover,
}) {
  return (
    <button
      type="button"
      role="option"
      id={`cnf-option-${option.id}`}
      aria-selected={isHighlighted}
      data-index={index}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onPick}
      onMouseEnter={onHover}
      className={[
        "group/opt flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left",
        "transition-colors duration-150 ease-out",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold",
        isHighlighted
          ? "bg-seller-cream shadow-seller-xs"
          : "hover:bg-seller-cream/70",
        "sm:py-3",
      ].join(" ")}
    >
      <span
        aria-hidden="true"
        className={[
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors duration-200",
          isHighlighted
            ? "bg-gradient-to-br from-seller-navy to-seller-navy-light text-seller-gold shadow-[0_4px_10px_rgba(7,29,73,0.18)]"
            : "bg-seller-gold-100 text-seller-gold-700",
        ].join(" ")}
      >
        <i className="bi bi-tag-fill text-sm" />
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold text-seller-text">
          {renderHighlightedName(option.name, query)}
        </span>
        <span className="mt-0.5 block text-[10px] font-medium text-seller-text-light sm:text-[11px]">
          Select this existing category
        </span>
      </span>

      <span
        aria-hidden="true"
        className={[
          "flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors duration-200",
          isHighlighted
            ? "bg-seller-gold-100 text-seller-gold-700 translate-x-0.5"
            : "text-seller-text-faint group-hover/opt:translate-x-0.5 group-hover/opt:text-seller-gold-700",
        ].join(" ")}
      >
        <i className="bi bi-chevron-right text-xs" />
      </span>
    </button>
  );
});

/* =========================================================
   COMPONENT
========================================================= */

const CategoryNameField = memo(function CategoryNameField({
  value = "",
  error = "",
  disabled = false,
  onChange,
  categories = [],
  currentCategoryId = null,
  onSelectCategory,
  maxSuggestions = 8,
  maxLength = MAX_NAME_DEFAULT,
  loading = false,
}) {
  ensureStyles();

  /* ---------------- IDS ---------------- */
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const inputId = `cnf-input-${uid}`;
  const listboxId = `cnf-listbox-${uid}`;
  const helpId = `cnf-help-${uid}`;
  const errorId = `cnf-error-${uid}`;

  /* ---------------- REFS ---------------- */
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const optionRefs = useRef([]);
  const prevErrorRef = useRef("");

  /* ---------------- STATE ---------------- */
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  /* ---------------- DERIVED: normalized list ---------------- */
  const normalizedCategories = useMemo(() => {
    if (!Array.isArray(categories)) return [];
    const byName = new Map();
    for (const raw of categories) {
      const n = normalizeCategory(raw);
      if (!n) continue;
      if (n.isActive === false) continue;
      if (!byName.has(n.normalizedName)) byName.set(n.normalizedName, n);
    }
    return Array.from(byName.values());
  }, [categories]);

  const trimmedValue = String(value ?? "").trim();
  const normalizedSearch = trimmedValue.toLowerCase();
  const charCount = String(value ?? "").length;

  /* ---------------- DERIVED: suggestions ---------------- */
  const suggestions = useMemo(() => {
    const currentId = normalizeId(currentCategoryId);
    const cap = Math.max(1, Number(maxSuggestions) || 8);
    const out = [];
    for (const c of normalizedCategories) {
      if (currentId && normalizeId(c.id) === currentId) continue;
      if (normalizedSearch && !c.normalizedName.includes(normalizedSearch))
        continue;
      out.push(c);
      if (out.length >= cap) break;
    }
    return out;
  }, [
    normalizedCategories,
    normalizedSearch,
    currentCategoryId,
    maxSuggestions,
  ]);

  /* ---------------- DERIVED: field state ---------------- */
  const hasError = Boolean(error);
  const isAtLimit = charCount >= maxLength;
  const isNearLimit = !isAtLimit && charCount / maxLength >= WARN_RATIO;
  const canClear = !disabled && charCount > 0;

  const counterTone =
    hasError || isAtLimit
      ? "text-seller-danger-600"
      : isNearLimit
      ? "text-seller-warning-600"
      : "text-seller-text-light";

  const showDropdown = isOpen && !disabled;
  const isEmptyCategories = !loading && normalizedCategories.length === 0;
  const isLoadingCategories = loading && normalizedCategories.length === 0;

  /* ---------------------------------------------------------
     Will-create vs. matches-existing determination
     If a typed name exactly matches an existing (non-current)
     category → "matches". Otherwise → "will create".
  --------------------------------------------------------- */
  const exactMatch = useMemo(() => {
    if (!normalizedSearch) return null;
    const currentId = normalizeId(currentCategoryId);
    return (
      normalizedCategories.find((c) => {
        if (currentId && normalizeId(c.id) === currentId) return false;
        return c.normalizedName === normalizedSearch;
      }) || null
    );
  }, [normalizedCategories, normalizedSearch, currentCategoryId]);

  const isTyping = charCount > 0;
  const willCreateNew = isTyping && !exactMatch;
  const matchesExisting = Boolean(exactMatch);

  /* ---------------------------------------------------------
     Help-state resolver — drives the footer copy and chip
  --------------------------------------------------------- */
  const helpState = useMemo(() => {
    if (hasError) return "error";
    if (!isTyping) return "idle";
    if (matchesExisting) return "match";
    return "new";
  }, [hasError, isTyping, matchesExisting]);

  /* ---------------- SHAKE ON NEW ERROR (DOM-only) ---------------- */
  useEffect(() => {
    if (!error || error === prevErrorRef.current) return;
    prevErrorRef.current = error;

    const el = containerRef.current;
    if (!el) return;

    el.classList.remove("cnf-shake");
    void el.offsetWidth;
    el.classList.add("cnf-shake");

    const t = window.setTimeout(() => el.classList.remove("cnf-shake"), SHAKE_MS);
    return () => window.clearTimeout(t);
  }, [error]);

  /* ---------------- OUTSIDE POINTER ---------------- */
  useEffect(() => {
    if (!isOpen) return undefined;
    const onPointerDown = (event) => {
      if (containerRef.current?.contains(event.target)) return;
      setIsOpen(false);
      setHighlightedIndex(-1);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen]);

  /* ---------------- SCROLL HIGHLIGHTED INTO VIEW ---------------- */
  useEffect(() => {
    if (highlightedIndex < 0) return;
    const node = optionRefs.current[highlightedIndex];
    node?.scrollIntoView?.({ block: "nearest" });
  }, [highlightedIndex]);

  /* ---------------- HANDLERS ---------------- */
  const closeDropdown = useCallback(() => {
    setIsOpen(false);
    setHighlightedIndex(-1);
  }, []);

  const handleFocus = useCallback(() => {
    if (disabled) return;
    setIsOpen(true);
    setHighlightedIndex(-1);
  }, [disabled]);

  const handleChange = useCallback(
    (event) => {
      if (disabled) return;
      onChange?.(event);
      setIsOpen(true);
      setHighlightedIndex(-1);
    },
    [disabled, onChange]
  );

  const handleClear = useCallback(
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (disabled) return;
      onChange?.({ target: { name: "name", value: "" } });
      inputRef.current?.focus();
      setIsOpen(true);
      setHighlightedIndex(-1);
    },
    [disabled, onChange]
  );

  const handleSelect = useCallback(
    (category) => {
      if (disabled || !category) return;
      if (typeof onSelectCategory === "function") {
        onSelectCategory(category);
      } else {
        onChange?.({ target: { name: "name", value: category.name } });
      }
      setIsOpen(false);
      setHighlightedIndex(-1);
      requestAnimationFrame(() => inputRef.current?.focus());
    },
    [disabled, onSelectCategory, onChange]
  );

  const handleKeyDown = useCallback(
    (event) => {
      if (disabled) return;
      const { key } = event;

      if (key === "ArrowDown") {
        event.preventDefault();
        if (!isOpen) {
          setIsOpen(true);
          setHighlightedIndex(suggestions.length > 0 ? 0 : -1);
          return;
        }
        if (suggestions.length === 0) return;
        setHighlightedIndex((p) =>
          p >= suggestions.length - 1 ? 0 : p + 1
        );
        return;
      }

      if (key === "ArrowUp") {
        event.preventDefault();
        if (!isOpen) {
          setIsOpen(true);
          setHighlightedIndex(
            suggestions.length > 0 ? suggestions.length - 1 : -1
          );
          return;
        }
        if (suggestions.length === 0) return;
        setHighlightedIndex((p) =>
          p <= 0 ? suggestions.length - 1 : p - 1
        );
        return;
      }

      if (key === "Home" && isOpen && suggestions.length > 0) {
        event.preventDefault();
        setHighlightedIndex(0);
        return;
      }

      if (key === "End" && isOpen && suggestions.length > 0) {
        event.preventDefault();
        setHighlightedIndex(suggestions.length - 1);
        return;
      }

      if (key === "Enter") {
        if (!isOpen) return;
        if (highlightedIndex >= 0 && highlightedIndex < suggestions.length) {
          event.preventDefault();
          handleSelect(suggestions[highlightedIndex]);
          return;
        }
        if (suggestions.length === 1) {
          event.preventDefault();
          handleSelect(suggestions[0]);
        }
        return;
      }

      if (key === "Escape") {
        if (isOpen) {
          event.preventDefault();
          closeDropdown();
          inputRef.current?.focus();
        }
      }
    },
    [
      disabled,
      isOpen,
      suggestions,
      highlightedIndex,
      handleSelect,
      closeDropdown,
    ]
  );

  const handleOptionHover = useCallback((index) => {
    setHighlightedIndex((prev) => (prev === index ? prev : index));
  }, []);

  /* ---------------- FIELD TONE ---------------- */
  const fieldTone = hasError
    ? "border-seller-danger-400 bg-seller-danger-50/40 focus:border-seller-danger-500 focus:bg-white focus:shadow-[0_0_0_4px_rgba(239,68,68,0.14)]"
    : showDropdown
    ? "border-seller-gold bg-white shadow-[0_0_0_4px_rgba(212,175,55,0.14)]"
    : "border-seller-border bg-seller-surface-soft hover:border-seller-gold/60 focus:border-seller-gold focus:bg-white focus:shadow-[0_0_0_4px_rgba(212,175,55,0.16)]";

  const describedBy = hasError ? errorId : helpId;

  const activeDescendantId =
    highlightedIndex >= 0 && suggestions[highlightedIndex]
      ? `cnf-option-${suggestions[highlightedIndex].id}`
      : undefined;

  /* =======================================================
     FOOTER CONTENT (message + state chip)
  ======================================================= */
  const footer = (() => {
    if (helpState === "error") {
      return {
        icon: "bi-exclamation-circle-fill",
        tone: "text-seller-danger-600",
        text: error,
      };
    }
    if (helpState === "match") {
      return {
        icon: "bi-check-circle-fill",
        tone: "text-seller-emerald-600",
        text: (
          <>
            Matches an existing category:{" "}
            <strong className="font-extrabold">
              &ldquo;{exactMatch.name}&rdquo;
            </strong>
            . Press Enter to select it.
          </>
        ),
      };
    }
    if (helpState === "new") {
      return {
        icon: "bi-plus-circle-fill",
        tone: "text-seller-gold-700",
        text: (
          <>
            New category name. It&apos;s not in your list yet — it will be
            created when you save.
          </>
        ),
      };
    }
    return {
      icon: "bi-info-circle",
      tone: "text-seller-muted",
      text: (
        <>
          Search an existing category by name, or type a new one — both
          work.
        </>
      ),
    };
  })();

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section
      ref={containerRef}
      className="cnf-enter group/field relative isolate z-[70] overflow-visible rounded-2xl border border-seller-border bg-seller-surface shadow-seller-xs transition-[border-color,box-shadow] duration-200 ease-out hover:border-seller-gold/40 hover:shadow-seller-sm sm:rounded-3xl"
    >
      {/* Top accent */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] overflow-hidden rounded-t-2xl sm:rounded-t-3xl"
      >
        <span className="absolute inset-0 bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-80 transition-opacity duration-200 group-hover/field:opacity-100" />
      </span>

      {/* Ambient glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-24 h-44 w-44 rounded-full bg-seller-gold/10 blur-3xl sm:h-56 sm:w-56"
      />

      <div className="relative p-4 sm:p-5 lg:p-6">
        {/* ---------------- HEADER ---------------- */}
        <div className="flex items-start gap-3 sm:gap-4">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-seller-navy to-seller-navy-light text-seller-gold shadow-[0_6px_16px_rgba(7,29,73,0.22)] transition-transform duration-200 ease-out group-focus-within/field:scale-[1.04] motion-reduce:transform-none sm:h-12 sm:w-12"
          >
            <i className="bi bi-tag-fill text-base sm:text-lg" />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <label
                htmlFor={inputId}
                className="cursor-pointer text-sm font-extrabold tracking-[-0.01em] text-seller-navy sm:text-[15px]"
              >
                Category Name
                <span
                  className="ml-1 text-seller-danger-500"
                  aria-hidden="true"
                >
                  *
                </span>
              </label>

              {/* Dynamic state chip — tells the user what will happen */}
              {isTyping ? (
                <span
                  className={[
                    "cnf-pop inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold",
                    matchesExisting
                      ? "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700"
                      : "border-seller-gold/30 bg-seller-gold-50 text-seller-gold-700",
                  ].join(" ")}
                >
                  <span className="relative flex h-1.5 w-1.5">
                    <span
                      className={[
                        "cnf-dot absolute inset-0 rounded-full",
                        matchesExisting
                          ? "bg-seller-emerald-500"
                          : "bg-seller-gold-500",
                      ].join(" ")}
                    />
                    <span
                      className={[
                        "relative h-1.5 w-1.5 rounded-full",
                        matchesExisting
                          ? "bg-seller-emerald-500"
                          : "bg-seller-gold-500",
                      ].join(" ")}
                    />
                  </span>
                  {matchesExisting ? "Existing" : "New name"}
                </span>
              ) : normalizedCategories.length > 0 ? (
                <span className="cnf-pop inline-flex items-center gap-1 rounded-full border border-seller-gold/25 bg-seller-gold-50 px-2 py-0.5 text-[10px] font-bold text-seller-gold-700">
                  <i className="bi bi-collection-fill text-[10px]" />
                  {normalizedCategories.length} available
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-[11px] leading-5 text-seller-muted sm:text-xs">
              Pick an existing category below, or type a new one to create it.
            </p>
          </div>

          {/* Character counter */}
          <span
            className={`shrink-0 text-[10px] font-bold tabular-nums transition-colors duration-200 sm:text-xs ${counterTone}`}
          >
            {charCount}
            <span className="text-seller-text-faint">/{maxLength}</span>
          </span>
        </div>

        {/* ---------------- INPUT ---------------- */}
        <div className="relative mt-3.5 sm:mt-4">
          <div className="relative">
            {/* Search / plus icon (flips when typing a new name) */}
            <span
              aria-hidden="true"
              className={[
                "pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 sm:left-4",
                matchesExisting
                  ? "text-seller-emerald-600"
                  : willCreateNew
                  ? "text-seller-gold-700"
                  : "text-seller-gold-700",
              ].join(" ")}
            >
              <i
                className={[
                  "text-sm sm:text-base",
                  matchesExisting
                    ? "bi bi-check-circle-fill"
                    : willCreateNew
                    ? "bi bi-plus-circle-fill"
                    : "bi bi-search",
                ].join(" ")}
              />
            </span>

            <input
              ref={inputRef}
              id={inputId}
              name="name"
              type="text"
              value={value ?? ""}
              onChange={handleChange}
              onFocus={handleFocus}
              onKeyDown={handleKeyDown}
              disabled={disabled}
              maxLength={maxLength}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck="false"
              enterKeyHint="search"
              placeholder="Search existing or type a new name"
              aria-invalid={hasError}
              aria-expanded={showDropdown}
              aria-haspopup="listbox"
              aria-autocomplete="list"
              aria-controls={showDropdown ? listboxId : undefined}
              aria-activedescendant={
                showDropdown ? activeDescendantId : undefined
              }
              aria-describedby={describedBy}
              role="combobox"
              className={[
                "block min-h-12 w-full rounded-xl border pl-10 pr-12",
                "text-base font-medium text-seller-text caret-seller-gold outline-none",
                "transition-[border-color,box-shadow,background-color] duration-150 ease-out",
                "placeholder:text-seller-text-faint",
                "disabled:cursor-not-allowed disabled:bg-seller-surface-muted disabled:opacity-70",
                "sm:min-h-[52px] sm:rounded-2xl sm:pl-11 sm:pr-14 sm:text-[15px]",
                fieldTone,
              ].join(" ")}
            />

            {/* Clear */}
            {canClear ? (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear category name"
                className="group/clear absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-seller-surface-muted text-seller-text-light transition-colors duration-150 hover:bg-seller-cream hover:text-seller-gold-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold sm:right-3"
              >
                <i
                  aria-hidden="true"
                  className="bi bi-x-lg text-[11px] transition-transform duration-200 group-hover/clear:rotate-90 motion-reduce:transform-none"
                />
              </button>
            ) : null}
          </div>

          {/* ---------------- DROPDOWN ---------------- */}
          {showDropdown ? (
            <div
              id={listboxId}
              role="listbox"
              aria-label="Category suggestions"
              className="cnf-slide absolute left-0 right-0 top-[calc(100%+8px)] z-[9999] max-h-[min(70dvh,22rem)] overflow-hidden rounded-2xl border border-seller-border bg-seller-surface shadow-[0_20px_55px_rgba(7,21,47,0.18)]"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-3 border-b border-seller-border-light bg-seller-cream/60 px-4 py-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-seller-navy to-seller-navy-light text-seller-gold"
                  >
                    <i className="bi bi-tags-fill text-xs" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-seller-navy sm:text-sm">
                      Existing Categories
                    </p>
                    <p className="text-[10px] font-medium text-seller-muted">
                      {normalizedCategories.length} available
                    </p>
                  </div>
                </div>

                {suggestions.length > 0 ? (
                  <span className="shrink-0 rounded-full border border-seller-gold/25 bg-seller-gold-100 px-2 py-1 text-[10px] font-bold text-seller-gold-700">
                    {suggestions.length} shown
                  </span>
                ) : null}
              </div>

              {/* Results */}
              {suggestions.length > 0 ? (
                <div className="hx-scroll max-h-[min(52dvh,18rem)] overflow-y-auto overscroll-contain p-2 sm:max-h-72">
                  {suggestions.map((option, index) => (
                    <OptionRow
                      key={String(option.id)}
                      option={option}
                      index={index}
                      isHighlighted={index === highlightedIndex}
                      query={normalizedSearch}
                      onPick={() => handleSelect(option)}
                      onHover={() => handleOptionHover(index)}
                    />
                  ))}
                </div>
              ) : (
                <div className="px-5 py-8 text-center">
                  <div
                    aria-hidden="true"
                    className={[
                      "mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border",
                      isTyping && !matchesExisting
                        ? "border-seller-gold/30 bg-seller-gold-50 text-seller-gold-700"
                        : "border-seller-border-light bg-seller-cream text-seller-navy",
                    ].join(" ")}
                  >
                    <i
                      className={[
                        "text-lg",
                        isLoadingCategories
                          ? "bi bi-arrow-repeat animate-spin motion-reduce:animate-none"
                          : isTyping && !matchesExisting
                          ? "bi bi-plus-circle-fill"
                          : isEmptyCategories
                          ? "bi bi-inbox"
                          : "bi bi-search",
                      ].join(" ")}
                    />
                  </div>

                  <p className="mt-3 text-sm font-extrabold text-seller-text">
                    {isLoadingCategories
                      ? "Loading categories…"
                      : isEmptyCategories
                      ? "No categories yet"
                      : isTyping && !matchesExisting
                      ? "Create a new one"
                      : "No matching category"}
                  </p>

                  <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-seller-muted">
                    {isLoadingCategories
                      ? "Please wait while your categories are loaded."
                      : isEmptyCategories
                      ? "You can create the first one by typing a name and saving."
                      : isTyping && !matchesExisting
                      ? (
                          <>
                            &ldquo;{trimmedValue}&rdquo; isn&apos;t in your
                            list yet. Continue typing to keep it, or pick an
                            existing one above.
                          </>
                        )
                      : "Try a different keyword."}
                  </p>
                </div>
              )}

              {/* Keyboard help — desktop only */}
              {suggestions.length > 0 ? (
                <div className="hidden items-center gap-3 border-t border-seller-border-light bg-seller-surface-soft px-4 py-2.5 text-[10px] font-medium text-seller-muted sm:flex">
                  <span className="flex items-center gap-1">
                    <kbd className="rounded border border-seller-border bg-white px-1.5 py-0.5 font-bold shadow-seller-xs">
                      ↑
                    </kbd>
                    <kbd className="rounded border border-seller-border bg-white px-1.5 py-0.5 font-bold shadow-seller-xs">
                      ↓
                    </kbd>
                    Navigate
                  </span>
                  <span className="flex items-center gap-1">
                    <kbd className="rounded border border-seller-border bg-white px-1.5 py-0.5 font-bold shadow-seller-xs">
                      Enter
                    </kbd>
                    Select
                  </span>
                  <span className="flex items-center gap-1">
                    <kbd className="rounded border border-seller-border bg-white px-1.5 py-0.5 font-bold shadow-seller-xs">
                      Esc
                    </kbd>
                    Close
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* ---------------- FOOTER MESSAGE ---------------- */}
        <div className="mt-3">
          <p
            id={hasError ? errorId : helpId}
            role={hasError ? "alert" : undefined}
            aria-live={hasError ? "polite" : undefined}
            className={[
              "flex items-start gap-1.5 text-[11px] leading-5 sm:text-xs",
              hasError ? "font-semibold" : "font-medium",
              footer.tone,
            ].join(" ")}
          >
            <i
              className={`bi ${footer.icon} mt-[3px] shrink-0`}
              aria-hidden="true"
            />
            <span>{footer.text}</span>
          </p>
        </div>
      </div>
    </section>
  );
});

export default CategoryNameField;