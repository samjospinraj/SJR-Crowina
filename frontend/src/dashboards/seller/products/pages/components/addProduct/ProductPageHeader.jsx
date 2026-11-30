import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/* =========================================================
   SJR CROWNIA
   PRODUCT PAGE HEADER
   ---------------------------------------------------------
   Sticky header for the seller's "Add / Edit Product" page.

   SHOWS
     • Back button + breadcrumbs
     • Product title (editable inline in create mode)
     • Status badge (DRAFT / PENDING / ACTIVE / INACTIVE / REJECTED)
     • SKU / product ID quick reference
     • Save status chip + last-updated timestamp
     • Live preview + share shortcuts
     • Overflow menu on mobile (bottom sheet)

   DESIGN
     • Light mode only
     • Sticky with backdrop blur on scroll
     • Title truncates gracefully on small screens
     • Reduced-motion aware, GPU-friendly transitions
========================================================= */

/* =========================================================
   STATUS REGISTRY
   ---------------------------------------------------------
   Mirrors the backend PRODUCT_STATUSES set.
========================================================= */
const STATUS_META = Object.freeze({
  DRAFT: {
    label: "Draft",
    icon: "📝",
    tone: "border-slate-200 bg-slate-50 text-slate-600",
    dot: "bg-slate-400",
    accent: "from-slate-400 to-slate-500",
    hint: "Only you can see this. Submit when ready.",
  },
  PENDING: {
    label: "Pending review",
    icon: "⏳",
    tone: "border-amber-200 bg-amber-50 text-amber-700",
    dot: "bg-amber-500",
    accent: "from-amber-400 to-amber-500",
    hint: "Under marketplace review.",
  },
  ACTIVE: {
    label: "Active",
    icon: "✓",
    tone: "border-emerald-200 bg-emerald-50 text-emerald-700",
    dot: "bg-emerald-500",
    accent: "from-emerald-400 to-emerald-500",
    hint: "Live and visible to buyers.",
  },
  INACTIVE: {
    label: "Inactive",
    icon: "⏸",
    tone: "border-slate-200 bg-slate-50 text-slate-500",
    dot: "bg-slate-400",
    accent: "from-slate-300 to-slate-400",
    hint: "Hidden from the storefront.",
  },
  REJECTED: {
    label: "Rejected",
    icon: "!",
    tone: "border-rose-200 bg-rose-50 text-rose-700",
    dot: "bg-rose-500",
    accent: "from-rose-400 to-rose-500",
    hint: "Fix the flagged issues and resubmit.",
  },
});

/* =========================================================
   MOTION CSS
========================================================= */
const MOTION_CSS = `
@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
@keyframes ph-fade-up{from{opacity:0;transform:translate3d(0,8px,0)}to{opacity:1;transform:translate3d(0,0,0)}}
@keyframes ph-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.06)}100%{opacity:1;transform:scale(1)}}
@keyframes ph-ribbon{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes ph-shimmer{100%{transform:translateX(100%)}}
@keyframes ph-backdrop{from{opacity:0}to{opacity:1}}
@keyframes ph-sheet-up{from{opacity:0;transform:translate3d(0,100%,0)}to{opacity:1;transform:translate3d(0,0,0)}}
@keyframes ph-slide-in{from{opacity:0;transform:translate3d(-6px,0,0)}to{opacity:1;transform:translate3d(0,0,0)}}
.ph-fade-up{animation:ph-fade-up .4s cubic-bezier(.16,1,.3,1) both}
.ph-pop{animation:ph-pop .22s cubic-bezier(.16,1,.3,1) both}
.ph-slide-in{animation:ph-slide-in .28s cubic-bezier(.16,1,.3,1) both}
.ph-backdrop{animation:ph-backdrop .2s ease-out both}
.ph-sheet-up{animation:ph-sheet-up .32s cubic-bezier(.22,1,.36,1) both}
`;

const STYLE_ID = "sjr-product-page-header-v1";
let styleInjected = false;

function useHeaderStyles() {
  useEffect(() => {
    if (styleInjected || typeof document === "undefined") return undefined;
    if (document.getElementById(STYLE_ID)) {
      styleInjected = true;
      return undefined;
    }
    const el = document.createElement("style");
    el.id = STYLE_ID;
    el.textContent = MOTION_CSS;
    document.head.appendChild(el);
    styleInjected = true;
    return undefined;
  }, []);
}

/* =========================================================
   UTILITIES
========================================================= */
const cx = (...a) => a.filter(Boolean).join(" ");

const formatRelative = (ts) => {
  if (!ts) return "";
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(ts).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
};

const truncateMiddle = (s, head = 6, tail = 4) => {
  if (!s || typeof s !== "string") return "";
  if (s.length <= head + tail + 1) return s;
  return `${s.slice(0, head)}…${s.slice(-tail)}`;
};

/* =========================================================
   ICONS
========================================================= */
const IconBack = (p) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...p}
  >
    <path d="M11 5l-5 5 5 5" />
  </svg>
);

const IconChevron = (p) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...p}
  >
    <path d="M6 8l4 4 4-4" />
  </svg>
);

const IconCheck = (p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path
      fillRule="evenodd"
      d="M16.7 5.3a1 1 0 010 1.4l-7.5 7.5a1 1 0 01-1.4 0l-3.5-3.5a1 1 0 011.4-1.4l2.8 2.8 6.8-6.8a1 1 0 011.4 0z"
      clipRule="evenodd"
    />
  </svg>
);

const IconAlert = (p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path
      fillRule="evenodd"
      d="M10 18a8 8 0 100-16 8 8 0 000 16zm0-13a1 1 0 011 1v4a1 1 0 11-2 0V6a1 1 0 011-1zm0 9a1.25 1.25 0 100-2.5A1.25 1.25 0 0010 14z"
      clipRule="evenodd"
    />
  </svg>
);

const IconEye = (p) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...p}
  >
    <path d="M2 10s3-6 8-6 8 6 8 6-3 6-8 6-8-6-8-6z" />
    <circle cx="10" cy="10" r="2.5" />
  </svg>
);

const IconShare = (p) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...p}
  >
    <circle cx="15" cy="5" r="2.5" />
    <circle cx="5" cy="10" r="2.5" />
    <circle cx="15" cy="15" r="2.5" />
    <path d="M7.2 8.8l5.6-2.6M7.2 11.2l5.6 2.6" />
  </svg>
);

const IconMore = (p) => (
  <svg
    viewBox="0 0 20 20"
    fill="currentColor"
    aria-hidden="true"
    {...p}
  >
    <circle cx="4" cy="10" r="1.6" />
    <circle cx="10" cy="10" r="1.6" />
    <circle cx="16" cy="10" r="1.6" />
  </svg>
);

const IconCopy = (p) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...p}
  >
    <rect x="7" y="7" width="10" height="10" rx="2" />
    <path d="M13 7V5a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2" />
  </svg>
);

const IconExternal = (p) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...p}
  >
    <path d="M11 4h5v5M16 4l-7 7M13 11v4a1 1 0 01-1 1H5a1 1 0 01-1-1V8a1 1 0 011-1h4" />
  </svg>
);

const IconCloud = (p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M7 18a5 5 0 01-.9-9.94A6 6 0 0117.7 8.2 4.5 4.5 0 0117.5 18H7z" />
  </svg>
);

/* =========================================================
   STATUS BADGE
========================================================= */
const StatusBadge = memo(function StatusBadge({ status = "DRAFT", className = "" }) {
  const meta = STATUS_META[status] || STATUS_META.DRAFT;

  return (
    <span
      role="status"
      className={cx(
        "ph-pop inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.62rem] font-black uppercase tracking-[0.06em]",
        meta.tone,
        className
      )}
      title={meta.hint}
    >
      <span
        aria-hidden="true"
        className={cx("h-1.5 w-1.5 rounded-full", meta.dot)}
      />
      <span>{meta.label}</span>
    </span>
  );
});

/* =========================================================
   SAVE CHIP
   ---------------------------------------------------------
   states: 'idle' | 'saving' | 'saved' | 'unsaved' | 'error'
========================================================= */
const SaveChip = memo(function SaveChip({ status, lastSavedAt }) {
  const [, tick] = useState(0);

  useEffect(() => {
    if (status !== "saved") return undefined;
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, [status]);

  const map = {
    idle: {
      icon: <IconCloud className="h-3.5 w-3.5" />,
      label: "All changes saved",
      tone: "border-slate-200 bg-slate-50 text-slate-500",
    },
    saving: {
      icon: (
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-seller-gold-300 border-t-seller-gold-600" />
      ),
      label: "Saving…",
      tone: "border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep",
    },
    saved: {
      icon: <IconCheck className="h-3.5 w-3.5" />,
      label: lastSavedAt ? `Saved ${formatRelative(lastSavedAt)}` : "Saved",
      tone: "border-emerald-200 bg-emerald-50 text-emerald-700",
    },
    unsaved: {
      icon: (
        <span className="h-2 w-2 rounded-full bg-amber-500 motion-safe:animate-pulse" />
      ),
      label: "Unsaved changes",
      tone: "border-amber-200 bg-amber-50 text-amber-700",
    },
    error: {
      icon: <IconAlert className="h-3.5 w-3.5" />,
      label: "Save failed",
      tone: "border-rose-200 bg-rose-50 text-rose-700",
    },
  };

  const cfg = map[status] || map.idle;

  return (
    <span
      role="status"
      aria-live="polite"
      className={cx(
        "ph-pop hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.62rem] font-black tracking-tight sm:inline-flex",
        cfg.tone
      )}
    >
      <span aria-hidden="true">{cfg.icon}</span>
      <span className="truncate">{cfg.label}</span>
    </span>
  );
});

/* =========================================================
   ICON BUTTON
========================================================= */
const IconButton = memo(function IconButton({
  label,
  icon,
  onClick,
  disabled,
  tone = "slate",
  className = "",
}) {
  const tones = {
    slate:
      "border-slate-200 bg-white text-slate-600 hover:border-seller-gold-300 hover:text-seller-gold-deep",
    rose:
      "border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600",
    gold:
      "border-seller-gold-300 bg-seller-gold-50 text-seller-gold-deep hover:border-seller-gold-400 hover:bg-seller-gold-100",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cx(
        "grid h-9 w-9 shrink-0 place-items-center rounded-xl border transition-all duration-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50",
        tones[tone] || tones.slate,
        className
      )}
    >
      {icon}
    </button>
  );
});

/* =========================================================
   BREADCRUMBS
========================================================= */
const Breadcrumbs = memo(function Breadcrumbs({ items = [], onNavigate }) {
  if (items.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1 text-[0.66rem] font-bold">
        {items.map((item, i) => {
          const isLast = i === items.length - 1;
          return (
            <li
              key={`${item.label}-${i}`}
              className={cx(
                "flex min-w-0 items-center gap-1",
                i > 0 && "ph-slide-in"
              )}
              style={{ animationDelay: `${i * 30}ms` }}
            >
              {i > 0 && (
                <span
                  aria-hidden="true"
                  className="shrink-0 text-slate-300"
                >
                  /
                </span>
              )}
              {isLast || !item.onClick ? (
                <span
                  className={cx(
                    "truncate",
                    isLast
                      ? "text-slate-700"
                      : "text-slate-400"
                  )}
                  aria-current={isLast ? "page" : undefined}
                >
                  {item.label}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => (item.onClick || onNavigate)?.(item)}
                  className="truncate text-slate-400 transition hover:text-seller-gold-deep hover:underline"
                >
                  {item.label}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
});

/* =========================================================
   ID PILL
========================================================= */
const IdPill = memo(function IdPill({ label, value, onCopy }) {
  const [copied, setCopied] = useState(false);

  const handle = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopy?.(value);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard unavailable */
    }
  };

  if (!value) return null;

  return (
    <button
      type="button"
      onClick={handle}
      aria-label={`Copy ${label}`}
      className="ph-slide-in group inline-flex max-w-[10rem] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[0.62rem] font-bold text-slate-500 transition hover:border-seller-gold-300 hover:text-seller-gold-deep"
    >
      <span className="shrink-0 font-black uppercase tracking-wider text-slate-400">
        {label}
      </span>
      <span className="truncate font-mono">{truncateMiddle(value)}</span>
      <span aria-hidden="true" className="shrink-0 text-slate-400 transition group-hover:text-seller-gold-deep">
        {copied ? <IconCheck className="h-3 w-3" /> : <IconCopy className="h-3 w-3" />}
      </span>
    </button>
  );
});

/* =========================================================
   MOBILE SHEET
========================================================= */
const MobileSheet = memo(function MobileSheet({
  open,
  onClose,
  actions = [],
}) {
  useEffect(() => {
    if (!open || typeof document === "undefined") return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center p-2 sm:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Product actions"
    >
      <div
        className="ph-backdrop absolute inset-0 bg-slate-950/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="ph-sheet-up relative flex w-full flex-col overflow-hidden rounded-[1.5rem] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <p className="text-[0.78rem] font-black tracking-tight text-slate-900">
            Actions
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 active:scale-90"
          >
            <span className="text-base leading-none">×</span>
          </button>
        </div>
        <div className="space-y-1.5 px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {actions.map((a, i) => (
            <button
              key={a.label}
              type="button"
              disabled={a.disabled}
              onClick={() => {
                a.onClick?.();
                onClose?.();
              }}
              style={{ animationDelay: `${i * 30}ms` }}
              className={cx(
                "ph-slide-in flex w-full items-center gap-3 rounded-2xl border px-3 py-3 text-left transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
                a.danger
                  ? "border-rose-200 bg-rose-50/50 hover:border-rose-300"
                  : "border-slate-200 bg-white hover:border-seller-gold-300"
              )}
            >
              <span
                aria-hidden="true"
                className={cx(
                  "grid h-9 w-9 shrink-0 place-items-center rounded-xl ring-1 ring-inset",
                  a.tone ||
                    (a.danger
                      ? "bg-rose-100 text-rose-700 ring-rose-200"
                      : "bg-slate-100 text-slate-600 ring-slate-200")
                )}
              >
                {a.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={cx(
                    "block truncate text-[0.82rem] font-black",
                    a.danger ? "text-rose-700" : "text-slate-900"
                  )}
                >
                  {a.label}
                </span>
                {a.hint && (
                  <span
                    className={cx(
                      "mt-0.5 block truncate text-[0.68rem] font-medium",
                      a.danger ? "text-rose-600/80" : "text-slate-500"
                    )}
                  >
                    {a.hint}
                  </span>
                )}
              </span>
              <span
                aria-hidden="true"
                className={cx(
                  "shrink-0 text-lg leading-none",
                  a.danger ? "text-rose-300" : "text-slate-300"
                )}
              >
                ›
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
   ========================================================= */
export default function ProductPageHeader({
  /* Identity */
  title = "New product",
  editableTitle = false,
  onTitleChange,
  productId,
  sku,

  /* Meta */
  status = "DRAFT",
  sellerName = "Seller",
  lastUpdatedAt,
  saveStatus = "idle",
  lastSavedAt,

  /* Breadcrumbs */
  breadcrumbs,

  /* Actions */
  onBack,
  onPreview,
  onShare,
  onCopyLink,
  onViewLive,

  /* Custom menu entries */
  extraActions = [],

  /* Options */
  sticky = true,
  previewDisabled = false,
  disabled = false,
  subtitle,

  className = "",
}) {
  useHeaderStyles();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [titleDraft, setTitleDraft] = useState(title);
  const [titleFocused, setTitleFocused] = useState(false);

  const titleRef = useRef(null);

  /* Keep draft in sync with prop unless editing */
  useEffect(() => {
    if (!titleFocused) setTitleDraft(title);
  }, [title, titleFocused]);

  const commitTitle = useCallback(() => {
    setTitleFocused(false);
    const next = titleDraft.trim();
    if (next && next !== title) onTitleChange?.(next);
    else setTitleDraft(title);
  }, [titleDraft, title, onTitleChange]);

  /* ------------------------------------------------------
     BREADCRUMBS DEFAULT
  ------------------------------------------------------ */
  const crumbs = useMemo(() => {
    if (breadcrumbs) return breadcrumbs;
    return [
      { label: "Seller", onClick: onBack },
      { label: "Products", onClick: onBack },
      { label: title?.trim() || "New product" },
    ];
  }, [breadcrumbs, onBack, title]);

  /* ------------------------------------------------------
     ACTIONS FOR SHEET
  ------------------------------------------------------ */
  const sheetActions = useMemo(
    () => [
      {
        label: "Preview",
        hint: "See how buyers will view this product",
        icon: <IconEye className="h-4 w-4" />,
        tone: "bg-sky-100 text-sky-700 ring-sky-200",
        onClick: onPreview,
        disabled: previewDisabled || disabled || !onPreview,
      },
      {
        label: "Share link",
        hint: "Send this product link to someone",
        icon: <IconShare className="h-4 w-4" />,
        tone: "bg-violet-100 text-violet-700 ring-violet-200",
        onClick: onShare,
        disabled: disabled || !onShare,
      },
      {
        label: "Copy product ID",
        hint: productId ? truncateMiddle(productId, 8, 6) : "Not available",
        icon: <IconCopy className="h-4 w-4" />,
        tone: "bg-slate-100 text-slate-700 ring-slate-200",
        onClick: () => onCopyLink?.(productId) || navigator.clipboard?.writeText(productId || ""),
        disabled: disabled || !productId,
      },
      ...(status === "ACTIVE" && onViewLive
        ? [
            {
              label: "View live page",
              hint: "Opens the public product page",
              icon: <IconExternal className="h-4 w-4" />,
              tone: "bg-emerald-100 text-emerald-700 ring-emerald-200",
              onClick: onViewLive,
              disabled: disabled,
            },
          ]
        : []),
      ...extraActions.map((a) => ({
        ...a,
        icon: a.icon || <IconMore className="h-4 w-4" />,
        tone: a.tone || "bg-slate-100 text-slate-700 ring-slate-200",
      })),
    ],
    [
      onPreview,
      onShare,
      onCopyLink,
      onViewLive,
      productId,
      previewDisabled,
      disabled,
      status,
      extraActions,
    ]
  );

  /* ------------------------------------------------------
     RENDER
  ------------------------------------------------------ */
  return (
    <>
      <header
        className={cx(
          "ph-fade-up relative",
          sticky && "sticky top-0 z-40",
          className
        )}
      >
        <div className="relative overflow-hidden rounded-[1.5rem] border border-slate-200 bg-white/95 shadow-[0_8px_30px_-24px_rgba(15,23,42,.5)] backdrop-blur-xl">
          {/* Accent ribbon */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-seller-gold-300 via-seller-gold-500 to-seller-gold-300 bg-[length:200%_100%] motion-safe:animate-[ph-ribbon_7s_ease-in-out_infinite]"
          />

          {/* ===================== TOP ROW ===================== */}
          <div className="flex flex-wrap items-start gap-3 px-4 pt-4 sm:px-5 sm:pt-4">
            {/* Back */}
            {onBack && (
              <IconButton
                label="Back to products"
                icon={<IconBack className="h-4 w-4" />}
                onClick={onBack}
                disabled={disabled}
                className="mt-0.5"
              />
            )}

            {/* Breadcrumbs + Title */}
            <div className="min-w-0 flex-1">
              <Breadcrumbs items={crumbs} onNavigate={onBack} />

              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                {editableTitle ? (
                  <input
                    ref={titleRef}
                    type="text"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    onFocus={() => setTitleFocused(true)}
                    onBlur={commitTitle}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        titleRef.current?.blur();
                      } else if (e.key === "Escape") {
                        setTitleDraft(title);
                        titleRef.current?.blur();
                      }
                    }}
                    aria-label="Product title"
                    placeholder="Untitled product"
                    maxLength={180}
                    disabled={disabled}
                    className={cx(
                      "min-w-0 max-w-full flex-1 rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 text-[1.05rem] font-black tracking-tight text-slate-900 outline-none transition-all duration-200 sm:text-lg",
                      "hover:border-slate-200 focus:border-seller-gold-400 focus:bg-white focus:ring-4 focus:ring-seller-gold-200/60",
                      disabled && "cursor-not-allowed opacity-60"
                    )}
                  />
                ) : (
                  <h1 className="min-w-0 truncate text-[1.05rem] font-black tracking-tight text-slate-900 sm:text-lg">
                    {title?.trim() || "Untitled product"}
                  </h1>
                )}
              </div>

              {/* Meta line */}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                <StatusBadge status={status} />

                {productId && <IdPill label="ID" value={productId} />}
                {sku && <IdPill label="SKU" value={sku} />}

                <span className="inline-flex items-center gap-1 text-[0.62rem] font-bold text-slate-400">
                  <span aria-hidden="true" className="h-1 w-1 rounded-full bg-slate-300" />
                  {sellerName}
                </span>

                {lastUpdatedAt && (
                  <span className="text-[0.62rem] font-medium text-slate-400">
                    Updated {formatRelative(lastUpdatedAt)}
                  </span>
                )}

                {subtitle && (
                  <span className="text-[0.62rem] font-medium text-slate-400">
                    {subtitle}
                  </span>
                )}
              </div>
            </div>

            {/* Right actions */}
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <SaveChip status={saveStatus} lastSavedAt={lastSavedAt} />

              {/* Desktop actions */}
              <div className="hidden items-center gap-1.5 sm:flex">
                {onPreview && (
                  <IconButton
                    label="Preview"
                    icon={<IconEye className="h-4 w-4" />}
                    onClick={onPreview}
                    disabled={disabled || previewDisabled}
                  />
                )}
                {onShare && (
                  <IconButton
                    label="Share"
                    icon={<IconShare className="h-4 w-4" />}
                    onClick={onShare}
                    disabled={disabled}
                  />
                )}
                {(extraActions.length > 0 || status === "ACTIVE" || productId) && (
                  <IconButton
                    label="More actions"
                    icon={<IconMore className="h-4 w-4" />}
                    onClick={() => setSheetOpen(true)}
                    disabled={disabled}
                  />
                )}
              </div>

              {/* Mobile overflow */}
              <IconButton
                label="More actions"
                icon={<IconMore className="h-4 w-4" />}
                onClick={() => setSheetOpen(true)}
                disabled={disabled}
                className="sm:hidden"
              />
            </div>
          </div>

          {/* ===================== MOBILE SUMMARY ===================== */}
          <div className="flex flex-wrap items-center gap-2 px-4 pb-3 pt-3 sm:hidden">
            <SaveChip status={saveStatus} lastSavedAt={lastSavedAt} />
            {saveStatus !== "saved" && lastUpdatedAt && (
              <span className="text-[0.62rem] font-medium text-slate-400">
                Updated {formatRelative(lastUpdatedAt)}
              </span>
            )}
          </div>

          {/* Bottom hairline for contrast when sticky */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-slate-200 to-transparent"
          />
        </div>
      </header>

      {/* ===================== MOBILE SHEET ===================== */}
      <MobileSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        actions={sheetActions}
      />
    </>
  );
}