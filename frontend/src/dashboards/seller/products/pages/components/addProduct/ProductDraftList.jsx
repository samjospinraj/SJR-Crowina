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
   PRODUCT DRAFT MANAGER
   ---------------------------------------------------------
   Mirrors controllers/seller/product/productDraftController.js

   A seller-facing panel that:
     • Lists drafts with pagination / search / sort
     • Shows per-draft completion against REQUIRED_ON_SUBMIT
     • Reveals missing fields before submit
     • Guards destructive actions behind a modal
     • Handles empty / loading / error states gracefully
========================================================= */

/* =========================================================
   REQUIRED FIELDS ON SUBMIT (mirrors backend)
========================================================= */
const REQUIRED_ON_SUBMIT = Object.freeze([
  { field: "name", label: "Product name", type: "string" },
  { field: "productType", label: "Product type", type: "product-type" },
  { field: "categoryId", label: "Category", type: "uuid" },
  { field: "price", label: "Price", type: "number" },
  { field: "stockQuantity", label: "Stock", type: "integer" },
  { field: "unit", label: "Unit", type: "string" },
  { field: "description", label: "Description", type: "string" },
  { field: "media", label: "Main image", type: "main-image" },
]);

/* =========================================================
   PRODUCT TYPE LABELS
========================================================= */
const PRODUCT_TYPE_LABELS = {
  FOOD_DAIRY: "Food & Dairy",
  GROCERY: "Grocery",
  ELECTRONICS: "Electronics",
  MOBILES: "Mobiles",
  FASHION: "Fashion",
  FURNITURE: "Furniture",
  BEAUTY: "Beauty",
  SPORTS: "Sports",
  AUTOMOTIVE: "Automotive",
  BOOKS: "Books",
  TOYS: "Toys",
  JEWELLERY: "Jewellery",
  PET: "Pet Supplies",
  GARDEN: "Garden",
  DIGITAL: "Digital",
  GENERAL: "General",
};

/* =========================================================
   HELPERS
========================================================= */
const has = (v) =>
  v !== undefined && v !== null && String(v).trim() !== "";

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function computeCompletion(draft = {}) {
  const required = [...REQUIRED_ON_SUBMIT];

  if (String(draft.productType || "").toUpperCase() === "FOOD_DAIRY") {
    required.push(
      { field: "fssaiLicenseNumber", label: "FSSAI license", type: "string" },
      { field: "batchNumber", label: "Batch number", type: "string" },
      { field: "manufacturingDate", label: "Manufacturing date", type: "string" },
      { field: "expiryDate", label: "Expiry date", type: "string" }
    );
  }

  const missing = [];
  let filled = 0;
  for (const req of required) {
    const value = draft[req.field];
    let present = has(value);

    if (req.type === "main-image") {
      present =
        Array.isArray(draft.media) &&
        draft.media.filter(
          (item) => String(item?.type || "").toUpperCase() === "MAIN_IMAGE"
        ).length === 1;
    } else if (req.type === "uuid") {
      present = typeof value === "string" && UUID_V4.test(value.trim());
    } else if (req.type === "product-type") {
      present = Object.prototype.hasOwnProperty.call(
        PRODUCT_TYPE_LABELS,
        String(value || "").toUpperCase()
      );
    } else if (req.type === "number") {
      const number = Number(value);
      present = Number.isFinite(number) && number > 0;
    } else if (req.type === "integer") {
      const number = Number(value);
      present = has(value) && Number.isInteger(number) && number >= 0;
    } else if (req.field === "name") {
      present = typeof value === "string" && value.trim().length >= 2;
    } else if (req.field === "description") {
      present = typeof value === "string" && value.trim().length >= 20;
    }

    if (present) filled += 1;
    else missing.push(req);
  }
  return {
    filled,
    total: required.length,
    percent: Math.round((filled / required.length) * 100),
    missing,
    ready: missing.length === 0,
  };
}

function formatRelative(date) {
  if (!date) return "—";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "—";
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/* =========================================================
   MOTION CSS
========================================================= */
const MOTION_CSS = `
@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
@keyframes pdl-fade-up{from{opacity:0;transform:translate3d(0,12px,0)}to{opacity:1;transform:translate3d(0,0,0)}}
@keyframes pdl-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.05)}100%{opacity:1;transform:scale(1)}}
@keyframes pdl-backdrop{from{opacity:0}to{opacity:1}}
@keyframes pdl-dialog{from{opacity:0;transform:scale(.94) translate3d(0,8px,0)}to{opacity:1;transform:scale(1) translate3d(0,0,0)}}
@keyframes pdl-ribbon{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes pdl-shimmer{100%{transform:translateX(100%)}}
@keyframes pdl-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
@keyframes pdl-check{0%{opacity:0;transform:scale(.5) rotate(-12deg)}70%{transform:scale(1.12) rotate(3deg)}100%{opacity:1;transform:scale(1) rotate(0)}}
.pdl-fade-up{animation:pdl-fade-up .4s cubic-bezier(.16,1,.3,1) both}
.pdl-pop{animation:pdl-pop .22s cubic-bezier(.16,1,.3,1) both}
.pdl-backdrop{animation:pdl-backdrop .22s ease-out both}
.pdl-dialog{animation:pdl-dialog .28s cubic-bezier(.22,1,.36,1) both}
.pdl-check{animation:pdl-check .35s ease-out both}
`;

const STYLE_ID = "sjr-product-draft-list-v1";
let styleInjected = false;

function useDraftStyles() {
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

/* =========================================================
   ICONS
========================================================= */
const IconAlert = (p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path
      fillRule="evenodd"
      d="M10 18a8 8 0 100-16 8 8 0 000 16zm0-13a1 1 0 011 1v4a1 1 0 11-2 0V6a1 1 0 011-1zm0 9a1.25 1.25 0 100-2.5A1.25 1.25 0 0010 14z"
      clipRule="evenodd"
    />
  </svg>
);

const IconSearch = (p) => (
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
    <circle cx="9" cy="9" r="6" />
    <path d="M14 14l4 4" />
  </svg>
);

const IconTrash = (p) => (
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
    <path d="M3.5 5.5h13M8 3.5h4M6 5.5l.7 10a1.5 1.5 0 001.5 1.4h3.6a1.5 1.5 0 001.5-1.4l.7-10" />
  </svg>
);

const IconEdit = (p) => (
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
    <path d="M14.5 3.5l2 2-9 9H5.5v-2l9-9z" />
  </svg>
);

const IconSend = (p) => (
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
    <path d="M17 3L8.5 11.5M17 3l-5 14-3.5-5.5L3 8l14-5z" />
  </svg>
);

const IconDraft = (p) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M6 2a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8.5L14.5 2H6zm7.5 1.5L19 9h-5.5V3.5zM8 13h8a1 1 0 110 2H8a1 1 0 110-2zm0 3.5h5.5a1 1 0 110 2H8a1 1 0 110-2z" />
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

/* =========================================================
   PROGRESS RING
========================================================= */
const ProgressRing = memo(function ProgressRing({ value = 0, size = 52 }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  const ready = value === 100;

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      aria-label={`${value}% complete`}
    >
      <svg viewBox="0 0 44 44" className="-rotate-90">
        <circle
          cx="22"
          cy="22"
          r={r}
          strokeWidth="4"
          className="fill-none stroke-slate-200"
        />
        <circle
          cx="22"
          cy="22"
          r={r}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * value) / 100}
          className={cx(
            "fill-none transition-[stroke-dashoffset] duration-700 ease-out",
            ready ? "stroke-emerald-500" : "stroke-seller-gold-500"
          )}
        />
      </svg>
      <span
        className={cx(
          "absolute inset-0 grid place-items-center text-[10px] font-black tabular-nums",
          ready ? "text-emerald-600" : "text-slate-600"
        )}
      >
        {value}%
      </span>
    </div>
  );
});

/* =========================================================
   CONFIRM DIALOG
========================================================= */
const ConfirmDialog = memo(function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "Confirm",
  tone = "rose",
  busy = false,
  icon,
}) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return undefined;
    const onKey = (e) => {
      if (e.key === "Escape" && !busy) onClose?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onClose, busy]);

  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => {
      const btn = panelRef.current?.querySelector("[data-autofocus]");
      btn?.focus();
    }, 80);
    return () => {
      clearTimeout(t);
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const toneRing = {
    rose: "from-rose-500 to-rose-600 shadow-rose-500/25",
    emerald: "from-emerald-500 to-emerald-600 shadow-emerald-500/25",
    gold: "from-seller-gold-400 to-seller-gold-600 shadow-seller-gold-500/25",
  }[tone];

  const confirmBtn = {
    rose: "bg-rose-500 hover:bg-rose-600 focus-visible:ring-rose-300",
    emerald:
      "bg-emerald-500 hover:bg-emerald-600 focus-visible:ring-emerald-300",
    gold:
      "bg-gradient-to-r from-seller-gold-400 to-seller-gold-600 text-seller-navy-deep hover:from-seller-gold-500 hover:to-seller-gold-600 focus-visible:ring-seller-gold-300",
  }[tone];

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center p-2 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="pdl-backdrop absolute inset-0 bg-slate-950/55 backdrop-blur-sm"
        onClick={() => !busy && onClose?.()}
      />
      <div
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
        className="pdl-dialog relative flex w-full max-w-md flex-col overflow-hidden rounded-[1.5rem] bg-white shadow-2xl outline-none"
      >
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-5">
          <div
            className={cx(
              "grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg",
              toneRing
            )}
          >
            {icon || "?"}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-black tracking-tight text-slate-900">
              {title}
            </h3>
            <div className="mt-1 text-[0.78rem] font-medium leading-5 text-slate-500">
              {message}
            </div>
          </div>
        </div>

        <div className="flex gap-2.5 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="min-h-[46px] flex-1 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-slate-300 active:scale-[0.98]"
          >
            Cancel
          </button>
          <button
            type="button"
            data-autofocus
            onClick={onConfirm}
            disabled={busy}
            className={cx(
              "min-h-[46px] flex-1 rounded-xl text-sm font-black text-white shadow-md transition focus-visible:ring-2 disabled:opacity-60 active:scale-[0.98]",
              confirmBtn
            )}
          >
            {busy ? (
              <span className="inline-flex items-center gap-2">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                Working…
              </span>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </div>
  );
});

/* =========================================================
   DRAFT CARD
========================================================= */
const DraftCard = memo(function DraftCard({
  draft,
  index,
  onEdit,
  onSubmit,
  onDelete,
  busyAction,
}) {
  const completion = useMemo(() => computeCompletion(draft), [draft]);

  const typeLabel =
    PRODUCT_TYPE_LABELS[draft.productType] || draft.productType || "—";

  const isReady = completion.ready;
  const isBusy = !!busyAction;

  return (
    <article
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
      className="pdl-fade-up group relative overflow-hidden rounded-2xl border border-slate-200 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-seller-gold-300 hover:shadow-[0_14px_36px_-24px_rgba(15,23,42,.5)]"
    >
      {/* Ready accent strip */}
      <span
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute inset-y-0 left-0 w-1",
          isReady
            ? "bg-gradient-to-b from-emerald-400 to-emerald-600"
            : "bg-gradient-to-b from-seller-gold-300 to-seller-gold-500"
        )}
      />

      <div className="flex flex-col gap-4 p-4 pl-5 sm:flex-row sm:items-center sm:gap-5 sm:p-5 sm:pl-6">
        {/* Thumbnail */}
        <div
          aria-hidden="true"
          className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-slate-50 ring-1 ring-inset ring-slate-200"
        >
          {draft.primaryImage || draft.image ? (
            <img
              src={draft.primaryImage || draft.image}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <IconDraft className="h-6 w-6 text-slate-300" />
          )}
        </div>

        {/* Main info */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[0.58rem] font-black uppercase tracking-[0.08em] text-slate-500">
              Draft
            </span>
            {draft.productType && (
              <span className="inline-flex items-center rounded-full border border-seller-gold-200 bg-seller-gold-50 px-2 py-0.5 text-[0.58rem] font-black uppercase tracking-[0.08em] text-seller-gold-deep">
                {typeLabel}
              </span>
            )}
            {isReady && (
              <span className="pdl-check inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[0.58rem] font-black uppercase tracking-[0.08em] text-emerald-700">
                ✓ Ready to submit
              </span>
            )}
          </div>

          <h3 className="mt-1.5 truncate text-[0.95rem] font-black tracking-tight text-slate-900">
            {draft.name || "Untitled draft"}
          </h3>

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.7rem] font-semibold text-slate-500">
            {draft.price !== undefined && has(draft.price) && (
              <span className="tabular-nums">
                {INR.format(Number(draft.price) || 0)}
              </span>
            )}
            {draft.stockQuantity !== undefined && has(draft.stockQuantity) && (
              <span className="tabular-nums">
                {Number(draft.stockQuantity)} in stock
              </span>
            )}
            {draft.sku && (
              <span className="truncate font-mono text-[0.68rem] text-slate-400">
                {draft.sku}
              </span>
            )}
            <span className="text-slate-400">
              Updated {formatRelative(draft.updatedAt || draft.createdAt)}
            </span>
          </div>

          {/* Missing pills */}
          {!isReady && (
            <div className="mt-2 flex flex-wrap items-center gap-1">
              <span className="text-[0.62rem] font-black uppercase tracking-wide text-amber-700">
                Missing:
              </span>
              {completion.missing.slice(0, 3).map((m) => (
                <span
                  key={m.field}
                  className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[0.6rem] font-bold text-amber-800"
                >
                  {m.label}
                </span>
              ))}
              {completion.missing.length > 3 && (
                <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[0.6rem] font-bold text-amber-800">
                  +{completion.missing.length - 3} more
                </span>
              )}
            </div>
          )}
        </div>

        {/* Completion ring */}
        <div className="flex items-center justify-between gap-4 sm:flex-col sm:justify-center sm:gap-1.5">
          <ProgressRing value={completion.percent} />
          <span
            className={cx(
              "text-[0.62rem] font-black tabular-nums",
              isReady ? "text-emerald-600" : "text-slate-400"
            )}
          >
            {completion.filled}/{completion.total}
          </span>
        </div>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-2 sm:flex-col">
          <button
            type="button"
            onClick={() => onEdit?.(draft)}
            disabled={isBusy}
            aria-label="Edit draft"
            className="group/btn inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-[0.7rem] font-black text-slate-700 transition hover:border-seller-gold-300 hover:bg-seller-gold-50 hover:text-seller-gold-deep active:scale-95 disabled:opacity-50"
          >
            <IconEdit className="h-4 w-4" />
            <span className="hidden sm:inline">Edit</span>
          </button>

          <button
            type="button"
            onClick={() => onSubmit?.(draft)}
            disabled={isBusy || !isReady}
            aria-label={
              isReady ? "Submit draft" : "Complete required fields first"
            }
            className={cx(
              "inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-[0.7rem] font-black shadow-sm transition active:scale-95 disabled:cursor-not-allowed",
              isReady
                ? "bg-gradient-to-r from-seller-gold-400 to-seller-gold-600 text-seller-navy-deep hover:-translate-y-0.5 hover:shadow-[0_10px_22px_-14px_rgba(202,138,4,.95)]"
                : "border border-slate-200 bg-slate-50 text-slate-400"
            )}
            title={
              isReady
                ? "Submit this draft"
                : `Complete: ${completion.missing
                    .map((m) => m.label)
                    .join(", ")}`
            }
          >
            <IconSend className="h-4 w-4" />
            <span className="hidden sm:inline">Submit</span>
          </button>

          <button
            type="button"
            onClick={() => onDelete?.(draft)}
            disabled={isBusy}
            aria-label="Delete draft"
            className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 active:scale-95 disabled:opacity-50"
          >
            <IconTrash className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
});

/* =========================================================
   SKELETON
========================================================= */
const DraftSkeleton = memo(function DraftSkeleton({ index = 0 }) {
  return (
    <div
      style={{ animationDelay: `${index * 60}ms` }}
      className="pdl-fade-up relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 pl-5 sm:p-5 sm:pl-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
        <div className="h-14 w-14 shrink-0 rounded-2xl bg-slate-100" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="h-3 w-24 rounded-full bg-slate-100" />
          <div className="h-4 w-2/3 rounded-full bg-slate-100" />
          <div className="h-3 w-1/2 rounded-full bg-slate-100" />
        </div>
        <div className="h-14 w-14 shrink-0 rounded-full bg-slate-100" />
        <div className="flex gap-2">
          <div className="h-10 w-20 rounded-xl bg-slate-100" />
          <div className="h-10 w-20 rounded-xl bg-slate-100" />
        </div>
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/60 to-transparent motion-safe:animate-[pdl-shimmer_1.6s_infinite]"
      />
    </div>
  );
});

/* =========================================================
   EMPTY STATE
========================================================= */
const EmptyState = memo(function EmptyState({
  hasSearch,
  onCreate,
  onClearSearch,
}) {
  return (
    <div className="pdl-fade-up relative overflow-hidden rounded-2xl border border-dashed border-slate-200 bg-gradient-to-br from-slate-50 via-white to-white px-6 py-12 text-center sm:py-16">
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-white text-3xl shadow-md ring-1 ring-inset ring-slate-200 motion-safe:animate-[pdl-float_4s_ease-in-out_infinite]">
        {hasSearch ? "🔍" : "📝"}
      </div>
      <h3 className="mt-4 text-base font-black tracking-tight text-slate-900">
        {hasSearch ? "No drafts match your search" : "No drafts yet"}
      </h3>
      <p className="mx-auto mt-1 max-w-md text-[0.78rem] font-medium leading-5 text-slate-500">
        {hasSearch
          ? "Try a different keyword, or clear the search to see all your drafts."
          : "Start a new product and save it as a draft. You can finish the required details any time before submitting."}
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        {hasSearch && (
          <button
            type="button"
            onClick={onClearSearch}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[0.72rem] font-black text-slate-600 transition hover:bg-slate-50 active:scale-95"
          >
            Clear search
          </button>
        )}
        <button
          type="button"
          onClick={onCreate}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-seller-gold-400 to-seller-gold-600 px-5 text-[0.72rem] font-black text-seller-navy-deep shadow-[0_10px_24px_-14px_rgba(202,138,4,.95)] transition hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
        >
          + New draft
        </button>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */
export default function ProductDraftList({
  drafts = [],
  loading = false,
  total = 0,
  page = 1,
  limit = 10,
  totalPages = 1,
  search = "",
  sortBy = "updatedAt",
  sortOrder = "DESC",
  onSearchChange,
  onSortChange,
  onPageChange,
  onEdit,
  onSubmit,
  onDelete,
  onCreate,
  onSubmitDraft,
  onDeleteDraft,
}) {
  useDraftStyles();

  /* ------------------------------------------------------
     LOCAL UI STATE
  ------------------------------------------------------ */
  const [query, setQuery] = useState(search);
  const [busy, setBusy] = useState(null); // { id, action }
  const [confirm, setConfirm] = useState(null);

  const searchInputRef = useRef(null);

  /* Keep local query in sync if parent resets it */
  useEffect(() => {
    setQuery(search);
  }, [search]);

  /* ------------------------------------------------------
     STATS
  ------------------------------------------------------ */
  const stats = useMemo(() => {
    let ready = 0;
    let incomplete = 0;
    for (const d of drafts) {
      const c = computeCompletion(d);
      if (c.ready) ready += 1;
      else incomplete += 1;
    }
    return { ready, incomplete, total: drafts.length };
  }, [drafts]);

  /* ------------------------------------------------------
     DEBOUNCED SEARCH
  ------------------------------------------------------ */
  useEffect(() => {
    if (!onSearchChange) return undefined;
    if (query === search) return undefined;
    const t = setTimeout(() => onSearchChange(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query, search, onSearchChange]);

  const clearSearch = useCallback(() => {
    setQuery("");
    onSearchChange?.("");
    searchInputRef.current?.focus();
  }, [onSearchChange]);

  /* ------------------------------------------------------
     ACTION HANDLERS
  ------------------------------------------------------ */
  const handleSubmit = useCallback((draft) => {
    setConfirm({ kind: "submit", draft });
  }, []);

  const handleDelete = useCallback((draft) => {
    setConfirm({ kind: "delete", draft });
  }, []);

  const closeConfirm = useCallback(() => {
    if (busy) return;
    setConfirm(null);
  }, [busy]);

  const runConfirm = useCallback(async () => {
    if (!confirm) return;

    const { kind, draft } = confirm;
    setBusy({ id: draft.id, action: kind });

    try {
      if (kind === "submit") {
        if (onSubmitDraft) await onSubmitDraft(draft);
        else onSubmit?.(draft);
      } else if (kind === "delete") {
        if (onDeleteDraft) await onDeleteDraft(draft);
        else onDelete?.(draft);
      }
      setConfirm(null);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("[ProductDraftList] action failed:", e);
    } finally {
      setBusy(null);
    }
  }, [confirm, onSubmit, onDelete, onSubmitDraft, onDeleteDraft]);

  /* ------------------------------------------------------
     SORT DROPDOWN
  ------------------------------------------------------ */
  const sortOptions = useMemo(
    () => [
      { value: "updatedAt:DESC", label: "Recently updated" },
      { value: "createdAt:DESC", label: "Newest first" },
      { value: "createdAt:ASC", label: "Oldest first" },
      { value: "name:ASC", label: "Name (A → Z)" },
      { value: "name:DESC", label: "Name (Z → A)" },
      { value: "price:DESC", label: "Price (high → low)" },
      { value: "price:ASC", label: "Price (low → high)" },
    ],
    []
  );

  const currentSort = `${sortBy}:${sortOrder}`;

  /* ------------------------------------------------------
     RENDER
  ------------------------------------------------------ */
  return (
    <section
      aria-labelledby="product-drafts-heading"
      className="pdl-fade-up relative min-w-0 max-w-full overflow-x-clip"
    >
      {/* ===================== HEADER ===================== */}
      <header className="relative overflow-hidden rounded-[1.5rem] border border-slate-200 bg-white shadow-[0_8px_30px_-24px_rgba(15,23,42,.5)]">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-seller-gold-300 via-seller-gold-500 to-seller-gold-300 bg-[length:200%_100%] motion-safe:animate-[pdl-ribbon_7s_ease-in-out_infinite]"
        />

        <div className="p-4 sm:p-5">
          <div className="flex flex-wrap items-start gap-3 sm:gap-4">
            <div
              aria-hidden="true"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-seller-gold-100 to-seller-gold-200 text-seller-gold-deep ring-1 ring-inset ring-seller-gold-300/70 shadow-sm motion-safe:animate-[pdl-float_4s_ease-in-out_infinite]"
            >
              <IconDraft className="h-5 w-5" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[0.6rem] font-black uppercase tracking-[0.16em] text-seller-gold-deep">
                  Product drafts
                </p>
                {total > 0 && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[0.56rem] font-black tabular-nums text-slate-500">
                    {total} total
                  </span>
                )}
              </div>
              <h2
                id="product-drafts-heading"
                className="mt-1 text-base font-black tracking-tight text-slate-900 sm:text-lg"
              >
                Finish what you started
              </h2>
              <p className="mt-0.5 max-w-2xl text-[0.72rem] font-medium leading-5 text-slate-500 sm:text-xs">
                Drafts are saved automatically. Submit when every required
                field is complete — we'll show you exactly what's missing.
              </p>
            </div>

            <button
              type="button"
              onClick={onCreate}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-seller-gold-400 to-seller-gold-600 px-4 text-[0.7rem] font-black text-seller-navy-deep shadow-[0_10px_24px_-14px_rgba(202,138,4,.95)] transition hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
            >
              <span aria-hidden="true" className="text-base leading-none">
                +
              </span>
              New draft
            </button>
          </div>

          {/* Stat chips */}
          {!loading && drafts.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[0.66rem] font-black text-emerald-700">
                <span className="grid h-3.5 w-3.5 place-items-center rounded-full bg-emerald-500 text-[0.55rem] text-white">
                  ✓
                </span>
                {stats.ready} ready
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[0.66rem] font-black text-amber-700">
                <span className="grid h-3.5 w-3.5 place-items-center rounded-full bg-amber-500 text-[0.55rem] text-white">
                  !
                </span>
                {stats.incomplete} incomplete
              </span>
            </div>
          )}
        </div>

        {/* Toolbar */}
        <div className="border-t border-slate-100 px-4 py-3 sm:px-5 sm:py-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            {/* Search */}
            <div className="relative flex-1">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              >
                <IconSearch className="h-4 w-4" />
              </span>
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search drafts by name, SKU, brand…"
                autoComplete="off"
                spellCheck={false}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-10 text-sm font-medium text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-seller-gold-400 focus:ring-4 focus:ring-seller-gold-200/60"
              />
              {query && (
                <button
                  type="button"
                  onClick={clearSearch}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 active:scale-90"
                >
                  ×
                </button>
              )}
            </div>

            {/* Sort */}
            <div className="relative sm:w-56">
              <select
                value={currentSort}
                onChange={(e) => {
                  const [sb, so] = e.target.value.split(":");
                  onSortChange?.(sb, so);
                }}
                aria-label="Sort drafts"
                className="min-h-[44px] w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-white px-3.5 pr-10 text-[0.78rem] font-bold text-slate-700 shadow-sm outline-none transition hover:border-slate-300 focus:border-seller-gold-400 focus:ring-4 focus:ring-seller-gold-200/60"
              >
                {sortOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <IconChevron className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            </div>
          </div>
        </div>
      </header>

      {/* ===================== LIST ===================== */}
      <div className="mt-4 space-y-3">
        {loading ? (
          <>
            <DraftSkeleton index={0} />
            <DraftSkeleton index={1} />
            <DraftSkeleton index={2} />
          </>
        ) : drafts.length === 0 ? (
          <EmptyState
            hasSearch={!!search.trim()}
            onCreate={onCreate}
            onClearSearch={clearSearch}
          />
        ) : (
          drafts.map((draft, i) => (
            <DraftCard
              key={draft.id}
              draft={draft}
              index={i}
              onEdit={onEdit}
              onSubmit={handleSubmit}
              onDelete={handleDelete}
              busyAction={busy?.id === draft.id ? busy.action : null}
            />
          ))
        )}
      </div>

      {/* ===================== PAGINATION ===================== */}
      {!loading && totalPages > 1 && (
        <nav
          aria-label="Draft pagination"
          className="mt-5 flex flex-wrap items-center justify-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => onPageChange?.(Math.max(1, page - 1))}
            disabled={page <= 1}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-[0.72rem] font-black text-slate-600 transition hover:border-seller-gold-300 hover:bg-seller-gold-50 hover:text-seller-gold-deep disabled:cursor-not-allowed disabled:opacity-40"
          >
            ← Prev
          </button>

          <span className="mx-2 text-[0.72rem] font-bold tabular-nums text-slate-500">
            Page {page} of {totalPages}
          </span>

          <button
            type="button"
            onClick={() =>
              onPageChange?.(Math.min(totalPages, page + 1))
            }
            disabled={page >= totalPages}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-[0.72rem] font-black text-slate-600 transition hover:border-seller-gold-300 hover:bg-seller-gold-50 hover:text-seller-gold-deep disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next →
          </button>
        </nav>
      )}

      {/* ===================== CONFIRM DIALOG ===================== */}
      <ConfirmDialog
        isOpen={!!confirm}
        onClose={closeConfirm}
        onConfirm={runConfirm}
        busy={!!busy}
        tone={confirm?.kind === "delete" ? "rose" : "gold"}
        icon={
          confirm?.kind === "delete" ? (
            <IconTrash className="h-5 w-5" />
          ) : (
            <IconSend className="h-5 w-5" />
          )
        }
        title={
          confirm?.kind === "delete"
            ? "Delete this draft?"
            : "Submit this product?"
        }
        message={
          confirm?.kind === "delete" ? (
            <span>
              You're about to permanently delete{" "}
              <span className="font-black text-rose-700">
                "{confirm?.draft?.name || "this draft"}"
              </span>
              . This action cannot be undone.
            </span>
          ) : (
            <span>
              We'll run a final validation and submit{" "}
              <span className="font-black text-slate-800">
                "{confirm?.draft?.name || "this draft"}"
              </span>{" "}
              for review.
            </span>
          )
        }
        confirmLabel={
          confirm?.kind === "delete" ? "Delete draft" : "Submit now"
        }
      />
    </section>
  );
}