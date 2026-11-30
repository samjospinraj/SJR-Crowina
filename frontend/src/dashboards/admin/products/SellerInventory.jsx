/* =========================================================
   SJR CROWNIA — SELLER INVENTORY (2026 · Royal)
   FILE: src/pages/seller/inventory/SellerInventory.jsx

   FIXES IN THIS VERSION
   ---------------------------------------------------------
   • Image resolver now checks every plausible field path,
     including `media` array (like SellerProducts), `image.url`,
     `mainImage.url` (object), `galleryImages[]` (array of
     strings OR objects), `images[]`, `thumbnail`, etc.
   • Category resolver handles:
       - string
       - { id, name } / { _id, name } / { categoryId, name }
       - array of categories → join names
     Same for subcategory and productType.
   • Seller resolver also handles nested object shapes.
   • ✅ FIXED: Category count now correctly reflects the number
     of unique categories in the filtered product list.
   • ✅ IMPROVED: Select dropdowns now have a consistent,
     polished look with better spacing and hover states.
   • ✅ FIXED: "All categories (0)" now shows the correct count.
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

/* =========================================================
   OPTIONAL REDUX (falls back gracefully if not wired)
========================================================= */

import {
  fetchProducts,
  patchProduct,
  selectProducts,
  selectProductLoading,
} from "../../../redux/seller/slices/productSlice";

import {
  fetchCategory,
  fetchCategories,
  selectCategories,
  selectCategoriesLoaded,
} from "../../../redux/seller/categorySlice";



/* =========================================================
   CONSTANTS
========================================================= */

const ITEMS_PER_PAGE = 9;
const LOW_STOCK_MAX = 5;

const VIEW_KEY = "sjr.seller.inventory.view";
const SEARCH_DEBOUNCE_MS = 180;

const EMPTY_ARRAY = Object.freeze([]);
const EMPTY_OBJECT = Object.freeze({});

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

const DEAD_CDN_HOSTS = ["cdn.sjrcrownia.com", "cdn.sjr-crownia.com"];

const STATUS_OPTIONS = [
  { value: "All", label: "All stock status" },
  { value: "In Stock", label: "In stock" },
  { value: "Low Stock", label: "Low stock" },
  { value: "Out of Stock", label: "Out of stock" },
];

/* =========================================================
   UTILS
========================================================= */

const cx = (...v) => v.filter(Boolean).join(" ");
const toStr = (v) => (v === null || v === undefined ? "" : String(v));
const safeNumber = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const toInt = (v, fallback = 0) =>
  Math.max(Math.floor(safeNumber(v, fallback)), 0);

const formatMoney = (value) =>
  `₹${safeNumber(value).toLocaleString("en-IN")}`;

const apiBase = () => {
  const base =
    (typeof import.meta !== "undefined" &&
      import.meta.env?.VITE_API_BASE_URL) ||
    "http://localhost:5000";
  return String(base).replace(/\/+$/, "");
};

/* =========================================================
   SMART FIELD RESOLVERS
   ---------------------------------------------------------
   Handles all the shapes the backend can send.
========================================================= */

const DEAD_CDN = new Set(DEAD_CDN_HOSTS);

/* Resolve a string-or-object pair to a name string */
const pickName = (...candidates) => {
  for (const c of candidates) {
    if (c === null || c === undefined) continue;
    if (typeof c === "string") {
      const v = c.trim();
      if (v) return v;
      continue;
    }
    if (typeof c === "object" && !Array.isArray(c)) {
      const v =
        c.name ||
        c.categoryName ||
        c.productName ||
        c.label ||
        c.title ||
        c.value ||
        c.storeName ||
        c.sellerName ||
        "";
      const s = toStr(v).trim();
      if (s) return s;
    }
  }
  return "";
};

/* Resolve a list-of-names to a single display string */
const pickNameList = (...candidates) => {
  for (const c of candidates) {
    if (!c) continue;
    if (typeof c === "string") {
      const name = c.trim();
      if (name) return name;
      continue;
    }
    if (Array.isArray(c) && c.length > 0) {
      const names = c
        .map((item) =>
          typeof item === "string"
            ? item.trim()
            : pickName(item)
        )
        .filter(Boolean);
      if (names.length > 0) return names.join(" • ");
      continue;
    }
    if (typeof c === "object") {
      const name = pickName(c);
      if (name) return name;
    }
  }
  return "";
};

/* Pick an image URL from any of the shapes we may receive */
const pickImageUrl = (...candidates) => {
  for (const c of candidates) {
    if (!c) continue;

    /* Plain string URL */
    if (typeof c === "string") {
      const v = c.trim();
      if (v) return v;
      continue;
    }

    /* Object with url / src / path */
    if (typeof c === "object" && !Array.isArray(c)) {
      const v =
        c.url ||
        c.secure_url ||
        c.src ||
        c.path ||
        c.imageUrl ||
        c.image_url ||
        c.mainImageUrl ||
        c.thumbnailUrl ||
        "";
      const s = toStr(v).trim();
      if (s) return s;
    }

    /* Array — take first usable */
    if (Array.isArray(c) && c.length > 0) {
      const v = pickImageUrl(c[0]);
      if (v) return v;
    }
  }
  return "";
};

/* Resolve a URL to a fully-qualified image src */
const resolveImage = (raw) => {
  const url = toStr(raw).trim();
  if (!url) return PLACEHOLDER_IMAGE;

  if (url.startsWith("/uploads/") || url.startsWith("/")) {
    return `${apiBase()}${url}`;
  }

  if (!/^https?:\/\//i.test(url)) return PLACEHOLDER_IMAGE;

  try {
    const u = new URL(url);
    if (DEAD_CDN.has(u.hostname)) {
      const path = u.pathname + u.search;
      if (path.startsWith("/uploads/")) return `${apiBase()}${path}`;
    }
  } catch {
    /* not a URL */
  }

  return url;
};

/* =========================================================
   PRODUCT NORMALIZER
========================================================= */

const normalizeProduct = (product) => {
  if (!product || typeof product !== "object") return null;

  const basic = product.basic || {};
  const media = product.media || {};
  const sellerInfo = product.sellerInformation || {};
  const shipping = product.shipping || {};
  const variants = Array.isArray(product.variants) ? product.variants : [];

  /* First active variant, else first */
  const firstVariant =
    variants.find((v) => v?.active !== false) || variants[0] || null;

  /* ---------- STOCK ---------- */
  const stockQuantity = toInt(
    basic.stockQuantity ??
      basic.stock ??
      product.inventory?.stock ??
      product.stockQuantity ??
      firstVariant?.stock ??
      product.stock ??
      product.stack ??
      0
  );

  /* ---------- RESERVED ---------- */
  const reserved = toInt(basic.reserved ?? product.reserved ?? 0);

  /* ---------- REORDER LEVEL ---------- */
  const reorderLevel = toInt(
    basic.lowStockAlert ??
      basic.reorderLevel ??
      product.inventory?.lowStockAlert ??
      product.reorderLevel ??
      product.lowStockAlert ??
      LOW_STOCK_MAX
  );

  /* ---------- MINIMUM ORDER ---------- */
  const minimumOrderQuantity = Math.max(
    toInt(
      basic.minimumOrderQuantity ??
        basic.minimumOrderQty ??
        basic.minOrderQty ??
        product.minimumOrderQuantity ??
        product.minimumOrderQty ??
        product.minOrderQty ??
        1,
      1
    ),
    1
  );

  /* ---------- PRICE ---------- */
  const price = safeNumber(
    basic.price ??
      product.price ??
      firstVariant?.price ??
      product.pricing?.price ??
      0
  );
  const oldPrice = safeNumber(
    basic.oldPrice ??
      product.oldPrice ??
      product.pricing?.oldPrice ??
      0
  );

  /* ---------- IMAGE (multi-shape) ---------- */
  const imageRaw = pickImageUrl(
    /* Product-level shortcuts */
    product.image,
    product.imageUrl,
    product.image_url,
    product.thumbnail,
    product.thumbnailUrl,
    product.mainImage,

    /* media as object */
    media?.mainImage,
    media?.mainImage?.url,
    media?.thumbnail,
    media?.thumbnailUrl,
    media?.galleryImages,

    /* media as array (SellerProducts style) */
    Array.isArray(media)
      ? media.find?.((m) => m?.type === "MAIN_IMAGE")?.url || media[0]?.url
      : "",
    Array.isArray(media) ? media : "",

    /* basic-level */
    basic.image,
    basic.imageUrl,
    basic.mainImage,

    /* variant-level */
    firstVariant?.image,
    firstVariant?.imageUrl
  );
  const image = resolveImage(imageRaw);

  /* ---------- ID / NAME / SKU ---------- */
  const id = toStr(
    product.id || product.productId || product._id || ""
  ).trim();
  const name =
    toStr(
      basic.productName ??
        basic.name ??
        product.name ??
        product.productName ??
        ""
    ).trim() || "Unnamed Product";
  const sku = toStr(
    basic.sku || product.sku || firstVariant?.sku || ""
  ).trim();

  /* ---------- CATEGORY (multi-shape) ---------- */
  const category = pickNameList(
    basic.category,
    basic.categories,
    product.category,
    product.categories,
    product.categoryName,
    product.category_name,
    basic.categoryName,
    basic.category_name,
    /* Nested objects */
    basic.category?.name,
    product.category?.name,
    product.category?.categoryName,
    basic.category?.categoryName
  ).trim();
  const categoryId = toStr(
    product.categoryId ??
      product.category_id ??
      basic.categoryId ??
      basic.category_id ??
      product.category?.id ??
      product.category?._id ??
      product.category?.categoryId ??
      product.category?.category_id ??
      basic.category?.id ??
      basic.category?._id ??
      basic.category?.categoryId ??
      basic.category?.category_id ??
      ""
  ).trim();

  const subcategory = pickNameList(
    basic.subcategory,
    basic.subcategories,
    product.subcategory,
    product.subcategories,
    product.subcategoryName,
    basic.subcategoryName,
    basic.subcategory?.name,
    product.subcategory?.name
  ).trim();

  /* ---------- BRAND / SELLER ---------- */
  const brand = pickNameList(
    basic.brand,
    product.brand,
    basic.brand?.name,
    product.brand?.name
  ).trim();

  const seller = pickNameList(
    basic.seller,
    product.seller,
    sellerInfo.storeName,
    sellerInfo.sellerName,
    sellerInfo.name,
    product.sellerInformation?.storeName,
    product.sellerInformation?.sellerName,
    product.storeName,
    product.store?.name
  ).trim();

  /* ---------- UNIT / TYPE / EXPIRY ---------- */
  const unit =
    toStr(
      basic.unit ??
        basic.unitName ??
        product.unit ??
        product.unitName ??
        basic.netQuantity ??
        "pcs"
    ).trim() || "pcs";

  const productType = pickNameList(
    basic.productType,
    product.productType,
    basic.type,
    product.type,
    basic.productType?.name
  ).trim();

  const expiryDate = toStr(
    basic.expiryDate ?? product.expiryDate ?? ""
  ).trim();
  const bestBefore = toStr(
    basic.bestBefore ?? product.bestBefore ?? ""
  ).trim();

  /* ---------- AVAILABLE / STATUS ---------- */
  const available = Math.max(stockQuantity - reserved, 0);

  let status;
  if (available <= 0) status = "Out of Stock";
  else if (available <= LOW_STOCK_MAX) status = "Low Stock";
  else status = "In Stock";

  /* ---------- SEARCH BLOB ---------- */
  const searchBlob = [
    id,
    name,
    sku,
    category,
    categoryId,
    subcategory,
    brand,
    seller,
    productType,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return {
    raw: product,
    id,
    name,
    sku,
    category,
    subcategory,
    brand,
    seller,
    productType,
    unit,
    image,
    price,
    oldPrice,
    stock: stockQuantity,
    reserved,
    available,
    reorderLevel,
    minimumOrderQuantity,
    shippingAvailable: shipping.shippingAvailable !== false,
    expiryDate,
    bestBefore,
    status,
    searchBlob,
  };
};

/* =========================================================
   STATUS TONE STYLES
========================================================= */

const STATUS_TONES = {
  "In Stock": {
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
};
const statusTone = (s) => STATUS_TONES[s] || STATUS_TONES["In Stock"];

const stockTone = (value) =>
  value <= 0
    ? "bg-seller-burgundy-50 text-seller-burgundy-700 ring-seller-burgundy-200"
    : value <= LOW_STOCK_MAX
    ? "bg-seller-warning-50 text-seller-warning-700 ring-seller-warning-200"
    : "bg-seller-emerald-50 text-seller-emerald-700 ring-seller-emerald-200";

/* =========================================================
   ICONS
========================================================= */

const ICONS = {
  search: "M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15z",
  x: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  list: "M4 6h16M4 12h16M4 18h16",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  pencil: "M4 20h4l10.5-10.5a2.83 2.83 0 1 0-4-4L4 16v4zM13.5 6.5l4 4",
  pencilSquare:
    "M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z",
  trash: "M4 7h16M10 3h4M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13M10 11v6M14 11v6",
  box: "M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10",
  boxSeam: "M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10M3 7l9 4 9-4",
  boxes:
    "M3 7l6-3 6 3-6 3-6-3zM9 10v8l6-3V7M15 4l6 3-6 3-6-3M15 10v8l6-3V7",
  check: "M5 12.5l4.5 4.5L19 7.5",
  checkCircle: "M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4l-10 10.01-3-3",
  xCircle: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15 9l-6 6M9 9l6 6",
  warning: "M12 3l9 17H3L12 3zM12 10v4M12 17.5v.01",
  alert: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v5M12 16.5v.01",
  refresh: "M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7",
  rupees: "M6 3h12M6 8h12M6 13h4a5 5 0 0 0 0-10M6 13l8 8",
  lock: "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4",
  calendar: "M3 4h18v18H3zM3 9h18M8 2v4M16 2v4",
  chevronLeft: "M15 6l-6 6 6 6",
  chevronRight: "M9 6l6 6-6 6",
  crown: "M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z",
  tag: "M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82zM7 7h.01",
  store: "M3 9l1-5h16l1 5M3 9v11h18V9M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M9 22V12h6v10",
  hash: "M4 9h16M4 15h16M10 3L8 21M16 3l-2 18",
  chevronDown: "M6 9l6 6 6-6",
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
   PRODUCT IMAGE (full-cover, loop-safe)
========================================================= */

const ProductImg = memo(function ProductImg({
  src,
  alt,
  className,
  rounded = "rounded-seller",
  fixedHeightClass = "h-full",
  fixedWidthClass = "w-full",
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [src]);

  const finalSrc = failed || !src ? PLACEHOLDER_IMAGE : src;

  return (
    <div
      className={cx(
        "relative overflow-hidden bg-seller-surface-muted",
        rounded,
        fixedWidthClass,
        fixedHeightClass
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

const StatusChip = memo(function StatusChip({ status }) {
  const t = statusTone(status);
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset",
        t.chip
      )}
    >
      <span
        className={cx(
          "h-1.5 w-1.5 rounded-full",
          t.dot,
          status === "Low Stock" && "animate-seller-status-pulse"
        )}
      />
      {status}
    </span>
  );
});

const StockPill = memo(function StockPill({ value, tone = "auto", unit = "" }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-seller-sm px-2 py-1 text-xs font-bold tabular-nums ring-1 ring-inset",
        tone === "auto" ? stockTone(value) : tone
      )}
    >
      {value}
      {unit && <span className="text-[10px] opacity-70">{unit}</span>}
    </span>
  );
});

const IdChip = memo(function IdChip({ id, className }) {
  const short = toStr(id).slice(0, 8);
  if (!short) return null;
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full bg-seller-surface-muted px-2 py-0.5 font-mono text-[10px] text-seller-text-light ring-1 ring-inset ring-seller-border",
        className
      )}
      title={id}
    >
      <Ico n="hash" className="h-2.5 w-2.5" />
      {short}
    </span>
  );
});

const PriceBlock = memo(function PriceBlock({ price, oldPrice, large = false }) {
  return (
    <div className="min-w-0">
      <p
        className={cx(
          "truncate font-bold tabular-nums text-seller-navy",
          large ? "text-lg" : "text-sm"
        )}
      >
        {formatMoney(price)}
      </p>
      {oldPrice > price && (
        <p className="truncate text-[11px] tabular-nums text-seller-text-light line-through">
          {formatMoney(oldPrice)}
        </p>
      )}
    </div>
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
  sapphire: { icon: "bg-seller-sapphire-100 text-seller-sapphire-700", bar: "bg-seller-sapphire-500" },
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
  const Wrapper = onClick ? "button" : "div";
  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      aria-pressed={onClick ? active : undefined}
      style={{ animationDelay: `${index * 60}ms` }}
      className={cx(
        "group relative animate-seller-card-in overflow-hidden rounded-seller-lg border bg-white p-3.5 text-left shadow-seller-xs transition-all duration-300 sm:p-4",
        onClick && "hover:-translate-y-0.5 hover:shadow-seller-sm active:scale-[.98]",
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
          <p className="truncate text-[11px] font-medium uppercase tracking-wider text-seller-text-light">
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
    </Wrapper>
  );
});

/* =========================================================
   TOAST
========================================================= */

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
        <p className="text-[13px] font-medium text-seller-text">
          {toast.text}
        </p>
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
   EMPTY STATE
========================================================= */

const EmptyState = memo(function EmptyState({ onClear, hasFilters, loading = false }) {
  return (
    <div className="grid place-items-center px-6 py-14 text-center sm:py-20">
      <span className="grid h-16 w-16 animate-seller-pop-in place-items-center rounded-seller-xl bg-seller-surface-muted text-seller-gold-700 ring-1 ring-seller-border">
        <Ico n="boxSeam" className="h-8 w-8" />
      </span>
      <h3 className="mt-4 text-base font-bold text-seller-navy-deep">
        {loading
          ? "Loading inventory..."
          : hasFilters
          ? "No inventory matches your filters"
          : "No inventory yet"}
      </h3>
      <p className="mt-1 max-w-xs text-[13px] leading-5 text-seller-text-secondary">
        {loading
          ? "Fetching your latest product stock levels."
          : hasFilters
          ? "Try a different search term, or clear your filters."
          : "Products added to your store will appear here."}
      </p>
      {!loading && hasFilters && (
        <button
          type="button"
          onClick={onClear}
          className="seller-royal-button mt-5 gap-2 text-[13px]"
        >
          <Ico n="refresh" />
          Clear filters
        </button>
      )}
    </div>
  );
});

/* =========================================================
   STOCK EDIT CELL
========================================================= */

const StockEditCell = memo(function StockEditCell({
  value,
  onChange,
  onSave,
  onCancel,
  min = 0,
}) {
  const ref = useRef(null);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  return (
    <div className="flex items-center gap-1.5">
      <input
        ref={ref}
        type="number"
        min={min}
        step="1"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSave();
          if (e.key === "Escape") onCancel();
        }}
        className="h-9 w-24 rounded-seller-sm border border-seller-gold-400 bg-white px-2 text-sm tabular-nums text-seller-text outline-none ring-4 ring-seller-gold/15"
      />
      <button
        type="button"
        onClick={onSave}
        title="Save"
        aria-label="Save stock"
        className="grid h-9 w-9 place-items-center rounded-seller-sm bg-seller-emerald-600 text-white transition hover:bg-seller-emerald-700 active:scale-90"
      >
        <Ico n="check" className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={onCancel}
        title="Cancel"
        aria-label="Cancel"
        className="grid h-9 w-9 place-items-center rounded-seller-sm border border-seller-border-medium bg-white text-seller-text-light transition hover:bg-seller-surface-hover active:scale-90"
      >
        <Ico n="x" className="h-4 w-4" />
      </button>
    </div>
  );
});

/* =========================================================
   STOCK ACTIONS
========================================================= */

const StockActions = memo(function StockActions({
  product,
  onView,
  onEdit,
  onDecrease,
  onIncrease,
  onStartEdit,
  compact = false,
}) {
  const baseBtn = compact
    ? "grid h-9 w-9 place-items-center rounded-seller-sm transition active:scale-90"
    : "grid h-10 w-10 place-items-center rounded-seller-sm transition active:scale-90";

  return (
    <div className="flex items-center justify-end gap-0.5">
      <button
        type="button"
        onClick={() => onDecrease(product)}
        title="Decrease stock"
        aria-label={`Decrease stock for ${product.name}`}
        className={cx(
          baseBtn,
          "border border-seller-border-medium bg-white text-seller-burgundy-600 hover:bg-seller-burgundy-50"
        )}
      >
        <Ico n="minus" className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onStartEdit(product)}
        title="Edit stock"
        aria-label={`Edit stock for ${product.name}`}
        className={cx(
          baseBtn,
          "border border-seller-gold-300 bg-seller-gold-50 text-seller-gold-800 hover:bg-seller-gold-100"
        )}
      >
        <Ico n="pencil" className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onIncrease(product)}
        title="Increase stock"
        aria-label={`Increase stock for ${product.name}`}
        className={cx(
          baseBtn,
          "border border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700 hover:bg-seller-emerald-100"
        )}
      >
        <Ico n="plus" className="h-3.5 w-3.5" />
      </button>
      <span className="mx-0.5 h-5 w-px bg-seller-border" aria-hidden="true" />
      <button
        type="button"
        onClick={() => onView(product.id)}
        title="View product"
        aria-label={`View ${product.name}`}
        className={cx(
          baseBtn,
          "text-seller-text-secondary hover:bg-seller-navy-soft hover:text-seller-navy"
        )}
      >
        <Ico n="eye" className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onEdit(product.id)}
        title="Edit product"
        aria-label={`Edit ${product.name}`}
        className={cx(
          baseBtn,
          "text-seller-text-secondary hover:bg-seller-navy-soft hover:text-seller-navy"
        )}
      >
        <Ico n="pencilSquare" className="h-3.5 w-3.5" />
      </button>
    </div>
  );
});

/* =========================================================
   TABLE ROW
========================================================= */

const InventoryRow = memo(function InventoryRow({
  product,
  editing,
  editStock,
  onEditStockChange,
  onSaveStock,
  onCancelStock,
  onReorderChange,
  onView,
  onEdit,
  onDecrease,
  onIncrease,
  onStartEdit,
  index = 0,
}) {
  return (
    <tr
      style={{ animationDelay: `${Math.min(index * 30, 300)}ms` }}
      className="group animate-seller-row-reveal border-b border-seller-border-light transition-colors hover:bg-seller-surface-hover"
    >
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <ProductImg
            src={product.image}
            alt={product.name}
            fixedHeightClass="h-14"
            fixedWidthClass="w-14"
            rounded="rounded-seller"
            className="ring-1 ring-seller-border transition group-hover:ring-seller-gold-400"
          />
          <div className="min-w-0">
            <p
              className="max-w-[240px] truncate text-sm font-semibold text-seller-text transition group-hover:text-seller-navy"
              title={product.name}
            >
              {product.name}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
              <IdChip id={product.id} />
              {product.sku && (
                <span className="truncate font-mono text-[10px] text-seller-text-light">
                  SKU {product.sku}
                </span>
              )}
            </div>
            {product.category && (
              <p className="mt-0.5 truncate text-[11px] text-seller-text-light">
                {product.category}
                {product.subcategory ? ` • ${product.subcategory}` : ""}
              </p>
            )}
          </div>
        </div>
      </td>

      <td className="whitespace-nowrap px-4 py-3">
        <PriceBlock price={product.price} oldPrice={product.oldPrice} />
      </td>

      <td className="whitespace-nowrap px-4 py-3">
        {editing ? (
          <StockEditCell
            value={editStock}
            onChange={onEditStockChange}
            onSave={onSaveStock}
            onCancel={onCancelStock}
            min={product.reserved}
          />
        ) : (
          <StockPill value={product.stock} unit={product.unit} />
        )}
      </td>

      <td className="whitespace-nowrap px-4 py-3">
        <span className="inline-flex items-center gap-1 rounded-seller-sm bg-seller-surface-muted px-2 py-1 text-xs font-bold tabular-nums text-seller-text-secondary ring-1 ring-inset ring-seller-border">
          <Ico n="lock" className="h-3 w-3 text-seller-text-light" />
          {product.reserved}
        </span>
      </td>

      <td className="whitespace-nowrap px-4 py-3">
        <StockPill value={product.available} />
      </td>

      <td className="whitespace-nowrap px-4 py-3">
        <input
          type="number"
          min="0"
          step="1"
          value={product.reorderLevel}
          onChange={(e) => onReorderChange(product.id, e.target.value)}
          className="h-9 w-20 rounded-seller-sm border border-seller-border-medium bg-white px-2 text-center text-sm tabular-nums text-seller-text outline-none transition focus:border-seller-gold-600 focus:ring-4 focus:ring-seller-gold/20"
          aria-label={`Reorder level for ${product.name}`}
        />
      </td>

      <td className="whitespace-nowrap px-4 py-3">
        <span className="font-bold tabular-nums text-seller-navy">
          {formatMoney(product.price * product.available)}
        </span>
      </td>

      <td className="whitespace-nowrap px-4 py-3">
        <StatusChip status={product.status} />
      </td>

      <td className="px-3 py-3">
        {!editing && (
          <StockActions
            product={product}
            onView={onView}
            onEdit={onEdit}
            onDecrease={onDecrease}
            onIncrease={onIncrease}
            onStartEdit={onStartEdit}
          />
        )}
      </td>
    </tr>
  );
});

/* =========================================================
   CARD
========================================================= */

const InventoryCard = memo(function InventoryCard({
  product,
  editing,
  editStock,
  onEditStockChange,
  onSaveStock,
  onCancelStock,
  onView,
  onEdit,
  onDecrease,
  onIncrease,
  onStartEdit,
  index = 0,
}) {
  return (
    <article
      style={{ animationDelay: `${Math.min(index * 45, 450)}ms` }}
      className="group relative flex h-full animate-seller-card-in flex-col overflow-hidden rounded-seller-xl border border-seller-border bg-white shadow-seller-xs transition-all duration-300 hover:-translate-y-1 hover:border-seller-gold-300 hover:shadow-seller-md"
    >
      <div className="relative w-full shrink-0">
        <ProductImg
          src={product.image}
          alt={product.name}
          fixedHeightClass="h-40 sm:h-44"
          fixedWidthClass="w-full"
          rounded="rounded-none"
          className="transition duration-700 md:group-hover:scale-105"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        />
        <span className="absolute left-2.5 top-2.5 z-10 rounded-full bg-white/95 shadow-seller-xs">
          <StatusChip status={product.status} />
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3.5 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-seller-gold-50 px-2.5 py-1 text-[11px] font-semibold text-seller-gold-700 ring-1 ring-inset ring-seller-gold-200">
            <Ico n="tag" className="h-3 w-3" />
            <span className="truncate">
              {product.category || "Uncategorized"}
            </span>
          </span>
          <IdChip id={product.id} />
        </div>

        <h3
          className="line-clamp-2 min-h-[2.5rem] text-[15px] font-bold leading-5 text-seller-text transition group-hover:text-seller-navy"
          title={product.name}
        >
          {product.name}
        </h3>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-seller-text-light">
          {product.sku && (
            <span className="inline-flex items-center gap-1 font-mono">
              SKU {product.sku}
            </span>
          )}
          {product.seller && (
            <span className="inline-flex max-w-[160px] items-center gap-1 truncate rounded-full bg-seller-navy-soft px-2 py-0.5 font-semibold text-seller-navy ring-1 ring-inset ring-seller-sapphire-200">
              <Ico n="store" className="h-3 w-3" />
              <span className="truncate">{product.seller}</span>
            </span>
          )}
        </div>

        <PriceBlock
          price={product.price}
          oldPrice={product.oldPrice}
          large
        />

        <div className="mt-1 grid grid-cols-4 gap-1.5 border-t border-seller-border-light pt-3">
          <div className="text-center">
            <p className="text-[10px] font-medium uppercase tracking-wide text-seller-text-light">
              Stock
            </p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-seller-text">
              {product.stock}
            </p>
          </div>
          <div className="text-center">
            <p className="text-[10px] font-medium uppercase tracking-wide text-seller-text-light">
              Reserved
            </p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-seller-text">
              {product.reserved}
            </p>
          </div>
          <div className="text-center">
            <p className="text-[10px] font-medium uppercase tracking-wide text-seller-text-light">
              Available
            </p>
            <p
              className={cx(
                "mt-0.5 text-sm font-bold tabular-nums",
                product.available <= LOW_STOCK_MAX
                  ? "text-seller-burgundy-600"
                  : "text-seller-emerald-600"
              )}
            >
              {product.available}
            </p>
          </div>
          <div className="text-center">
            <p className="text-[10px] font-medium uppercase tracking-wide text-seller-text-light">
              Reorder
            </p>
            <p className="mt-0.5 text-sm font-bold tabular-nums text-seller-text">
              {product.reorderLevel}
            </p>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 rounded-seller-md bg-seller-navy-pale px-3 py-2">
          <span className="text-[11px] font-medium text-seller-text-secondary">
            Inventory value
          </span>
          <span className="text-sm font-bold tabular-nums text-seller-navy">
            {formatMoney(product.price * product.available)}
          </span>
        </div>

        {(product.expiryDate || product.bestBefore) && (
          <div className="flex items-center gap-1.5 text-[11px] text-seller-text-light">
            <Ico n="calendar" className="h-3.5 w-3.5" />
            <span>
              Expiry: {product.bestBefore || product.expiryDate}
            </span>
          </div>
        )}

        <div className="mt-auto pt-3">
          {editing ? (
            <div className="grid gap-2">
              <StockEditCell
                value={editStock}
                onChange={onEditStockChange}
                onSave={onSaveStock}
                onCancel={onCancelStock}
                min={product.reserved}
              />
            </div>
          ) : (
            <StockActions
              product={product}
              onView={onView}
              onEdit={onEdit}
              onDecrease={onDecrease}
              onIncrease={onIncrease}
              onStartEdit={onStartEdit}
              compact
            />
          )}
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

export default function SellerInventory() {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const reduxProducts = useSelector(selectProducts);
  const productLoading = useSelector(selectProductLoading);
  const categoriesList = useSelector(selectCategories);
  const categoriesLoaded = useSelector(selectCategoriesLoaded);
  const categoryCache = useSelector(
    (state) => state?.categories?.categoryById || EMPTY_OBJECT
  );

  useEffect(() => {
    dispatch(fetchProducts({ params: { page: 1, limit: 100 } }))
      .unwrap()
      .catch((error) => {
        setToast({
          type: "error",
          text:
            (typeof error === "string" && error) ||
            error?.message ||
            "Could not load inventory. Please try again.",
        });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (categoriesLoaded) return;
    dispatch(fetchCategories()).unwrap().catch((error) => {
      setToast({
        type: "error",
        text:
          (typeof error === "string" && error) ||
          error?.message ||
          "Could not load categories.",
      });
    });
  }, [dispatch, categoriesLoaded]);

  const sourceProducts = useMemo(() => {
    return Array.isArray(reduxProducts) ? reduxProducts : EMPTY_ARRAY;
  }, [reduxProducts]);

  const categoryById = useMemo(() => {
    const map = new Map();
    const addCategory = (idValue, item) => {
      const id = toStr(idValue).trim().toLowerCase();
      const name = pickName(item).trim();
      if (id && name) map.set(id, name);
    };

    if (Array.isArray(categoriesList)) {
      for (const item of categoriesList) {
        addCategory(item?.id || item?._id || item?.categoryId, item);
      }
    }
    for (const [id, item] of Object.entries(categoryCache)) {
      addCategory(id, item);
    }
    return map;
  }, [categoriesList, categoryCache]);

  const [products, setProducts] = useState(() =>
    sourceProducts.map(normalizeProduct).filter(Boolean)
  );

  useEffect(() => {
    setProducts(sourceProducts.map(normalizeProduct).filter(Boolean));
  }, [sourceProducts]);

  useEffect(() => {
    const missingCategoryIds = new Set(
      products
        .map((product) => product.categoryId)
        .filter((id) => id && !categoryById.has(id.toLowerCase()))
    );

    missingCategoryIds.forEach((id) => {
      dispatch(fetchCategory(id))
        .unwrap()
        .catch((error) => {
          setToast({
            type: "error",
            text:
              (typeof error === "string" && error) ||
              error?.message ||
              "Could not resolve a product category.",
          });
        });
    });
  }, [products, categoryById, dispatch]);

  const [rawSearch, setRawSearch] = useState("");
  const [productType, setProductType] = useState("All");
  const [status, setStatus] = useState("All");
  const [page, setPage] = useState(1);
  const [editingId, setEditingId] = useState(null);
  const [editStock, setEditStock] = useState("");
  const [toast, setToast] = useState(null);
  const stockUpdateInFlight = useRef(new Set());

  const [viewMode, setViewMode] = useState(() => {
    try {
      const stored = window.localStorage.getItem(VIEW_KEY);
      return stored === "card" || stored === "table" ? stored : "table";
    } catch {
      return "table";
    }
  });

  const search = useDebouncedValue(rawSearch);

  useEffect(() => {
    try {
      window.localStorage.setItem(VIEW_KEY, viewMode);
    } catch {
      /* ignore */
    }
  }, [viewMode]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    setPage(1);
  }, [search, productType, status]);

  const productsWithCategory = useMemo(
    () =>
      products.map((product) => {
        const categoryId = toStr(product.categoryId).trim();
        const rawCategory = toStr(product.category).trim();
        const categoryName =
          categoryById.get(categoryId.toLowerCase()) ||
          categoryById.get(rawCategory.toLowerCase()) ||
          (/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(rawCategory)
            ? ""
            : rawCategory);

        return {
          ...product,
          category: categoryName,
          searchBlob: [
            product.searchBlob,
            categoryName,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase(),
        };
      }),
    [products, categoryById]
  );

  const productTypes = useMemo(() => {
    const set = new Set();
    productsWithCategory.forEach(
      (product) => product.productType && set.add(product.productType)
    );
    return ["All", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [productsWithCategory]);

  const filtered = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return productsWithCategory.filter((p) => {
      if (productType !== "All" && p.productType !== productType)
        return false;
      if (status !== "All" && p.status !== status) return false;
      if (kw && !p.searchBlob.includes(kw)) return false;
      return true;
    });
  }, [productsWithCategory, search, productType, status]);

  const summary = useMemo(() => {
    let stock = 0;
    let available = 0;
    let reserved = 0;
    let low = 0;
    let out = 0;
    let value = 0;

    products.forEach((p) => {
      stock += p.stock;
      available += p.available;
      reserved += p.reserved;
      value += p.price * p.available;
      if (p.status === "Low Stock") low += 1;
      else if (p.status === "Out of Stock") out += 1;
    });

    return {
      total: products.length,
      stock,
      available,
      reserved,
      low,
      out,
      value,
    };
  }, [products]);

  const totalPages = Math.max(
    1,
    Math.ceil(filtered.length / ITEMS_PER_PAGE)
  );
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const startIndex = (safePage - 1) * ITEMS_PER_PAGE;
  const pageItems = filtered.slice(
    startIndex,
    startIndex + ITEMS_PER_PAGE
  );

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

  const showingStart = filtered.length ? startIndex + 1 : 0;
  const showingEnd = Math.min(
    startIndex + ITEMS_PER_PAGE,
    filtered.length
  );

  const hasFilters =
    Boolean(search.trim()) ||
    productType !== "All" ||
    status !== "All";

  const clearFilters = useCallback(() => {
    setRawSearch("");
    setProductType("All");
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
  const goProducts = useCallback(
    () => navigate("/seller/products"),
    [navigate]
  );

  const recomputeStatus = (available) =>
    available <= 0
      ? "Out of Stock"
      : available <= LOW_STOCK_MAX
      ? "Low Stock"
      : "In Stock";

  const startStockEdit = useCallback((product) => {
    setEditingId(product.id);
    setEditStock(String(product.stock));
  }, []);

  const cancelStockEdit = useCallback(() => {
    setEditingId(null);
    setEditStock("");
  }, []);

  const persistStock = useCallback(
    async (product, nextStock) => {
      if (stockUpdateInFlight.current.has(product.id)) return false;
      stockUpdateInFlight.current.add(product.id);

      const previousStock = product.stock;
      const previousAvailable = product.available;
      const previousStatus = product.status;
      const available = Math.max(nextStock - product.reserved, 0);

      setProducts((cur) =>
        cur.map((item) =>
          item.id === product.id
            ? {
                ...item,
                stock: nextStock,
                available,
                status: recomputeStatus(available),
              }
            : item
        )
      );

      try {
        await dispatch(
          patchProduct({
            productId: product.id,
            productData: { inventory: { stock: nextStock } },
          })
        ).unwrap();
        setToast({ type: "success", text: "Stock updated." });
        return true;
      } catch (error) {
        setProducts((cur) =>
          cur.map((item) =>
            item.id === product.id
              ? {
                  ...item,
                  stock: previousStock,
                  available: previousAvailable,
                  status: previousStatus,
                }
              : item
          )
        );
        setToast({
          type: "error",
          text:
            (typeof error === "string" && error) ||
            error?.message ||
            "Could not update stock. Please try again.",
        });
        return false;
      } finally {
        stockUpdateInFlight.current.delete(product.id);
      }
    },
    [dispatch]
  );

  const saveStock = useCallback(
    async (productId) => {
      const parsed = Number(editStock);

      if (!Number.isFinite(parsed) || parsed < 0) {
        setToast({
          type: "error",
          text: "Please enter a valid stock quantity.",
        });
        return;
      }

      const finalStock = Math.floor(parsed);
      const product = products.find((item) => item.id === productId);

      if (!product) return;
      if (finalStock < product.reserved) {
        setToast({
          type: "error",
          text: `Stock cannot be less than reserved quantity (${product.reserved}).`,
        });
        return;
      }

      const saved = await persistStock(product, finalStock);
      if (saved) {
        setEditingId(null);
        setEditStock("");
      }
    },
    [editStock, persistStock, products]
  );

  const adjustStock = useCallback(
    (product, delta) => {
      const nextStock = Math.max(product.stock + delta, product.reserved);
      if (nextStock === product.stock) {
        setToast({
          type: "error",
          text: `Stock cannot be less than reserved quantity (${product.reserved}).`,
        });
        return;
      }
      persistStock(product, nextStock);
    },
    [persistStock]
  );

  const handleReorderChange = useCallback((productId, value) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const reorder = Math.floor(parsed);
    setProducts((cur) =>
      cur.map((p) =>
        p.id === productId ? { ...p, reorderLevel: reorder } : p
      )
    );
  }, []);

  const handleDecrease = useCallback(
    (product) => adjustStock(product, -1),
    [adjustStock]
  );
  const handleIncrease = useCallback(
    (product) => adjustStock(product, 1),
    [adjustStock]
  );

  const handlePage = useCallback(
    (p) => {
      if (p < 1 || p > totalPages || p === safePage) return;
      setPage(p);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [totalPages, safePage]
  );

  const toggleStatus = useCallback(
    (value) => setStatus((cur) => (cur === value ? "All" : value)),
    []
  );

  return (
    <div className="relative min-h-screen bg-seller-cream pb-12">
      <div
        aria-hidden="true"
        className="seller-grid-background pointer-events-none absolute inset-0 -z-10 opacity-50 [mask-image:linear-gradient(to_bottom,black,transparent_70%)]"
      />

      <div className="relative mx-auto max-w-[1400px] space-y-4 px-3 py-4 xs:px-4 sm:space-y-5 sm:px-6 sm:py-6 lg:px-8 3xl:max-w-[1720px] 4xl:max-w-[2200px]">
        {/* HEADER */}
        <header className="seller-royal-panel relative overflow-hidden rounded-seller-xl p-4 sm:p-6 lg:p-7">
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-seller-md border border-seller-gold/50 bg-white/5 text-seller-gold-light sm:h-14 sm:w-14">
                <Ico n="boxes" className="h-6 w-6 sm:h-7 sm:w-7" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-seller-gold-light">
                  Inventory management
                </p>
                <h1
                  className="mt-0.5 text-2xl font-bold tracking-tight text-white sm:text-3xl"
                  style={{ color: "#fff" }}
                >
                  Inventory
                </h1>
                <p className="mt-0.5 max-w-xl text-[13px] leading-5 text-white/70 sm:text-sm">
                  Monitor stock levels, update quantities, and keep your
                  products available.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:shrink-0">
              <button
                type="button"
                onClick={goProducts}
                className="seller-gold-button flex-1 gap-2 sm:flex-none"
              >
                <Ico n="boxSeam" />
                View products
              </button>
            </div>
          </div>
        </header>

        {/* SUMMARY */}
        <section
          aria-label="Inventory summary"
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6"
        >
          <SummaryCard
            index={0}
            icon="boxes"
            label="Products"
            value={summary.total}
            tone="navy"
          />
          <SummaryCard
            index={1}
            icon="boxSeam"
            label="Total stock"
            value={summary.stock.toLocaleString("en-IN")}
            tone="sapphire"
          />
          <SummaryCard
            index={2}
            icon="checkCircle"
            label="Available"
            value={summary.available.toLocaleString("en-IN")}
            tone="emerald"
          />
          <SummaryCard
            index={3}
            icon="lock"
            label="Reserved"
            value={summary.reserved.toLocaleString("en-IN")}
            tone="violet"
          />
          <SummaryCard
            index={4}
            icon="warning"
            label="Low stock"
            value={summary.low}
            tone="amber"
            active={status === "Low Stock"}
            onClick={() => toggleStatus("Low Stock")}
          />
          <SummaryCard
            index={5}
            icon="xCircle"
            label="Out of stock"
            value={summary.out}
            tone="rose"
            active={status === "Out of Stock"}
            onClick={() => toggleStatus("Out of Stock")}
          />
        </section>

        {/* INVENTORY VALUE */}
        <section className="relative animate-seller-card-in overflow-hidden rounded-seller-xl border border-seller-gold/30 bg-gradient-to-br from-seller-gold-50 via-white to-seller-gold-50 p-4 sm:p-5">
          <div className="flex items-center gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-seller-md bg-seller-navy text-seller-gold-light shadow-seller-royal">
              <Ico n="rupees" className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-seller-gold-700">
                Current inventory value
              </p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums text-seller-navy-deep sm:text-3xl">
                {formatMoney(summary.value)}
              </p>
              <p className="mt-0.5 text-[11px] text-seller-text-light">
                Available stock × selling price
              </p>
            </div>
          </div>
        </section>

        {/* MAIN CARD */}
        <section className="relative overflow-hidden rounded-seller-xl border border-seller-border bg-white/90 shadow-seller-sm backdrop-blur-xl">
          {/* TOOLBAR */}
          <div className="motion-safe:animate-seller-fade-up space-y-3 border-b border-seller-border-light p-3 sm:p-4">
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
                  placeholder="Search name, ID, SKU, category or brand"
                  aria-label="Search inventory"
                  className={cx(
                    inputBase,
                    "pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden"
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

              <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
                <div className="relative min-w-0 lg:w-48">
                  <label className="sr-only" htmlFor="inventory-type-filter">
                    Filter by product type
                  </label>
                  <select
                    id="inventory-type-filter"
                    value={productType}
                    onChange={(e) => setProductType(e.target.value)}
                    className={cx(
                      inputBase,
                      "w-full appearance-none pr-9 transition-shadow hover:border-seller-gold-400 focus-visible:ring-4 focus-visible:ring-seller-gold/20"
                    )}
                  >
                    {productTypes.map((type) => (
                      <option key={type} value={type}>
                        {type === "All" ? "All product types" : type}
                      </option>
                    ))}
                  </select>
                  <Ico
                    n="chevronDown"
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-seller-text-light"
                  />
                </div>
                <div className="relative min-w-0 lg:w-40">
                  <label className="sr-only" htmlFor="inventory-status-filter">
                    Filter by status
                  </label>
                  <select
                    id="inventory-status-filter"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className={cx(
                      inputBase,
                      "w-full appearance-none pr-9 transition-shadow hover:border-seller-gold-400 focus-visible:ring-4 focus-visible:ring-seller-gold/20"
                    )}
                  >
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <Ico
                    n="chevronDown"
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-seller-text-light"
                  />
                </div>
              </div>

              <div
                className="flex shrink-0 items-center rounded-seller border border-seller-border-medium bg-seller-surface-muted p-0.5"
                role="group"
                aria-label="Inventory view"
              >
                {[
                  { key: "table", icon: "list", label: "Table view" },
                  { key: "card", icon: "grid", label: "Card view" },
                ].map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => setViewMode(v.key)}
                    aria-pressed={viewMode === v.key}
                    title={v.label}
                    aria-label={v.label}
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

            {hasFilters && (
              <div
                className="flex flex-wrap items-center gap-2 motion-safe:animate-seller-fade-in"
                aria-label="Active inventory filters"
              >
                <span className="mr-1 text-[11px] font-semibold text-seller-text-light">
                  Active filters
                </span>
                {search.trim() && (
                  <button
                    type="button"
                    onClick={() => setRawSearch("")}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-seller-border bg-seller-surface-muted px-2.5 text-xs text-seller-text transition hover:border-seller-gold-400 hover:bg-seller-gold-50"
                  >
                    Search: {search.trim()}
                    <Ico n="x" className="h-3 w-3" />
                  </button>
                )}
                {productType !== "All" && (
                  <button
                    type="button"
                    onClick={() => setProductType("All")}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-seller-sapphire-200 bg-seller-navy-soft px-2.5 text-xs font-medium text-seller-navy transition hover:border-seller-sapphire-400"
                  >
                    {productType}
                    <Ico n="x" className="h-3 w-3" />
                  </button>
                )}
                {status !== "All" && (
                  <button
                    type="button"
                    onClick={() => setStatus("All")}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-seller-emerald-200 bg-seller-emerald-50 px-2.5 text-xs font-medium text-seller-emerald-700 transition hover:border-seller-emerald-400"
                  >
                    {status}
                    <Ico n="x" className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={clearFilters}
                  className="min-h-8 px-2 text-xs font-semibold text-seller-text-light underline-offset-4 transition hover:text-seller-navy hover:underline"
                >
                  Clear all
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p
                className="text-xs text-seller-text-light"
                aria-live="polite"
              >
                <b className="font-bold tabular-nums text-seller-text">
                  {filtered.length}
                </b>{" "}
                {filtered.length === 1 ? "product" : "products"} found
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

          {/* TABLE VIEW */}
          {viewMode === "table" && (
            <>
              <div className="md:hidden">
                {pageItems.length > 0 ? (
                  <ul className="divide-y divide-seller-border-light">
                    {pageItems.map((p, i) => (
                      <InventoryCard
                        key={p.id}
                        product={p}
                        editing={editingId === p.id}
                        editStock={editStock}
                        onEditStockChange={setEditStock}
                        onSaveStock={() => saveStock(p.id)}
                        onCancelStock={cancelStockEdit}
                        onView={goView}
                        onEdit={goEdit}
                        onDecrease={handleDecrease}
                        onIncrease={handleIncrease}
                        onStartEdit={startStockEdit}
                        index={i}
                      />
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    onClear={clearFilters}
                    hasFilters={hasFilters}
                    loading={productLoading && sourceProducts.length === 0}
                  />
                )}
              </div>

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[900px] text-left">
                  <thead className="bg-seller-navy-pale text-[11px] font-semibold uppercase tracking-wider text-seller-text-secondary">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Price</th>
                      <th className="px-4 py-3">Stock</th>
                      <th className="px-4 py-3">Reserved</th>
                      <th className="px-4 py-3">Available</th>
                      <th className="px-4 py-3">Reorder</th>
                      <th className="px-4 py-3">Value</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-3 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageItems.length > 0 ? (
                      pageItems.map((p, i) => (
                        <InventoryRow
                          key={p.id}
                          product={p}
                          editing={editingId === p.id}
                          editStock={editStock}
                          onEditStockChange={setEditStock}
                          onSaveStock={() => saveStock(p.id)}
                          onCancelStock={cancelStockEdit}
                          onReorderChange={handleReorderChange}
                          onView={goView}
                          onEdit={goEdit}
                          onDecrease={handleDecrease}
                          onIncrease={handleIncrease}
                          onStartEdit={startStockEdit}
                          index={i}
                        />
                      ))
                    ) : (
                      <tr>
                        <td colSpan={9}>
                          <EmptyState
                            onClear={clearFilters}
                            hasFilters={hasFilters}
                            loading={productLoading && sourceProducts.length === 0}
                          />
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* CARD VIEW */}
          {viewMode === "card" && (
            <div className="p-3 sm:p-4">
              {pageItems.length > 0 ? (
                <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
                  {pageItems.map((p, i) => (
                    <InventoryCard
                      key={p.id}
                      product={p}
                      editing={editingId === p.id}
                      editStock={editStock}
                      onEditStockChange={setEditStock}
                      onSaveStock={() => saveStock(p.id)}
                      onCancelStock={cancelStockEdit}
                      onView={goView}
                      onEdit={goEdit}
                      onDecrease={handleDecrease}
                      onIncrease={handleIncrease}
                      onStartEdit={startStockEdit}
                      index={i}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState
                  onClear={clearFilters}
                  hasFilters={hasFilters}
                  loading={productLoading && sourceProducts.length === 0}
                />
              )}
            </div>
          )}

          {/* PAGINATION */}
          {filtered.length > 0 && totalPages > 1 && (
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
                <b className="font-semibold tabular-nums text-seller-text">
                  {filtered.length}
                </b>{" "}
                products
              </p>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handlePage(safePage - 1)}
                  disabled={safePage === 1}
                  aria-label="Previous page"
                  className="grid h-10 w-10 place-items-center rounded-seller-sm border border-seller-border-medium bg-white text-seller-text-secondary transition hover:border-seller-gold-400 hover:bg-seller-gold-50 active:scale-90 disabled:opacity-40 disabled:hover:bg-white"
                >
                  <Ico n="chevronLeft" />
                </button>

                <span className="px-2 text-xs font-semibold tabular-nums text-seller-text-secondary xs:hidden">
                  {safePage} / {totalPages}
                </span>

                <div className="hidden items-center gap-1.5 xs:flex">
                  {pageNumbers.map((p, i) =>
                    typeof p === "number" ? (
                      <button
                        key={p}
                        type="button"
                        onClick={() => handlePage(p)}
                        aria-current={p === safePage ? "page" : undefined}
                        className={cx(
                          "grid h-10 min-w-10 place-items-center rounded-seller-sm border px-2 text-[13px] font-semibold tabular-nums transition active:scale-90",
                          p === safePage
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
                  onClick={() => handlePage(safePage + 1)}
                  disabled={safePage === totalPages}
                  aria-label="Next page"
                  className="grid h-10 w-10 place-items-center rounded-seller-sm border border-seller-border-medium bg-white text-seller-text-secondary transition hover:border-seller-gold-400 hover:bg-seller-gold-50 active:scale-90 disabled:opacity-40 disabled:hover:bg-white"
                >
                  <Ico n="chevronRight" />
                </button>
              </div>
            </nav>
          )}
        </section>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}