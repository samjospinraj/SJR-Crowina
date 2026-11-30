/* =========================================================
   src/dashboards/seller/products/components/addProduct/SearchableSelect.jsx

   SJR CROWNIA
   SMART SEARCHABLE SELECT · v3

   DESIGN
   ---------------------------------------------------------
   Mobile     < 640px
   • 44px+ trigger
   • comfortable touch targets
   • clean compact dropdown
   • no cramped keyboard footer

   Tablet     640–1023px
   • balanced spacing
   • 44px interaction targets
   • optimized dropdown density

   Desktop    1024px+
   • floating command-style dropdown
   • clearer active / selected states

   Large      1536px+
   • visually constrained dropdown
   • avoids oversized controls

   FEATURES
   ---------------------------------------------------------
   • substring search by label
   • ↑ ↓ Home End Enter Escape Tab
   • click / touch outside close
   • loading skeleton
   • informative empty state
   • clear selection
   • role="combobox"
   • aria-activedescendant
   • accessible option semantics
   • meta badge
   • optional description
   • inline SVG icons
   • reduced-motion support
   • restrained Tailwind-style motion
========================================================= */

import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

/* =========================================================
   MOTION
========================================================= */

const MOTION_CSS = `
@keyframes sjr-ss3-dropdown-in {
  from {
    opacity: 0;
    transform: translateY(-6px) scale(.985);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes sjr-ss3-row-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes sjr-ss3-pop {
  0% {
    opacity: 0;
    transform: scale(.7);
  }
  70% {
    transform: scale(1.08);
  }
  100% {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes sjr-ss3-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes sjr-ss3-shake {
  0%, 100% {
    transform: translateX(0);
  }
  20%, 60% {
    transform: translateX(-3px);
  }
  40%, 80% {
    transform: translateX(3px);
  }
}

@keyframes sjr-ss3-skeleton {
  0%, 100% {
    opacity: .45;
  }
  50% {
    opacity: 1;
  }
}

@keyframes sjr-ss3-empty {
  from {
    opacity: 0;
    transform: scale(.96) translateY(4px);
  }
  to {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}

@keyframes sjr-ss3-pulse-ring {
  0% {
    box-shadow: 0 0 0 0 rgba(212, 175, 55, .18);
  }
  70% {
    box-shadow: 0 0 0 6px rgba(212, 175, 55, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(212, 175, 55, 0);
  }
}
`;

const STYLE_ID = "sjr-searchable-select-v3";

function useMotionStyles() {
  useEffect(() => {
    if (typeof document === "undefined") return;

    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = MOTION_CSS;

    document.head.appendChild(style);
  }, []);
}

/* =========================================================
   HELPERS
========================================================= */

const normalize = (value) =>
  String(value ?? "")
    .toLowerCase()
    .trim();

/* =========================================================
   ICONS
========================================================= */

const IconSearch = memo(function IconSearch({ className = "" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  );
});

const IconChevron = memo(function IconChevron({ open = false }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(.2,.9,.2,1)] ${
        open ? "rotate-180" : "rotate-0"
      }`}
    >
      <path d="m5 7.5 5 5 5-5" />
    </svg>
  );
});

const IconCheck = memo(function IconCheck({
  className = "h-3 w-3",
}) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="m4 10.5 3.5 3.5L16 6" />
    </svg>
  );
});

const IconX = memo(function IconX({ className = "h-3.5 w-3.5" }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      aria-hidden="true"
      className={className}
    >
      <path d="m5 5 10 10M15 5 5 15" />
    </svg>
  );
});

const IconSpark = memo(function IconSpark() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-5 w-5"
    >
      <path d="m12 3 1.4 5.1L18 10l-4.6 1.9L12 17l-1.4-5.1L6 10l4.6-1.9L12 3Z" />
      <path d="m19 15 .7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7L19 15Z" />
    </svg>
  );
});

/* =========================================================
   KEYBOARD HINT
========================================================= */

const KeyHint = memo(function KeyHint({ children }) {
  return (
    <span
      className="
        inline-flex min-h-[22px] items-center justify-center
        rounded-md border border-slate-200 bg-white
        px-1.5 text-[0.56rem] font-black uppercase
        tracking-wider text-slate-500
        shadow-[0_1px_1px_rgba(15,23,42,.04)]
      "
    >
      {children}
    </span>
  );
});

/* =========================================================
   OPTION ITEM
========================================================= */

const OptionItem = memo(function OptionItem({
  option,
  index,
  isSelected,
  isActive,
  onSelect,
  onHover,
}) {
  const {
    label,
    meta,
    description,
  } = option;

  return (
    <li
      id={`ss-opt-${index}`}
      data-index={index}
      role="option"
      aria-selected={isSelected}
      onMouseEnter={() => onHover(index)}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => onSelect(option)}
      style={{
        animationDelay: `${Math.min(index, 12) * 18}ms`,
      }}
      className={`
        group/option relative flex min-h-[44px]
        cursor-pointer items-center gap-2.5
        px-3 py-2.5
        text-[0.82rem]
        outline-none
        transition-all duration-150
        animate-[sjr-ss3-row-in_.22s_ease-out_both]
        motion-reduce:animate-none

        sm:min-h-[44px]
        sm:px-3.5
        sm:py-2.5
        sm:text-[0.86rem]

        ${
          isActive
            ? "bg-seller-gold-50/70"
            : "bg-white hover:bg-slate-50"
        }
      `}
    >
      {/* active indicator */}
      <span
        aria-hidden="true"
        className={`
          absolute left-0 top-1/2 h-7 w-0.5
          -translate-y-1/2 rounded-r-full
          bg-seller-gold-500
          transition-opacity duration-150
          ${isActive ? "opacity-100" : "opacity-0"}
        `}
      />

      {/* selection marker */}
      <span
        aria-hidden="true"
        className={`
          grid h-5 w-5 shrink-0 place-items-center
          rounded-full border
          transition-all duration-200

          ${
            isSelected
              ? `
                border-seller-gold-500
                bg-gradient-to-br
                from-seller-gold-400
                to-seller-gold-600
                text-seller-navy-deep
                shadow-[0_4px_12px_-5px_rgba(202,138,4,.85)]
                animate-[sjr-ss3-pop_.3s_ease-out_both]
              `
              : isActive
              ? `
                border-seller-gold-300
                bg-seller-gold-100
                text-seller-gold-deep
              `
              : `
                border-slate-200
                bg-slate-50
                text-transparent
                group-hover/option:border-seller-gold-300
                group-hover/option:bg-seller-gold-50
              `
          }
        `}
      >
        {isSelected && <IconCheck className="h-3 w-3" />}
      </span>

      {/* label + description */}
      <span className="min-w-0 flex-1">
        <span
          className={`
            block truncate
            ${
              isSelected
                ? "font-extrabold text-seller-navy-deep"
                : "font-semibold text-slate-700"
            }
          `}
        >
          {label}
        </span>

        {description && (
          <span
            className="
              mt-0.5 block truncate
              text-[0.65rem] font-medium
              leading-4 text-slate-400
            "
          >
            {description}
          </span>
        )}
      </span>

      {/* meta */}
      {meta && (
        <span
          className="
            hidden shrink-0
            rounded-full border border-slate-200
            bg-slate-50 px-2 py-1
            text-[0.57rem] font-black
            uppercase tracking-wider
            text-slate-500
            sm:inline-flex
          "
        >
          {meta}
        </span>
      )}
    </li>
  );
});

/* =========================================================
   LOADING SKELETON
========================================================= */

const LoadingRow = memo(function LoadingRow({ delay = 0 }) {
  return (
    <li
      role="presentation"
      style={{
        animationDelay: `${delay}ms`,
      }}
      className="
        flex min-h-[44px]
        items-center gap-2.5
        px-3 py-2.5
        animate-[sjr-ss3-skeleton_1.4s_ease-in-out_infinite]
        motion-reduce:animate-none
      "
    >
      <span className="h-5 w-5 shrink-0 rounded-full bg-slate-200" />

      <span className="h-3 flex-1 rounded-full bg-slate-200" />

      <span className="hidden h-5 w-12 shrink-0 rounded-full bg-slate-200 sm:block" />
    </li>
  );
});

/* =========================================================
   EMPTY STATE
========================================================= */

const EmptyState = memo(function EmptyState({
  query,
  emptyText,
}) {
  return (
    <li
      role="presentation"
      className="
        px-4 py-8
        text-center
        animate-[sjr-ss3-empty_.28s_ease-out_both]
        motion-reduce:animate-none
      "
    >
      <div
        className="
          mx-auto grid h-11 w-11
          place-items-center
          rounded-2xl
          border border-slate-200
          bg-slate-50
          text-slate-400
        "
      >
        {query ? (
          <IconSearch className="h-5 w-5" />
        ) : (
          <IconSpark />
        )}
      </div>

      <p className="mt-3 text-[0.78rem] font-extrabold text-slate-700">
        {query
          ? `No match for "${query}"`
          : emptyText}
      </p>

      {query ? (
        <p className="mt-1 text-[0.68rem] font-medium text-slate-400">
          Try a different keyword or clear the search.
        </p>
      ) : (
        <p className="mt-1 text-[0.68rem] font-medium text-slate-400">
          There are currently no options to select.
        </p>
      )}
    </li>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function SearchableSelect({
  value = "",
  onChange,
  options = [],
  placeholder = "Select…",
  searchPlaceholder = "Type to search…",
  disabled = false,
  loading = false,
  error = false,
  emptyText = "No options available",
  clearable = true,
  className = "",
  maxHeight = 288,
  id: idProp,
}) {
  useMotionStyles();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);

  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const reactId = useId();

  const idBase =
    idProp ||
    `ss-${reactId.replace(/[:]/g, "")}`;

  const buttonId = `${idBase}-btn`;
  const listboxId = `${idBase}-listbox`;
  const inputId = `${idBase}-input`;

  /* =======================================================
     NORMALISE OPTIONS
  ======================================================= */

  const items = useMemo(() => {
    const source = Array.isArray(options)
      ? options
      : [];

    return source
      .map((option) => {
        if (option == null) {
          return null;
        }

        if (typeof option === "string") {
          return {
            value: option,
            label: option,
            meta: undefined,
            description: undefined,
          };
        }

        if (
          option.value === undefined ||
          option.value === null
        ) {
          return null;
        }

        return {
          value: option.value,
          label:
            option.label ??
            String(option.value),
          meta: option.meta,
          description: option.description,
        };
      })
      .filter(Boolean);
  }, [options]);

  /* =======================================================
     SEARCH
  ======================================================= */

  const filtered = useMemo(() => {
    const q = normalize(query);

    if (!q) {
      return items;
    }

    return items.filter((option) =>
      normalize(option.label).includes(q)
    );
  }, [items, query]);

  /* =======================================================
     SELECTED
  ======================================================= */

  const selected = useMemo(
    () =>
      items.find(
        (option) =>
          String(option.value) ===
          String(value)
      ) || null,
    [items, value]
  );

  /* =======================================================
     OUTSIDE CLICK / TOUCH
  ======================================================= */

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const handlePointerDown = (event) => {
      if (
        !wrapRef.current?.contains(
          event.target
        )
      ) {
        setOpen(false);
        setQuery("");
      }
    };

    document.addEventListener(
      "mousedown",
      handlePointerDown
    );

    document.addEventListener(
      "touchstart",
      handlePointerDown,
      { passive: true }
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handlePointerDown
      );

      document.removeEventListener(
        "touchstart",
        handlePointerDown
      );
    };
  }, [open]);

  /* =======================================================
     SEARCH FOCUS
  ======================================================= */

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 35);

    return () => {
      window.clearTimeout(timer);
    };
  }, [open]);

  /* =======================================================
     HIGHLIGHT RESET
  ======================================================= */

  useEffect(() => {
    if (!open) {
      return;
    }

    const selectedIndex =
      filtered.findIndex(
        (option) =>
          String(option.value) ===
          String(value)
      );

    setHighlight(
      selectedIndex >= 0
        ? selectedIndex
        : 0
    );
  }, [open, filtered, value]);

  /* =======================================================
     AUTO SCROLL ACTIVE OPTION
  ======================================================= */

  useEffect(() => {
    if (!open || !listRef.current) {
      return;
    }

    const node =
      listRef.current.querySelector(
        `[data-index="${highlight}"]`
      );

    if (
      node &&
      typeof node.scrollIntoView === "function"
    ) {
      try {
        node.scrollIntoView({
          block: "nearest",
        });
      } catch {
        // Older browsers.
      }
    }
  }, [highlight, open]);

  /* =======================================================
     COMMIT
  ======================================================= */

  const commit = useCallback(
    (option) => {
      if (!option) {
        return;
      }

      onChange?.(
        option.value,
        option
      );

      setOpen(false);
      setQuery("");
    },
    [onChange]
  );

  const handleSelect = useCallback(
    (option) => {
      commit(option);
    },
    [commit]
  );

  const handleHover = useCallback(
    (index) => {
      setHighlight(index);
    },
    []
  );

  /* =======================================================
     CLEAR SELECTION
  ======================================================= */

  const clear = useCallback(
    (event) => {
      event.stopPropagation();

      onChange?.("", null);

      setQuery("");

      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 0);
    },
    [onChange]
  );

  /* =======================================================
     KEYBOARD
  ======================================================= */

  const onKeyDown = useCallback(
    (event) => {
      if (disabled || loading) {
        return;
      }

      switch (event.key) {
        case "ArrowDown": {
          event.preventDefault();

          if (!open) {
            setOpen(true);
            return;
          }

          setHighlight((current) =>
            Math.min(
              current + 1,
              Math.max(
                0,
                filtered.length - 1
              )
            )
          );

          break;
        }

        case "ArrowUp": {
          event.preventDefault();

          if (!open) {
            setOpen(true);
            return;
          }

          setHighlight((current) =>
            Math.max(
              current - 1,
              0
            )
          );

          break;
        }

        case "Home": {
          if (!open) {
            return;
          }

          event.preventDefault();

          setHighlight(0);

          break;
        }

        case "End": {
          if (!open) {
            return;
          }

          event.preventDefault();

          setHighlight(
            Math.max(
              0,
              filtered.length - 1
            )
          );

          break;
        }

        case "Enter": {
          event.preventDefault();

          if (!open) {
            setOpen(true);
            return;
          }

          commit(filtered[highlight]);

          break;
        }

        case "Escape": {
          event.preventDefault();

          setOpen(false);
          setQuery("");

          break;
        }

        case "Tab": {
          if (open) {
            setOpen(false);
            setQuery("");
          }

          break;
        }

        default:
          break;
      }
    },
    [
      disabled,
      loading,
      open,
      filtered,
      highlight,
      commit,
    ]
  );

  /* =======================================================
     DERIVED UI
  ======================================================= */

  const showClear =
    clearable &&
    !!selected &&
    !disabled &&
    !loading;

  const total = filtered.length;

  const activeDescendant =
    open && total > 0
      ? `ss-opt-${highlight}`
      : undefined;

  const showSkeleton =
    loading &&
    items.length === 0 &&
    open;

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div
      ref={wrapRef}
      className={`
        relative w-full
        ${className}
      `}
    >
      {/* ===================================================
          TRIGGER
      =================================================== */}

      <button
        id={buttonId}
        type="button"
        disabled={disabled || loading}
        onClick={() => {
          if (disabled || loading) {
            return;
          }

          setOpen((current) => !current);
        }}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={
          activeDescendant
        }
        className={`
          group/trigger
          flex min-h-[46px] w-full
          items-center gap-2.5
          rounded-xl border
          bg-white
          px-3 py-2.5
          text-left
          text-[0.84rem]
          shadow-[0_1px_2px_rgba(15,23,42,.04)]
          outline-none
          transition-all duration-200

          sm:min-h-[44px]
          sm:px-3.5
          sm:text-[0.87rem]

          focus-visible:ring-4
          focus-visible:ring-seller-gold-400/20

          ${
            error
              ? `
                border-rose-400
                bg-rose-50/30
                focus-visible:border-rose-400
                animate-[sjr-ss3-shake_.3s_ease-in-out]
                motion-reduce:animate-none
              `
              : open
              ? `
                border-seller-gold-400
                bg-white
                ring-4
                ring-seller-gold-400/15
              `
              : `
                border-slate-200
                hover:border-seller-gold-300
                hover:bg-seller-gold-50/20
                focus-visible:border-seller-gold-400
              `
          }

          ${
            disabled || loading
              ? "cursor-not-allowed opacity-60"
              : "cursor-pointer"
          }
        `}
      >
        {/* loading */}
        {loading && (
          <span
            aria-hidden="true"
            className="
              h-4 w-4 shrink-0
              animate-[sjr-ss3-spin_.8s_linear_infinite]
              rounded-full
              border-2
              border-seller-gold-200
              border-t-seller-gold-600
              motion-reduce:animate-none
            "
          />
        )}

        {/* selected marker */}
        {selected && !loading && (
          <span
            aria-hidden="true"
            className="
              grid h-5 w-5 shrink-0
              place-items-center
              rounded-full
              bg-gradient-to-br
              from-seller-gold-400
              to-seller-gold-600
              text-seller-navy-deep
              shadow-[0_4px_10px_-4px_rgba(202,138,4,.8)]
            "
          >
            <IconCheck className="h-3 w-3" />
          </span>
        )}

        {/* label */}
        <span
          className={`
            min-w-0 flex-1 truncate
            ${
              selected
                ? "font-bold text-slate-800"
                : "font-medium text-slate-400"
            }
          `}
        >
          {selected
            ? selected.label
            : loading
            ? "Loading…"
            : placeholder}
        </span>

        {/* count */}
        {!open &&
          !selected &&
          !loading &&
          items.length > 0 && (
            <span
              className="
                hidden shrink-0
                rounded-full
                border border-slate-200
                bg-slate-50
                px-2 py-1
                text-[0.57rem]
                font-black
                tabular-nums
                text-slate-500
                sm:inline-flex
              "
            >
              {items.length}
            </span>
          )}

        {/* clear */}
        {showClear && (
          <button
            type="button"
            aria-label="Clear selection"
            onClick={clear}
            onMouseDown={(event) =>
              event.preventDefault()
            }
            className="
              grid h-7 w-7 shrink-0
              place-items-center
              rounded-lg
              bg-slate-100
              text-slate-500
              outline-none
              transition-all duration-150
              hover:bg-rose-100
              hover:text-rose-600
              focus-visible:ring-2
              focus-visible:ring-rose-400/30
              active:scale-95
            "
          >
            <IconX />
          </button>
        )}

        {/* chevron */}
        <span
          aria-hidden="true"
          className={`
            shrink-0
            transition-colors duration-200
            ${
              open
                ? "text-seller-gold-deep"
                : "text-slate-400"
            }
          `}
        >
          <IconChevron open={open} />
        </span>
      </button>

      {/* ===================================================
          DROPDOWN
      =================================================== */}

      {open && (
        <div
          role="listbox"
          id={listboxId}
          aria-labelledby={buttonId}
          className="
            absolute
            left-0 right-0
            z-50
            mt-2
            overflow-hidden
            rounded-2xl
            border
            border-slate-200
            bg-white
            shadow-[0_24px_60px_-24px_rgba(15,23,42,.38)]
            animate-[sjr-ss3-dropdown-in_.22s_cubic-bezier(.2,.9,.2,1)_both]
            motion-reduce:animate-none

            2xl:max-w-[720px]
          "
        >
          {/* =================================================
              SEARCH HEADER
          ================================================= */}

          <div
            className="
              border-b
              border-slate-100
              bg-gradient-to-br
              from-white
              via-white
              to-seller-gold-50/40
              p-2.5

              sm:p-3
            "
          >
            <div
              className="
                flex
                items-center
                gap-2
                rounded-xl
                border
                border-slate-200
                bg-white
                px-3
                shadow-[0_1px_2px_rgba(15,23,42,.03)]
                transition-all duration-200

                focus-within:border-seller-gold-400
                focus-within:ring-3
                focus-within:ring-seller-gold-400/15
              "
            >
              <IconSearch
                className="
                  h-4 w-4 shrink-0
                  text-seller-gold-deep
                "
              />

              <input
                ref={inputRef}
                id={inputId}
                type="text"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setHighlight(0);
                }}
                onKeyDown={onKeyDown}
                placeholder={searchPlaceholder}
                autoComplete="off"
                spellCheck={false}
                aria-label="Search options"
                className="
                  min-h-[42px]
                  min-w-0
                  flex-1
                  bg-transparent
                  py-2
                  text-[0.82rem]
                  font-medium
                  text-slate-800
                  outline-none
                  placeholder:text-slate-400

                  sm:text-[0.86rem]
                "
              />

              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery("");
                    setHighlight(0);
                    inputRef.current?.focus();
                  }}
                  className="
                    grid h-7 w-7 shrink-0
                    place-items-center
                    rounded-lg
                    text-slate-400
                    outline-none
                    transition-all duration-150
                    hover:bg-slate-100
                    hover:text-slate-700
                    focus-visible:ring-2
                    focus-visible:ring-seller-gold-400/30
                    active:scale-95
                  "
                >
                  <IconX />
                </button>
              )}
            </div>

            {/* search status */}
            <div
              className="
                mt-2
                flex
                items-center
                justify-between
                gap-2
                px-1
              "
            >
              <span
                className="
                  text-[0.62rem]
                  font-semibold
                  text-slate-400
                "
              >
                {query
                  ? "Filtered results"
                  : "Available options"}
              </span>

              <span
                className="
                  rounded-full
                  bg-slate-100
                  px-2
                  py-0.5
                  text-[0.58rem]
                  font-black
                  tabular-nums
                  text-slate-500
                "
              >
                {loading && items.length === 0
                  ? "Loading"
                  : total}
              </span>
            </div>
          </div>

          {/* =================================================
              OPTIONS
          ================================================= */}

          <ul
            ref={listRef}
            className="
              overflow-y-auto
              overscroll-contain
              py-1

              [scrollbar-width:thin]
              [&::-webkit-scrollbar]:w-1.5
              [&::-webkit-scrollbar-thumb]:rounded-full
              [&::-webkit-scrollbar-thumb]:bg-slate-200
              [&::-webkit-scrollbar-thumb:hover]:bg-slate-300
            "
            style={{
              maxHeight,
            }}
          >
            {showSkeleton ? (
              <>
                <LoadingRow delay={0} />
                <LoadingRow delay={70} />
                <LoadingRow delay={140} />
                <LoadingRow delay={210} />
              </>
            ) : total === 0 ? (
              <EmptyState
                query={query}
                emptyText={emptyText}
              />
            ) : (
              filtered.map(
                (option, index) => (
                  <OptionItem
                    key={String(option.value)}
                    option={option}
                    index={index}
                    isSelected={
                      String(option.value) ===
                      String(value)
                    }
                    isActive={
                      index === highlight
                    }
                    onSelect={handleSelect}
                    onHover={handleHover}
                  />
                )
              )
            )}
          </ul>

          {/* =================================================
              FOOTER
          ================================================= */}

          <div
            className="
              border-t
              border-slate-100
              bg-slate-50/80
              px-3
              py-2
            "
          >
            {/* mobile */}
            <div
              className="
                flex
                items-center
                justify-between
                gap-2
                text-[0.61rem]
                font-semibold
                text-slate-500
                sm:hidden
              "
            >
              <span className="tabular-nums">
                {loading &&
                items.length === 0
                  ? "Loading…"
                  : `${total} ${
                      total === 1
                        ? "option"
                        : "options"
                    }`}
              </span>

              <span className="text-slate-400">
                Swipe or tap to select
              </span>
            </div>

            {/* tablet / desktop */}
            <div
              className="
                hidden
                items-center
                justify-between
                gap-3
                sm:flex
              "
            >
              <span
                className="
                  text-[0.61rem]
                  font-semibold
                  tabular-nums
                  text-slate-500
                "
              >
                {loading &&
                items.length === 0
                  ? "Loading…"
                  : `${total} ${
                      total === 1
                        ? "option"
                        : "options"
                    }`}
              </span>

              <div
                className="
                  flex
                  items-center
                  gap-1.5
                  text-[0.58rem]
                  font-semibold
                  text-slate-400
                "
              >
                <KeyHint>↑↓</KeyHint>
                <span>navigate</span>

                <span aria-hidden="true">
                  ·
                </span>

                <KeyHint>Enter</KeyHint>
                <span>select</span>

                <span aria-hidden="true">
                  ·
                </span>

                <KeyHint>Esc</KeyHint>
                <span>close</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}