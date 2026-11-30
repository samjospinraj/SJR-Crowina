/* =========================================================
   src/dashboards/seller/products/components/addProduct/ProductVariants.jsx
   Section ④ — VARIANT STUDIO · v4.1 (2026 Redesign + Click Fix)
   ---------------------------------------------------------
   v4.1 FIXES
     • Click on "Add first variant" now works even when the
       parent passes an unrecognised `add` handler name.
     • Accepts multiple prop shapes:
         1. variants={{ list, add, update, remove, ... }}
         2. variants={[...]} + onAdd / onUpdate / onRemove
         3. Both merged (props win over variants object)
     • Warns loudly (console) when the add handler is missing,
       so the parent contract is obvious.
     • Focus management works on any add.
     • All v4 UX (top action bar, mobile dock, animations)
       preserved.
========================================================= */

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/* =========================================================
   OPTIONAL IMPORTS — defensive fallbacks
========================================================= */

let VARIANT_STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
];

try {
  // eslint-disable-next-line global-require, import/no-unresolved
  const mod = require("../utils/productInitialState");
  if (mod?.VARIANT_STATUS_OPTIONS?.length) {
    VARIANT_STATUS_OPTIONS = mod.VARIANT_STATUS_OPTIONS;
  }
} catch {
  /* keep fallback */
}

/* =========================================================
   MOTION CSS
========================================================= */

const MOTION_CSS = `
@keyframes pv-fade-up{from{opacity:0;transform:translate3d(0,14px,0)}to{opacity:1;transform:none}}
@keyframes pv-slide-in{from{opacity:0;transform:translate3d(-14px,0,0)}to{opacity:1;transform:none}}
@keyframes pv-pop{0%{opacity:0;transform:scale(.88)}70%{transform:scale(1.04)}100%{opacity:1;transform:scale(1)}}
@keyframes pv-check{0%{opacity:0;transform:scale(.4)}70%{transform:scale(1.15)}100%{opacity:1;transform:scale(1)}}
@keyframes pv-ping{0%{opacity:.6;transform:scale(.92)}100%{opacity:0;transform:scale(1.9)}}
@keyframes pv-spin{to{transform:rotate(360deg)}}
@keyframes pv-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
@keyframes pv-shimmer{0%{transform:translateX(-120%)}100%{transform:translateX(220%)}}
@keyframes pv-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
@keyframes pv-pulse{0%,100%{opacity:.6}50%{opacity:1}}
@keyframes pv-dock-in{from{opacity:0;transform:translateY(100%)}to{opacity:1;transform:translateY(0)}}
@keyframes pv-ribbon{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}

.pv-fade-up{animation:pv-fade-up .45s cubic-bezier(.16,1,.3,1) both}
.pv-slide-in{animation:pv-slide-in .4s cubic-bezier(.16,1,.3,1) both}
.pv-pop{animation:pv-pop .3s cubic-bezier(.16,1,.3,1) both}
.pv-check{animation:pv-check .3s cubic-bezier(.16,1,.3,1) both}
.pv-ping{animation:pv-ping 2.2s ease-out infinite}
.pv-spin{animation:pv-spin .9s linear infinite}
.pv-shake{animation:pv-shake .35s ease-in-out}
.pv-float{animation:pv-float 3s ease-in-out infinite}
.pv-pulse{animation:pv-pulse 2s ease-in-out infinite}
.pv-dock-in{animation:pv-dock-in .4s cubic-bezier(.16,1,.3,1) both}
.pv-ribbon{background-size:200% 100%;animation:pv-ribbon 7s ease-in-out infinite}

.pv-glass{
  background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(255,255,255,.82));
  backdrop-filter:blur(18px) saturate(180%);
  -webkit-backdrop-filter:blur(18px) saturate(180%);
}

.pv-safe-bottom{padding-bottom:max(env(safe-area-inset-bottom), .5rem)}

/* Ensure buttons are always clickable, regardless of ancestor animation state */
.pv-clickable{position:relative;z-index:1}

@media (prefers-reduced-motion: reduce){
  .pv-fade-up,.pv-slide-in,.pv-pop,.pv-check,.pv-ping,.pv-spin,.pv-shake,.pv-float,.pv-pulse,.pv-dock-in,.pv-ribbon{
    animation:none!important
  }
  *{transition-duration:.01ms!important}
}
`;

const STYLE_ID = "sjr-product-variants-v4-1";

function useMotionStyles() {
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    if (document.getElementById(STYLE_ID)) return undefined;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = MOTION_CSS;
    document.head.appendChild(style);
    return undefined;
  }, []);
}

/* =========================================================
   LIMITS — Model-aligned fallbacks
========================================================= */

const FALLBACK_LIMITS = {
  variantsCount: { min: 1, max: 100 },
  variantName: { min: 2, max: 120 },
  variantSku: { min: 2, max: 100 },
  variantPrice: { min: 0.01, max: 9999999999.99 },
  variantOldPrice: { min: 0.01, max: 9999999999.99 },
  variantStock: { min: 0, max: 1000000000 },
  variantColor: { min: 2, max: 80 },
  variantSize: { min: 1, max: 80 },
  variantMaterial: { min: 2, max: 100 },
  variantWeight: { min: 1, max: 80 },
  variantImage: { min: 1, max: 1000 },
};

let EXTERNAL_LIMITS = {};

try {
  // eslint-disable-next-line global-require, import/no-unresolved
  const mod = require("../utils/productValidation");
  if (mod?.LIMITS) EXTERNAL_LIMITS = mod.LIMITS;
} catch {
  /* keep empty */
}

function readLimit(group) {
  const src = EXTERNAL_LIMITS?.[group] || {};
  const fallback = FALLBACK_LIMITS[group] || {};
  return {
    min: typeof src.min === "number" ? src.min : fallback.min ?? 0,
    max: typeof src.max === "number" ? src.max : fallback.max ?? 9999,
  };
}

const L_COUNT = readLimit("variantsCount");
const L_NAME = readLimit("variantName");
const L_SKU = readLimit("variantSku");
const L_PRICE = readLimit("variantPrice");
const L_OLD = readLimit("variantOldPrice");
const L_STOCK = readLimit("variantStock");
const L_COLOR = readLimit("variantColor");
const L_SIZE = readLimit("variantSize");
const L_MATERIAL = readLimit("variantMaterial");
const L_WEIGHT = readLimit("variantWeight");
const L_IMAGE = readLimit("variantImage");

const UNIT_OPTIONS = ["PCS","KG","G","L","ML","PACK","BOX","DOZEN"];

/* =========================================================
   PROP NORMALIZER
   ---------------------------------------------------------
   Accepts multiple parent contracts.

   Shape A (preferred):
     <ProductVariants variants={{ list, add, update, remove, duplicate, clear, count, duplicateSkus }} />

   Shape B (callback style):
     <ProductVariants
        variants={[...]}
        onAdd={fn} onUpdate={fn} onRemove={fn}
        onDuplicate={fn} onClear={fn}
     />

   Shape C (mix): both provided. Component-level props win.
========================================================= */
function normalizeVariantsProps(variants, props) {
  const v = variants || {};

  /* If `variants` is a plain array, treat it as the list */
  const isArray = Array.isArray(v);
  const list = isArray ? v : Array.isArray(v.list) ? v.list : [];

  const pick = (...names) => {
    for (const n of names) {
      if (typeof props?.[n] === "function") return props[n];
      if (typeof v?.[n] === "function") return v[n];
    }
    return undefined;
  };

  const add = pick("onAdd", "addVariant", "add", "appendVariant");
  const update = pick("onUpdate", "updateVariant", "update");
  const remove = pick("onRemove", "removeVariant", "remove", "deleteVariant");
  const duplicate = pick("onDuplicate", "duplicateVariant", "duplicate");
  const clear = pick("onClear", "clearVariants", "clear");

  const count =
    typeof v.count === "number" ? v.count :
    typeof props?.count === "number" ? props.count :
    list.length;

  const duplicateSkus = Array.isArray(v.duplicateSkus)
    ? v.duplicateSkus
    : Array.isArray(props?.duplicateSkus)
      ? props.duplicateSkus
      : [];

  return { list, add, update, remove, duplicate, clear, count, duplicateSkus };
}

/* =========================================================
   ICONS
========================================================= */

const Icon = memo(function Icon({ name, size = 18, strokeWidth = 1.8, className = "" }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    className,
    "aria-hidden": "true",
  };
  switch (name) {
    case "layers":
      return (<svg {...common}><path d="m12 3 8.5 4.5L12 12 3.5 7.5 12 3Z" /><path d="m3.5 12 8.5 4.5 8.5-4.5" /><path d="m3.5 16.5 8.5 4.5 8.5-4.5" /></svg>);
    case "plus":
      return (<svg {...common}><path d="M12 5v14" /><path d="M5 12h14" /></svg>);
    case "trash":
      return (<svg {...common}><path d="M4 7h16" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="m9 7 .7-2h4.6l.7 2" /><path d="M6.5 7 7.2 20h9.6l.7-13" /></svg>);
    case "copy":
      return (<svg {...common}><rect x="8" y="8" width="11" height="11" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>);
    case "check":
      return (<svg {...common}><path d="m5 12 4 4L19 6" /></svg>);
    case "alert":
      return (<svg {...common}><path d="M12 4 21 20H3L12 4Z" /><path d="M12 9v5" /><path d="M12 17h.01" /></svg>);
    case "package":
      return (<svg {...common}><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4 7.5 8 4.5 8-4.5" /><path d="M12 12v9" /><path d="m8 5.25 8 4.5" /></svg>);
    case "tag":
      return (<svg {...common}><path d="M20 13 13 20 4 11V4h7l9 9Z" /><path d="M8 8h.01" /></svg>);
    case "settings":
      return (<svg {...common}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.6 1.6-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V20h-2.4v-.2a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1-1.6-1.6.1-.1A1.7 1.7 0 0 0 8.6 15a1.7 1.7 0 0 0-1.6-1H6v-2.4h1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1 1.6-1.6.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6V5h2.4v.2a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1 1.6 1.6-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2V14h-.2a1.7 1.7 0 0 0-1.6 1Z" /></svg>);
    case "image":
      return (<svg {...common}><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9" r="1.5" /><path d="m4 17 5-5 3.5 3.5 2.5-2.5 5 5" /></svg>);
    case "save":
      return (<svg {...common}><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z" /><path d="M17 21v-8H7v8M7 3v5h8" /></svg>);
    case "loader":
      return (<svg {...common}><path d="M12 3a9 9 0 109 9" opacity="0.25" /><path d="M12 3a9 9 0 017.2 3.6" /></svg>);
    case "refresh":
      return (<svg {...common}><path d="M20 11a8 8 0 0 0-14.8-4L4 9" /><path d="M4 4v5h5" /><path d="M4 13a8 8 0 0 0 14.8 4L20 15" /><path d="M20 20v-5h-5" /></svg>);
    case "close":
      return (<svg {...common}><path d="M6 6l12 12M18 6 6 18" /></svg>);
    default:
      return null;
  }
});

/* =========================================================
   STATUS META
========================================================= */

const STATUS_META = {
  ACTIVE:   { dot: "bg-emerald-500", pill: "border-emerald-200 bg-emerald-50 text-emerald-700", label: "Active" },
  DRAFT:    { dot: "bg-amber-500",   pill: "border-amber-200 bg-amber-50 text-amber-700",       label: "Draft" },
  INACTIVE: { dot: "bg-slate-400",   pill: "border-slate-200 bg-slate-50 text-slate-600",       label: "Inactive" },
};
const DEFAULT_STATUS = STATUS_META.ACTIVE;

/* =========================================================
   ERROR RESOLVERS
========================================================= */

function pickError(errors, index, field) {
  if (!errors || typeof errors !== "object") return undefined;
  const candidates = [
    `${index}.${field}`,
    `variants.${index}.${field}`,
    `variants[${index}].${field}`,
    field,
  ];
  for (const key of candidates) {
    if (errors[key] == null || errors[key] === "") continue;
    const raw = errors[key];
    if (typeof raw !== "string") return String(raw);
    const trimmed = raw.trim();
    if (/is required|required\.?$/i.test(trimmed)) {
      const label = field
        .replace(/([A-Z])/g, " $1")
        .replace(/^./, (c) => c.toUpperCase());
      return `${label.trim()} is required.`;
    }
    return trimmed.replace(/^(variants?|basic)\.\w+\s*/i, "");
  }
  return undefined;
}

function countVariantErrors(errors, index) {
  if (!errors || typeof errors !== "object") return 0;
  const prefixes = [`${index}.`, `variants.${index}.`, `variants[${index}].`];
  let count = 0;
  for (const key of Object.keys(errors)) {
    if (prefixes.some((p) => key.startsWith(p))) count += 1;
  }
  return count;
}

/* =========================================================
   PROGRESS RING
========================================================= */

const RING_R = 15.5;
const RING_C = 2 * Math.PI * RING_R;

const Ring = memo(function Ring({ percent = 0, state = "progress", size = 54 }) {
  const tone =
    state === "dup"   ? "text-rose-500"   :
    state === "ready" ? "text-emerald-500":
    state === "warn"  ? "text-amber-500"  :
                        "text-indigo-500";
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div
      role="img"
      aria-label={`${clamped}% variant capacity used`}
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 36 36" className="-rotate-90" style={{ width: size, height: size }} aria-hidden="true">
        <circle cx="18" cy="18" r={RING_R} fill="none" className="text-slate-200" stroke="currentColor" strokeWidth="3.2" />
        <circle
          cx="18" cy="18" r={RING_R} fill="none"
          className={`${tone} transition-[stroke-dashoffset] duration-700 ease-out`}
          stroke="currentColor" strokeWidth="3.2" strokeLinecap="round"
          strokeDasharray={RING_C}
          strokeDashoffset={RING_C * (1 - clamped / 100)}
        />
      </svg>
      <span className="absolute text-[10px] font-bold tabular-nums text-slate-700">
        {clamped}%
      </span>
    </div>
  );
});

/* =========================================================
   METRIC
========================================================= */

const Metric = memo(function Metric({ label, value, tone = "default", icon }) {
  const toneClass =
    tone === "success" ? "border-emerald-100 bg-emerald-50/70 text-emerald-700" :
    tone === "warning" ? "border-amber-100 bg-amber-50/70 text-amber-700" :
    tone === "danger"  ? "border-rose-100 bg-rose-50/70 text-rose-700" :
                         "border-slate-200 bg-slate-50/70 text-slate-700";
  return (
    <div className={`flex min-w-0 items-center gap-2 rounded-2xl border px-3 py-2 ${toneClass}`}>
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-white/80 shadow-sm">
        <Icon name={icon} size={14} />
      </span>
      <div className="min-w-0">
        <p className="text-[9.5px] font-black uppercase tracking-[0.13em] opacity-70">{label}</p>
        <p className="mt-0.5 text-[12.5px] font-black tabular-nums">{value}</p>
      </div>
    </div>
  );
});

/* =========================================================
   OVERVIEW
========================================================= */

const Overview = memo(function Overview({
  count, max, errorCount, duplicateCount, onClear, canClear,
}) {
  const percent = max > 0 ? Math.min(100, Math.round((count / max) * 100)) : 0;
  const isReady = count > 0 && errorCount === 0 && duplicateCount === 0;
  const state =
    duplicateCount > 0 ? "dup" :
    isReady            ? "ready" :
    errorCount > 0     ? "warn" :
                         "progress";

  return (
    <section className="pv-fade-up relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,.04)]">
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${
          duplicateCount > 0 ? "from-transparent via-rose-400 to-transparent" :
          isReady            ? "from-transparent via-emerald-400 to-transparent" :
          errorCount > 0     ? "from-transparent via-amber-400 to-transparent" :
                               "from-indigo-300 via-violet-500 to-indigo-300 pv-ribbon"
        }`}
      />

      <div className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
              <Icon name="layers" size={20} />
              {isReady && (
                <span className="pv-check absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-white">
                  <Icon name="check" size={10} strokeWidth={2.5} />
                </span>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[10px] font-black uppercase tracking-[0.16em] text-indigo-600">
                  Section ④ · Variant Studio
                </p>
                {isReady && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wider text-emerald-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Ready
                  </span>
                )}
                {duplicateCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wider text-rose-700">
                    <Icon name="alert" size={10} />
                    SKU issue
                  </span>
                )}
              </div>

              <h3 className="mt-1 text-[15px] font-bold tracking-tight text-slate-900 sm:text-base">
                Build your variant combinations
              </h3>
              <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-slate-500 sm:text-[12px]">
                Create individual combinations for size, colour, material,
                weight or pack options. Each variant can have its own price,
                stock and SKU.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <Ring percent={percent} state={state} size={58} />
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
                Capacity
              </p>
              <p className="mt-0.5 text-[15px] font-bold text-slate-800">
                {count}
                <span className="mx-1 text-slate-300">/</span>
                {max}
              </p>
              <p className="text-[10.5px] font-semibold text-slate-500">
                {max - count > 0
                  ? `${max - count} slots remaining`
                  : "Maximum reached"}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Metric label="Variants" value={`${count}/${max}`} icon="layers" />
          <Metric
            label="Issues"
            value={errorCount}
            tone={errorCount > 0 ? "warning" : "success"}
            icon={errorCount > 0 ? "alert" : "check"}
          />
          <Metric
            label="Duplicate SKUs"
            value={duplicateCount}
            tone={duplicateCount > 0 ? "danger" : "success"}
            icon={duplicateCount > 0 ? "tag" : "check"}
          />
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <span className="text-[10px] font-bold text-slate-400">Variant capacity</span>
            <span className="text-[10px] font-black tabular-nums text-slate-500">{percent}%</span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={max}
            aria-valuenow={count}
            aria-label="Variant capacity"
          >
            <div
              className={`h-full rounded-full transition-[width] duration-700 ease-out ${
                duplicateCount > 0 ? "bg-gradient-to-r from-rose-400 to-rose-500" :
                isReady            ? "bg-gradient-to-r from-emerald-400 to-emerald-500" :
                                     "bg-gradient-to-r from-indigo-400 to-violet-500"
              }`}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>

        {canClear && count > 0 && (
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={onClear}
              className="pv-clickable inline-flex min-h-10 items-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-3 text-[11px] font-bold text-rose-600 transition-all duration-200 hover:border-rose-300 hover:bg-rose-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-rose-500/10 active:scale-[0.98]"
            >
              <Icon name="trash" size={13} />
              Clear all variants
            </button>
          </div>
        )}
      </div>
    </section>
  );
});

/* =========================================================
   DUPLICATE BANNER
========================================================= */

const DuplicateBanner = memo(function DuplicateBanner({ duplicateSkus }) {
  if (!duplicateSkus?.length) return null;
  return (
    <div
      role="alert"
      className="pv-fade-up relative overflow-hidden rounded-2xl border border-rose-200 bg-rose-50/70 px-3.5 py-3"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600">
          <Icon name="alert" size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[12.5px] font-bold text-rose-800">Duplicate SKU detected</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-rose-700">
            Every variant must have a unique SKU. Update the highlighted SKU
            before continuing.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {duplicateSkus.map((item, index) => (
              <span
                key={`${item.sku}-${index}`}
                className="inline-flex max-w-full items-center gap-1 rounded-xl bg-white px-2 py-1 font-mono text-[10.5px] font-bold text-rose-700 ring-1 ring-inset ring-rose-200"
              >
                <Icon name="tag" size={11} />
                <span className="max-w-[12rem] truncate">{item.sku}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
});

/* =========================================================
   CLEAR CONFIRM
========================================================= */

const ClearConfirm = memo(function ClearConfirm({ count, onCancel, onConfirm }) {
  return (
    <div
      role="alertdialog"
      aria-label="Confirm clearing variants"
      className="pv-fade-up rounded-2xl border border-rose-200 bg-white px-3.5 py-3 shadow-[0_10px_30px_-22px_rgba(225,29,72,.6)]"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-600">
            <Icon name="alert" size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-[12.5px] font-bold text-rose-800">
              Remove all {count} variant{count === 1 ? "" : "s"}?
            </p>
            <p className="mt-0.5 text-[11px] text-rose-600">
              This action cannot be undone.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2 sm:ml-auto">
          <button
            type="button"
            onClick={onCancel}
            className="pv-clickable min-h-10 rounded-2xl border border-slate-200 bg-white px-3 text-[12px] font-bold text-slate-600 transition-all duration-200 hover:bg-slate-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-500/10 active:scale-[0.98]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="pv-clickable min-h-10 rounded-2xl bg-rose-500 px-3 text-[12px] font-bold text-white shadow-sm transition-all duration-200 hover:bg-rose-600 focus:outline-none focus-visible:ring-4 focus-visible:ring-rose-500/20 active:scale-[0.98]"
          >
            Yes, clear
          </button>
        </div>
      </div>
    </div>
  );
});

/* =========================================================
   VARIANT NAV ITEM
========================================================= */

const VariantNavItem = memo(function VariantNavItem({
  variant, index, isActive, errorCount, isDuplicateSku, onClick, orientation = "vertical",
}) {
  const status = STATUS_META[variant.status] || DEFAULT_STATUS;
  const isHorizontal = orientation === "horizontal";

  const state =
    isDuplicateSku ? "duplicate" :
    errorCount > 0 ? "error" :
    isActive       ? "active" :
                     "normal";

  const container =
    state === "duplicate" ? "border-rose-200 bg-rose-50/70" :
    state === "error"     ? "border-amber-200 bg-amber-50/70" :
    state === "active"    ? "border-indigo-300 bg-gradient-to-r from-indigo-50 to-white shadow-[0_10px_28px_-20px_rgba(99,102,241,.9)]" :
                            "border-transparent bg-white hover:border-slate-200 hover:bg-slate-50";

  const number =
    state === "duplicate" ? "bg-rose-500 text-white" :
    state === "error"     ? "bg-amber-500 text-white" :
    state === "active"    ? "bg-gradient-to-br from-indigo-500 to-violet-600 text-white" :
                            "border border-slate-200 bg-white text-slate-500";

  return (
    <button
      type="button"
      role="tab"
      aria-selected={isActive}
      aria-current={isActive ? "step" : undefined}
      onClick={onClick}
      title={variant.name?.trim() || `Variant ${index + 1}`}
      style={{ animationDelay: `${Math.min(index, 12) * 30}ms` }}
      className={`pv-pop pv-clickable group relative flex min-h-12 shrink-0 items-center gap-2.5 rounded-2xl border px-2.5 py-2 text-left outline-none transition-all duration-200 hover:-translate-y-px focus-visible:ring-4 focus-visible:ring-indigo-500/10 active:scale-[0.985] ${
        isHorizontal ? "w-[15rem]" : "w-full"
      } ${container}`}
    >
      <span
        aria-hidden="true"
        className={`relative grid h-8 w-8 shrink-0 place-items-center rounded-xl text-[11px] font-bold transition-transform duration-200 group-hover:scale-105 ${number}`}
      >
        {isDuplicateSku || errorCount > 0 ? (
          <Icon name="alert" size={13} strokeWidth={2.2} />
        ) : (
          index + 1
        )}
        {isActive && !isDuplicateSku && !errorCount && (
          <span className="pv-ping pointer-events-none absolute inset-0 rounded-xl bg-indigo-400/30" />
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className={`block truncate text-[12px] font-bold ${
          isActive ? "text-indigo-700" : "text-slate-800"
        }`}>
          {variant.name?.trim() || `Variant ${index + 1}`}
        </span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5">
          {variant.sku ? (
            <span className="max-w-[8rem] truncate font-mono text-[10.5px] font-semibold text-slate-500">
              {variant.sku}
            </span>
          ) : (
            <span className="text-[10.5px] italic text-slate-400">No SKU</span>
          )}
          {variant.price !== undefined && variant.price !== null && variant.price !== "" && (
            <>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="shrink-0 text-[10.5px] font-bold text-indigo-700">
                ₹{variant.price}
              </span>
            </>
          )}
        </span>
      </span>

      <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${status.dot}`} />

      {(isDuplicateSku || errorCount > 0) && (
        <span
          aria-hidden="true"
          className={`absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full text-[9px] font-bold text-white shadow-sm ${
            isDuplicateSku ? "bg-rose-500" : "bg-amber-500"
          }`}
        >
          {errorCount > 1 ? errorCount : "!"}
        </span>
      )}
    </button>
  );
});

/* =========================================================
   FIELD SECTION
========================================================= */

const FieldSection = memo(function FieldSection({ icon, title, description, children }) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-slate-50/40 p-3.5 sm:p-4">
      <div className="mb-3.5 flex items-start gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200">
          <Icon name={icon} size={14} />
        </span>
        <div className="min-w-0">
          <h5 className="text-[12.5px] font-bold text-slate-800">{title}</h5>
          {description && (
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{description}</p>
          )}
        </div>
      </div>
      {children}
    </section>
  );
});

/* =========================================================
   INLINE FIELD
========================================================= */

const InlineField = memo(function InlineField({
  id, label, required, hint, error, show, children, className,
}) {
  return (
    <div className={className}>
      <label
        htmlFor={id}
        className="mb-1.5 block text-[11px] font-bold tracking-tight text-slate-600"
      >
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </label>
      {children}
      <div className="mt-1.5 min-h-[16px]">
        {show && error ? (
          <p className="pv-pop flex items-start gap-1 text-[11px] font-medium leading-tight text-rose-600">
            <Icon name="alert" size={11} className="mt-px shrink-0" />
            <span>{error}</span>
          </p>
        ) : hint ? (
          <p className="text-[11px] leading-tight text-slate-400">{hint}</p>
        ) : null}
      </div>
    </div>
  );
});

const TEXT_INPUT_BASE =
  "w-full rounded-2xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-all duration-200 placeholder:text-slate-400 hover:border-slate-300 focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-50";
const TEXT_INPUT_OK =
  "border-slate-200/80 shadow-[0_1px_0_rgba(255,255,255,.8)_inset,0_1px_2px_rgba(15,23,42,.03)] focus:border-indigo-400 focus:ring-indigo-500/10";
const TEXT_INPUT_BAD =
  "border-rose-300 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/10";

/* =========================================================
   EMPTY STATE
========================================================= */

const EmptyState = memo(function EmptyState({ onAdd, atMax }) {
  return (
    <section className="pv-fade-up relative overflow-hidden rounded-3xl border border-dashed border-slate-200 bg-gradient-to-br from-white via-white to-indigo-50/50 px-5 py-10 text-center sm:px-8 sm:py-14">
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-indigo-300 via-violet-500 to-indigo-300 pv-ribbon" />

      <div
        aria-hidden="true"
        className="pv-float mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-gradient-to-br from-indigo-100 to-violet-100 text-indigo-600 shadow-[0_14px_30px_-16px_rgba(99,102,241,.7)] ring-1 ring-inset ring-indigo-300/60"
      >
        <Icon name="layers" size={27} strokeWidth={1.7} />
      </div>

      <p className="mt-5 text-[15px] font-bold tracking-tight text-slate-900">
        Start with your first variant
      </p>
      <p className="mx-auto mt-1.5 max-w-md text-[12px] leading-relaxed text-slate-500 sm:text-[12.5px]">
        Add combinations such as size, colour, material, weight or pack size.
        Every variant can have its own price, stock and SKU.
      </p>

      <div className="mx-auto mt-5 max-w-sm">
        <button
          type="button"
          onClick={onAdd}
          disabled={atMax}
          className="pv-clickable group/cta relative inline-flex min-h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-500 to-violet-600 px-5 text-[12.5px] font-bold text-white shadow-[0_12px_28px_-15px_rgba(99,102,241,.9)] outline-none transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_34px_-15px_rgba(99,102,241,.95)] focus-visible:ring-4 focus-visible:ring-indigo-500/20 active:translate-y-0 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/45 to-transparent group-hover/cta:animate-[pv-shimmer_1.2s_ease-out]"
          />
          <Icon name="plus" size={16} className="relative" />
          <span className="relative">
            {atMax
              ? `Maximum ${L_COUNT.max} variants reached`
              : "Add your first variant"}
          </span>
        </button>
      </div>

      <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
        Maximum {L_COUNT.max} variants per product
      </p>
    </section>
  );
});

/* =========================================================
   PANEL SHELL
========================================================= */

const PanelShell = memo(function PanelShell({ status = "idle", children }) {
  const accent = {
    error:  "from-transparent via-amber-400 to-transparent",
    dup:    "from-transparent via-rose-400 to-transparent",
    ready:  "from-transparent via-emerald-400 to-transparent",
    active: "from-transparent via-indigo-400 to-transparent",
    idle:   "from-transparent via-slate-200 to-transparent",
  }[status];
  return (
    <div className="pv-fade-up relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,.04)]">
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${accent}`}
      />
      <div className="p-3.5 sm:p-5 lg:p-6">{children}</div>
    </div>
  );
});

/* =========================================================
   TOP ACTION BAR
========================================================= */

const TopActionBar = memo(function TopActionBar({
  dirty, saving, errorCount, duplicateCount, showAllErrors,
  onSave, onCancel, onReset, disabled, completion = 0,
}) {
  const handleSave = useCallback(() => {
    if (saving || disabled) return;
    if (errorCount > 0 || duplicateCount > 0) return;
    onSave?.();
  }, [saving, disabled, errorCount, duplicateCount, onSave]);

  const handleCancel = useCallback(() => {
    if (saving || disabled) return;
    onCancel?.();
  }, [saving, disabled, onCancel]);

  const handleReset = useCallback(() => {
    if (saving || disabled || !dirty) return;
    onReset?.();
  }, [saving, disabled, dirty, onReset]);

  useEffect(() => {
    const onKey = (e) => {
      const isSave = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s";
      if (!isSave) return;
      e.preventDefault();
      handleSave();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleSave]);

  const hasBlockers = (errorCount > 0 || duplicateCount > 0) && showAllErrors;
  const canSave = errorCount === 0 && duplicateCount === 0;

  return (
    <div
      className={`pv-glass sticky top-2 z-30 mb-4 hidden rounded-2xl border px-5 py-3 shadow-[0_14px_40px_-20px_rgba(15,23,42,.18)] lg:block ${
        hasBlockers ? "border-rose-200" : dirty ? "border-amber-200" : "border-slate-200/80"
      }`}
      role="region"
      aria-label="Variant actions"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Ring percent={completion} state={canSave ? "ready" : hasBlockers ? "warn" : "progress"} size={40} />
          <div className="min-w-0">
            <p className={`truncate text-[13px] font-bold ${
              hasBlockers ? "text-rose-700" : dirty ? "text-slate-800" : "text-emerald-700"
            }`}>
              {hasBlockers
                ? `${errorCount + duplicateCount} issue${errorCount + duplicateCount > 1 ? "s" : ""} to fix`
                : dirty
                ? "Unsaved variant changes"
                : "All variants saved"}
            </p>
            <p className="truncate text-[11px] font-medium text-slate-500">
              {hasBlockers
                ? "Fix the highlighted fields, then save."
                : dirty
                ? "Save to keep your changes."
                : "You can safely move on."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            disabled={!dirty || saving || disabled}
            aria-label="Reset changes"
            className={`hidden h-11 items-center gap-1.5 rounded-2xl border px-3.5 text-[13px] font-bold transition-all duration-150 sm:inline-flex ${
              !dirty || saving || disabled
                ? "cursor-not-allowed border-slate-200 bg-slate-50/60 text-slate-400"
                : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 active:scale-[.98]"
            }`}
          >
            <Icon name="refresh" size={16} />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={handleCancel}
            disabled={saving || disabled}
            className={`inline-flex h-11 min-w-[6rem] items-center justify-center gap-2 rounded-2xl border px-4 text-[13px] font-bold transition-all duration-150 ${
              saving || disabled
                ? "cursor-not-allowed border-slate-200 bg-slate-50/60 text-slate-400"
                : "border-slate-300 bg-white text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 active:scale-[.98]"
            }`}
            aria-label="Cancel changes"
          >
            <Icon name="close" size={15} />
            <span>Cancel</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || disabled || !canSave}
            title={!canSave ? "Fix validation errors first" : undefined}
            className={`inline-flex h-11 min-w-[11rem] items-center justify-center gap-2 rounded-2xl px-4 text-[13px] font-bold text-white shadow-lg transition-all duration-150 ${
              saving || disabled || !canSave
                ? "cursor-not-allowed bg-slate-300 shadow-none"
                : "bg-gradient-to-r from-indigo-500 to-violet-600 shadow-indigo-500/30 hover:from-indigo-600 hover:to-violet-700 hover:shadow-indigo-500/40 active:scale-[.98]"
            }`}
            aria-busy={saving || undefined}
          >
            {saving ? (
              <Icon name="loader" size={16} className="pv-spin" />
            ) : (
              <Icon name="save" size={16} />
            )}
            <span>{saving ? "Saving…" : "Save variants"}</span>
            <span className="hidden text-[10px] font-black text-white/70 sm:inline">⌘S</span>
          </button>
        </div>
      </div>
    </div>
  );
});

/* =========================================================
   MOBILE DOCK
========================================================= */

const MobileDock = memo(function MobileDock({
  dirty, saving, errorCount, duplicateCount, showAllErrors,
  onSave, onCancel, disabled, completion = 0,
}) {
  const handleSave = useCallback(() => {
    if (saving || disabled) return;
    if (errorCount > 0 || duplicateCount > 0) return;
    onSave?.();
  }, [saving, disabled, errorCount, duplicateCount, onSave]);

  const handleCancel = useCallback(() => {
    if (saving || disabled) return;
    onCancel?.();
  }, [saving, disabled, onCancel]);

  const hasBlockers = (errorCount > 0 || duplicateCount > 0) && showAllErrors;
  const canSave = errorCount === 0 && duplicateCount === 0;

  return (
    <div
      className="pv-dock-in pv-glass pv-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 px-3 pt-3 lg:hidden"
      role="region"
      aria-label="Variant actions"
    >
      <div className="mb-2.5 flex items-center gap-3">
        <Ring percent={completion} state={canSave ? "ready" : hasBlockers ? "warn" : "progress"} size={36} />
        <div className="min-w-0 flex-1">
          {hasBlockers ? (
            <p className="truncate text-[12px] font-bold text-rose-700">
              {errorCount + duplicateCount} issue{errorCount + duplicateCount > 1 ? "s" : ""} to fix
            </p>
          ) : dirty ? (
            <p className="truncate text-[12px] font-bold text-slate-700">Unsaved variant changes</p>
          ) : (
            <p className="truncate text-[12px] font-bold text-emerald-700">All variants saved</p>
          )}
          <p className="truncate text-[10.5px] font-medium text-slate-500">
            {completion}% complete
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 pb-3">
        <button
          type="button"
          onClick={handleCancel}
          disabled={saving || disabled}
          aria-label="Cancel"
          className={`pv-clickable grid h-11 w-11 shrink-0 place-items-center rounded-2xl border transition-all duration-150 ${
            saving || disabled
              ? "cursor-not-allowed border-slate-200 bg-slate-50/60 text-slate-400"
              : "border-slate-300 bg-white text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 active:scale-[.98]"
          }`}
        >
          <Icon name="close" size={16} />
        </button>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving || disabled || !canSave}
          className={`pv-clickable inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl px-3 text-[12.5px] font-bold text-white shadow-lg transition-all duration-150 ${
            saving || disabled || !canSave
              ? "cursor-not-allowed bg-slate-300 shadow-none"
              : "bg-gradient-to-r from-indigo-500 to-violet-600 shadow-indigo-500/30 hover:from-indigo-600 hover:to-violet-700 active:scale-[.98]"
          }`}
          aria-busy={saving || undefined}
        >
          {saving ? (
            <Icon name="loader" size={16} className="pv-spin" />
          ) : (
            <Icon name="save" size={16} />
          )}
          <span>{saving ? "Saving…" : "Save variants"}</span>
        </button>
      </div>
    </div>
  );
});

/* =========================================================
   ACTIVE VARIANT PANEL
========================================================= */

const VariantImagePreview = memo(function VariantImagePreview({ file, url, alt }) {
  const [preview, setPreview] = useState({ file: null, url: "" });

  useEffect(() => {
    if (!(typeof File !== "undefined" && file instanceof File)) {
      return undefined;
    }

    const nextUrl = URL.createObjectURL(file);
    setPreview({ file, url: nextUrl });
    return () => URL.revokeObjectURL(nextUrl);
  }, [file]);

  const src = (preview.file === file ? preview.url : "") || url;
  if (!src) return null;

  return (
    <img
      src={src}
      alt={alt}
      className="h-24 w-24 rounded-2xl border border-slate-200 bg-white object-cover shadow-sm sm:h-28 sm:w-28"
    />
  );
});

const ActiveVariantPanel = memo(function ActiveVariantPanel({
  variant, index, total, errors, isDuplicateSku,
  onUpdate, onDuplicate, onRemove, canRemove, firstInputRef,
}) {
  const [imageUploadError, setImageUploadError] = useState("");
  const status = STATUS_META[variant.status] || DEFAULT_STATUS;

  const nameError = pickError(errors, index, "name");
  const skuError = pickError(errors, index, "sku");
  const priceError = pickError(errors, index, "price");
  const oldPriceError = pickError(errors, index, "oldPrice");
  const stockError = pickError(errors, index, "stock");
  const unitError = pickError(errors, index, "unit");
  const statusError = pickError(errors, index, "status");
  const imageError = pickError(errors, index, "image");
  const colorError = pickError(errors, index, "color");
  const sizeError = pickError(errors, index, "size");
  const materialError = pickError(errors, index, "material");
  const weightError = pickError(errors, index, "weight");

  const errorCount = countVariantErrors(errors, index);

  const crossFieldWarning = (() => {
    const p = Number(variant.price);
    const op = Number(variant.oldPrice);
    if (Number.isFinite(p) && Number.isFinite(op) && op > 0 && op < p) {
      return "Old price must be ≥ current price.";
    }
    return null;
  })();

  const handleImageFile = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    const allowedExtensions = /\.(jpe?g|png|webp)$/i;
    if (!allowedTypes.has(file.type) || !allowedExtensions.test(file.name)) {
      setImageUploadError("Choose a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageUploadError("Variant images must be 5 MB or smaller.");
      return;
    }

    setImageUploadError("");
    onUpdate(variant.id, "image", "");
    onUpdate(variant.id, "imageFile", file);
  };

  return (
    <div key={variant.id} className="pv-fade-up">
      <div className="mb-5 flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div
            className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-[12px] font-bold ${
              isDuplicateSku
                ? "bg-gradient-to-br from-rose-500 to-rose-700 text-white"
                : "bg-gradient-to-br from-indigo-500 to-violet-600 text-white"
            }`}
          >
            {isDuplicateSku ? <Icon name="alert" size={18} /> : index + 1}
            {!isDuplicateSku && variant.status === "ACTIVE" && (
              <span className="pv-pulse absolute inset-0 rounded-2xl bg-white/20" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h4 className="max-w-full truncate text-[14.5px] font-bold tracking-tight text-slate-900 sm:text-base">
                {variant.name?.trim() || `Variant ${index + 1}`}
              </h4>
              <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider ${status.pill}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
                {status.label}
              </span>
              {errorCount > 0 && !isDuplicateSku && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-amber-700">
                  <Icon name="alert" size={10} />
                  {errorCount} issue{errorCount === 1 ? "" : "s"}
                </span>
              )}
              {isDuplicateSku && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-rose-700">
                  <Icon name="tag" size={10} />
                  Duplicate SKU
                </span>
              )}
            </div>
            <p className="mt-1 text-[11px] font-medium text-slate-500">
              Variant {index + 1} of {total}
              {variant.sku ? ` · ${variant.sku}` : ""}
            </p>
          </div>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <button
            type="button"
            onClick={() => onDuplicate(variant.id)}
            className="pv-clickable inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 text-[12px] font-bold text-slate-600 shadow-sm outline-none transition-all duration-200 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:ring-4 focus-visible:ring-indigo-500/10 active:scale-[0.98] sm:flex-none"
          >
            <Icon name="copy" size={14} />
            Duplicate
          </button>
          <button
            type="button"
            onClick={() => onRemove(variant.id)}
            disabled={!canRemove}
            className="pv-clickable grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-600 outline-none transition-all duration-200 hover:border-rose-300 hover:bg-rose-100 focus-visible:ring-4 focus-visible:ring-rose-500/10 active:scale-[0.95] disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Remove variant"
            title={canRemove ? "Remove variant" : "At least one variant must remain"}
          >
            <Icon name="trash" size={15} />
          </button>
        </div>
      </div>

      <div className="space-y-3">
        <FieldSection
          icon="package"
          title="Core variant details"
          description="The essential information buyers and your inventory system need."
        >
          <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
            <InlineField
              id={`v-${index}-name`}
              label="Variant name"
              required
              error={nameError}
              show={!!nameError}
              className="sm:col-span-2 xl:col-span-1"
            >
              <input
                id={`v-${index}-name`}
                ref={firstInputRef}
                type="text"
                value={variant.name ?? ""}
                minLength={L_NAME.min}
                maxLength={L_NAME.max}
                required
                autoComplete="off"
                placeholder="e.g. 500 g pack"
                onChange={(e) => onUpdate(variant.id, "name", e.target.value)}
                aria-invalid={!!nameError}
                className={`${TEXT_INPUT_BASE} ${nameError ? TEXT_INPUT_BAD : TEXT_INPUT_OK}`}
              />
            </InlineField>

            <InlineField
              id={`v-${index}-sku`}
              label="SKU"
              required
              error={skuError || (isDuplicateSku ? "This SKU is already used by another variant." : null)}
              show={!!(skuError || isDuplicateSku)}
              hint={
                isDuplicateSku
                  ? "Change the SKU to resolve the duplicate."
                  : "Uppercase letters, digits, - and _ only."
              }
            >
              <input
                id={`v-${index}-sku`}
                type="text"
                value={variant.sku ?? ""}
                minLength={L_SKU.min}
                maxLength={L_SKU.max}
                required
                autoComplete="off"
                spellCheck={false}
                placeholder="SKU-V1"
                onChange={(e) =>
                  onUpdate(
                    variant.id,
                    "sku",
                    e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "")
                  )
                }
                aria-invalid={!!(skuError || isDuplicateSku)}
                className={`${TEXT_INPUT_BASE} font-mono ${
                  skuError || isDuplicateSku ? TEXT_INPUT_BAD + " pv-shake" : TEXT_INPUT_OK
                }`}
              />
            </InlineField>

            <InlineField
              id={`v-${index}-price`}
              label="Price (₹)"
              required
              error={priceError}
              show={!!priceError}
            >
              <input
                id={`v-${index}-price`}
                type="number"
                inputMode="decimal"
                step="0.01"
                min={L_PRICE.min}
                max={L_PRICE.max}
                value={variant.price ?? ""}
                required
                placeholder="0.00"
                onChange={(e) => onUpdate(variant.id, "price", e.target.value)}
                aria-invalid={!!priceError}
                className={`${TEXT_INPUT_BASE} tabular-nums ${
                  priceError ? TEXT_INPUT_BAD : TEXT_INPUT_OK
                }`}
              />
            </InlineField>

            <InlineField
              id={`v-${index}-oldPrice`}
              label="Old price (₹)"
              error={oldPriceError || crossFieldWarning}
              show={!!(oldPriceError || crossFieldWarning)}
              hint="Optional MRP / previous price."
            >
              <input
                id={`v-${index}-oldPrice`}
                type="number"
                inputMode="decimal"
                step="0.01"
                min={L_OLD.min}
                max={L_OLD.max}
                value={variant.oldPrice ?? ""}
                placeholder="0.00"
                onChange={(e) => onUpdate(variant.id, "oldPrice", e.target.value)}
                aria-invalid={!!(oldPriceError || crossFieldWarning)}
                className={`${TEXT_INPUT_BASE} tabular-nums ${
                  oldPriceError || crossFieldWarning ? TEXT_INPUT_BAD : TEXT_INPUT_OK
                }`}
              />
            </InlineField>

            <InlineField
              id={`v-${index}-stock`}
              label="Stock"
              required
              error={stockError}
              show={!!stockError}
            >
              <input
                id={`v-${index}-stock`}
                type="number"
                inputMode="numeric"
                min={L_STOCK.min}
                max={L_STOCK.max}
                value={variant.stock ?? ""}
                required
                placeholder="0"
                onChange={(e) => onUpdate(variant.id, "stock", e.target.value)}
                aria-invalid={!!stockError}
                className={`${TEXT_INPUT_BASE} tabular-nums ${
                  stockError ? TEXT_INPUT_BAD : TEXT_INPUT_OK
                }`}
              />
            </InlineField>

            <InlineField
              id={`v-${index}-unit`}
              label="Unit"
              error={unitError}
              show={!!unitError}
            >
              <select
                id={`v-${index}-unit`}
                value={variant.unit || "PCS"}
                onChange={(e) => onUpdate(variant.id, "unit", e.target.value)}
                aria-invalid={!!unitError}
                className={`${TEXT_INPUT_BASE} cursor-pointer ${
                  unitError ? TEXT_INPUT_BAD : TEXT_INPUT_OK
                }`}
              >
                {UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </InlineField>

            <InlineField
              id={`v-${index}-status`}
              label="Status"
              error={statusError}
              show={!!statusError}
            >
              <select
                id={`v-${index}-status`}
                value={variant.status || "ACTIVE"}
                onChange={(e) => onUpdate(variant.id, "status", e.target.value)}
                aria-invalid={!!statusError}
                className={`${TEXT_INPUT_BASE} cursor-pointer ${
                  statusError ? TEXT_INPUT_BAD : TEXT_INPUT_OK
                }`}
              >
                {VARIANT_STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </InlineField>
          </div>
        </FieldSection>

        <FieldSection
          icon="settings"
          title="Variant attributes"
          description="Use these fields when the variant differs by physical or visual attributes."
        >
          <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 xl:grid-cols-4">
            <InlineField id={`v-${index}-color`} label="Color" error={colorError} show={!!colorError}>
              <input
                id={`v-${index}-color`}
                type="text"
                value={variant.color ?? ""}
                maxLength={L_COLOR.max}
                autoComplete="off"
                placeholder="e.g. Royal blue"
                onChange={(e) => onUpdate(variant.id, "color", e.target.value)}
                aria-invalid={!!colorError}
                className={`${TEXT_INPUT_BASE} ${colorError ? TEXT_INPUT_BAD : TEXT_INPUT_OK}`}
              />
            </InlineField>

            <InlineField id={`v-${index}-size`} label="Size" error={sizeError} show={!!sizeError}>
              <input
                id={`v-${index}-size`}
                type="text"
                value={variant.size ?? ""}
                maxLength={L_SIZE.max}
                autoComplete="off"
                placeholder="e.g. XL / 42 / 500 g"
                onChange={(e) => onUpdate(variant.id, "size", e.target.value)}
                aria-invalid={!!sizeError}
                className={`${TEXT_INPUT_BASE} ${sizeError ? TEXT_INPUT_BAD : TEXT_INPUT_OK}`}
              />
            </InlineField>

            <InlineField id={`v-${index}-material`} label="Material" error={materialError} show={!!materialError}>
              <input
                id={`v-${index}-material`}
                type="text"
                value={variant.material ?? ""}
                maxLength={L_MATERIAL.max}
                autoComplete="off"
                placeholder="e.g. Cotton"
                onChange={(e) => onUpdate(variant.id, "material", e.target.value)}
                aria-invalid={!!materialError}
                className={`${TEXT_INPUT_BASE} ${materialError ? TEXT_INPUT_BAD : TEXT_INPUT_OK}`}
              />
            </InlineField>

            <InlineField id={`v-${index}-weight`} label="Weight" error={weightError} show={!!weightError}>
              <input
                id={`v-${index}-weight`}
                type="text"
                value={variant.weight ?? ""}
                maxLength={L_WEIGHT.max}
                autoComplete="off"
                placeholder="e.g. 500 g"
                onChange={(e) => onUpdate(variant.id, "weight", e.target.value)}
                aria-invalid={!!weightError}
                className={`${TEXT_INPUT_BASE} ${weightError ? TEXT_INPUT_BAD : TEXT_INPUT_OK}`}
              />
            </InlineField>
          </div>
        </FieldSection>

        <FieldSection
          icon="image"
          title="Variant image"
          description="Upload an image or paste a hosted image URL. Choose one method."
        >
          <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0 space-y-3">
              <InlineField
                id={`v-${index}-image`}
                label="Image URL"
                error={imageError}
                show={!!imageError}
                hint="Paste an HTTP/HTTPS image URL. A URL replaces any selected file."
              >
                <input
                  id={`v-${index}-image`}
                  type="url"
                  value={variant.image ?? ""}
                  maxLength={L_IMAGE.max}
                  autoComplete="url"
                  spellCheck={false}
                  placeholder="https://example.com/variant-image.webp"
                  onChange={(e) => {
                    onUpdate(variant.id, "imageFile", null);
                    onUpdate(variant.id, "image", e.target.value);
                  }}
                  aria-invalid={!!imageError}
                  className={`${TEXT_INPUT_BASE} w-full min-w-0 font-mono text-[12px] ${
                    imageError ? TEXT_INPUT_BAD : TEXT_INPUT_OK
                  }`}
                />
              </InlineField>

              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor={`v-${index}-image-file`}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 text-[12px] font-bold text-indigo-700 transition hover:border-indigo-300 hover:bg-indigo-100 focus-within:ring-4 focus-within:ring-indigo-500/15"
                >
                  <Icon name="image" size={15} />
                  <span>{variant.imageFile ? "Choose another image" : "Upload image"}</span>
                </label>
                <input
                  id={`v-${index}-image-file`}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={handleImageFile}
                  aria-describedby={`v-${index}-image-file-hint`}
                />
                {variant.imageFile && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdate(variant.id, "imageFile", null);
                      setImageUploadError("");
                    }}
                    className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-[12px] font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                  >
                    Remove upload
                  </button>
                )}
              </div>
              <p id={`v-${index}-image-file-hint`} className="text-[11px] leading-5 text-slate-500">
                JPG, PNG, or WebP · up to 5 MB. Images are optimized on upload.
              </p>
              {(imageUploadError || imageError) && (
                <p role="alert" className="text-[11px] font-semibold text-rose-700">
                  {imageUploadError || imageError}
                </p>
              )}
            </div>

            <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 xl:flex-col xl:items-start">
              <VariantImagePreview
                file={variant.imageFile}
                url={variant.image}
                alt={variant.name ? `${variant.name} variant` : `Variant ${index + 1} image`}
              />
              <span className="min-w-0 break-all text-[11px] leading-5 text-slate-500">
                {variant.imageFile?.name || variant.image || "Image preview"}
              </span>
            </div>
          </div>
        </FieldSection>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function ProductVariants({
  variants,
  errors = {},

  /* Alternate prop shapes */
  list: listProp,
  onAdd,
  onUpdate,
  onRemove,
  onDuplicate,
  onClear,
  count: countProp,
  duplicateSkus: duplicateSkusProp,

  /* Save / cancel API */
  onSave,
  onCancel,
  onReset,
  saving = false,
  dirty: dirtyProp,
  showAllErrors = true,
}) {
  useMotionStyles();

  /* Normalize props → single canonical shape */
  const normalized = useMemo(
    () =>
      normalizeVariantsProps(
        variants ?? listProp,
        { onAdd, onUpdate, onRemove, onDuplicate, onClear, count: countProp, duplicateSkus: duplicateSkusProp }
      ),
    [variants, listProp, onAdd, onUpdate, onRemove, onDuplicate, onClear, countProp, duplicateSkusProp]
  );

  const {
    list = [],
    add,
    update,
    remove,
    duplicate,
    clear,
    count = 0,
    duplicateSkus = [],
  } = normalized;

  const [activeId, setActiveId] = useState(() => list[0]?.id || null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [internalDirty, setInternalDirty] = useState(false);

  const activeChipRef = useRef(null);
  const pendingFocusRef = useRef(false);

  /* ------------------------------------------------------
     Warn (in dev only) when the add handler is missing
  ------------------------------------------------------ */
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    if (!add) {
      // eslint-disable-next-line no-console
      console.warn(
        "[ProductVariants] No `add` handler found. Pass one of:\n" +
        "  • <ProductVariants variants={{ list, add, ... }} />\n" +
        "  • <ProductVariants variants={[...]} onAdd={fn} />"
      );
    }
  }, [add]);

  /* ------------------------------------------------------
     Sync active variant
  ------------------------------------------------------ */
  useEffect(() => {
    if (list.length === 0) {
      if (activeId !== null) setActiveId(null);
      return;
    }
    const exists = list.some((v) => v.id === activeId);
    if (!exists) setActiveId(list[0].id);
  }, [list, activeId]);

  useEffect(() => {
    if (!activeChipRef.current) return;
    try {
      activeChipRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    } catch {
      /* noop */
    }
  }, [activeId]);

  /* ------------------------------------------------------
     Duplicate SKU set
  ------------------------------------------------------ */
  const duplicateSkuSet = useMemo(() => {
    const set = new Set();
    for (const item of duplicateSkus) {
      if (item?.sku) set.add(String(item.sku).toUpperCase());
    }
    return set;
  }, [duplicateSkus]);

  /* ------------------------------------------------------
     Error counts
  ------------------------------------------------------ */
  const errorCounts = useMemo(() => {
    const result = {};
    for (let i = 0; i < list.length; i += 1) {
      result[list[i].id] = countVariantErrors(errors, i);
    }
    return result;
  }, [list, errors]);

  const totalErrors = useMemo(
    () => Object.values(errorCounts).reduce((a, b) => a + b, 0),
    [errorCounts]
  );

  const maxed = count >= L_COUNT.max;

  const activeIndex = useMemo(
    () => Math.max(0, list.findIndex((v) => v.id === activeId)),
    [list, activeId]
  );

  const activeVariant = list[activeIndex];

  const activeDuplicate = activeVariant
    ? duplicateSkuSet.has(String(activeVariant.sku || "").toUpperCase())
    : false;

  const activeErrorCount = activeVariant ? errorCounts[activeVariant.id] || 0 : 0;

  const activePanelStatus =
    activeDuplicate ? "dup" :
    activeErrorCount > 0 ? "error" :
    activeVariant?.status === "ACTIVE" ? "ready" :
    "active";

  /* ------------------------------------------------------
     Handlers
  ------------------------------------------------------ */
  const handleUpdate = useCallback((id, field, value) => {
    setInternalDirty(true);
    update?.(id, field, value);
  }, [update]);

  const handleDuplicate = useCallback((id) => {
    setInternalDirty(true);
    duplicate?.(id);
  }, [duplicate]);

  const handleRemove = useCallback((id) => {
    const index = list.findIndex((v) => v.id === id);
    setInternalDirty(true);
    remove?.(id);
    if (list.length > 1) {
      const nextIndex = index + 1 < list.length ? index + 1 : index - 1;
      const nextVariant = list[nextIndex];
      if (nextVariant) {
        setTimeout(() => setActiveId(nextVariant.id), 0);
      }
    }
  }, [list, remove]);

  /* ------------------------------------------------------
     ✅ FIX: handleAdd — always calls `add`, focuses new row
  ------------------------------------------------------ */
  const handleAdd = useCallback(() => {
    if (maxed) return;

    if (typeof add !== "function") {
      // eslint-disable-next-line no-console
      console.error(
        "[ProductVariants] Cannot add variant — no `add` handler was provided.\n" +
        "Pass `variants.add` OR `onAdd` prop."
      );
      return;
    }

    setInternalDirty(true);
    pendingFocusRef.current = true;
    add();
  }, [maxed, add]);

  /* Auto-select newest variant + focus its name input */
  const prevLengthRef = useRef(list.length);
  useEffect(() => {
    if (list.length > prevLengthRef.current && pendingFocusRef.current) {
      const last = list[list.length - 1];
      if (last?.id) {
        setActiveId(last.id);
        const t = setTimeout(() => {
          const el = document.querySelector(`[data-variant-id="${last.id}"] input`);
          if (el && typeof el.focus === "function") el.focus();
          pendingFocusRef.current = false;
        }, 60);
        prevLengthRef.current = list.length;
        return () => clearTimeout(t);
      }
    }
    prevLengthRef.current = list.length;
    return undefined;
  }, [list]);

  const handleSelect = useCallback((id) => setActiveId(id), []);

  const handleClearStart = useCallback(() => setConfirmingClear(true), []);
  const handleClearCancel = useCallback(() => setConfirmingClear(false), []);

  const handleClearConfirm = useCallback(() => {
    if (typeof clear === "function") {
      clear();
      setConfirmingClear(false);
      setActiveId(null);
      setInternalDirty(true);
    }
  }, [clear]);

  /* ------------------------------------------------------
     Save / Cancel / Reset
  ------------------------------------------------------ */
  const isDirty = typeof dirtyProp === "boolean" ? dirtyProp : internalDirty;

  const handleSave = useCallback(async () => {
    if (totalErrors > 0 || duplicateSkus.length > 0) return;
    if (typeof onSave === "function") {
      const saved = await onSave({ variants: list });
      if (saved === false) return;
      if (typeof dirtyProp !== "boolean") setInternalDirty(false);
      return;
    }
    setInternalDirty(false);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("sjr:product-variants:saved", { detail: { variants: list } })
      );
    }
  }, [onSave, totalErrors, duplicateSkus.length, list, dirtyProp]);

  const handleCancel = useCallback(() => {
    if (typeof onCancel === "function") onCancel();
    else setInternalDirty(false);
  }, [onCancel]);

  const handleReset = useCallback(() => {
    if (typeof onReset === "function") onReset();
    else setInternalDirty(false);
  }, [onReset]);

  /* ------------------------------------------------------
     Render
  ------------------------------------------------------ */
  const completion =
    count > 0
      ? Math.round(
          ((count - Object.keys(errorCounts).filter((id) => errorCounts[id] > 0).length) / count) * 100
        )
      : 0;

  if (count === 0) {
    return (
      <div className="space-y-3.5 pb-32 sm:space-y-4 lg:pb-6">
        <TopActionBar
          dirty={isDirty}
          saving={saving}
          errorCount={0}
          duplicateCount={0}
          showAllErrors={showAllErrors}
          onSave={handleSave}
          onCancel={handleCancel}
          onReset={handleReset}
          disabled={false}
          completion={0}
        />
        <Overview
          count={0}
          max={L_COUNT.max}
          errorCount={0}
          duplicateCount={0}
          canClear={false}
        />
        <EmptyState onAdd={handleAdd} atMax={maxed} />
        <MobileDock
          dirty={isDirty}
          saving={saving}
          errorCount={0}
          duplicateCount={0}
          showAllErrors={showAllErrors}
          onSave={handleSave}
          onCancel={handleCancel}
          disabled={false}
          completion={0}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3.5 pb-32 sm:space-y-4 lg:pb-6">
      <TopActionBar
        dirty={isDirty}
        saving={saving}
        errorCount={totalErrors}
        duplicateCount={duplicateSkus.length}
        showAllErrors={showAllErrors}
        onSave={handleSave}
        onCancel={handleCancel}
        onReset={handleReset}
        disabled={false}
        completion={completion}
      />

      <Overview
        count={count}
        max={L_COUNT.max}
        errorCount={totalErrors}
        duplicateCount={duplicateSkus.length}
        canClear={!confirmingClear}
        onClear={handleClearStart}
      />

      <DuplicateBanner duplicateSkus={duplicateSkus} />

      {confirmingClear && (
        <ClearConfirm
          count={count}
          onCancel={handleClearCancel}
          onConfirm={handleClearConfirm}
        />
      )}

      {/* Mobile horizontal navigator */}
      <div className="lg:hidden">
        <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-500">
              Your variants
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-slate-400">
              Tap a variant to edit
            </p>
          </div>
          <button
            type="button"
            onClick={handleAdd}
            disabled={maxed}
            className="pv-clickable inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-2xl border border-indigo-300 bg-indigo-50 px-3 text-[11.5px] font-bold text-indigo-700 outline-none transition-all duration-200 hover:bg-indigo-100 focus-visible:ring-4 focus-visible:ring-indigo-500/10 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="plus" size={13} />
            Add
          </button>
        </div>

        <div
          role="tablist"
          aria-orientation="horizontal"
          aria-label="Variant list"
          className="-mx-3 flex gap-1.5 overflow-x-auto px-3 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {list.map((variant, index) => {
            const isActive = variant.id === activeId;
            return (
              <div
                key={variant.id}
                ref={isActive ? activeChipRef : undefined}
                className="shrink-0"
              >
                <VariantNavItem
                  variant={variant}
                  index={index}
                  isActive={isActive}
                  errorCount={errorCounts[variant.id] || 0}
                  isDuplicateSku={duplicateSkuSet.has(
                    String(variant.sku || "").toUpperCase()
                  )}
                  onClick={() => handleSelect(variant.id)}
                  orientation="horizontal"
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Desktop + tablet grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)] 2xl:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <nav className="pv-slide-in sticky top-3 rounded-3xl border border-slate-200 bg-slate-50/50 p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2 px-1.5 py-1">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-500">
                  Variant navigator
                </p>
                <p className="mt-0.5 text-[10px] font-medium text-slate-400">
                  {count} of {L_COUNT.max}
                </p>
              </div>
              <button
                type="button"
                onClick={handleAdd}
                disabled={maxed}
                className="pv-clickable inline-flex min-h-9 items-center gap-1 rounded-2xl border border-indigo-300 bg-indigo-50 px-2.5 text-[10.5px] font-bold text-indigo-700 outline-none transition-all duration-200 hover:bg-indigo-100 focus-visible:ring-4 focus-visible:ring-indigo-500/10 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Icon name="plus" size={12} />
                Add
              </button>
            </div>

            <ul
              role="tablist"
              aria-orientation="vertical"
              aria-label="Variant list"
              className="flex max-h-[calc(100vh-270px)] flex-col gap-1.5 overflow-y-auto pr-1 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-200 [&::-webkit-scrollbar-thumb:hover]:bg-slate-300"
            >
              {list.map((variant, index) => (
                <li key={variant.id}>
                  <VariantNavItem
                    variant={variant}
                    index={index}
                    isActive={variant.id === activeId}
                    errorCount={errorCounts[variant.id] || 0}
                    isDuplicateSku={duplicateSkuSet.has(
                      String(variant.sku || "").toUpperCase()
                    )}
                    onClick={() => handleSelect(variant.id)}
                    orientation="vertical"
                  />
                </li>
              ))}
            </ul>

            <div className="mt-2 border-t border-slate-200 px-1.5 pt-2">
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                <span>Remaining</span>
                <span className="tabular-nums">
                  {Math.max(0, L_COUNT.max - count)}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-violet-500 transition-[width] duration-700 ease-out"
                  style={{
                    width: `${
                      L_COUNT.max > 0
                        ? Math.min(100, (count / L_COUNT.max) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          </nav>
        </aside>

        <main className="min-w-0" aria-live="polite">
          {activeVariant ? (
            <div data-variant-id={activeVariant.id}>
              <PanelShell status={activePanelStatus}>
                <ActiveVariantPanel
                  variant={activeVariant}
                  index={activeIndex}
                  total={count}
                  errors={errors}
                  isDuplicateSku={activeDuplicate}
                  onUpdate={handleUpdate}
                  onDuplicate={handleDuplicate}
                  onRemove={handleRemove}
                  canRemove={count > 1}
                />
              </PanelShell>
            </div>
          ) : (
            <PanelShell status="idle">
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
                  <Icon name="layers" size={20} />
                </span>
                <p className="mt-3 text-[12.5px] font-bold text-slate-700">
                  Select a variant
                </p>
                <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-slate-400">
                  Choose a variant from the navigator to edit its details.
                </p>
              </div>
            </PanelShell>
          )}
        </main>
      </div>

      {/* Mobile add another button */}
      <div className="lg:hidden">
        <button
          type="button"
          onClick={handleAdd}
          disabled={maxed}
          className={`pv-clickable inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 text-[12.5px] font-bold transition-all duration-200 active:scale-[0.98] ${
            maxed
              ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400"
              : "border-indigo-300 bg-white text-indigo-700 hover:border-indigo-400 hover:bg-indigo-50"
          }`}
        >
          <Icon name="plus" size={15} />
          {maxed ? `Maximum ${L_COUNT.max} variants reached` : "Add another variant"}
        </button>
      </div>

      <MobileDock
        dirty={isDirty}
        saving={saving}
        errorCount={totalErrors}
        duplicateCount={duplicateSkus.length}
        showAllErrors={showAllErrors}
        onSave={handleSave}
        onCancel={handleCancel}
        disabled={false}
        completion={completion}
      />
    </div>
  );
}