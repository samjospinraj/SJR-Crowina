"use strict";

/* =========================================================================
   SellerCategoryDetails — full orchestrator
   -------------------------------------------------------------------------
   Sub Categories carousel: 1 / 2 / 3 / 4 cards per row
   (mobile / sm / md / lg+) — always exactly 4 on desktop.
   ========================================================================= */

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";

import {
  fetchCategory,
  fetchCategoryChildren,
  fetchCategoryHierarchy,
  selectCategories,
  selectCategoryById,
  selectCategoryError,
  selectCategoryHierarchy,
} from "../../../../redux/seller/categorySlice";

import { useSeller } from "../../../../contexts/seller/SellerContext";

import {
  detectItemType,
  findCategoryItem,
  getDescription,
  getId,
  getImage,
  getMappedChildren,
  getName,
  getStatus,
  getSubSubcategories,
  getSubcategories,
  getTypeLabel,
  normalizeId,
} from "../components/categoryHelpers";

import CategoryDetailsHeader from "../components/sellercategorydetails/CategoryDetailsHeader";
import CategoryDetailsHero from "../components/sellercategorydetails/CategoryDetailsHero";
import CategoryDetailsDescription from "../components/sellercategorydetails/CategoryDetailsDescription";
import CategoryDetailsHierarchy from "../components/sellercategorydetails/CategoryDetailsHierarchy";
import CategoryDetailsBasicInfo from "../components/sellercategorydetails/CategoryDetailsBasicInfo";
import CategoryDetailsPermission from "../components/sellercategorydetails/CategoryDetailsPermission";
import CategoryDetailsFooter from "../components/sellercategorydetails/CategoryDetailsFooter";
import CategoryDetailsErrorModal from "../components/sellercategorydetails/CategoryDetailsErrorModal";

/* =========================================================
   STYLE INJECTION
========================================================= */

const STYLE_ID = "seller-category-details-page-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes scdEnter {
      from { opacity: 0; transform: translateY(10px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes scdRise {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes scdFade { from { opacity: 0; } to { opacity: 1; } }
    @keyframes scdSpin { to { transform: rotate(360deg); } }
    @keyframes scdPulseRing {
      0%,100% { transform: scale(1);    opacity: .55; }
      50%     { transform: scale(1.85); opacity: 0;   }
    }
    @keyframes scdFloat {
      0%,100% { transform: translate3d(0,0,0)     scale(1);    opacity: .55; }
      50%     { transform: translate3d(0,-16px,0) scale(1.06); opacity: .82; }
    }
    @keyframes scdShimmer {
      0%   { background-position: -200% 0; }
      100% { background-position:  200% 0; }
    }
    @keyframes scdShine {
      0%   { transform: translateX(-120%) skewX(-12deg); }
      100% { transform: translateX( 220%) skewX(-12deg); }
    }
    @keyframes scdPop {
      0%   { transform: scale(.86); opacity: 0; }
      60%  { transform: scale(1.04); opacity: 1; }
      100% { transform: scale(1);   opacity: 1; }
    }
    @keyframes scdRow {
      from { opacity: 0; transform: translateY(3px); }
      to   { opacity: 1; transform: translateY(0);   }
    }

    .scd-page  { animation: scdEnter .28s cubic-bezier(.22,1,.36,1) both; }
    .scd-fade  { animation: scdFade .22s ease both; }
    .scd-pop   { animation: scdPop .24s cubic-bezier(.22,1,.36,1) both; }
    .scd-spin  { animation: scdSpin .9s linear infinite; }
    .scd-row   { animation: scdRow .18s ease both; }

    .scd-rise {
      animation: scdRise .28s cubic-bezier(.22,1,.36,1) both;
      animation-delay: var(--d, 0s);
    }
    .scd-float      { animation: scdFloat 8s ease-in-out infinite; }
    .scd-pulse-ring { animation: scdPulseRing 1.7s ease-in-out infinite; }

    .scd-card {
      contain: layout style paint;
      transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease;
      will-change: transform;
    }
    .scd-card:hover { transform: translateY(-2px); }

    .scd-shine { position: relative; overflow: hidden; }
    .scd-shine::after {
      content: "";
      position: absolute; inset: 0;
      background: linear-gradient(90deg,
        transparent 0%, rgba(255,255,255,.55) 50%, transparent 100%);
      transform: translateX(-120%) skewX(-12deg);
      pointer-events: none;
    }
    .scd-shine:hover::after { animation: scdShine .9s ease; }

    .scd-skeleton {
      background: linear-gradient(90deg,
        rgba(0,0,0,.05) 0%, rgba(0,0,0,.10) 50%, rgba(0,0,0,.05) 100%);
      background-size: 200% 100%;
      animation: scdShimmer 1.6s ease-in-out infinite;
    }

    .scd-defer {
      content-visibility: auto;
      contain-intrinsic-size: 1px 800px;
    }

    .scd-track {
      scrollbar-width: none;
      -ms-overflow-style: none;
    }
    .scd-track::-webkit-scrollbar { display: none; }

    .scd-stack > .scd-block {
      animation: scdRise .28s cubic-bezier(.22,1,.36,1) both;
      animation-delay: var(--d, 0s);
    }

    @media (prefers-reduced-motion: reduce) {
      .scd-page, .scd-rise, .scd-fade, .scd-row, .scd-pop,
      .scd-float, .scd-spin, .scd-pulse-ring,
      .scd-shine::after, .scd-skeleton,
      .scd-stack > .scd-block {
        animation: none !important;
      }
      .scd-card { transition: none; will-change: auto; }
      .scd-card:hover { transform: none; }
      .scd-track { scroll-behavior: auto !important; }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   RESPONSE HELPERS
========================================================= */

const extractCategoryFromResponse = (response) => {
  if (!response) return null;
  if (
    !Array.isArray(response) &&
    typeof response === "object" &&
    response.id !== undefined
  ) {
    return response;
  }
  return (
    response?.category ??
    response?.data?.category ??
    response?.item ??
    (response?.data &&
    !Array.isArray(response.data) &&
    response.data.id !== undefined
      ? response.data
      : null) ??
    null
  );
};

const extractHierarchyFromResponse = (response) => {
  if (!response) return null;
  return (
    response?.hierarchy ??
    response?.data?.hierarchy ??
    response?.result ??
    response?.data ??
    response ??
    null
  );
};

const findFirstObjectArray = (node, depth = 0) => {
  if (!node || typeof node !== "object" || depth > 4) return null;
  if (Array.isArray(node)) {
    if (node.length === 0) return null;
    const first = node[0];
    if (
      first &&
      typeof first === "object" &&
      (first.id !== undefined || first._id !== undefined)
    ) {
      return node;
    }
    return null;
  }

  for (const key of Object.keys(node)) {
    const value = node[key];
    if (!Array.isArray(value) || value.length === 0) continue;
    const first = value[0];
    if (
      first &&
      typeof first === "object" &&
      (first.id !== undefined || first._id !== undefined)
    ) {
      return value;
    }
  }

  for (const key of Object.keys(node)) {
    const value = node[key];
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const found = findFirstObjectArray(value, depth + 1);
      if (found) return found;
    }
  }

  return null;
};

const extractChildrenFromResponse = (response, depth = 0) => {
  if (!response || depth > 3) return [];
  if (Array.isArray(response)) return response;
  if (typeof response !== "object") return [];

  const directCandidates = [
    response.children,
    response.subcategories,
    response.subCategories,
    response.subSubcategories,
    response.subsubcategories,
    response.categories,
    response.items,
    response.results,
    response.list,
  ];
  for (const c of directCandidates) if (Array.isArray(c)) return c;

  const data = response.data;
  if (Array.isArray(data)) return data;

  if (data && typeof data === "object") {
    const dataCandidates = [
      data.children,
      data.subcategories,
      data.subCategories,
      data.subSubcategories,
      data.subsubcategories,
      data.categories,
      data.items,
      data.results,
      data.list,
    ];
    for (const c of dataCandidates) if (Array.isArray(c)) return c;
  }

  if (response.category && typeof response.category === "object") {
    const nested = extractChildrenFromResponse(response.category, depth + 1);
    if (nested.length > 0) return nested;
  }
  if (data && typeof data === "object" && data.category) {
    const nested = extractChildrenFromResponse(data.category, depth + 1);
    if (nested.length > 0) return nested;
  }

  const fallback = findFirstObjectArray(response);
  if (fallback) return fallback;
  return [];
};

const getErrorMessage = (
  error,
  fallback = "Unable to load category details."
) => {
  if (!error) return fallback;
  if (typeof error === "string") return error;
  return (
    error?.message ??
    error?.error ??
    error?.data?.message ??
    error?.data?.error ??
    fallback
  );
};

const isConditionRejection = (reason) => {
  if (!reason) return false;
  if (reason?.name === "ConditionError") return true;
  if (reason?.condition === true) return true;
  const text = typeof reason === "string" ? reason : reason?.message ?? "";
  return /condition callback returning false/i.test(text);
};

const readProductCount = (item) => {
  if (!item || typeof item !== "object") return null;

  const candidates = [
    item.productCount,
    item.product_count,
    item.productsCount,
    item.products_count,
    item.counts?.products,
    item.counts?.productCount,
    item._count?.products,
    item.stats?.productCount,
    item.stats?.products,
    item.totalProducts,
    item.total_products,
  ];

  for (const value of candidates) {
    if (value === null || value === undefined || value === "") continue;
    const count = Number(value);
    if (Number.isFinite(count) && count >= 0) return Math.floor(count);
  }

  if (Array.isArray(item.products)) return item.products.length;
  return null;
};

/* =========================================================
   PARENT ID RESOLVERS
========================================================= */

const getParentCategoryId = (item) =>
  normalizeId(
    item?.parentCategoryId ??
      item?.parent_category_id ??
      item?.parentId ??
      item?.parent_id ??
      item?.categoryId ??
      item?.category_id ??
      item?.category?.id ??
      item?.category?._id
  );

const getParentSubcategoryId = (item) =>
  normalizeId(
    item?.parentSubcategoryId ??
      item?.parent_subcategory_id ??
      item?.parentSubCategoryId ??
      item?.parent_sub_category_id ??
      item?.subcategoryId ??
      item?.subcategory_id ??
      item?.subcategory?.id ??
      item?.subcategory?._id
  );

/* =========================================================
   CHILD MATCHING
========================================================= */

const NESTED_CHILD_KEYS = [
  "subcategories",
  "subCategories",
  "children",
  "subSubcategories",
  "subsubcategories",
];

const readParentIdSet = (node) => {
  const ids = new Set();
  if (!node || typeof node !== "object") return ids;

  const add = (value) => {
    const normalized = normalizeId(value);
    if (normalized) ids.add(normalized);
  };

  add(node.parentId);
  add(node.parent_id);
  add(node.parentCategoryId);
  add(node.parent_category_id);
  add(node.parentSubcategoryId);
  add(node.parent_subcategory_id);
  add(node.parentSubCategoryId);
  add(node.parent_sub_category_id);
  add(node.categoryId);
  add(node.category_id);
  add(node.subcategoryId);
  add(node.subcategory_id);
  add(node.subCategoryId);
  add(node.sub_category_id);
  add(node.category?.id);
  add(node.category?._id);
  add(node.subcategory?.id);
  add(node.subcategory?._id);

  return ids;
};

const readNodeLevel = (node) => {
  if (!node || typeof node !== "object") return 0;
  const raw =
    node.level ??
    node.categoryLevel ??
    node.category_level ??
    node.type ??
    node.categoryType ??
    node.category_type;

  if (typeof raw === "number" && Number.isFinite(raw)) return raw;

  if (typeof raw === "string") {
    const text = raw.trim().toLowerCase();
    if (!text) return 0;
    if (text === "category" || text === "root") return 1;
    if (text === "subcategory" || text === "sub_category" || text === "sub-category")
      return 2;
    if (
      text === "subsubcategory" ||
      text === "sub_subcategory" ||
      text === "sub-subcategory" ||
      text === "subsub_category"
    )
      return 3;
    const n = Number(text);
    if (Number.isFinite(n)) return n;
  }

  return 0;
};

const isDirectChildOf = (node, parentId, expectedType) => {
  if (!node || typeof node !== "object" || !parentId) return false;
  if (!readParentIdSet(node).has(parentId)) return false;

  const level = readNodeLevel(node);
  if (level > 0) {
    if (expectedType === "subcategory" && level >= 3) return false;
    if (expectedType === "subsubcategory" && level <= 1) return false;
    return true;
  }

  try {
    const detected = detectItemType(node);
    if (detected === "subsubcategory" && expectedType === "subcategory")
      return false;
    if (detected === "category" && expectedType === "subsubcategory")
      return false;
  } catch {
    /* ignore */
  }
  return true;
};

const flattenCategoryNodes = (list, depth = 0, visited = new Set(), out = []) => {
  if (!Array.isArray(list) || depth > 4) return out;
  for (const node of list) {
    if (!node || typeof node !== "object") continue;
    const nodeId = normalizeId(getId(node));
    if (nodeId && visited.has(nodeId)) continue;
    if (nodeId) visited.add(nodeId);
    out.push(node);
    for (const key of NESTED_CHILD_KEYS) {
      if (Array.isArray(node[key]))
        flattenCategoryNodes(node[key], depth + 1, visited, out);
    }
  }
  return out;
};

const collectChildrenFromList = (list, parentId, expectedType) => {
  const out = [];
  if (!parentId) return out;
  const flat = flattenCategoryNodes(list, 0, new Set(), []);
  const seen = new Set();
  for (const node of flat) {
    const nodeId = normalizeId(getId(node));
    if (!nodeId || nodeId === parentId || seen.has(nodeId)) continue;
    if (!isDirectChildOf(node, parentId, expectedType)) continue;
    seen.add(nodeId);
    out.push(node);
  }
  return out;
};

/* =========================================================
   ALL DATA HELPERS
========================================================= */

const getValueType = (value) => {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  const t = typeof value;
  if (t === "boolean") return "boolean";
  if (t === "number") return "number";
  if (t === "string") {
    if (/^\d{4}-\d{2}-\d{2}T/.test(value)) return "date";
    return "string";
  }
  if (Array.isArray(value)) return "array";
  if (t === "object") return "object";
  return "unknown";
};

const formatValue = (value) => {
  if (value === null || value === undefined) return "—";
  const t = typeof value;
  if (t === "boolean") return value ? "true" : "false";
  if (t === "number") return String(value);
  if (t === "string") return value;
  if (Array.isArray(value)) return `Array(${value.length})`;
  if (t === "object") return `Object(${Object.keys(value).length})`;
  return String(value);
};

const formatDateValue = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

/* =========================================================
   LOADING SCREEN
========================================================= */

const LoadingScreen = memo(function LoadingScreen() {
  ensureStyles();

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading category details"
      className="scd-page relative isolate flex min-h-[70dvh] w-full items-center justify-center overflow-hidden bg-gradient-to-br from-seller-cream via-white to-seller-gold-50/70 px-3 py-10 sm:px-6 sm:py-12 lg:px-8"
    >
      <span
        aria-hidden="true"
        className="scd-float pointer-events-none absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-seller-gold-100/70 blur-3xl sm:h-96 sm:w-96 lg:h-[28rem] lg:w-[28rem]"
      />
      <span
        aria-hidden="true"
        className="scd-float pointer-events-none absolute left-1/3 top-1/3 h-40 w-40 rounded-full bg-seller-gold-200/50 blur-3xl"
        style={{ animationDelay: "-2.5s" }}
      />

      <div className="relative flex w-full max-w-sm flex-col items-center text-center">
        <div className="relative mb-6 h-16 w-16 sm:mb-7 sm:h-20 sm:w-20 md:h-24 md:w-24">
          <span
            aria-hidden="true"
            className="scd-spin absolute inset-0 rounded-full border-[3px] border-seller-gold-200/40 border-r-seller-gold border-t-seller-gold-deep"
          />
          <span
            aria-hidden="true"
            className="scd-pulse-ring absolute inset-[7px] rounded-full border border-seller-gold-200/60"
          />
          <span className="absolute inset-2.5 flex items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-white text-seller-gold-deep shadow-seller-md sm:inset-3 sm:rounded-3xl">
            <i
              aria-hidden="true"
              className="bi bi-grid-3x3-gap-fill text-lg sm:text-xl md:text-2xl"
            />
          </span>
        </div>

        <span className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.22em] text-seller-gold-deep sm:text-[11px]">
          SJR CROWNIA
        </span>
        <h2 className="mb-2 text-lg font-black tracking-[-0.02em] text-seller-navy sm:text-2xl md:text-[26px]">
          Loading Category
        </h2>
        <p className="max-w-xs text-xs leading-6 text-seller-muted sm:text-sm">
          Preparing the latest category details…
        </p>

        <span className="mt-6 inline-flex items-center gap-2 rounded-full border border-seller-border bg-seller-white/80 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-seller-muted shadow-seller-xs backdrop-blur sm:px-4 sm:text-[11px]">
          <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
            <span className="scd-pulse-ring absolute inset-0 rounded-full bg-seller-gold" />
            <span className="relative h-1.5 w-1.5 rounded-full bg-seller-gold" />
          </span>
          Syncing catalog
        </span>

        <div className="mt-8 grid w-full grid-cols-3 gap-2">
          <span className="scd-skeleton h-2 rounded-full" />
          <span className="scd-skeleton h-2 rounded-full" style={{ animationDelay: ".2s" }} />
          <span className="scd-skeleton h-2 rounded-full" style={{ animationDelay: ".4s" }} />
        </div>
      </div>
    </div>
  );
});

/* =========================================================
   NOT FOUND SCREEN
========================================================= */

const NotFoundScreen = memo(function NotFoundScreen({
  onBack,
  onRefresh,
  refreshing = false,
}) {
  ensureStyles();

  return (
    <div className="scd-page relative isolate flex min-h-[70dvh] w-full items-center justify-center overflow-hidden bg-gradient-to-br from-seller-cream via-white to-seller-gold-50/70 px-3 py-10 sm:px-6 sm:py-12 lg:px-8">
      <span
        aria-hidden="true"
        className="scd-float pointer-events-none absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-seller-gold-100/70 blur-3xl sm:h-80 sm:w-80"
      />

      <div className="scd-card relative w-full max-w-lg overflow-hidden rounded-2xl border border-seller-border bg-seller-white p-5 text-center shadow-seller-lg sm:rounded-3xl sm:p-8 md:p-10">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-seller-gold-deep via-seller-gold to-seller-gold-deep"
        />

        <span
          aria-hidden="true"
          className="relative mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep shadow-seller-xs sm:h-[72px] sm:w-[72px] sm:rounded-3xl"
        >
          <i className="bi bi-search text-2xl sm:text-3xl" />
        </span>

        <span className="mb-2 block text-[10px] font-extrabold uppercase tracking-[0.2em] text-seller-gold-deep sm:text-[11px]">
          SJR CROWNIA
        </span>
        <h1 className="mb-2 text-xl font-black tracking-[-0.02em] text-seller-navy sm:text-2xl md:text-3xl">
          Category Not Found
        </h1>
        <p className="mx-auto mb-6 max-w-md text-xs leading-6 text-seller-muted sm:text-sm">
          The category could not be loaded. Please refresh the category data
          and try again.
        </p>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-seller-border bg-seller-white px-4 py-3 text-xs font-bold text-seller-navy shadow-seller-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-seller-gold hover:bg-seller-gold-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none sm:text-sm"
          >
            <i aria-hidden="true" className="bi bi-arrow-left text-sm" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="scd-shine inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-seller-gold/40 bg-gradient-to-br from-seller-gold-deep via-seller-gold to-seller-gold-light px-4 py-3 text-xs font-extrabold text-seller-navy-deep shadow-seller-button transition-all duration-150 hover:-translate-y-0.5 hover:border-seller-gold hover:shadow-seller-button-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none disabled:pointer-events-none disabled:opacity-60 sm:text-sm"
          >
            <i
              aria-hidden="true"
              className={`bi ${
                refreshing ? "scd-spin bi-arrow-repeat" : "bi-arrow-clockwise"
              } text-sm`}
            />
            <span>{refreshing ? "Refreshing…" : "Refresh Data"}</span>
          </button>
        </div>
      </div>
    </div>
  );
});

/* =========================================================
   KPI RIBBON
========================================================= */

const KpiRibbon = memo(function KpiRibbon({
  childrenCount,
  levelLabel,
  statusLabel,
  productCount,
}) {
  const items = [
    {
      key: "children",
      label: "Children",
      value: childrenCount,
      icon: "bi-diagram-3-fill",
      tone: "text-seller-gold-deep bg-seller-gold-50 border-seller-gold-200",
    },
    {
      key: "level",
      label: "Level",
      value: levelLabel,
      icon: "bi-layers-fill",
      tone: "text-seller-sapphire-700 bg-seller-sapphire-50 border-seller-sapphire-200",
    },
    {
      key: "status",
      label: "Status",
      value: statusLabel,
      icon: "bi-broadcast",
      tone: "text-seller-emerald-700 bg-seller-emerald-50 border-seller-emerald-200",
    },
    {
      key: "products",
      label: "Products",
      value: productCount === null
        ? "Not reported"
        : new Intl.NumberFormat("en-IN").format(productCount),
      icon: "bi-box-seam-fill",
      tone: "text-seller-warning-700 bg-seller-warning-50 border-seller-warning-200",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-3.5 lg:gap-4">
      {items.map((item, i) => (
        <div
          key={item.key}
          className="scd-card scd-pop group relative overflow-hidden rounded-2xl border border-seller-border bg-seller-white p-3.5 shadow-seller-xs hover:border-seller-gold/50 hover:shadow-seller-sm sm:p-4"
          style={{ animationDelay: `${i * 0.05}s` }}
        >
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${item.tone} transition-transform duration-200 group-hover:scale-105 sm:h-10 sm:w-10`}
            >
              <i className={`bi ${item.icon} text-sm sm:text-base`} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[9px] font-black uppercase tracking-[0.14em] text-seller-muted sm:text-[10px]">
                {item.label}
              </p>
              <p className="scd-pop mt-0.5 truncate text-sm font-black tabular-nums leading-tight text-seller-navy sm:text-base">
                {item.value}
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
});

/* =========================================================
   REFRESH DATA BAR
========================================================= */

const RefreshDataBar = memo(function RefreshDataBar({
  refreshing,
  onRefresh,
  categoryName,
}) {
  ensureStyles();

  return (
    <div className="scd-rise relative overflow-hidden rounded-2xl border border-seller-border bg-gradient-to-r from-seller-white via-seller-white to-seller-gold-50/60 shadow-seller-xs">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-seller-gold to-transparent"
      />
      <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-4">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep sm:h-11 sm:w-11"
          >
            <i className="bi bi-database-check text-base sm:text-lg" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-black text-seller-navy sm:text-sm">
              Live Category Data
            </p>
            <p className="mt-0.5 truncate text-[10px] leading-5 text-seller-muted sm:text-xs">
              {categoryName
                ? `Latest data for ${categoryName}`
                : "Refresh category and hierarchy data"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label={refreshing ? "Refreshing category data" : "Refresh category data"}
          className="scd-shine group/refresh inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-seller-gold/40 bg-gradient-to-br from-seller-gold-deep via-seller-gold to-seller-gold-light px-4 py-2.5 text-xs font-extrabold text-seller-navy-deep shadow-seller-button transition-all duration-150 hover:-translate-y-0.5 hover:border-seller-gold hover:shadow-seller-button-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none disabled:pointer-events-none disabled:opacity-60 sm:w-auto sm:min-w-[150px] sm:text-sm"
        >
          <i
            aria-hidden="true"
            className={`bi ${
              refreshing
                ? "scd-spin bi-arrow-repeat"
                : "bi-arrow-clockwise transition-transform duration-150 group-hover/refresh:rotate-180 motion-reduce:transform-none"
            } text-sm`}
          />
          <span>{refreshing ? "Refreshing…" : "Refresh Data"}</span>
        </button>
      </div>
    </div>
  );
});

/* =========================================================
   CHILD CARD
========================================================= */

const ChildCarouselCard = memo(function ChildCarouselCard({ child, onView }) {
  const id = getId(child);
  const name = getName(child) || "Untitled";
  const image = getImage(child);
  const status = getStatus(child);

  const isActive =
    status === true ||
    status === "active" ||
    status === "Active" ||
    status === "ACTIVE";

  const productCount = readProductCount(child);

  return (
    <article className="scd-card group flex h-full flex-col overflow-hidden rounded-2xl border border-seller-border bg-seller-white shadow-seller-xs hover:border-seller-gold/60 hover:shadow-seller-md">
      <div className="relative aspect-[16/10] overflow-hidden bg-seller-surface-soft">
        {image ? (
          <img
            src={image}
            alt={name}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-seller-muted">
            <i aria-hidden="true" className="bi bi-image text-3xl" />
          </div>
        )}

        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/40 to-transparent"
        />

        <span
          className={`absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-black uppercase tracking-wider shadow-seller-xs backdrop-blur ${
            isActive
              ? "border-seller-emerald-200 bg-seller-emerald-50/95 text-seller-emerald-700"
              : "border-seller-border bg-white/95 text-seller-muted"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${
              isActive ? "bg-seller-emerald-500" : "bg-seller-muted"
            }`}
          />
          {isActive ? "Active" : "Inactive"}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-3.5 sm:p-4">
        <h4
          className="line-clamp-2 text-sm font-black leading-snug text-seller-navy sm:text-[15px]"
          title={name}
        >
          {name}
        </h4>

        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-seller-gold-200 bg-seller-gold-50 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-seller-gold-deep">
            <i aria-hidden="true" className="bi bi-box-seam text-[10px]" />
            {productCount === null
              ? "Product count unavailable"
              : `${new Intl.NumberFormat("en-IN").format(productCount)} ${productCount === 1 ? "Product" : "Products"}`}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onView(id)}
          className="group/btn mt-1 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-br from-seller-navy-deep to-seller-navy px-3 py-2 text-xs font-extrabold text-white shadow-seller-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-seller-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none"
        >
          <i aria-hidden="true" className="bi bi-eye text-sm" />
          <span>View</span>
          <i
            aria-hidden="true"
            className="bi bi-arrow-right text-[11px] transition-transform duration-150 group-hover/btn:translate-x-0.5 motion-reduce:transform-none"
          />
        </button>
      </div>
    </article>
  );
});

/* =========================================================
   CHILDREN CAROUSEL — 4 cards per row on desktop
   Breakpoints: 1 / 2 / 3 / 4 at mobile / sm / md / lg+
========================================================= */

const CAROUSEL_INTERVAL_MS = 4200;
const CAROUSEL_MAX_DOTS = 12;

const ChildrenCarousel = memo(function ChildrenCarousel({
  items,
  title,
  subtitle,
  onView,
  loading = false,
}) {
  ensureStyles();

  const trackRef = useRef(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = items.length;

  const step = useCallback(() => {
    const track = trackRef.current;
    if (!track) return 0;
    const first = track.querySelector("[data-carousel-item]");
    if (!first) return 0;
    const gap = parseFloat(getComputedStyle(track).columnGap || "0") || 0;
    return first.getBoundingClientRect().width + gap;
  }, []);

  const goTo = useCallback(
    (target, behavior = "smooth") => {
      const track = trackRef.current;
      if (!track) return;
      const s = step();
      if (!s) return;
      const clamped = Math.max(0, Math.min(count - 1, target));
      track.scrollTo({ left: clamped * s, behavior });
      setIndex(clamped);
    },
    [count, step]
  );

  const next = useCallback(() => {
    goTo(index >= count - 1 ? 0 : index + 1);
  }, [goTo, index, count]);

  const prev = useCallback(() => {
    goTo(index <= 0 ? count - 1 : index - 1);
  }, [goTo, index, count]);

  useEffect(() => {
    if (paused || count < 2) return undefined;
    const id = window.setInterval(next, CAROUSEL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [paused, count, next]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return undefined;

    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const s = step();
        if (s <= 0) return;
        const i = Math.round(track.scrollLeft / s);
        setIndex(Math.max(0, Math.min(count - 1, i)));
      });
    };

    onScroll();
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      track.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [count, step]);

  useEffect(() => {
    const onResize = () => {
      const track = trackRef.current;
      if (!track) return;
      const s = step();
      if (s <= 0) return;
      track.scrollTo({ left: index * s, behavior: "auto" });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [index, step]);

  return (
    <section
      aria-label={title}
      aria-roledescription="carousel"
      className="relative overflow-hidden rounded-2xl border border-seller-border bg-seller-white shadow-seller-xs sm:rounded-3xl"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-seller-border-light px-4 py-3.5 sm:px-5 sm:py-4">
        <div className="min-w-0">
          <p className="mb-0.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-seller-gold-deep sm:text-[11px]">
            Category Structure
          </p>
          <h3 className="truncate text-base font-black tracking-[-0.01em] text-seller-navy sm:text-lg">
            {title}
          </h3>
          <p className="mt-0.5 truncate text-xs text-seller-muted sm:text-sm">
            {subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-seller-gold-200 bg-seller-gold-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.1em] text-seller-gold-deep sm:text-[11px]">
            <i aria-hidden="true" className="bi bi-grid-3x3-gap-fill text-[10px]" />
            {count} {count === 1 ? "Item" : "Items"}
          </span>

          {count > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={prev}
                aria-label="Previous item"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-seller-border bg-seller-white text-seller-navy shadow-seller-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-seller-gold hover:bg-seller-gold-50 hover:text-seller-gold-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none"
              >
                <i aria-hidden="true" className="bi bi-chevron-left text-sm" />
              </button>
              <button
                type="button"
                onClick={next}
                aria-label="Next item"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-seller-border bg-seller-white text-seller-navy shadow-seller-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-seller-gold hover:bg-seller-gold-50 hover:text-seller-gold-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none"
              >
                <i aria-hidden="true" className="bi bi-chevron-right text-sm" />
              </button>
            </div>
          )}
        </div>
      </header>

      {count === 0 && loading ? (
        <div role="status" aria-live="polite" className="flex items-center justify-center gap-3 px-4 py-12 text-xs font-semibold text-seller-muted sm:px-5">
          <i aria-hidden="true" className="bi bi-arrow-repeat scd-spin text-base text-seller-gold-deep" />
          <span>Loading child categories…</span>
        </div>
      ) : count === 0 ? (
        <div className="px-4 py-12 text-center sm:px-5">
          <span
            aria-hidden="true"
            className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep"
          >
            <i className="bi bi-inbox text-xl" />
          </span>
          <p className="text-sm font-black text-seller-navy sm:text-base">
            No child categories
          </p>
          <p className="mt-1 text-xs text-seller-muted sm:text-sm">
            There are currently no children connected to this category.
          </p>
        </div>
      ) : (
        <div
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={() => setPaused(false)}
          onTouchStart={() => setPaused(true)}
          onTouchEnd={() => setPaused(false)}
        >
          <ul
            ref={trackRef}
            role="list"
            className="scd-track flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-4 pb-2 pt-4 sm:gap-4 sm:px-5 sm:pt-5"
          >
            {items.map((child, i) => (
              <li
                key={normalizeId(getId(child)) || `child-${i}`}
                data-carousel-item
                /* 1 mobile / 2 sm / 3 md / 4 lg+ — exactly 4 on desktop */
                className="w-[86%] flex-shrink-0 snap-start sm:w-[calc(50%-0.5rem)] md:w-[calc(33.333%-0.667rem)] lg:w-[calc(25%-0.75rem)]"
              >
                <ChildCarouselCard child={child} onView={onView} />
              </li>
            ))}
          </ul>

          {count > 1 && count <= CAROUSEL_MAX_DOTS && (
            <div
              role="tablist"
              aria-label="Carousel navigation"
              className="flex items-center justify-center gap-1.5 pb-4 pt-2"
            >
              {items.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  onClick={() => goTo(i)}
                  aria-selected={i === index}
                  aria-label={`Go to item ${i + 1} of ${count}`}
                  className={`h-1.5 rounded-full transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 ${
                    i === index
                      ? "w-6 bg-seller-gold-deep"
                      : "w-1.5 bg-seller-border hover:bg-seller-gold"
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
});

/* =========================================================
   ALL CATEGORY DATA
========================================================= */

const FIELD_GROUPS = [
  {
    label: "Identity",
    icon: "bi-fingerprint",
    keys: [
      "name", "categoryName", "subcategoryName", "subCategoryName",
      "subSubcategoryName", "subsubcategoryName",
      "title", "label", "slug", "code", "sku",
    ],
  },
  {
    label: "Hierarchy",
    icon: "bi-diagram-3",
    keys: [
      "level", "type", "categoryType", "category_type",
      "categoryLevel", "category_level",
    ],
  },
  {
    label: "Content",
    icon: "bi-text-paragraph",
    keys: [
      "description", "shortDescription", "short_description",
      "longDescription", "long_description", "content", "notes",
    ],
  },
  {
    label: "Media",
    icon: "bi-image",
    keys: [
      "image", "imageUrl", "image_url", "thumbnail",
      "icon", "banner", "coverImage", "cover_image",
    ],
  },
  {
    label: "Status",
    icon: "bi-toggle-on",
    keys: [
      "isActive", "is_active", "active", "status",
      "isLocked", "is_locked", "locked",
      "isDeleted", "is_deleted", "isFeatured", "is_featured",
      "visibility", "published",
    ],
  },
  {
    label: "Counts",
    icon: "bi-calculator",
    keys: [
      "productCount", "product_count", "productsCount", "products_count",
      "subCategoriesCount", "subcategoriesCount", "subCategoryCount", "sub_category_count",
      "childrenCount", "children_count", "childCount", "child_count",
      "subSubCategoriesCount", "subSubcategoriesCount", "subSubCategoryCount", "sub_sub_category_count",
      "order", "sortOrder", "sort_order", "position",
    ],
  },
  {
    label: "Timestamps",
    icon: "bi-calendar",
    keys: [
      "createdAt", "created_at", "updatedAt", "updated_at",
      "deletedAt", "deleted_at", "publishedAt", "published_at",
    ],
  },
];

const HIDDEN_ID_KEYS = new Set([
  "id",
  "_id",
  "uuid",
  "categoryId",
  "category_id",
  "subcategoryId",
  "subcategory_id",
  "subCategoryId",
  "subSubcategoryId",
  "subsubcategoryId",
  "parentId",
  "parent_id",
  "parentCategoryId",
  "parent_category_id",
  "parentSubcategoryId",
  "parent_subcategory_id",
  "parentSubCategoryId",
  "parent_sub_category_id",
]);

const SKIP_NESTED_KEYS = new Set([
  "category", "subcategory", "subCategory",
  "children", "subcategories", "subCategories",
  "subSubcategories", "subsubcategories",
]);

const TYPE_TONES = {
  boolean: "bg-seller-emerald-50 text-seller-emerald-700 border-seller-emerald-200",
  number: "bg-seller-sapphire-50 text-seller-sapphire-700 border-seller-sapphire-200",
  date: "bg-seller-gold-50 text-seller-gold-deep border-seller-gold-200",
  array: "bg-seller-warning-50 text-seller-warning-700 border-seller-warning-200",
  object: "bg-seller-navy/[0.04] text-seller-navy border-seller-border",
  null: "bg-seller-surface-soft text-seller-muted border-seller-border",
  undefined: "bg-seller-surface-soft text-seller-muted border-seller-border",
  string: "bg-seller-surface-soft text-seller-muted border-seller-border",
};

const DataRow = memo(function DataRow({ dataKey, value, onCopy, copied }) {
  const type = getValueType(value);
  const isDate = type === "date";
  const display = isDate ? formatDateValue(value) : formatValue(value);
  const canCopy = value !== null && value !== undefined && typeof value !== "object";
  const tone = TYPE_TONES[type] || TYPE_TONES.string;

  return (
    <div className="grid grid-cols-1 gap-1 px-3 py-2.5 sm:grid-cols-[minmax(150px,220px)_1fr] sm:items-center sm:gap-3 sm:px-4">
      <dt className="flex min-w-0 items-center gap-2">
        <code
          className="truncate font-mono text-[11px] font-bold text-seller-navy-light sm:text-xs"
          title={dataKey}
        >
          {dataKey}
        </code>
        <span
          className={`inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${tone}`}
        >
          {type}
        </span>
      </dt>

      <dd className="flex min-w-0 items-start gap-2">
        <span
          className="min-w-0 flex-1 break-words font-mono text-[11px] text-seller-text sm:text-xs"
          title={typeof value === "object" ? undefined : String(value ?? "")}
        >
          {display}
        </span>

        {canCopy ? (
          <button
            type="button"
            onClick={() => onCopy(dataKey, value)}
            aria-label={`Copy ${dataKey}`}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-seller-muted transition-colors duration-150 hover:bg-seller-gold-50 hover:text-seller-gold-deep"
          >
            <i
              aria-hidden="true"
              className={`bi ${copied ? "bi-check2 text-seller-emerald-600" : "bi-clipboard"} text-[11px]`}
            />
          </button>
        ) : null}
      </dd>
    </div>
  );
});

const DataGroup = memo(function DataGroup({ label, icon, entries, onCopy, copiedKey }) {
  if (!entries || entries.length === 0) return null;

  return (
    <div className="scd-row overflow-hidden rounded-2xl border border-seller-border bg-seller-surface-soft/50">
      <div className="flex items-center gap-2 border-b border-seller-border-light bg-seller-white px-3 py-2.5 sm:px-4">
        <i aria-hidden="true" className={`bi ${icon} text-sm text-seller-gold-deep`} />
        <span className="text-[10px] font-black uppercase tracking-[0.14em] text-seller-navy sm:text-[11px]">
          {label}
        </span>
        <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-seller-gold-100 px-2 text-[10px] font-extrabold tabular-nums text-seller-gold-deep">
          {entries.length}
        </span>
      </div>

      <dl className="divide-y divide-seller-border-light">
        {entries.map(({ key, value }) => (
          <DataRow
            key={key}
            dataKey={key}
            value={value}
            onCopy={onCopy}
            copied={copiedKey === key}
          />
        ))}
      </dl>
    </div>
  );
});

const buildGroupEntries = (source, claimed, allowSkipNested) => {
  const entries = [];
  if (!source || typeof source !== "object") return entries;

  for (const key of Object.keys(source)) {
    if (claimed.has(key)) continue;
    if (HIDDEN_ID_KEYS.has(key)) continue;
    const value = source[key];
    if (value === undefined || typeof value === "function") continue;
    if (allowSkipNested && SKIP_NESTED_KEYS.has(key)) continue;
    claimed.add(key);
    entries.push({ key, value });
  }
  return entries;
};

const CategoryDetailsAllData = memo(function CategoryDetailsAllData({ item, itemType }) {
  const [copiedKey, setCopiedKey] = useState(null);
  const [expanded, setExpanded] = useState(false);

  const handleCopy = useCallback((key, value) => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      navigator.clipboard.writeText(String(value));
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1200);
    } catch {
      /* Clipboard access denied — ignore */
    }
  }, []);

  const groups = useMemo(() => {
    if (!item || typeof item !== "object") return [];

    const claimed = new Set();
    const result = [];

    for (const group of FIELD_GROUPS) {
      const entries = [];
      for (const key of group.keys) {
        if (claimed.has(key)) continue;
        if (HIDDEN_ID_KEYS.has(key)) continue;
        if (!(key in item)) continue;
        const value = item[key];
        if (value === undefined) continue;
        claimed.add(key);
        entries.push({ key, value });
      }
      if (entries.length > 0) {
        result.push({ label: group.label, icon: group.icon, entries });
      }
    }

    const others = buildGroupEntries(item, claimed, true);
    if (others.length > 0) {
      result.push({ label: "Other", icon: "bi-list-ul", entries: others });
    }

    const parentCategory = item.category;
    if (
      parentCategory &&
      typeof parentCategory === "object" &&
      normalizeId(getId(parentCategory)) !== normalizeId(getId(item))
    ) {
      const parentClaimed = new Set();
      const entries = buildGroupEntries(parentCategory, parentClaimed, true);
      if (entries.length > 0) {
        result.push({
          label: "Parent Category",
          icon: "bi-folder-symlink",
          entries,
        });
      }
    }

    const parentSubcategory = item.subcategory;
    if (parentSubcategory && typeof parentSubcategory === "object") {
      const parentClaimed = new Set();
      const entries = buildGroupEntries(parentSubcategory, parentClaimed, true);
      if (entries.length > 0) {
        result.push({
          label: "Parent Subcategory",
          icon: "bi-diagram-2",
          entries,
        });
      }
    }

    return result;
  }, [item]);

  const totalFields = useMemo(
    () => groups.reduce((sum, g) => sum + g.entries.length, 0),
    [groups]
  );

  if (!item) return null;

  return (
    <section
      aria-labelledby="all-data-title"
      className="scd-card scd-defer relative isolate w-full overflow-hidden rounded-2xl border border-seller-border bg-seller-white p-4 shadow-seller-sm sm:rounded-3xl sm:p-6 lg:p-7"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-seller-gold-deep via-seller-gold to-seller-gold-deep"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-20 h-48 w-48 rounded-full bg-seller-gold-100/60 blur-3xl"
      />

      <header className="relative mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-5">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep shadow-seller-xs sm:h-12 sm:w-12"
          >
            <i className="bi bi-list-columns-reverse text-lg sm:text-xl" />
          </span>
          <div className="min-w-0">
            <p className="mb-0.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-seller-gold-deep sm:text-[11px]">
              Complete Snapshot
            </p>
            <h3
              id="all-data-title"
              className="truncate text-base font-black tracking-[-0.01em] text-seller-navy sm:text-lg"
            >
              All Category Data
            </h3>
            <p className="mt-0.5 truncate text-xs text-seller-muted sm:text-sm">
              Every field returned by the API for this {itemType || "category"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-seller-gold-200 bg-seller-gold-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.12em] text-seller-gold-deep sm:text-[11px]">
            <i aria-hidden="true" className="bi bi-hash text-[11px]" />
            {totalFields} {totalFields === 1 ? "field" : "fields"}
          </span>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-controls="all-data-body"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-seller-border bg-seller-white px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.12em] text-seller-navy shadow-seller-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-seller-gold hover:bg-seller-gold-50 sm:text-[11px]"
          >
            <i
              aria-hidden="true"
              className={`bi ${expanded ? "bi-chevron-up" : "bi-chevron-down"} text-[11px] transition-transform duration-200`}
            />
            {expanded ? "Hide" : "Show"}
          </button>
        </div>
      </header>

      {expanded ? (
        <div id="all-data-body" className="scd-fade relative space-y-4 sm:space-y-5">
          {groups.length > 0 ? (
            groups.map((group) => (
              <DataGroup
                key={group.label}
                label={group.label}
                icon={group.icon}
                entries={group.entries}
                onCopy={handleCopy}
                copiedKey={copiedKey}
              />
            ))
          ) : (
            <p className="rounded-xl border border-dashed border-seller-border bg-seller-surface-soft px-4 py-6 text-center text-xs text-seller-muted sm:text-sm">
              No field data available for this item.
            </p>
          )}
        </div>
      ) : (
        <p className="relative rounded-xl border border-dashed border-seller-border bg-seller-surface-soft px-4 py-4 text-center text-xs text-seller-muted sm:text-sm">
          Tap{" "}
          <span className="font-black text-seller-navy">Show</span>{" "}
          to reveal all {totalFields} field{totalFields === 1 ? "" : "s"} returned
          by the API.
        </p>
      )}
    </section>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SellerCategoryDetails = memo(function SellerCategoryDetails({ type: routeType }) {
  ensureStyles();

  const navigate = useNavigate();
  const dispatch = useDispatch();
  const location = useLocation();

  const { categoryId, subcategoryId, subSubcategoryId, id } = useParams();

  const routeId = useMemo(
    () => normalizeId(subSubcategoryId ?? subcategoryId ?? categoryId ?? id),
    [categoryId, subcategoryId, subSubcategoryId, id]
  );

  const {
    isSellerLoggedIn,
    hasAdministrativeAccess,
    isCreatedBySeller,
    isItemLocked,
    getItemPermission,
  } = useSeller();

  const categories = useSelector(selectCategories);
  const childrenMap = useSelector((state) => state?.categories?.childrenMap ?? {});
  const categoryFromRedux = useSelector((state) =>
    routeId ? selectCategoryById(state, routeId) : null
  );
  const hierarchy = useSelector(selectCategoryHierarchy);
  const reduxError = useSelector(selectCategoryError);

  const [fetchedItem, setFetchedItem] = useState(null);
  const [fetchedHierarchy, setFetchedHierarchy] = useState(null);

  const [fetchedChildren, setFetchedChildren] = useState({
    forId: null,
    items: [],
  });

  const [pageLoading, setPageLoading] = useState(true);
  const [childrenLoading, setChildrenLoading] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [modal, setModal] = useState({ open: false, message: "" });
  const [refreshMessage, setRefreshMessage] = useState("");
  const [childrenRetryToken, setChildrenRetryToken] = useState(0);

  const requestInFlightRef = useRef(false);
  const mountedRef = useRef(false);
  const requestSequenceRef = useRef(0);
  const parentFetchRef = useRef(new Set());
  const childrenFetchRef = useRef(new Set());
  const activeChildFetchIdRef = useRef(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestSequenceRef.current += 1;
      requestInFlightRef.current = false;
    };
  }, []);

  useEffect(() => {
    setFetchedItem(null);
    setFetchedHierarchy(null);
    setFetchedChildren({ forId: null, items: [] });
    setDataLoaded(false);
    setPageLoading(true);
    setChildrenLoading(false);
    setModal({ open: false, message: "" });
    setRefreshMessage("");
    requestInFlightRef.current = false;
    requestSequenceRef.current += 1;
    parentFetchRef.current = new Set();
    childrenFetchRef.current = new Set();
    activeChildFetchIdRef.current = null;
  }, [routeId]);

  const loadCategoryData = useCallback(
    async ({ showRefreshState = false } = {}) => {
      if (!routeId) {
        if (mountedRef.current) {
          setPageLoading(false);
          setRefreshing(false);
          setDataLoaded(true);
        }
        return false;
      }
      if (requestInFlightRef.current) return false;

      const requestSequence = requestSequenceRef.current + 1;
      requestSequenceRef.current = requestSequence;
      requestInFlightRef.current = true;

      if (mountedRef.current) {
        if (showRefreshState) setRefreshing(true);
        else setPageLoading(true);
        setRefreshMessage("");
        setModal({ open: false, message: "" });
      }

      try {
        const categoryPromise = dispatch(fetchCategory(routeId)).unwrap();
        const hierarchyPromise = dispatch(fetchCategoryHierarchy(routeId)).unwrap();

        const results = await Promise.allSettled([categoryPromise, hierarchyPromise]);
        if (requestSequence !== requestSequenceRef.current) return false;

        const [categoryResult, hierarchyResult] = results;

        let resolvedCategory = null;
        if (categoryResult.status === "fulfilled") {
          resolvedCategory = extractCategoryFromResponse(categoryResult.value);
        }
        if (resolvedCategory) {
          const returnedId = normalizeId(getId(resolvedCategory));
          if (returnedId && returnedId !== routeId) resolvedCategory = null;
        }

        let resolvedHierarchy = null;
        if (hierarchyResult.status === "fulfilled") {
          resolvedHierarchy = extractHierarchyFromResponse(hierarchyResult.value);
        }

        if (
          resolvedCategory &&
          mountedRef.current &&
          requestSequence === requestSequenceRef.current
        ) {
          setFetchedItem(resolvedCategory);
        }
        if (
          resolvedHierarchy &&
          mountedRef.current &&
          requestSequence === requestSequenceRef.current
        ) {
          setFetchedHierarchy(resolvedHierarchy);
        }

        const failedResult = results.find(
          (result) =>
            result.status === "rejected" &&
            !isConditionRejection(result.reason)
        );

        const hasReduxItem = Boolean(categoryFromRedux);
        const hasFetchedItem = Boolean(resolvedCategory);

        if (failedResult && !hasReduxItem && !hasFetchedItem) {
          const message = getErrorMessage(failedResult.reason);
          if (mountedRef.current && requestSequence === requestSequenceRef.current) {
            setModal({ open: true, message });
            setDataLoaded(true);
          }
          return false;
        }

        if (mountedRef.current && requestSequence === requestSequenceRef.current) {
          setDataLoaded(true);
          if (showRefreshState) setRefreshMessage("Category data refreshed successfully.");
        }
        return true;
      } catch (error) {
        if (mountedRef.current && requestSequence === requestSequenceRef.current) {
          setModal({ open: true, message: getErrorMessage(error) });
          setDataLoaded(true);
        }
        return false;
      } finally {
        if (requestSequence === requestSequenceRef.current) {
          requestInFlightRef.current = false;
          if (mountedRef.current) {
            setPageLoading(false);
            setRefreshing(false);
          }
        }
      }
    },
    [dispatch, routeId, categoryFromRedux]
  );

  useEffect(() => {
    if (!routeId) {
      setPageLoading(false);
      setDataLoaded(true);
      return;
    }
    loadCategoryData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeId, isSellerLoggedIn]);

  const effectiveHierarchy = fetchedHierarchy ?? hierarchy;

  const selectedItem = useMemo(() => {
    if (!routeId) return null;
    if (categoryFromRedux) return categoryFromRedux;
    if (fetchedItem) {
      const fetchedId = normalizeId(getId(fetchedItem));
      if (!fetchedId || fetchedId === routeId) return fetchedItem;
    }
    const direct = findCategoryItem(categories, routeId);
    if (direct) return direct;
    const hierarchyItem = findCategoryItem(effectiveHierarchy, routeId);
    if (hierarchyItem) return hierarchyItem;
    const routeStateItem = location.state?.category ?? location.state?.item ?? null;
    if (routeStateItem && normalizeId(getId(routeStateItem)) === routeId) {
      return routeStateItem;
    }
    return null;
  }, [
    categories,
    categoryFromRedux,
    effectiveHierarchy,
    fetchedItem,
    location.state,
    routeId,
  ]);

  const itemType = useMemo(() => {
    const routeTypeHint =
      routeType === "sub-subcategory" ? "subsubcategory" : routeType;
    if (["category", "subcategory", "subsubcategory"].includes(routeTypeHint)) {
      return routeTypeHint;
    }
    return detectItemType(selectedItem);
  }, [selectedItem, routeType]);
  const typeLabel = getTypeLabel(itemType);

  useEffect(() => {
    if (!selectedItem) return;
    if (itemType === "category") return;

    const parentCategoryId = getParentCategoryId(selectedItem);
    const parentSubcategoryId =
      itemType === "subsubcategory" ? getParentSubcategoryId(selectedItem) : "";

    const ids = [parentCategoryId, parentSubcategoryId].filter(Boolean);
    for (const pid of ids) {
      if (categoryFromRedux?.id && normalizeId(categoryFromRedux.id) === pid) continue;
      if (parentFetchRef.current.has(pid)) continue;
      parentFetchRef.current.add(pid);
      dispatch(fetchCategory(pid));
    }
  }, [selectedItem, itemType, dispatch, categoryFromRedux]);

  const enrichedItem = useMemo(() => {
    if (!selectedItem) return null;
    const itemId = normalizeId(getId(selectedItem));
    const hierarchyItem = findCategoryItem(effectiveHierarchy, itemId);
    const hierarchyChildren = getSubcategories(hierarchyItem);
    const selectedChildren = getSubcategories(selectedItem);
    const directChildren =
      hierarchyChildren.length > 0
        ? hierarchyChildren
        : selectedChildren.length > 0
        ? selectedChildren
        : getMappedChildren(childrenMap, itemId);
    const childAliases =
      itemType === "category"
        ? { subcategories: directChildren, subCategories: directChildren }
        : {
            subSubcategories: directChildren,
            subSubCategories: directChildren,
            subsubcategories: directChildren,
          };

    if (itemType === "category") {
      return { ...selectedItem, ...childAliases, children: directChildren };
    }

    const parentCategoryId = getParentCategoryId(selectedItem);
    const parentSubcategoryId =
      itemType === "subsubcategory" ? getParentSubcategoryId(selectedItem) : "";

    let parentCategory = selectedItem.category ?? null;
    let parentSubcategory = selectedItem.subcategory ?? null;

    for (const cat of categories) {
      const catId = normalizeId(getId(cat));
      if (parentCategoryId && catId === parentCategoryId) parentCategory = cat;
      if (parentCategoryId || parentSubcategoryId) {
        const subs = getSubcategories(cat);
        for (const sub of subs) {
          const subId = normalizeId(getId(sub));
          if (parentSubcategoryId && subId === parentSubcategoryId) {
            parentSubcategory = sub;
            if (!parentCategory) parentCategory = cat;
          }
        }
      }
      if (parentCategory && parentSubcategory) break;
    }

    if (!parentCategory && parentCategoryId && categoryFromRedux) {
      if (normalizeId(getId(categoryFromRedux)) === parentCategoryId) {
        parentCategory = categoryFromRedux;
      }
    }

    return {
      ...selectedItem,
      ...childAliases,
      children: directChildren,
      category: parentCategory ?? selectedItem.category ?? null,
      subcategory: parentSubcategory ?? selectedItem.subcategory ?? null,
    };
  }, [
    selectedItem,
    categories,
    categoryFromRedux,
    itemType,
    effectiveHierarchy,
    childrenMap,
  ]);

  const name = getName(enrichedItem);
  const description = getDescription(enrichedItem);
  const status = getStatus(enrichedItem);
  const image = getImage(enrichedItem);

  const childType = useMemo(() => {
    if (itemType === "category") return "subcategory";
    if (itemType === "subcategory") return "subsubcategory";
    return null;
  }, [itemType]);

  const currentItemId = useMemo(
    () => normalizeId(getId(enrichedItem)),
    [enrichedItem]
  );

  const children = useMemo(() => {
    if (!enrichedItem || !childType) return [];
    if (!currentItemId) return [];

    const collected = [];
    const seen = new Set();

    const push = (node) => {
      if (!node || typeof node !== "object") return;
      const nodeId = normalizeId(getId(node));
      if (!nodeId || nodeId === currentItemId || seen.has(nodeId)) return;
      seen.add(nodeId);
      collected.push(node);
    };

    const pushAll = (list) => {
      if (!Array.isArray(list)) return;
      for (const node of list) push(node);
    };

    if (itemType === "category") pushAll(getSubcategories(enrichedItem));
    else pushAll(getSubSubcategories(enrichedItem));

    if (fetchedChildren.forId && fetchedChildren.forId === currentItemId) {
      pushAll(fetchedChildren.items);
    }

    pushAll(getMappedChildren(childrenMap, currentItemId));
    pushAll(getMappedChildren(effectiveHierarchy?.childrenMap, currentItemId));

    pushAll(collectChildrenFromList(categories, currentItemId, childType));

    return collected;
  }, [
    enrichedItem,
    itemType,
    childType,
    currentItemId,
    fetchedChildren,
    childrenMap,
    effectiveHierarchy,
    categories,
  ]);

  useEffect(() => {
    if (!enrichedItem || !childType) return;
    if (!currentItemId) return;
    if (children.length > 0) return;
    if (Object.prototype.hasOwnProperty.call(childrenMap, currentItemId)) return;
    if (childrenFetchRef.current.has(currentItemId)) return;

    childrenFetchRef.current.add(currentItemId);
    activeChildFetchIdRef.current = currentItemId;

    (async () => {
      setChildrenLoading(true);
      try {
        const result = await dispatch(fetchCategoryChildren(currentItemId)).unwrap();
        if (!mountedRef.current) return;
        if (activeChildFetchIdRef.current !== currentItemId) return;

        const list = extractChildrenFromResponse(result);
        if (Array.isArray(list)) {
          setFetchedChildren({ forId: currentItemId, items: list });
        }
      } catch (error) {
        if (!mountedRef.current || activeChildFetchIdRef.current !== currentItemId) return;
        childrenFetchRef.current.delete(currentItemId);
        if (!isConditionRejection(error)) {
          setModal({ open: true, message: getErrorMessage(error, "Unable to load child categories.") });
        }
      } finally {
        if (mountedRef.current && activeChildFetchIdRef.current === currentItemId) {
          setChildrenLoading(false);
        }
      }
    })();
  }, [
    enrichedItem,
    childType,
    currentItemId,
    children.length,
    childrenMap,
    childrenRetryToken,
    dispatch,
  ]);

  const childrenCount = children.length;

  const reduxErrorMessage = useMemo(
    () => (reduxError ? getErrorMessage(reduxError) : ""),
    [reduxError]
  );

  const permission = useMemo(() => {
    if (!enrichedItem) {
      return { canEdit: false, locked: false, isCreator: false, isAdmin: false };
    }

    let contextPermission = null;
    try {
      if (typeof getItemPermission === "function") {
        contextPermission = getItemPermission(enrichedItem);
      }
    } catch {
      contextPermission = null;
    }

    const isAdmin = Boolean(hasAdministrativeAccess);

    let creator = false;
    try {
      if (typeof isCreatedBySeller === "function") {
        creator = Boolean(isCreatedBySeller(enrichedItem));
      }
    } catch {
      creator = false;
    }

    let locked = false;
    try {
      if (typeof isItemLocked === "function") {
        locked = Boolean(isItemLocked(enrichedItem));
      }
    } catch {
      locked = Boolean(enrichedItem?.isLocked);
    }

    const calculatedCanEdit = isAdmin || (creator && !locked);

    return {
      canEdit: contextPermission?.canEdit ?? calculatedCanEdit,
      locked: contextPermission?.locked ?? locked,
      isCreator: contextPermission?.isCreator ?? creator,
      isAdmin: contextPermission?.isAdmin ?? isAdmin,
    };
  }, [
    getItemPermission,
    hasAdministrativeAccess,
    isCreatedBySeller,
    isItemLocked,
    enrichedItem,
  ]);

  const handleBack = useCallback(() => {
    navigate("/seller/categories");
  }, [navigate]);

  const handleEdit = useCallback(() => {
    const currentId = getId(enrichedItem);
    if (!currentId) return;
    if (itemType === "subcategory") {
      navigate(`/seller/categories/subcategory/edit/${encodeURIComponent(currentId)}`);
      return;
    }
    if (itemType === "subsubcategory") {
      navigate(`/seller/categories/sub-subcategory/edit/${encodeURIComponent(currentId)}`);
      return;
    }
    navigate(`/seller/categories/edit/${encodeURIComponent(currentId)}`);
  }, [itemType, navigate, enrichedItem]);

  const handleViewChild = useCallback(
    (childId) => {
      const normalized = normalizeId(childId);
      if (!normalized) return;
      const nextType = itemType === "category" ? "subcategory" : "subsubcategory";
      if (nextType === "subcategory") {
        navigate(`/seller/categories/details/subcategory/${encodeURIComponent(normalized)}`);
        return;
      }
      navigate(`/seller/categories/details/sub-subcategory/${encodeURIComponent(normalized)}`);
    },
    [itemType, navigate]
  );

  const handleRefresh = useCallback(async () => {
    if (refreshing || requestInFlightRef.current) return;
    setRefreshMessage("");
    childrenFetchRef.current = new Set();
    activeChildFetchIdRef.current = null;
    setFetchedChildren({ forId: null, items: [] });
    setChildrenLoading(false);
    setChildrenRetryToken((token) => token + 1);
    await loadCategoryData({ showRefreshState: true });
  }, [loadCategoryData, refreshing]);

  const handleRetry = useCallback(() => {
    setModal({ open: false, message: "" });
    setRefreshMessage("");
    requestInFlightRef.current = false;
    childrenFetchRef.current = new Set();
    activeChildFetchIdRef.current = null;
    setFetchedChildren({ forId: null, items: [] });
    setChildrenLoading(false);
    setChildrenRetryToken((token) => token + 1);
    loadCategoryData();
  }, [loadCategoryData]);

  const handleCloseModal = useCallback(() => {
    setModal((m) => ({ ...m, open: false }));
  }, []);

  if (pageLoading && !enrichedItem) return <LoadingScreen />;

  if (dataLoaded && !pageLoading && !enrichedItem) {
    return (
      <>
        <NotFoundScreen
          onBack={handleBack}
          onRefresh={handleRefresh}
          refreshing={refreshing}
        />
        <CategoryDetailsErrorModal
          open={Boolean(modal.open || reduxErrorMessage)}
          message={modal.message || reduxErrorMessage}
          onClose={handleCloseModal}
          onRetry={handleRetry}
        />
      </>
    );
  }

  if (!enrichedItem) return <LoadingScreen />;

  const childrenTitle =
    itemType === "category"
      ? "Sub Categories"
      : itemType === "subcategory"
      ? "Sub Sub Categories"
      : "Children";

  const childrenSubtitle =
    itemType === "category"
      ? "Categories directly under this category"
      : itemType === "subcategory"
      ? "Sub-subcategories under this subcategory"
      : "This is the deepest level of the hierarchy";

  const productCount = readProductCount(enrichedItem);

  const levelLabel =
    itemType === "category"
      ? "Root"
      : itemType === "subcategory"
      ? "Sub"
      : itemType === "subsubcategory"
      ? "Sub-Sub"
      : "—";

  const statusLabel =
    status === null || status === undefined
      ? "—"
      : typeof status === "boolean"
      ? status
        ? "Active"
        : "Inactive"
      : String(status).charAt(0).toUpperCase() + String(status).slice(1);

  return (
    <div className="scd-page min-h-dvh w-full overflow-x-hidden bg-gradient-to-b from-seller-cream via-seller-cream to-white text-seller-navy">
      <CategoryDetailsHeader
        category={enrichedItem}
        onBack={handleBack}
        onEdit={handleEdit}
        canEdit={permission.canEdit}
      />

      <main className="mx-auto w-full max-w-6xl px-3 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7 xl:px-10 2xl:max-w-7xl 2xl:px-12 2xl:py-8">
        <div className="scd-stack space-y-5 sm:space-y-6 lg:space-y-7 2xl:space-y-8">
          {/* HERO */}
          <section
            className="scd-block"
            style={{ "--d": "0s" }}
            aria-label="Category summary"
          >
            <CategoryDetailsHero
              item={enrichedItem}
              name={name}
              typeLabel={typeLabel}
              status={status}
              image={image}
              childrenCount={childrenCount}
              onEdit={handleEdit}
              canEdit={permission.canEdit}
            />
          </section>

          {/* KPI RIBBON */}
          <section
            className="scd-block"
            style={{ "--d": "0.05s" }}
            aria-label="Category key numbers"
          >
            <KpiRibbon
              childrenCount={childrenCount}
              levelLabel={levelLabel}
              statusLabel={statusLabel}
              productCount={productCount}
            />
          </section>

          {/* REFRESH BAR */}
          <section className="scd-block" style={{ "--d": "0.1s" }}>
            <RefreshDataBar
              refreshing={refreshing}
              onRefresh={handleRefresh}
              categoryName={name}
            />
            {refreshMessage ? (
              <div
                role="status"
                aria-live="polite"
                className="scd-fade mt-2 flex items-center gap-2 rounded-xl border border-seller-emerald-200 bg-seller-emerald-50 px-3 py-2 text-[11px] font-bold text-seller-emerald-700 sm:text-xs"
              >
                <i aria-hidden="true" className="bi bi-check-circle-fill shrink-0" />
                <span className="min-w-0 break-words">{refreshMessage}</span>
              </div>
            ) : null}
          </section>

          {/* SUB CATEGORIES — full width, 4 cards per row on desktop */}
          <section className="scd-block" style={{ "--d": "0.15s" }}>
            <ChildrenCarousel
              items={children}
              title={childrenTitle}
              subtitle={childrenSubtitle}
              onView={handleViewChild}
              loading={childrenLoading}
            />
          </section>

          {/* DESCRIPTION | HIERARCHY */}
          <div
            className="scd-block grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-7"
            style={{ "--d": "0.2s" }}
          >
            <section className="scd-card min-w-0 rounded-2xl border border-seller-border bg-seller-white shadow-seller-xs sm:rounded-3xl">
              <CategoryDetailsDescription description={description} />
            </section>

            <section className="scd-card min-w-0 rounded-2xl border border-seller-border bg-seller-white shadow-seller-xs sm:rounded-3xl">
              <CategoryDetailsHierarchy type={itemType} item={enrichedItem} />
            </section>
          </div>

          {/* BASIC INFO | PERMISSION */}
          <div
            className="scd-block grid grid-cols-1 gap-5 sm:gap-6 md:grid-cols-2 lg:gap-7"
            style={{ "--d": "0.25s" }}
          >
            <section className="scd-card min-w-0 rounded-2xl border border-seller-border bg-seller-white shadow-seller-xs sm:rounded-3xl">
              <CategoryDetailsBasicInfo item={enrichedItem} status={status} />
            </section>

            <section className="scd-card min-w-0 rounded-2xl border border-seller-border bg-seller-white shadow-seller-xs sm:rounded-3xl">
              <CategoryDetailsPermission
                locked={permission.locked}
                isCreator={permission.isCreator}
                isAdmin={permission.isAdmin}
                canEdit={permission.canEdit}
              />
            </section>
          </div>

          {/* ALL DATA */}
          <section className="scd-block" style={{ "--d": "0.3s" }}>
            <CategoryDetailsAllData item={enrichedItem} itemType={itemType} />
          </section>
        </div>
      </main>

      <CategoryDetailsFooter
        onBack={handleBack}
        onEdit={handleEdit}
        canEdit={permission.canEdit}
      />

      <CategoryDetailsErrorModal
        open={modal.open}
        message={modal.message}
        onClose={handleCloseModal}
        onRetry={handleRetry}
      />
    </div>
  );
});

export default SellerCategoryDetails;