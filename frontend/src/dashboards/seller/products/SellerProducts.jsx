/* =========================================================
   SJR CROWNIA — SELLER PRODUCTS (v16 · Royal, full-cover)
   FILE: src/pages/seller/products/SellerProducts.jsx

   FIX IN v16
   ---------------------------------------------------------
   • Removed `key` from buildRowProps — React requires `key`
     to be passed directly on JSX, never via spread
   • All other behaviour preserved (full-cover images, low
     stock 0–5, hover actions, category filtering, pagination,
     toasts, delete modal)
========================================================= */

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";

import {
  fetchProducts,
  deleteProduct,
  socketProductUpserted,
  socketProductDeleted,
  selectProducts,
  selectProductLoading,
  selectProductListError,
  selectProductTotal,
  selectProductTotalPages,
} from "../../../redux/seller/slices/productSlice";
import { getProduct } from "../../../api/seller/productApi";

import {
  fetchCategories,
  selectCategories,
  selectCategoriesLoaded,
} from "../../../redux/seller/categorySlice";

import { selectSellerStoreName } from "../../../redux/seller/slices/sellerAuthSlice";
import {
  fetchSellerProfile,
  selectProfileFetchLoading,
  selectSellerProfile,
} from "../../../redux/seller/slices/sellerProfileSlice";

/* =========================================================
   CONSTANTS
========================================================= */

const PLACEHOLDER_IMAGE =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice">
      <rect width="200" height="200" fill="#f3f1e9"/>
      <path d="M60 130l30-30 20 20 30-30v50H60z" fill="#d8d2c1"/>
      <circle cx="80" cy="80" r="12" fill="#d8d2c1"/>
      <text x="100" y="182" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#b0a78f" letter-spacing=".05em">NO IMAGE</text>
    </svg>`
  );

const STATUS_OPTIONS = [
  { value: "All", label: "All status" },
  { value: "Active", label: "Active" },
  { value: "Low Stock", label: "Low stock" },
  { value: "Out of Stock", label: "Out of stock" },
  { value: "Draft", label: "Draft" },
  { value: "Inactive", label: "Inactive" },
  { value: "Rejected", label: "Rejected" },
];

const PRODUCT_SETUP_STEPS = [
  { id: "essentials", number: "1", label: "Essentials", description: "Define the product" },
  { id: "catalogue", number: "2", label: "Catalogue", description: "Configure the catalogue" },
  { id: "selling", number: "3", label: "Selling", description: "Prepare for selling" },
  { id: "trust", number: "4", label: "Trust", description: "Protect the buyer" },
];

const VIEW_KEY = "sjr.seller.products.view";
const SHOW_IMAGES_KEY = "sjr.seller.products.showImages";
const FETCH_LIMIT = 100;
const PAGE_SIZE = 9;
const LOW_STOCK_MAX = 5;
const EMPTY_ARRAY = Object.freeze([]);
const FALLBACK_STORE_NAME = "My Store";
const SEARCH_DEBOUNCE_MS = 180;

/* =========================================================
   UTILS
========================================================= */

const cx = (...v) => v.filter(Boolean).join(" ");
const toStr = (v) => (v === null || v === undefined ? "" : String(v));
const safeNumber = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const formatMoney = (value) => `₹${safeNumber(value).toLocaleString("en-IN")}`;

const apiBase = () => {
  const base =
    (typeof import.meta !== "undefined" &&
      import.meta.env?.VITE_API_BASE_URL) ||
    "http://localhost:5000";
  return String(base).replace(/\/+$/, "");
};

const DEAD_CDN_HOSTS = ["cdn.sjrcrownia.com", "cdn.sjr-crownia.com"];

const resolveImage = (url) => {
  const raw = toStr(url).trim();
  if (!raw) return PLACEHOLDER_IMAGE;

  if (raw.startsWith("/uploads/") || raw.startsWith("/")) {
    return `${apiBase()}${raw}`;
  }

  if (!/^https?:\/\//i.test(raw)) return PLACEHOLDER_IMAGE;

  try {
    const u = new URL(raw);
    if (DEAD_CDN_HOSTS.includes(u.hostname)) {
      const path = u.pathname + u.search;
      if (path.startsWith("/uploads/")) return `${apiBase()}${path}`;
    }
  } catch {
    /* not a URL */
  }

  return raw;
};

/* =========================================================
   PER-PRODUCT DERIVATION
========================================================= */

const deriveProduct = (p) => {
  const id = toStr(p?.id || p?.productId || p?._id || "");
  const name =
    toStr(p?.name || p?.basic?.productName || "Unnamed Product").trim() ||
    "Unnamed Product";
  const sku = toStr(p?.sku || p?.basic?.sku || "");
  const categoryId = toStr(
    p?.categoryId ||
      p?.category_id ||
      p?.basic?.categoryId ||
      p?.basic?.category_id ||
      p?.basic?.category?.id ||
      p?.basic?.category?._id ||
      p?.category?.id ||
      p?.category?._id ||
      p?.category?.categoryId ||
      p?.category?.category_id ||
      ""
  ).trim();
  const categoryDirect =
    toStr(p?.categoryName).trim() ||
    toStr(p?.category?.name || p?.category?.categoryName).trim() ||
    toStr(p?.basic?.categoryName).trim() ||
    (typeof p?.category === "string" ? p.category.trim() : "") ||
    toStr(p?.basic?.category?.name || p?.basic?.category?.categoryName).trim() ||
    (typeof p?.basic?.category === "string" ? p.basic.category.trim() : "");

  const price = safeNumber(
    p?.price ?? p?.basic?.price ?? p?.pricing?.price ?? 0
  );
  const oldPrice = safeNumber(
    p?.oldPrice ?? p?.basic?.oldPrice ?? p?.pricing?.oldPrice ?? 0
  );
  const discountPercent =
    oldPrice > price && oldPrice > 0
      ? Math.round(((oldPrice - price) / oldPrice) * 100)
      : 0;

  const stock = safeNumber(
    p?.stockQuantity ??
      p?.stock ??
      p?.stack ??
      p?.basic?.stockQuantity ??
      p?.inventory?.stock ??
      0
  );

  const rating = safeNumber(p?.rating ?? p?.reviews?.rating ?? 0);
  const reviewCount = safeNumber(
    p?.reviewCount ?? p?.reviews?.count ?? 0
  );

  const rawImg =
    p?.media?.find?.((m) => m?.type === "MAIN_IMAGE")?.url ||
    p?.media?.[0]?.url ||
    p?.image ||
    p?.basic?.image ||
    p?.media?.mainImage?.url ||
    p?.media?.mainImage ||
    p?.media?.galleryImages?.[0]?.url ||
    p?.media?.galleryImages?.[0] ||
    "";
  const image = resolveImage(rawImg);

  const explicit = toStr(p?.status || p?.basic?.productStatus)
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ");

  let status;
  if (explicit === "draft" || explicit === "pending") {
    status = "Draft";
  } else if (explicit === "rejected") {
    status = "Rejected";
  } else if (explicit === "inactive") {
    status = "Inactive";
  } else if (explicit === "out of stock") {
    status = "Out of Stock";
  } else if (explicit === "low stock") {
    status = "Low Stock";
  } else if (explicit === "active") {
    status =
      stock <= 0
        ? "Out of Stock"
        : stock <= LOW_STOCK_MAX
        ? "Low Stock"
        : "Active";
  } else {
    status =
      stock <= 0
        ? "Out of Stock"
        : stock <= LOW_STOCK_MAX
        ? "Low Stock"
        : "Active";
  }

  const searchBlob =
    id.toLowerCase() + " " +
    name.toLowerCase() + " " +
    sku.toLowerCase() + " " +
    categoryDirect.toLowerCase();

  return {
    raw: p,
    id,
    name,
    sku,
    categoryId,
    categoryDirect,
    price,
    oldPrice,
    discountPercent,
    stock,
    rating,
    reviewCount,
    image,
    status,
    searchBlob,
  };
};

/* =========================================================
   STATUS / TONE STYLES
========================================================= */

const STATUS_STYLES = {
  Active: {
    chip: "bg-seller-emerald-50 text-seller-emerald-700 ring-seller-emerald-200",
    dot: "bg-seller-emerald-500",
  },
  "Low Stock": {
    chip: "bg-seller-warning-50 text-seller-warning-700 ring-seller-warning-200",
    dot: "bg-seller-warning-500",
  },
  "Out of Stock": {
    chip: "bg-seller-burgundy-50 text-seller-burgundy-700 ring-seller-burgundy-200",
    dot: "bg-seller-burgundy-500",
  },
  Draft: {
    chip: "bg-seller-gray-100 text-seller-gray-700 ring-seller-gray-200",
    dot: "bg-seller-gray-400",
  },
  Inactive: {
    chip: "bg-seller-purple-50 text-seller-purple-700 ring-seller-purple-200",
    dot: "bg-seller-purple-500",
  },
  Rejected: {
    chip: "bg-seller-burgundy-50 text-seller-burgundy-700 ring-seller-burgundy-200",
    dot: "bg-seller-burgundy-500",
  },
};
const statusStyle = (s) => STATUS_STYLES[s] || STATUS_STYLES.Draft;

const stockTone = (stock, soft = false) =>
  stock <= 0
    ? "bg-seller-burgundy-50 text-seller-burgundy-700 ring-seller-burgundy-200"
    : stock <= LOW_STOCK_MAX
    ? "bg-seller-warning-50 text-seller-warning-700 ring-seller-warning-200"
    : soft
    ? "bg-seller-emerald-50 text-seller-emerald-700 ring-seller-emerald-200"
    : "bg-seller-surface-muted text-seller-text-secondary ring-seller-border";

/* =========================================================
   ICONS
========================================================= */

const ICONS = {
  search: "M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15z",
  x: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  list: "M4 6h16M4 12h16M4 18h16",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  eyeOff: "M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22",
  pencil: "M4 20h4l10.5-10.5a2.83 2.83 0 1 0-4-4L4 16v4zM13.5 6.5l4 4",
  trash: "M4 7h16M10 3h4M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13M10 11v6M14 11v6",
  box: "M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10",
  check: "M5 12.5l4.5 4.5L19 7.5",
  warning: "M12 3l9 17H3L12 3zM12 10v4M12 17.5v.01",
  alert: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v5M12 16.5v.01",
  file: "M6 2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM14 2v6h6",
  chevronLeft: "M15 6l-6 6 6 6",
  chevronRight: "M9 6l6 6-6 6",
  refresh: "M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7",
  star: "M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7L12 3z",
  archive: "M3 6h18v4H3zM5 10v10h14V10M10 14h4",
  tag: "M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82zM7 7h.01",
  store: "M3 9l1-5h16l1 5M3 9v11h18V9M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M9 22V12h6v10",
  crown: "M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z",
  image: "M3 3h18v18H3zM3 15l5-5 4 4 3-3 6 6M9 9.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
};

const Ico = memo(function Ico({ n, className = "h-4 w-4", fill = false }) {
  const d = ICONS[n];
  if (!d) return null;
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill={fill ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cx("block shrink-0", className)}
    >
      <path d={d} />
    </svg>
  );
});

/* =========================================================
   SHARED STYLES
========================================================= */

const inputBase =
  "w-full min-h-11 rounded-seller border border-seller-border-medium bg-white px-3.5 text-sm text-seller-text outline-none transition placeholder:text-seller-text-faint focus:border-seller-gold-600 focus:ring-4 focus:ring-seller-gold/20 sm:min-h-10";

const iconBtn =
  "grid h-11 w-11 place-items-center rounded-seller-sm text-seller-text-secondary transition active:scale-90 sm:h-9 sm:w-9";

/* =========================================================
   PRODUCT IMAGE
========================================================= */

const ProductImg = memo(function ProductImg({
  src,
  alt,
  className,
  wrapperClassName,
  rounded = "rounded-seller",
  showImages = true,
  fixedHeightClass = "h-full",
  fixedWidthClass = "w-full",
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [src]);

  const finalSrc = !showImages || failed
    ? PLACEHOLDER_IMAGE
    : src || PLACEHOLDER_IMAGE;

  return (
    <div
      className={cx(
        "relative overflow-hidden bg-seller-surface-muted",
        rounded,
        fixedWidthClass,
        fixedHeightClass,
        wrapperClassName
      )}
    >
      {!loaded && (
        <div
          aria-hidden="true"
          className="seller-loading-shimmer absolute inset-0"
        />
      )}

      <img
        src={finalSrc}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        draggable={false}
        data-img-state={loaded ? "loaded" : failed ? "failed" : "loading"}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          objectPosition: "center",
        }}
        className={cx(
          "block transition-opacity duration-500",
          loaded ? "opacity-100" : "opacity-0",
          className
        )}
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (!failed && finalSrc !== PLACEHOLDER_IMAGE) {
            setFailed(true);
          } else {
            setLoaded(true);
          }
        }}
      />
    </div>
  );
});

/* =========================================================
   SMALL PIECES
========================================================= */

const CategoryChip = memo(function CategoryChip({ name }) {
  if (!name) {
    return (
      <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-seller-surface-muted px-2.5 py-1 text-[11px] font-semibold text-seller-text-light ring-1 ring-inset ring-seller-border">
        <Ico n="tag" className="h-3 w-3" />
        <span className="truncate">Uncategorized</span>
      </span>
    );
  }
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-seller-gold-50 px-2.5 py-1 text-[11px] font-semibold text-seller-gold-700 ring-1 ring-inset ring-seller-gold-200">
      <Ico n="tag" className="h-3 w-3" />
      <span className="truncate" title={name}>
        {name}
      </span>
    </span>
  );
});

const SellerChip = memo(function SellerChip({ name }) {
  if (!name) return null;
  return (
    <span className="inline-flex max-w-[160px] items-center gap-1.5 rounded-full bg-seller-navy-soft px-2.5 py-1 text-[11px] font-semibold text-seller-navy ring-1 ring-inset ring-seller-sapphire-200">
      <Ico n="store" className="h-3 w-3" />
      <span className="truncate" title={name}>
        {name}
      </span>
    </span>
  );
});

const StatusChip = memo(function StatusChip({ status }) {
  const s = statusStyle(status);
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset",
        s.chip
      )}
    >
      <span
        className={cx(
          "h-1.5 w-1.5 rounded-full",
          s.dot,
          status === "Low Stock" && "animate-seller-status-pulse"
        )}
      />
      {status}
    </span>
  );
});

const StockPill = memo(function StockPill({ stock, soft = false, icon = false }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-seller-sm px-2 py-1 text-xs font-bold tabular-nums ring-1 ring-inset",
        stockTone(stock, soft)
      )}
      title={stock <= 0 ? "Out of stock" : `${stock} in stock`}
    >
      {icon && <Ico n="box" className="h-3.5 w-3.5" />}
      {stock}
    </span>
  );
});

const PriceBlock = memo(function PriceBlock({ price, oldPrice, large = false }) {
  const hasOffer = price > 0 && oldPrice > price;
  const savedAmount = oldPrice - price;
  const discountPercent =
    hasOffer && oldPrice > 0
      ? Math.round((savedAmount / oldPrice) * 100)
      : 0;

  return (
    <div className="min-w-0">
      {hasOffer && (
        <p className="text-[10px] font-semibold uppercase tracking-wide text-seller-text-light">
          Offer price
        </p>
      )}
      <p
        className={cx(
          "truncate font-bold tabular-nums text-seller-navy",
          large ? "text-lg" : "text-sm"
        )}
      >
        {formatMoney(price)}
      </p>
      {hasOffer && (
        <div className="flex flex-wrap items-center gap-x-1.5 text-[10px] tabular-nums">
          <span className="text-seller-text-light">
            MRP <span className="line-through">{formatMoney(oldPrice)}</span>
          </span>
          <span className="font-semibold text-emerald-700">
            Save {formatMoney(savedAmount)} ({discountPercent}% off)
          </span>
        </div>
      )}
    </div>
  );
});

const Rating = memo(function Rating({ rating, reviews, long = false }) {
  return (
    <span className="inline-flex items-center gap-1 text-[12px]">
      <Ico n="star" fill className="h-3.5 w-3.5 text-seller-gold-500" />
      <span className="font-semibold tabular-nums text-seller-text">
        {rating.toFixed(1)}
      </span>
      <span className="tabular-nums text-seller-text-light">
        ({reviews}
        {long ? " reviews" : ""})
      </span>
    </span>
  );
});

/* =========================================================
   IN-IMAGE ACTION ICONS
========================================================= */

const ImageActionIcon = memo(function ImageActionIcon({
  icon,
  onClick,
  label,
  variant = "default",
  busy = false,
}) {
  const styles = {
    default:
      "bg-white/95 text-seller-text hover:bg-white hover:text-seller-navy",
    edit:
      "bg-seller-navy text-seller-gold-light hover:bg-seller-navy-hover hover:text-white",
    danger:
      "bg-white/95 text-seller-burgundy-600 hover:bg-seller-burgundy-600 hover:text-white",
  };
  const s = styles[variant] || styles.default;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      aria-label={label}
      title={label}
      disabled={busy}
      className={cx(
        "grid h-8 w-8 place-items-center rounded-full shadow-seller-sm ring-1 ring-black/5 backdrop-blur-sm transition-all duration-200 active:scale-90 disabled:opacity-60",
        s
      )}
    >
      {busy ? (
        <span className="block h-3.5 w-3.5 animate-seller-spinner rounded-full border-2 border-current border-t-transparent" />
      ) : (
        <Ico n={icon} className="h-3.5 w-3.5" />
      )}
    </button>
  );
});

const ImageActions = memo(function ImageActions({
  id,
  name,
  product,
  busy,
  onView,
  onEdit,
  onDelete,
}) {
  return (
    <div
      className={cx(
        "absolute right-2 top-2 z-20 flex items-center gap-1.5",
        "pointer-events-none translate-y-[-4px] opacity-0 transition-all duration-200",
        "group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100",
        "group-focus-within:pointer-events-auto group-focus-within:translate-y-0 group-focus-within:opacity-100",
        "[@media(hover:none)]:pointer-events-auto [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100"
      )}
    >
      <ImageActionIcon
        icon="eye"
        label={`View ${name}`}
        onClick={() => onView(id)}
        variant="default"
      />
      <ImageActionIcon
        icon="pencil"
        label={`Edit ${name}`}
        onClick={() => onEdit(id)}
        variant="edit"
      />
      <ImageActionIcon
        icon="trash"
        label={`Delete ${name}`}
        onClick={() => onDelete(product)}
        variant="danger"
        busy={busy}
      />
    </div>
  );
});

/* =========================================================
   TABLE ROW ACTIONS
========================================================= */

const RowActions = memo(function RowActions({
  id,
  name,
  product,
  busy,
  onView,
  onEdit,
  onDelete,
  labeled = false,
}) {
  const delIcon = busy ? (
    <span className="block h-4 w-4 animate-seller-spinner rounded-full border-2 border-seller-burgundy-500 border-t-transparent" />
  ) : (
    <Ico n="trash" />
  );

  if (labeled) {
    const base =
      "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-seller border text-[12px] font-semibold transition active:scale-95";
    return (
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => onView(id)}
          aria-label={`View ${name}`}
          className={cx(
            base,
            "border-seller-border-medium bg-white text-seller-text-secondary hover:border-seller-gold-400 hover:bg-seller-gold-50 hover:text-seller-gold-700"
          )}
        >
          <Ico n="eye" className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">View</span>
        </button>
        <button
          type="button"
          onClick={() => onEdit(id)}
          aria-label={`Edit ${name}`}
          className={cx(
            base,
            "border-seller-navy bg-seller-navy text-white hover:bg-seller-navy-hover"
          )}
        >
          <Ico n="pencil" className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Edit</span>
        </button>
        <button
          type="button"
          onClick={() => onDelete(product)}
          disabled={busy}
          aria-label={`Delete ${name}`}
          className={cx(
            base,
            "border-seller-burgundy-200 bg-seller-burgundy-50 text-seller-burgundy-700 hover:bg-seller-burgundy-100 disabled:opacity-50"
          )}
        >
          {delIcon}
          <span className="hidden sm:inline">Delete</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-end gap-0.5">
      <button
        type="button"
        onClick={() => onView(id)}
        title="View"
        aria-label={`View ${name}`}
        className={cx(iconBtn, "hover:bg-seller-gold-50 hover:text-seller-gold-700")}
      >
        <Ico n="eye" />
      </button>
      <button
        type="button"
        onClick={() => onEdit(id)}
        title="Edit"
        aria-label={`Edit ${name}`}
        className={cx(iconBtn, "hover:bg-seller-navy-soft hover:text-seller-navy")}
      >
        <Ico n="pencil" />
      </button>
      <button
        type="button"
        onClick={() => onDelete(product)}
        disabled={busy}
        title="Delete"
        aria-label={`Delete ${name}`}
        className={cx(
          iconBtn,
          "text-seller-burgundy-600 hover:bg-seller-burgundy-50 disabled:opacity-40"
        )}
      >
        {delIcon}
      </button>
    </div>
  );
});

/* =========================================================
   FEEDBACK
========================================================= */

const ErrorBanner = memo(function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="animate-seller-alert border-b border-seller-burgundy-100 bg-seller-burgundy-50 px-4 py-3"
    >
      <div className="flex flex-wrap items-start gap-3 sm:flex-nowrap">
        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-seller-burgundy-100 text-seller-burgundy-600">
          <Ico n="alert" className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-seller-burgundy-800">
            We couldn't load your products
          </p>
          <p className="mt-0.5 break-words text-xs leading-5 text-seller-burgundy-700">
            {toStr(message)}
          </p>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-seller border border-seller-burgundy-200 bg-white px-3.5 text-xs font-semibold text-seller-burgundy-700 transition hover:bg-seller-burgundy-100 active:scale-95"
          >
            <Ico n="refresh" className="h-3.5 w-3.5" />
            Try again
          </button>
        )}
      </div>
    </div>
  );
});

const Toast = memo(function Toast({ toast, onClose }) {
  if (!toast || typeof document === "undefined") return null;
  const ok = toast.type === "success";
  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-[140] flex justify-center px-3 pt-[max(env(safe-area-inset-top),0.75rem)]"
    >
      <div
        className={cx(
          "pointer-events-auto flex max-w-md animate-seller-slide-down items-center gap-3 rounded-seller-md border bg-white py-2.5 pl-3 pr-2 shadow-seller-lg",
          ok ? "border-seller-emerald-200" : "border-seller-burgundy-200"
        )}
      >
        <span
          className={cx(
            "grid h-7 w-7 shrink-0 place-items-center rounded-full",
            ok
              ? "bg-seller-emerald-100 text-seller-emerald-700"
              : "bg-seller-burgundy-100 text-seller-burgundy-700"
          )}
        >
          <Ico n={ok ? "check" : "alert"} className="h-4 w-4" />
        </span>
        <p className="text-[13px] font-medium text-seller-text">{toast.text}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss"
          className="grid h-8 w-8 place-items-center rounded-full text-seller-text-light transition hover:bg-seller-surface-muted"
        >
          <Ico n="x" className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>,
    document.body
  );
});

/* =========================================================
   SUMMARY CARD
========================================================= */

const TONES = {
  navy: { icon: "bg-seller-navy text-seller-gold-light", bar: "bg-seller-gold" },
  emerald: { icon: "bg-seller-emerald-100 text-seller-emerald-700", bar: "bg-seller-emerald-500" },
  amber: { icon: "bg-seller-warning-100 text-seller-warning-700", bar: "bg-seller-warning-500" },
  rose: { icon: "bg-seller-burgundy-100 text-seller-burgundy-700", bar: "bg-seller-burgundy-500" },
  violet: { icon: "bg-seller-gray-100 text-seller-gray-700", bar: "bg-seller-gray-400" },
};

const SummaryCard = memo(function SummaryCard({
  icon,
  label,
  value,
  tone = "navy",
  active = false,
  onClick,
  index = 0,
  className,
}) {
  const t = TONES[tone] || TONES.navy;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      style={{ animationDelay: `${index * 60}ms` }}
      className={cx(
        "group relative animate-seller-card-in overflow-hidden rounded-seller-lg border bg-white p-3.5 text-left shadow-seller-xs transition-all duration-300 hover:-translate-y-0.5 hover:shadow-seller-sm active:scale-[.98] sm:p-4",
        active
          ? "border-seller-gold-400 ring-2 ring-seller-gold/30"
          : "border-seller-border hover:border-seller-gold-300",
        className
      )}
    >
      <div className="flex items-center gap-3">
        <span
          className={cx(
            "grid h-10 w-10 shrink-0 place-items-center rounded-seller transition-transform duration-300 group-hover:scale-110 sm:h-11 sm:w-11",
            t.icon
          )}
        >
          <Ico n={icon} className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-seller-text-light">
            {label}
          </p>
          <p className="text-xl font-bold tabular-nums text-seller-navy-deep sm:text-2xl">
            {value}
          </p>
        </div>
      </div>
      <span
        className={cx(
          "absolute bottom-0 left-0 h-0.5 transition-all duration-500",
          t.bar,
          active ? "w-full" : "w-0 group-hover:w-full"
        )}
      />
    </button>
  );
});

/* =========================================================
   EMPTY STATE
========================================================= */

const EmptyState = memo(function EmptyState({ onClear, onAdd, hasFilters }) {
  if (!hasFilters) {
    return (
      <div className="relative isolate overflow-hidden px-5 py-12 sm:px-8 sm:py-16">
        <div className="mx-auto max-w-xl text-center">
          <span className="mx-auto grid h-16 w-16 animate-seller-float place-items-center rounded-seller-xl bg-seller-navy text-seller-gold-light shadow-seller-royal ring-1 ring-seller-gold/50">
            <Ico n="box" className="h-8 w-8" />
          </span>
          <h3 className="mt-5 text-xl font-bold tracking-tight text-seller-navy-deep sm:text-2xl">
            Add your first product
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-seller-text-secondary">
            Start with a name, category and price. Photos, stock and shipping
            can come later — save a draft and finish whenever you're ready.
          </p>
          <button
            type="button"
            onClick={onAdd}
            className="seller-gold-button mt-6 w-full gap-2 sm:w-auto"
          >
            <Ico n="plus" />
            Create product
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid place-items-center px-6 py-14 text-center sm:py-20">
      <span className="grid h-16 w-16 animate-seller-pop-in place-items-center rounded-seller-xl bg-seller-surface-muted text-seller-gold-700 ring-1 ring-seller-border">
        <Ico n="search" className="h-8 w-8" />
      </span>
      <h3 className="mt-4 text-base font-bold text-seller-navy-deep">
        No matching products
      </h3>
      <p className="mt-1 max-w-xs text-[13px] leading-5 text-seller-text-secondary">
        Try a different word, or remove a filter to see more.
      </p>
      <button
        type="button"
        onClick={onClear}
        className="seller-royal-button mt-5 gap-2 text-[13px]"
      >
        <Ico n="refresh" />
        Clear filters
      </button>
    </div>
  );
});

/* =========================================================
   SKELETONS
========================================================= */

const SkeletonRow = () => (
  <tr className="border-b border-seller-border-light">
    <td className="px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="seller-loading-shimmer h-14 w-14 shrink-0 rounded-seller" />
        <div className="seller-loading-shimmer h-4 w-40 rounded" />
      </div>
    </td>
    <td className="hidden px-4 py-3 lg:table-cell">
      <div className="seller-loading-shimmer h-4 w-20 rounded" />
    </td>
    <td className="hidden px-4 py-3 2xl:table-cell">
      <div className="seller-loading-shimmer h-4 w-20 rounded" />
    </td>
    <td className="px-4 py-3">
      <div className="seller-loading-shimmer h-4 w-16 rounded" />
    </td>
    <td className="px-4 py-3">
      <div className="seller-loading-shimmer h-4 w-10 rounded" />
    </td>
    <td className="hidden px-4 py-3 xl:table-cell">
      <div className="seller-loading-shimmer h-4 w-16 rounded" />
    </td>
    <td className="px-4 py-3">
      <div className="seller-loading-shimmer h-4 w-16 rounded" />
    </td>
    <td className="px-3 py-3">
      <div className="seller-loading-shimmer ml-auto h-4 w-24 rounded" />
    </td>
  </tr>
);

const SkeletonCard = () => (
  <div className="overflow-hidden rounded-seller-xl border border-seller-border bg-white">
    <div className="seller-loading-shimmer h-44 w-full sm:h-48 lg:h-52" />
    <div className="space-y-2.5 p-4">
      <div className="seller-loading-shimmer h-4 w-1/3 rounded" />
      <div className="seller-loading-shimmer h-4 w-2/3 rounded" />
      <div className="seller-loading-shimmer h-4 w-1/2 rounded" />
      <div className="seller-loading-shimmer h-6 w-1/3 rounded" />
    </div>
  </div>
);

/* =========================================================
   DELETE MODAL
========================================================= */

const DeleteModal = memo(function DeleteModal({
  open,
  product,
  busy,
  error,
  onCancel,
  onConfirm,
}) {
  const ref = useRef(null);
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cancelRef.current?.focus();

    const onKey = (e) => {
      if (e.key === "Escape" && !busy) onCancel();
      if (e.key === "Tab" && ref.current) {
        const items = Array.from(
          ref.current.querySelectorAll("button:not([disabled])")
        );
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, busy, onCancel]);

  if (!open || typeof document === "undefined") return null;
  const name = product?.name || "";

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm delete"
    >
      <div
        className="absolute inset-0 animate-seller-fade-in bg-seller-navy-deep/60 backdrop-blur-sm"
        onClick={() => !busy && onCancel()}
        aria-hidden="true"
      />
      <div
        ref={ref}
        className="relative w-full max-w-md animate-seller-sheet-up overflow-hidden rounded-t-[1.75rem] border border-seller-gold/30 bg-white shadow-seller-modal sm:animate-seller-modal-in sm:rounded-seller-xl"
      >
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1.5 w-10 rounded-full bg-seller-border-medium" />
        </div>
        <div className="p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-seller-md bg-seller-burgundy-50 text-seller-burgundy-600 ring-1 ring-seller-burgundy-200">
              <Ico n="trash" className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-seller-navy-deep">
                Delete this product?
              </h3>
              <p className="mt-1 break-words text-[13px] leading-5 text-seller-text-secondary">
                <span className="font-semibold text-seller-text">“{name}”</span>{" "}
                will be removed for good. This can't be undone.
              </p>
            </div>
          </div>
          {error && (
            <p
              role="alert"
              className="mt-4 animate-seller-shake rounded-seller border border-seller-burgundy-200 bg-seller-burgundy-50 px-3 py-2 text-xs text-seller-burgundy-700"
            >
              {error}
            </p>
          )}
        </div>
        <div className="flex gap-2 border-t border-seller-border-light bg-seller-surface-soft px-5 py-3.5 pb-[max(env(safe-area-inset-bottom),0.875rem)]">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-11 flex-1 rounded-seller border border-seller-border-medium bg-white text-sm font-semibold text-seller-text-secondary transition hover:bg-seller-surface-hover active:scale-[.98] disabled:opacity-50"
          >
            Keep product
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            aria-busy={busy || undefined}
            className="seller-burgundy-button flex-1 text-sm disabled:opacity-60"
          >
            {busy ? "Deleting…" : "Delete"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
});

/* =========================================================
   PAGINATION
========================================================= */

const pageBtn =
  "grid h-10 min-w-10 place-items-center rounded-seller-sm border px-2 text-[13px] font-semibold tabular-nums transition active:scale-90";

const Pagination = memo(function Pagination({
  page,
  totalPages,
  onPrev,
  onNext,
  onGo,
  pageNumbers,
  showingStart,
  showingEnd,
  total,
}) {
  if (totalPages <= 1) return null;
  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col items-center gap-3 border-t border-seller-border-light px-4 py-4 sm:flex-row sm:justify-between sm:px-5"
    >
      <p className="text-xs text-seller-text-light">
        Showing{" "}
        <b className="font-semibold tabular-nums text-seller-text">
          {showingStart}–{showingEnd}
        </b>{" "}
        of{" "}
        <b className="font-semibold tabular-nums text-seller-text">{total}</b>{" "}
        products
      </p>
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={onPrev}
          disabled={page === 1}
          aria-label="Previous page"
          className={cx(
            pageBtn,
            "border-seller-border-medium bg-white text-seller-text-secondary hover:border-seller-gold-400 hover:bg-seller-gold-50 disabled:opacity-40 disabled:hover:bg-white"
          )}
        >
          <Ico n="chevronLeft" />
        </button>

        <span className="px-2 text-xs font-semibold tabular-nums text-seller-text-secondary xs:hidden">
          {page} / {totalPages}
        </span>

        <div className="hidden items-center gap-1.5 xs:flex">
          {pageNumbers.map((p, i) =>
            typeof p === "number" ? (
              <button
                key={p}
                type="button"
                onClick={() => onGo(p)}
                aria-current={p === page ? "page" : undefined}
                className={cx(
                  pageBtn,
                  p === page
                    ? "border-seller-navy bg-seller-navy text-seller-gold-light shadow-seller-button"
                    : "border-seller-border-medium bg-white text-seller-text-secondary hover:border-seller-gold-400 hover:bg-seller-gold-50"
                )}
              >
                {p}
              </button>
            ) : (
              <span
                key={`${p}-${i}`}
                className="grid h-10 w-6 place-items-center text-seller-text-faint"
              >
                …
              </span>
            )
          )}
        </div>

        <button
          type="button"
          onClick={onNext}
          disabled={page === totalPages}
          aria-label="Next page"
          className={cx(
            pageBtn,
            "border-seller-border-medium bg-white text-seller-text-secondary hover:border-seller-gold-400 hover:bg-seller-gold-50 disabled:opacity-40 disabled:hover:bg-white"
          )}
        >
          <Ico n="chevronRight" />
        </button>
      </div>
    </nav>
  );
});

/* =========================================================
   PRODUCT — TABLE ROW
========================================================= */

const ProductRow = memo(function ProductRow({
  derived,
  categoryName,
  sellerName,
  busy,
  onView,
  onEdit,
  onDelete,
  index = 0,
  showImages = true,
}) {
  const { id, name, sku, image, price, oldPrice, stock, rating, reviewCount, status } =
    derived;

  return (
    <tr
      style={{ animationDelay: `${Math.min(index * 35, 350)}ms` }}
      className="group animate-seller-row-reveal border-b border-seller-border-light transition-colors hover:bg-seller-surface-hover"
    >
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <ProductImg
            src={image}
            alt={name}
            showImages={showImages}
            fixedHeightClass="h-14"
            fixedWidthClass="w-14"
            rounded="rounded-seller"
            wrapperClassName="shrink-0 ring-1 ring-seller-border transition group-hover:ring-seller-gold-400"
          />
          <div className="min-w-0">
            <p
              className="max-w-[260px] truncate text-sm font-semibold text-seller-text transition group-hover:text-seller-navy"
              title={name}
            >
              {name}
            </p>
            <p className="truncate font-mono text-[11px] text-seller-text-light">
              {id ? id.slice(0, 14) : "no-id"}
              {sku && <span className="font-sans"> · SKU {sku}</span>}
            </p>
          </div>
        </div>
      </td>
      <td className="hidden px-4 py-3 lg:table-cell">
        <CategoryChip name={categoryName} />
      </td>
      <td className="hidden px-4 py-3 2xl:table-cell">
        <SellerChip name={sellerName} />
      </td>
      <td className="whitespace-nowrap px-4 py-3">
        <PriceBlock price={price} oldPrice={oldPrice} />
      </td>
      <td className="whitespace-nowrap px-4 py-3">
        <StockPill stock={stock} />
      </td>
      <td className="hidden whitespace-nowrap px-4 py-3 xl:table-cell">
        <Rating rating={rating} reviews={reviewCount} />
      </td>
      <td className="px-4 py-3">
        <StatusChip status={status} />
      </td>
      <td className="px-3 py-3">
        <RowActions
          id={id}
          name={name}
          product={derived.raw}
          busy={busy}
          onView={onView}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </td>
    </tr>
  );
});

/* =========================================================
   PRODUCT — MOBILE LIST ITEM
========================================================= */

const ProductListItem = memo(function ProductListItem({
  derived,
  categoryName,
  busy,
  onView,
  onEdit,
  onDelete,
  index = 0,
  showImages = true,
}) {
  const { id, name, image, price, oldPrice, stock, status } = derived;

  return (
    <li
      style={{ animationDelay: `${Math.min(index * 45, 360)}ms` }}
      className="animate-seller-card-in p-3.5 xs:p-4"
    >
      <div className="flex gap-3">
        <ProductImg
          src={image}
          alt={name}
          showImages={showImages}
          fixedHeightClass="h-[72px]"
          fixedWidthClass="w-[72px]"
          rounded="rounded-seller-md"
          wrapperClassName="shrink-0 ring-1 ring-seller-border"
        />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-semibold leading-5 text-seller-text">
            {name}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <StatusChip status={status} />
            <StockPill stock={stock} icon />
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <PriceBlock price={price} oldPrice={oldPrice} large />
        <CategoryChip name={categoryName} />
      </div>
      <div className="mt-3">
        <RowActions
          labeled
          id={id}
          name={name}
          product={derived.raw}
          busy={busy}
          onView={onView}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </div>
    </li>
  );
});

/* =========================================================
   PRODUCT — CARD
========================================================= */

const ProductCard = memo(function ProductCard({
  derived,
  categoryName,
  sellerName,
  busy,
  onView,
  onEdit,
  onDelete,
  index = 0,
  showImages = true,
}) {
  const {
    id,
    name,
    image,
    price,
    oldPrice,
    discountPercent,
    stock,
    rating,
    reviewCount,
    status,
  } = derived;

  return (
    <article
      style={{ animationDelay: `${Math.min(index * 45, 450)}ms` }}
      className="group relative flex h-full min-w-0 animate-seller-card-in flex-col overflow-hidden rounded-seller-xl border border-seller-border bg-white shadow-seller-xs transition-all duration-300 hover:-translate-y-1 hover:border-seller-gold-300 hover:shadow-seller-md focus-within:-translate-y-1 focus-within:border-seller-gold-300 focus-within:shadow-seller-md"
    >
      <div className="relative w-full shrink-0">
        <ProductImg
          src={image}
          alt={name}
          showImages={showImages}
          fixedHeightClass="h-44 sm:h-48 lg:h-52"
          fixedWidthClass="w-full"
          rounded="rounded-none"
          className="transition duration-700 md:group-hover:scale-105"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100"
        />

        <span className="absolute left-2.5 top-2.5 z-10 rounded-full bg-white/95 shadow-seller-xs">
          <StatusChip status={status} />
        </span>

        {discountPercent > 0 && (
          <span
            className={cx(
              "absolute right-2.5 z-10 animate-seller-badge-pop rounded-full bg-seller-burgundy-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-seller-sm transition-all duration-200",
              "top-2.5 group-hover:top-12 group-focus-within:top-12",
              "[@media(hover:none)]:top-12"
            )}
          >
            −{discountPercent}%
          </span>
        )}

        <ImageActions
          id={id}
          name={name}
          product={derived.raw}
          busy={busy}
          onView={onView}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3.5 sm:p-4">
        <div className="min-h-[22px]">
          <CategoryChip name={categoryName} />
        </div>

        <h3
          className="line-clamp-2 min-h-[2.5rem] text-[15px] font-bold leading-5 text-seller-text transition group-hover:text-seller-navy"
          title={name}
        >
          {name}
        </h3>

        <div className="flex min-h-[26px] flex-wrap items-center gap-2">
          <SellerChip name={sellerName} />
          <Rating rating={rating} reviews={reviewCount} />
        </div>

        <div className="mt-auto flex items-end justify-between gap-3 pt-2">
          <PriceBlock price={price} oldPrice={oldPrice} large />
          <StockPill stock={stock} soft icon />
        </div>
      </div>
    </article>
  );
});

/* =========================================================
   DEBOUNCE HOOK
========================================================= */

function useDebouncedValue(value, delay = SEARCH_DEBOUNCE_MS) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);

  return debounced;
}

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function SellerProducts() {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const reduxProducts = useSelector(selectProducts);
  const loading = useSelector(selectProductLoading);
  const error = useSelector(selectProductListError);
  const catalogTotal = useSelector(selectProductTotal);
  const catalogTotalPages = useSelector(selectProductTotalPages);
  const categoriesList = useSelector(selectCategories);
  const categoriesLoaded = useSelector(selectCategoriesLoaded);
  const rawStoreName = useSelector(selectSellerStoreName);
  const sellerProfile = useSelector(selectSellerProfile);
  const sellerProfileLoading = useSelector(selectProfileFetchLoading);
  const profileFetchStarted = useRef(false);

  const products = Array.isArray(reduxProducts) ? reduxProducts : EMPTY_ARRAY;

  const categoryById = useMemo(() => {
    const map = new Map();
    if (Array.isArray(categoriesList)) {
      for (const item of categoriesList) {
        const id = toStr(item?.id || item?._id || "").trim();
        const name = toStr(item?.name || item?.categoryName || "").trim();
        if (id && name) map.set(id, name);
      }
    }
    return map;
  }, [categoriesList]);

  const getCategoryName = useCallback(
    (derived) => {
      if (derived.categoryDirect) {
        return categoryById.get(derived.categoryDirect) || derived.categoryDirect;
      }
      return categoryById.get(derived.categoryId) || "";
    },
    [categoryById]
  );

  const derivedMap = useMemo(() => {
    const map = new Map();
    const summary = {
      total: products.length,
      active: 0,
      low: 0,
      out: 0,
      draft: 0,
      rejected: 0,
    };

    for (const p of products) {
      const d = deriveProduct(p);
      if (!d.id) continue;
      map.set(d.id, d);

      switch (d.status) {
        case "Active": summary.active++; break;
        case "Low Stock": summary.low++; break;
        case "Out of Stock": summary.out++; break;
        case "Draft": summary.draft++; break;
        case "Rejected": summary.rejected++; break;
      }
    }

    return { map, summary };
  }, [products]);

  const sellerStoreName = useMemo(
    () =>
      toStr(
        sellerProfile?.businessName ||
          sellerProfile?.storeName ||
          sellerProfile?.sellerName ||
          sellerProfile?.name ||
          rawStoreName
      ).trim() || FALLBACK_STORE_NAME,
    [sellerProfile, rawStoreName]
  );

  const [rawSearch, setRawSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [status, setStatus] = useState("All");
  const [page, setPage] = useState(1);
  const [catalogPage, setCatalogPage] = useState(1);
  const [deletingId, setDeletingId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [toast, setToast] = useState(null);

  const search = useDebouncedValue(rawSearch);

  const [viewMode, setViewMode] = useState(() => {
    try {
      const stored = window.localStorage.getItem(VIEW_KEY);
      return stored === "card" || stored === "table" ? stored : "table";
    } catch {
      return "table";
    }
  });

  const [showImages, setShowImages] = useState(() => {
    try {
      const stored = window.localStorage.getItem(SHOW_IMAGES_KEY);
      return stored === null ? true : stored === "true";
    } catch {
      return true;
    }
  });

  const fetchPage = useCallback((requestedPage = 1) => {
    const nextPage = Math.max(1, Number(requestedPage) || 1);
    setCatalogPage(nextPage);
    setPage(1);
    dispatch(
      fetchProducts({ params: { page: nextPage, limit: FETCH_LIMIT } })
    );
  }, [dispatch]);

  useEffect(() => {
    fetchPage(1);
  }, [fetchPage]);

  useEffect(() => {
    let active = true;
    const handleProductChanged = async (event) => {
      const change = event.detail;
      const productId = String(change?.productId || "");
      if (!productId) return;
      if (change.action === "deleted") {
        dispatch(socketProductDeleted({ productId }));
        return;
      }

      try {
        const response = await getProduct(productId);
        if (!active) return;
        const product =
          response?.product ?? response?.data?.product ?? response?.data ?? response;
        if (product && String(product.id) === productId) {
          dispatch(socketProductUpserted({ product }));
        }
      } catch (err) {
        if (active && import.meta.env?.DEV) {
          console.warn("[SellerProducts] Live product update failed:", err);
        }
      }
    };

    window.addEventListener("sjr:product-changed", handleProductChanged);
    return () => {
      active = false;
      window.removeEventListener("sjr:product-changed", handleProductChanged);
    };
  }, [dispatch]);

  useEffect(() => {
    if (loading) return;
    const lastPage = Math.max(1, catalogTotalPages);
    if (catalogPage > lastPage) fetchPage(lastPage);
  }, [catalogPage, catalogTotalPages, fetchPage, loading]);

  useEffect(() => {
    if (sellerProfile || sellerProfileLoading || profileFetchStarted.current) return;
    profileFetchStarted.current = true;
    dispatch(fetchSellerProfile());
  }, [dispatch, sellerProfile, sellerProfileLoading]);

  useEffect(() => {
    if (categoriesLoaded) return;
    dispatch(fetchCategories()).catch(() => {});
  }, [dispatch, categoriesLoaded]);

  useEffect(() => {
    try {
      window.localStorage.setItem(VIEW_KEY, viewMode);
    } catch {
      /* ignore */
    }
  }, [viewMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SHOW_IMAGES_KEY, String(showImages));
    } catch {
      /* ignore */
    }
  }, [showImages]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const categories = useMemo(() => {
    const names = new Set();
    for (const product of derivedMap.map.values()) {
      const name = getCategoryName(product).trim();
      if (name) names.add(name);
    }
    const arr = Array.from(names).sort((a, b) => a.localeCompare(b));
    return ["All", ...arr];
  }, [derivedMap, getCategoryName]);

  useEffect(() => {
    setPage(1);
  }, [search, category, status]);

  const filteredDerived = useMemo(() => {
    const kw = search.trim().toLowerCase();
    const storeLower = sellerStoreName.toLowerCase();

    const out = [];
    for (const d of derivedMap.map.values()) {
      if (category !== "All") {
        const catName = getCategoryName(d).trim().toLocaleLowerCase();
        if (catName !== category.trim().toLocaleLowerCase()) continue;
      }
      if (status !== "All" && d.status !== status) continue;
      if (kw) {
        const hay = d.searchBlob + " " + storeLower;
        if (!hay.includes(kw)) continue;
      }
      out.push(d);
    }
    return out;
  }, [derivedMap, search, category, status, getCategoryName, sellerStoreName]);

  const totalPages = Math.max(1, Math.ceil(filteredDerived.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(page, 1), totalPages);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 1) return [];
    if (totalPages <= 7)
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    const pages = [1];
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    if (safePage > 4) pages.push("le");
    for (let i = start; i <= end; i++) pages.push(i);
    if (safePage < totalPages - 3) pages.push("re");
    pages.push(totalPages);
    return pages;
  }, [totalPages, safePage]);

  const pagedDerived = useMemo(
    () =>
      filteredDerived.slice(
        (safePage - 1) * PAGE_SIZE,
        safePage * PAGE_SIZE
      ),
    [filteredDerived, safePage]
  );

  const showingStart = filteredDerived.length
    ? (safePage - 1) * PAGE_SIZE + 1
    : 0;
  const showingEnd = Math.min(safePage * PAGE_SIZE, filteredDerived.length);

  const hasFilters =
    Boolean(search.trim()) || category !== "All" || status !== "All";

  const summary = derivedMap.summary;

  const clearFilters = useCallback(() => {
    setRawSearch("");
    setCategory("All");
    setStatus("All");
  }, []);

  const goView = useCallback(
    (id) => id && navigate(`/seller/products/${id}`),
    [navigate]
  );
  const goEdit = useCallback(
    (id) => id && navigate(`/seller/products/edit/${id}`),
    [navigate]
  );
  const goAdd = useCallback(() => navigate("/seller/products/add"), [navigate]);
  const goInventory = useCallback(
    () => navigate("/seller/inventory"),
    [navigate]
  );

  const askDelete = useCallback((product) => {
    setDeleteError("");
    setPendingDelete(product);
  }, []);

  const cancelDelete = useCallback(() => {
    if (deletingId) return;
    setPendingDelete(null);
    setDeleteError("");
  }, [deletingId]);

  const confirmDelete = useCallback(async () => {
    if (!pendingDelete) return;
    const id = toStr(pendingDelete?.id || pendingDelete?.productId || "");
    if (!id) return;
    try {
      setDeletingId(id);
      setDeleteError("");
      const action = await dispatch(deleteProduct({ productId: id }));
      if (deleteProduct.rejected.match(action)) {
        throw new Error(
          action.payload?.message || "Couldn't delete this product."
        );
      }
      setPendingDelete(null);
      setToast({ type: "success", text: "Product deleted" });
      fetchPage();
    } catch (err) {
      setDeleteError(
        err?.message || "Couldn't delete this product. Please try again."
      );
    } finally {
      setDeletingId(null);
    }
  }, [dispatch, pendingDelete, fetchPage]);

  const goToPage = useCallback(
    (p) => {
      if (p < 1 || p > totalPages || p === safePage) return;
      setPage(p);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [totalPages, safePage]
  );

  const handleRefresh = useCallback(
    () => fetchPage(catalogPage),
    [catalogPage, fetchPage]
  );

  const toggleStatus = useCallback(
    (value) => setStatus((cur) => (cur === value ? "All" : value)),
    []
  );

  const initialLoading = loading && products.length === 0;
  const refreshing = loading && products.length > 0;

  /* -------------------------------------------------------
     buildRowProps — does NOT include `key`.
     React requires `key` to be passed directly on JSX.
  ------------------------------------------------------- */
  const buildRowProps = useCallback(
    (d, index) => ({
      derived: d,
      categoryName: getCategoryName(d),
      sellerName: sellerStoreName,
      busy: deletingId === d.id,
      onView: goView,
      onEdit: goEdit,
      onDelete: askDelete,
      index,
      showImages,
    }),
    [
      getCategoryName,
      sellerStoreName,
      deletingId,
      goView,
      goEdit,
      askDelete,
      showImages,
    ]
  );

  return (
    <div className="relative min-h-screen pb-12">
      <div className="relative mx-auto max-w-[1400px] space-y-4 px-3 py-4 xs:px-4 sm:space-y-5 sm:px-6 sm:py-6 lg:px-8 3xl:max-w-[1720px] 4xl:max-w-[2200px]">
        <header className="seller-royal-panel relative overflow-hidden rounded-seller-xl p-4 sm:p-6 lg:p-7">
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-seller-md border border-seller-gold/50 bg-white/5 text-seller-gold-light sm:h-14 sm:w-14">
                <Ico n="crown" className="h-6 w-6 sm:h-7 sm:w-7" />
              </span>
              <div className="min-w-0">
                <h1
                  className="text-2xl font-bold tracking-tight text-white sm:text-3xl"
                  style={{ color: "#fff" }}
                >
                  Products
                </h1>
                <p className="mt-0.5 max-w-xl text-[13px] leading-5 text-white/70 sm:text-sm">
                  Price, stock, photos and status for everything in{" "}
                  <span className="font-semibold text-seller-gold-light">
                    {sellerStoreName}
                  </span>
                  .
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:shrink-0">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={loading}
                aria-label="Refresh products"
                title="Refresh"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-seller border border-white/20 bg-white/5 text-white transition hover:bg-white/15 active:scale-90 disabled:opacity-60"
              >
                <Ico
                  n="refresh"
                  className={cx("h-4 w-4", loading && "animate-seller-spinner")}
                />
              </button>
              <button
                type="button"
                onClick={() => navigate("/seller/products/drafts")}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-seller border border-white/20 bg-white/5 px-4 text-sm font-semibold text-white transition hover:bg-white/15 active:scale-[.98]"
              >
                Draft manager
              </button>
              <button
                type="button"
                onClick={goAdd}
                className="seller-gold-button flex-1 gap-2 sm:flex-none"
              >
                <Ico n="plus" />
                Add product
              </button>
            </div>
          </div>
        </header>

        <section
          aria-label="Product setup steps"
          className="rounded-seller-xl border border-seller-border bg-white p-3 shadow-seller-sm sm:p-4"
        >
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2 px-1">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-seller-gold-700">
                Product workflow
              </p>
              <h2 className="mt-0.5 text-sm font-bold text-seller-navy sm:text-base">
                Product setup
              </h2>
            </div>
            <p className="text-[11px] font-medium text-seller-text-light">
              Select a step to open the product form
            </p>
          </div>
          <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PRODUCT_SETUP_STEPS.map((step) => (
              <li key={step.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => navigate(`/seller/products/add?phase=${step.id}`)}
                  aria-label={`Add a product: ${step.label}`}
                  className="group relative flex min-h-[112px] w-full flex-col justify-between overflow-hidden rounded-2xl border border-seller-border bg-seller-surface-soft/70 p-3 text-left transition hover:-translate-y-0.5 hover:border-seller-gold-400 hover:bg-white hover:shadow-seller-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400 focus-visible:ring-offset-2 active:scale-[.99] sm:p-3.5"
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-seller-gold-300 via-seller-gold-500 to-seller-gold-300"
                  />
                  <div className="flex items-center gap-2">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-seller-navy text-xs font-black text-seller-gold-light transition group-hover:bg-seller-gold-500 group-hover:text-seller-navy">
                      {step.number}
                    </span>
                    <span className="text-[9px] font-bold uppercase tracking-wider text-seller-text-light">
                      Step {step.number}
                    </span>
                  </div>
                  <span className="mt-2 block min-w-0">
                    <span className="block truncate text-[12px] font-black text-seller-navy sm:text-sm">
                      {step.label}
                    </span>
                    <span className="mt-0.5 block truncate text-[10px] font-medium text-seller-text-secondary">
                      {step.description}
                    </span>
                  </span>
                  <span aria-hidden="true" className="absolute bottom-3 right-3 text-seller-text-light transition group-hover:translate-x-0.5 group-hover:text-seller-gold-700">
                    →
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>

        <section
          aria-label="Product summary"
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6"
        >
          <SummaryCard
            index={0}
            icon="box"
            label="All products"
            value={summary.total}
            tone="navy"
            active={status === "All"}
            onClick={() => setStatus("All")}
            className="col-span-2 sm:col-span-1"
          />
          <SummaryCard
            index={1}
            icon="check"
            label="Active"
            value={summary.active}
            tone="emerald"
            active={status === "Active"}
            onClick={() => toggleStatus("Active")}
          />
          <SummaryCard
            index={2}
            icon="warning"
            label="Low stock"
            value={summary.low}
            tone="amber"
            active={status === "Low Stock"}
            onClick={() => toggleStatus("Low Stock")}
          />
          <SummaryCard
            index={3}
            icon="alert"
            label="Out of stock"
            value={summary.out}
            tone="rose"
            active={status === "Out of Stock"}
            onClick={() => toggleStatus("Out of Stock")}
          />
          <SummaryCard
            index={4}
            icon="file"
            label="Drafts"
            value={summary.draft}
            tone="violet"
            active={status === "Draft"}
            onClick={() => toggleStatus("Draft")}
          />
          <SummaryCard
            index={5}
            icon="alert"
            label="Rejected"
            value={summary.rejected}
            tone="rose"
            active={status === "Rejected"}
            onClick={() => toggleStatus("Rejected")}
          />
        </section>

        <section className="relative overflow-hidden rounded-seller-xl border border-seller-border bg-white/90 shadow-seller-sm backdrop-blur-xl">
          {refreshing && (
            <div
              aria-hidden="true"
              className="seller-loading-shimmer absolute inset-x-0 top-0 z-10 h-0.5 !bg-seller-gold"
            />
          )}

          <div className="space-y-3 border-b border-seller-border-light p-3 sm:p-4">
            <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-seller-text-light"
                >
                  <Ico n="search" className="h-4 w-4" />
                </span>
                <input
                  type="search"
                  value={rawSearch}
                  onChange={(e) => setRawSearch(e.target.value)}
                  placeholder="Search name, SKU, ID or category"
                  aria-label="Search products"
                  className={cx(
                    inputBase,
                    "overflow-hidden pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden"
                  )}
                />
                {rawSearch && (
                  <button
                    type="button"
                    onClick={() => setRawSearch("")}
                    aria-label="Clear search"
                    className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-seller-text-light transition hover:bg-seller-surface-muted hover:text-seller-text"
                  >
                    <Ico n="x" className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-[1fr_1fr_auto_auto] items-center gap-2 lg:flex">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  aria-label="Filter by category"
                  className={cx(inputBase, "lg:w-48")}
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c === "All" ? "All categories" : c}
                    </option>
                  ))}
                </select>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  aria-label="Filter by status"
                  className={cx(inputBase, "lg:w-40")}
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setShowImages((v) => !v)}
                  aria-pressed={!showImages}
                  aria-label={showImages ? "Hide images" : "Show images"}
                  title={showImages ? "Hide images" : "Show images"}
                  className={cx(
                    "grid h-11 w-11 place-items-center rounded-seller border transition active:scale-90 sm:h-10 sm:w-10",
                    !showImages
                      ? "border-seller-gold-400 bg-seller-gold-50 text-seller-gold-700"
                      : "border-seller-border-medium bg-white text-seller-text-light hover:bg-seller-surface-hover"
                  )}
                >
                  <Ico n={showImages ? "eyeOff" : "eye"} className="h-4 w-4" />
                </button>

                <div
                  className="flex items-center rounded-seller border border-seller-border-medium bg-seller-surface-muted p-0.5"
                  role="group"
                  aria-label="Product view"
                >
                  {[
                    { key: "table", icon: "list", label: "List view" },
                    { key: "card", icon: "grid", label: "Card view" },
                  ].map((v) => (
                    <button
                      key={v.key}
                      type="button"
                      onClick={() => setViewMode(v.key)}
                      aria-pressed={viewMode === v.key}
                      aria-label={v.label}
                      title={v.label}
                      className={cx(
                        "grid h-10 w-10 place-items-center rounded-seller-sm transition-all duration-200 sm:h-9 sm:w-10",
                        viewMode === v.key
                          ? "bg-seller-navy text-seller-gold-light shadow-seller-xs"
                          : "text-seller-text-light hover:text-seller-text"
                      )}
                    >
                      <Ico n={v.icon} />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-seller-text-light" aria-live="polite">
                <b className="font-bold tabular-nums text-seller-text">
                  {filteredDerived.length}
                </b>{" "}
                {filteredDerived.length === 1 ? "product" : "products"}
                {hasFilters && (
                  <span className="text-seller-text-faint">
                    {" "}
                    · {products.length} in total
                  </span>
                )}
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-seller-sm border border-seller-gold-300 bg-seller-gold-50 px-3 text-xs font-semibold text-seller-gold-800 transition hover:bg-seller-gold-100 active:scale-95"
                >
                  <Ico n="x" className="h-3.5 w-3.5" />
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {error && !loading && (
            <ErrorBanner message={toStr(error)} onRetry={handleRefresh} />
          )}

          {viewMode === "table" && (
            <>
              <div className="md:hidden">
                {initialLoading ? (
                  <div className="space-y-3 p-3.5">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <SkeletonCard key={i} />
                    ))}
                  </div>
                ) : filteredDerived.length > 0 ? (
                  <ul className="divide-y divide-seller-border-light">
                    {pagedDerived.map((d, i) => (
                      <ProductListItem key={d.id} {...buildRowProps(d, i)} />
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    onClear={clearFilters}
                    onAdd={goAdd}
                    hasFilters={hasFilters}
                  />
                )}
              </div>

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[640px] text-left">
                  <thead className="bg-seller-navy-pale text-xs font-semibold text-seller-text-secondary">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="hidden px-4 py-3 lg:table-cell">Category</th>
                      <th className="hidden px-4 py-3 2xl:table-cell">Store</th>
                      <th className="px-4 py-3">Price</th>
                      <th className="px-4 py-3">Stock</th>
                      <th className="hidden px-4 py-3 xl:table-cell">Rating</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-3 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {initialLoading ? (
                      Array.from({ length: 6 }).map((_, i) => (
                        <SkeletonRow key={i} />
                      ))
                    ) : filteredDerived.length > 0 ? (
                      pagedDerived.map((d, i) => (
                        <ProductRow key={d.id} {...buildRowProps(d, i)} />
                      ))
                    ) : (
                      <tr>
                        <td colSpan={8}>
                          <EmptyState
                            onClear={clearFilters}
                            onAdd={goAdd}
                            hasFilters={hasFilters}
                          />
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {viewMode === "card" && (
            <div className="p-3 sm:p-4">
              {initialLoading ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <SkeletonCard key={i} />
                  ))}
                </div>
              ) : filteredDerived.length > 0 ? (
                <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
                  {pagedDerived.map((d, i) => (
                    <ProductCard key={d.id} {...buildRowProps(d, i)} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  onClear={clearFilters}
                  onAdd={goAdd}
                  hasFilters={hasFilters}
                />
              )}
            </div>
          )}

          {!loading && totalPages > 1 && (
            <Pagination
              page={safePage}
              totalPages={totalPages}
              onPrev={() => goToPage(safePage - 1)}
              onNext={() => goToPage(safePage + 1)}
              onGo={goToPage}
              pageNumbers={pageNumbers}
              showingStart={showingStart}
              showingEnd={showingEnd}
              total={filteredDerived.length}
            />
          )}

          {!loading && catalogTotalPages > 1 && (
            <nav
              aria-label="Product catalogue pages"
              className="flex flex-col items-center justify-between gap-3 border-t border-seller-border-light px-4 py-4 sm:flex-row"
            >
              <div className="text-center text-xs text-seller-text-secondary sm:text-left">
                <p className="font-semibold">
                  Catalogue page {catalogPage} of {catalogTotalPages}
                  {" · "}
                  {Math.min((catalogPage - 1) * FETCH_LIMIT + 1, catalogTotal)}
                  –
                  {Math.min(catalogPage * FETCH_LIMIT, catalogTotal)} of{" "}
                  {catalogTotal} products
                </p>
                <p className="mt-1">
                  Search and category/status filters apply to this catalogue page.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => fetchPage(catalogPage - 1)}
                  disabled={catalogPage <= 1}
                  className="min-h-10 rounded-seller border border-seller-border-medium bg-white px-4 text-xs font-bold text-seller-navy transition hover:bg-seller-surface-soft disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Previous products
                </button>
                <button
                  type="button"
                  onClick={() => fetchPage(catalogPage + 1)}
                  disabled={catalogPage >= catalogTotalPages}
                  className="min-h-10 rounded-seller border border-seller-border-medium bg-white px-4 text-xs font-bold text-seller-navy transition hover:bg-seller-surface-soft disabled:cursor-not-allowed disabled:opacity-50"
                >
                  More products
                </button>
              </div>
            </nav>
          )}

          <div className="flex flex-col items-stretch justify-between gap-3 border-t border-seller-border-light bg-seller-surface-soft px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
            <p className="text-center text-xs text-seller-text-light sm:text-left">
              Need to change stock levels in bulk? Inventory has quick editing.
            </p>
            <button
              type="button"
              onClick={goInventory}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-seller border border-seller-border-medium bg-white px-4 text-[13px] font-semibold text-seller-navy transition hover:border-seller-gold-400 hover:bg-seller-gold-50 active:scale-95 sm:min-h-10"
            >
              <Ico n="archive" />
              Manage inventory
            </button>
          </div>
        </section>
      </div>

      <DeleteModal
        open={Boolean(pendingDelete)}
        product={pendingDelete}
        busy={Boolean(deletingId)}
        error={deleteError}
        onCancel={cancelDelete}
        onConfirm={confirmDelete}
      />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}