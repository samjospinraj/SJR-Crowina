"use strict";

/* =========================================================
   SJR CROWNIA — SELLER · ADD / EDIT PRODUCT · v18.1
   • One action bar: sticky top (md+) / bottom dock (mobile)
   • Real validation → issues list, jump-to-field, inline counts
   • Warns before leaving with unsaved changes
   • 320 → 2560px, keyboard + reduced-motion friendly
   • ✅ Main save button: validates + creates/updates + saves children + submits
   • ✅ Normal save button: creates/updates draft + saves children
   • ✅ Media: files, URLs, updates, deletes, and refresh after save
   • ✅ Offer/Coupon/Reward always sent (with enabled:false when off)
   • ✅ Loading + error screens for edit mode
   • ✅ SellerInformation wired to sellerProfileSlice
   • ✅ Product sections: per-section save/onSave wired
   • ✅ Lint fixes: unused vars removed
   • ✅ v18.1: React 19 `inert` warning fixed (inert={!open}),
              hook dependency cleanups, safe seller-profile fetch
========================================================= */

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";

import BasicInformation, {
  validateBasicInfo,
} from "./components/addProduct/BasicInformation";
import ProductMedia from "./components/addProduct/ProductMedia";
import ProductDetails from "./components/addProduct/ProductDetails";
import ProductVariants from "./components/addProduct/ProductVariants";
import ProductSpecifications from "./components/addProduct/ProductSpecifications";
import ProductNutrition from "./components/addProduct/ProductNutrition";
import ProductUsageStep from "./components/addProduct/ProductUsageStep";
import SellerInformation from "./components/addProduct/SellerInformation";
import ProductShipping from "./components/addProduct/ProductShipping";
import ProductOffers from "./components/addProduct/ProductOffers";
import ProductCoupon from "./components/addProduct/ProductCoupon";
import ProductReward from "./components/addProduct/ProductReward";
import ProductReturns from "./components/addProduct/ProductReturns";
import ProductWarranty from "./components/addProduct/ProductWarranty";
import ProductCompliance from "./components/addProduct/ProductCompliance";
import WarningPopup from "./components/addProduct/WarningPopup";

import {
  createProduct, updateProduct, fetchProduct,
  createProductDraft, updateProductDraft, submitProductDraft, createProductUnit,
  addProductMedia, addProductVideo, fetchProductMedia, updateProductMedia, deleteProductMedia,
  saveProductVariants, saveProductSpecifications, saveProductDetails, saveProductUsageSteps,
  saveProductNutrition, saveProductShipping, saveProductOffer, saveProductCoupon,
  saveProductReward, saveProductReturnPolicy, saveProductWarranty, saveProductCompliance,
  fetchProductUnits, selectProductUnits, selectUnitLoading,
} from "../../../../redux/seller/slices/productSlice";

import {
  fetchCategories, fetchRootCategories, fetchCategoryChildren, createCategoryThunk,
  selectCategories, selectRootCategories, selectCategoriesLoaded,
  selectRootCategoriesLoaded, selectCategoryLoading, selectCreateLoading,
} from "../../../../redux/seller/categorySlice";

import {
  fetchSellerProfile,
  createSellerProfile,
  updateSellerProfile,
  upsertSellerProfile,
  selectSellerProfile,
  selectSellerProfileExists,
  selectSellerProfileComplete,
  selectProfileBusy,
  selectProfileMutationError,
} from "../../../../redux/seller/slices/sellerProfileSlice";

/* =========================================================
   MOTION — small, purposeful, injected once
========================================================= */

const MOTION_CSS = `
@keyframes sjr-in    { from { opacity:0; transform:translate3d(0,10px,0) } to { opacity:1; transform:none } }
@keyframes sjr-next  { from { opacity:0; transform:translate3d(18px,0,0) } to { opacity:1; transform:none } }
@keyframes sjr-prev  { from { opacity:0; transform:translate3d(-18px,0,0) } to { opacity:1; transform:none } }
@keyframes sjr-pop   { 0% { opacity:0; transform:scale(.6) } 60% { transform:scale(1.12) } 100% { opacity:1; transform:scale(1) } }
@keyframes sjr-spin  { to { transform:rotate(360deg) } }
@keyframes sjr-fade  { from { opacity:0 } to { opacity:1 } }
@keyframes sjr-sheet { from { opacity:0; transform:translate3d(0,24px,0) } to { opacity:1; transform:none } }
@keyframes sjr-toast { from { opacity:0; transform:translate3d(0,14px,0) } to { opacity:1; transform:none } }
@keyframes sjr-ping  { 0% { box-shadow:0 0 0 0 rgba(212,175,55,.5) } 100% { box-shadow:0 0 0 10px rgba(212,175,55,0) } }
@keyframes sjr-shake { 0%,100% { transform:translateX(0) } 25% { transform:translateX(-4px) } 75% { transform:translateX(4px) } }
@media (prefers-reduced-motion: reduce) {
  [data-sjr-studio] *, [data-sjr-studio] *::before, [data-sjr-studio] *::after {
    animation-duration:.001ms !important; animation-iteration-count:1 !important;
    transition-duration:.001ms !important; scroll-behavior:auto !important;
  }
}
.sjr-noscroll { scrollbar-width:none; -ms-overflow-style:none }
.sjr-noscroll::-webkit-scrollbar { display:none }
.sjr-safe-bottom { padding-bottom:max(env(safe-area-inset-bottom), .5rem) }
`;

const STYLE_ID = "sjr-product-studio-v18";

function useMotionStyles() {
  useEffect(() => {
    if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
    const el = document.createElement("style");
    el.id = STYLE_ID;
    el.textContent = MOTION_CSS;
    document.head.appendChild(el);
  }, []);
}

const REDUCED = "(prefers-reduced-motion: reduce)";
function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(REDUCED).matches
  );
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const q = window.matchMedia(REDUCED);
    const on = (e) => setReduced(e.matches);
    q.addEventListener?.("change", on);
    return () => q.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

/* =========================================================
   REGISTRY
========================================================= */

const SECTIONS = [
  { id: "basic", icon: "✦", title: "Basic information", description: "Name, category, price and stock", importance: "required" },
  { id: "media", icon: "▣", title: "Product media", description: "Main image, gallery and video", importance: "required" },
  { id: "details", icon: "≡", title: "Product details", description: "Description, highlights and care", importance: "recommended" },
  { id: "usageSteps", icon: "⇢", title: "Usage steps", description: "How customers use it, step by step", importance: "optional" },
  { id: "variants", icon: "◇", title: "Variants", description: "Size, colour, weight and other options", importance: "optional" },
  { id: "specs", icon: "⚙", title: "Specifications", description: "Technical and category specs", importance: "recommended" },
  { id: "nutrition", icon: "◉", title: "Food & nutrition", description: "Nutrition, ingredients and allergens", importance: "conditional" },
  { id: "seller", icon: "⌂", title: "Seller information", description: "Your store and business profile", importance: "required" },
  { id: "shipping", icon: "→", title: "Shipping & delivery", description: "Weight, size and delivery rules", importance: "recommended" },
  { id: "offer", icon: "%", title: "Offer", description: "A live promotion on the product page", importance: "optional" },
  { id: "coupon", icon: "🎟", title: "Coupon", description: "A discount code for this product", importance: "optional" },
  { id: "reward", icon: "🪙", title: "Rewards", description: "Coins customers earn on purchase", importance: "optional" },
  { id: "returns", icon: "↩", title: "Returns & refunds", description: "Cancellation, return and refund rules", importance: "recommended" },
  { id: "warranty", icon: "✓", title: "Warranty", description: "Duration and provider", importance: "conditional" },
  { id: "compliance", icon: "◆", title: "Compliance", description: "Legal, safety and certifications", importance: "recommended" },
];

const PHASES = [
  { id: "essentials", number: "1", label: "Essentials", icon: "✦", description: "Define the product", sections: ["basic", "media", "details", "usageSteps"] },
  { id: "catalogue", number: "2", label: "Catalogue", icon: "◇", description: "Configure the catalogue", sections: ["variants", "specs", "nutrition"] },
  { id: "selling", number: "3", label: "Selling", icon: "→", description: "Prepare for selling", sections: ["seller", "shipping", "offer", "coupon", "reward"] },
  { id: "trust", number: "4", label: "Trust", icon: "✓", description: "Protect the buyer", sections: ["returns", "warranty", "compliance"] },
];

const SECTION_BY_ID = Object.fromEntries(SECTIONS.map((s) => [s.id, s]));
const PHASE_BY_ID = Object.fromEntries(PHASES.map((p) => [p.id, p]));
const PHASE_OF = Object.fromEntries(PHASES.flatMap((p) => p.sections.map((id) => [id, p.id])));
const PHASE_INDEX = Object.fromEntries(PHASES.map((p, i) => [p.id, i]));

const INR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

const IMPORTANCE = {
  required: ["Required", "border-seller-burgundy-100 bg-seller-burgundy-50 text-seller-burgundy-600"],
  recommended: ["Recommended", "border-seller-sapphire-100 bg-seller-sapphire-50 text-seller-sapphire-600"],
  optional: ["Optional", "border-seller-border bg-seller-surface-soft text-seller-text-light"],
  conditional: ["If applicable", "border-seller-purple-100 bg-seller-purple-50 text-seller-purple-600"],
};

/* =========================================================
   HELPERS
========================================================= */

const hasValue = (v) => v !== "" && v !== null && v !== undefined && String(v).trim() !== "";
const numberValue = (v) => (hasValue(v) && Number.isFinite(Number(v)) ? Number(v) : null);
const optNum = (v) => (hasValue(v) ? Number(v) : undefined);
const clamp = (v, min, max) => Math.max(min, Math.min(max, Number(v) || 0));
const errMsg = (e, fallback) => (typeof e === "string" ? e : e?.message || fallback);
const isFood = (t) => String(t || "").toUpperCase() === "FOOD_DAIRY";
const uid = () => `v-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

const VALIDATION_LABELS = {
  "basic.name": "Product name",
  "basic.productType": "Product type",
  "basic.status": "Product status",
  "basic.categoryId": "Category",
  "basic.subcategoryId": "Subcategory",
  "basic.subSubcategoryId": "Sub-subcategory",
  "basic.brand": "Brand",
  "basic.sku": "SKU",
  "basic.batchNumber": "Batch number",
  "basic.fssaiLicenseNumber": "FSSAI licence",
  "basic.manufacturer": "Manufacturer",
  "basic.countryOfOrigin": "Country of origin",
  "basic.price": "Selling price",
  "basic.oldPrice": "MRP / old price",
  "basic.discountPercent": "Discount",
  "basic.taxPercent": "Tax / GST",
  "basic.currency": "Currency",
  "basic.stockQuantity": "Stock quantity",
  "basic.lowStockAlert": "Low-stock alert",
  "basic.minimumOrderQty": "Minimum order quantity",
  "basic.unit": "Selling unit",
  "basic.shortDescription": "Short description",
  "basic.description": "Full description",
  "basic.tags": "Product tags",
  "basic.manufacturingDate": "Manufacturing date",
  "basic.expiryDate": "Expiry date",
  "media.mainImage": "Main product image",
  "seller.storeName": "Store name",
  "offer.title": "Offer title",
  "offer.value": "Offer discount",
  "offer.startDate": "Offer start date",
  "offer.endDate": "Offer end date",
  "coupon.code": "Coupon code",
  "coupon.discount": "Coupon discount",
  "coupon.startDate": "Coupon start date",
  "coupon.endDate": "Coupon end date",
};

const VALIDATION_TARGET_IDS = {
  "basic.name": "bi-name",
  "basic.productType": "bi-product-type",
  "basic.status": "bi-status",
  "basic.categoryId": "bi-category",
  "basic.subcategoryId": "bi-subcategory",
  "basic.subSubcategoryId": "bi-subsubcategory",
  "basic.brand": "bi-brand",
  "basic.sku": "bi-sku",
  "basic.batchNumber": "bi-batch",
  "basic.fssaiLicenseNumber": "bi-fssai",
  "basic.manufacturer": "bi-manufacturer",
  "basic.countryOfOrigin": "bi-country",
  "basic.price": "bi-price",
  "basic.oldPrice": "bi-old-price",
  "basic.discountPercent": "bi-discount",
  "basic.taxPercent": "bi-tax",
  "basic.currency": "bi-currency",
  "basic.stockQuantity": "bi-stock",
  "basic.lowStockAlert": "bi-low-stock",
  "basic.minimumOrderQty": "bi-moq",
  "basic.unit": "bi-unit",
  "basic.shortDescription": "bi-short-desc",
  "basic.description": "bi-description-text",
  "basic.tags": "bi-tags",
  "basic.manufacturingDate": "bi-mfg-date",
  "basic.expiryDate": "bi-expiry-date",
  "media.mainImage": "pm-main-image-trigger",
  "seller.storeName": "si-store",
  "offer.title": "po-title",
  "offer.value": "po-value",
  "offer.startDate": "po-start",
  "offer.endDate": "po-end",
  "coupon.code": "pc-code",
  "coupon.discount": "pc-discount",
  "coupon.startDate": "pc-start",
  "coupon.endDate": "pc-end",
};

function timeAgo(ts, now = Date.now()) {
  if (!ts) return "Not saved yet";
  const s = Math.floor((now - ts) / 1000);
  if (s < 10) return "Saved just now";
  if (s < 60) return `Saved ${s}s ago`;
  if (s < 3600) return `Saved ${Math.floor(s / 60)}m ago`;
  return `Saved at ${new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

function phaseState(stat) {
  if (!stat) return "idle";
  if (stat.errors > 0) return "error";
  if (stat.total > 0 && stat.done === stat.total) return "done";
  return stat.done > 0 ? "progress" : "idle";
}

function flattenSpecs(specs) {
  if (Array.isArray(specs)) return specs;
  if (!specs || typeof specs !== "object") return [];
  const out = [];
  let order = 0;
  Object.keys(specs).forEach((group) => {
    (Array.isArray(specs[group]) ? specs[group] : []).forEach((row) => {
      out.push({
        id: row?.id ?? `spec-${group}-${order}`,
        group: row?.group ?? group,
        key: row?.key ?? "",
        value: row?.value ?? "",
        sortOrder: Number.isFinite(row?.sortOrder) ? row.sortOrder : order,
      });
      order += 1;
    });
  });
  return out;
}

function regroupSpecs(list) {
  const map = {};
  (Array.isArray(list) ? list : []).forEach((row, i) => {
    const key = String(row?.group ?? "").trim() || "additional";
    (map[key] ||= []).push({
      id: row?.id ?? `spec-${i}`,
      key: row?.key ?? "",
      value: row?.value ?? "",
      sortOrder: Number.isFinite(row?.sortOrder) ? row.sortOrder : i,
    });
  });
  return map;
}

const normalizeMedia = (list) =>
  (Array.isArray(list) ? list : []).map((m, i) => ({
    ...m,
    id: m.id || `media-${i}`,
    _serverId: m.id || null,
    previewUrl: m.url || "",
    file: null,
    isFile: false,
    type: String(m.type || "GALLERY_IMAGE").toUpperCase(),
    sortOrder: Number.isFinite(m.sortOrder) ? m.sortOrder : i,
  }));

/* =========================================================
   DEFAULT FORM
========================================================= */

function createDefaultForm() {
  return {
    basic: {
      name: "", productType: "GENERAL", brand: "", sku: "", categoryId: "", subcategoryId: "", subSubcategoryId: "",
      badge: "", shortDescription: "", description: "", batchNumber: "", fssaiLicenseNumber: "", manufacturer: "",
      countryOfOrigin: "", tags: [], price: "", oldPrice: "", discountPercent: "", taxPercent: "", currency: "INR",
      stockQuantity: "", lowStockAlert: 5, minimumOrderQty: 1, unit: "PCS",
      manufacturingDate: "", expiryDate: "", returnUntil: "",
    },
    media: [],
    details: {
      ingredients: "", benefits: "", usage: "", careInstructions: "", safetyWarning: "", whatsInTheBox: "",
      materials: "", importantInformation: "", highlights: [], features: [], usageSteps: [],
    },
    specs: {},
    nutrition: {
      vegType: "NOT_APPLICABLE", ingredients: "", allergens: "", nutritionData: [], servingSize: "",
      netQuantity: "", batchNumber: "", fssaiLicense: "", storageInstructions: "",
    },
    seller: {
      storeName: "", businessName: "", fullName: "", name: "", email: "", phone: "", avatarUrl: "", bio: "",
      altPhone: "", address: "", landmark: "", area: "", city: "", state: "", pincode: "", country: "India",
      businessType: "", gstNumber: "", panNumber: "", whatsappNumber: "",
      exists: false, isProfileComplete: false,
    },
    shipping: {
      shippingAvailable: true, shippingCharge: 0, freeShipping: false, codAvailable: true, autoIncreaseShipDate: false,
      deliveryInformation: "", shippingMethod: "STANDARD", shippingFrom: "", earliestDelivery: "", maximumDelivery: "",
      weight: "", length: "", width: "", height: "", packageType: "", shippingRegions: [], shippingRestrictions: "",
    },
    offer: { enabled: false, title: "", type: "PERCENTAGE", value: "", startDate: "", endDate: "", minimumQuantity: 1, maximumDiscount: "", usageLimit: "" },
    coupon: {
      enabled: false, code: "", minimumOrderValue: 0, discount: "", maximumDiscount: "", discountType: "PERCENTAGE",
      startDate: "", endDate: "", usageLimit: "", perUserLimit: 1, applicableProducts: [], applicableCategories: [],
    },
    reward: { enabled: false, coinsEarned: 0, coinsRequiredToRedeem: 0, maximumCoinsRedeemable: 0, eligibilityRules: "" },
    returns: {
      cancellationAvailable: true, cancellationPolicy: "", returnable: false, returnPolicy: "", returnConditions: "",
      refundMethod: "", replacementAvailable: false, refundAvailable: false, returnWindow: "",
      nonReturnableConditions: "", refundProcessingTime: "",
    },
    warranty: { available: false, duration: "", type: "", provider: "", description: "", conditions: "", exclusions: "", serviceCenter: "" },
    compliance: {
      certifications: [], bis: "", isi: "", ce: "", rohs: "", fssai: "", countryOfOrigin: "", manufacturer: "",
      importer: "", license: "", regulatoryInformation: "", safetyInformation: "",
    },
  };
}

/* =========================================================
   UI ATOMS
========================================================= */

const Spinner = memo(function Spinner({ className = "h-4 w-4 border-white/30 border-t-white" }) {
  return <span aria-hidden="true" className={`inline-block rounded-full border-2 animate-[sjr-spin_.8s_linear_infinite] ${className}`} />;
});

const SaveStatus = memo(function SaveStatus({ savedAt, dirty }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-bold transition-colors duration-300 ${
        dirty ? "border-seller-warning-200 bg-seller-warning-50 text-seller-warning-700" : "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-700"
      }`}
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${dirty ? "bg-seller-warning-400 animate-[sjr-ping_1.6s_ease-out_infinite]" : "bg-seller-emerald-400"}`} />
      <span className="truncate">{dirty ? "Unsaved changes" : timeAgo(savedAt, now)}</span>
    </div>
  );
});

const R = 21;
const C = 2 * Math.PI * R;
const ProgressRing = memo(function ProgressRing({ percent = 0, size = 52, dark = false }) {
  const p = clamp(percent, 0, 100);
  return (
    <div role="img" aria-label={`${p}% complete`} className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 56 56" className="-rotate-90" style={{ width: size, height: size }} aria-hidden="true">
        <circle cx="28" cy="28" r={R} fill="none" strokeWidth="4" stroke="currentColor" className={dark ? "text-white/10" : "text-seller-border"} />
        <circle
          cx="28" cy="28" r={R} fill="none" strokeWidth="4" strokeLinecap="round" stroke="currentColor"
          strokeDasharray={`${(C * p) / 100} ${C}`}
          className={`transition-[stroke-dasharray] duration-700 ease-out ${p === 100 ? "text-seller-emerald-400" : "text-seller-gold-500"}`}
        />
      </svg>
      <span className={`absolute text-[11px] font-black tabular-nums ${dark ? "text-white" : "text-seller-text"}`}>{p}%</span>
    </div>
  );
});

/* =========================================================
   ACTION BUTTONS
========================================================= */

const ActionButtons = memo(function ActionButtons({ editing, busy, submitting, savingDraft, ready, onDraft, onCancel, onSubmit, size = "md", labelPublish = "Publish" }) {
  const h = size === "lg" ? "min-h-[48px] text-[12px]" : size === "dock" ? "h-11 text-[11px]" : "min-h-[40px] text-[11px]";
  const base = `inline-flex items-center justify-center gap-1.5 rounded-xl px-3 font-black transition-all duration-200 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 ${h}`;
  return (
    <>
      <button type="button" onClick={onCancel} disabled={busy} className={`${base} border border-seller-border-medium bg-seller-surface text-seller-text-secondary hover:border-seller-burgundy-200 hover:bg-seller-burgundy-50 hover:text-seller-burgundy-600 focus-visible:ring-seller-burgundy-300`}>
        Cancel
      </button>
      <button type="button" onClick={onDraft} disabled={busy} className={`${base} border border-seller-navy/15 bg-seller-navy-soft text-seller-navy hover:bg-seller-navy-pale focus-visible:ring-seller-navy-light`}>
        {savingDraft && <Spinner className="h-3.5 w-3.5 border-seller-navy/30 border-t-seller-navy" />}
        {savingDraft ? "Saving…" : editing ? "Save changes" : "Save draft"}
      </button>
      <button
        type="button"
        onClick={onSubmit}
        disabled={busy}
        aria-busy={busy || undefined}
        className={`${base} border border-seller-gold-600/30 bg-gradient-to-br from-seller-gold-400 to-seller-gold-600 text-seller-navy-deep shadow-seller-gold hover:-translate-y-0.5 hover:shadow-seller-gold-lg focus-visible:ring-seller-gold-500 focus-visible:ring-offset-2`}
      >
        {submitting ? <Spinner className="h-3.5 w-3.5 border-seller-navy-deep/20 border-t-seller-navy-deep" /> : <span aria-hidden="true">{ready ? "✓" : "→"}</span>}
        {submitting ? "Publishing…" : labelPublish}
      </button>
    </>
  );
});

const TopBar = memo(function TopBar({ editing, dirty, savedAt, ...actions }) {
  const [stuck, setStuck] = useState(false);
  const sentinel = useRef(null);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting), { threshold: 0 });
    io.observe(node);
    return () => io.disconnect();
  }, []);
  return (
    <>
      <div ref={sentinel} aria-hidden="true" className="h-px w-full" />
      <div
        style={{ top: "var(--seller-header-height, 72px)" }}
        className={`fixed inset-x-0 z-[60] hidden transition-transform duration-300 ease-out md:block ${stuck ? "translate-y-0" : "-translate-y-full"}`}
        aria-hidden={!stuck}
        inert={!stuck}
      >
        <div className="border-b border-seller-border bg-white/90 backdrop-blur-xl">
          <div className="mx-auto flex w-full max-w-[1900px] items-center gap-3 px-4 py-2.5 lg:px-6">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-black text-seller-navy">{editing ? "Edit product" : "Add new product"}</p>
              <div className="mt-0.5"><SaveStatus savedAt={savedAt} dirty={dirty} /></div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ActionButtons editing={editing} {...actions} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
});

const MobileDock = memo(function MobileDock({ editing, dirty, savedAt, percent, ready, ...actions }) {
  return (
    <div role="region" aria-label="Product form actions" className="sjr-safe-bottom fixed inset-x-0 bottom-0 z-[55] border-t border-seller-border bg-white/95 px-3 pt-2.5 shadow-[0_-12px_32px_-24px_rgba(7,21,47,.55)] backdrop-blur-xl md:hidden">
      <div className="mb-2 flex items-center gap-2.5">
        <ProgressRing percent={percent} size={34} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-black text-seller-navy">{ready ? "Ready to publish" : dirty ? "Unsaved changes" : timeAgo(savedAt)}</p>
          <p className="text-[10px] font-semibold text-seller-text-light">{percent}% of required info</p>
        </div>
      </div>
      <div className="grid grid-cols-[.8fr_1fr_1.2fr] gap-2 pb-2.5">
        <ActionButtons editing={editing} ready={ready} size="dock" {...actions} />
      </div>
    </div>
  );
});

/* =========================================================
   HEADER + NAVIGATION
========================================================= */

const ProductHeader = memo(function ProductHeader({ percent, savedAt, dirty, onBack, editing }) {
  const p = clamp(percent, 0, 100);
  return (
    <header className="relative overflow-hidden rounded-[22px] border border-seller-gold-500/25 bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light shadow-seller-royal animate-[sjr-in_.45s_ease-out_both] sm:rounded-[26px]">
      <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-28 h-64 w-64 rounded-full bg-seller-gold-400/15 blur-3xl" />
      <div className="relative z-10 flex items-center gap-3 px-3.5 py-4 sm:px-5 lg:px-6 lg:py-5">
        <button type="button" onClick={onBack} aria-label="Back to products" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/10 text-white transition hover:-translate-x-0.5 hover:bg-white/15 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18 9 12l6-6" /></svg>
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[18px] font-black tracking-tight text-white sm:text-[22px]">{editing ? "Edit product" : "Add new product"}</h1>
          <p className="mt-0.5 truncate text-[11px] font-medium text-white/60 sm:text-[12px]">
            {editing ? "Update the details below, then save your changes." : "Fill in the essentials first. You can finish the rest later."}
          </p>
        </div>
        <div className="hidden sm:block"><SaveStatus savedAt={savedAt} dirty={dirty} /></div>
        <ProgressRing percent={p} size={52} dark />
      </div>
      <div className="relative z-10 flex items-center justify-between gap-3 px-3.5 pb-3 sm:hidden">
        <SaveStatus savedAt={savedAt} dirty={dirty} />
        <span className="text-[10px] font-bold tabular-nums text-white/50">{p}% ready</span>
      </div>
      <div aria-hidden="true" className="h-[3px] bg-white/10">
        <span className={`block h-full rounded-r-full transition-[width] duration-700 ease-out ${p === 100 ? "bg-seller-emerald-400" : "bg-gradient-to-r from-seller-gold-600 to-seller-gold-300"}`} style={{ width: `${p}%` }} />
      </div>
    </header>
  );
});

const PhaseTabs = memo(function PhaseTabs({ activeId, stats, onSelect }) {
  const listRef = useRef(null);
  const activeRef = useRef(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const list = listRef.current;
    const chip = activeRef.current;
    if (!list || !chip) return;
    list.scrollTo?.({
      left: Math.max(0, chip.offsetLeft - list.clientWidth / 2 + chip.clientWidth / 2),
      top: Math.max(0, chip.offsetTop - list.clientHeight / 2 + chip.clientHeight / 2),
      behavior: reduced ? "auto" : "smooth",
    });
  }, [activeId, reduced]);

  const onKey = (e, i) => {
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    const forward = e.key === "ArrowRight" || e.key === "ArrowDown";
    onSelect(PHASES[(i + (forward ? 1 : -1) + PHASES.length) % PHASES.length].id);
  };

  return (
    <div className="rounded-[26px] border border-seller-border bg-white p-3 shadow-seller-sm sm:p-4">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2 px-1">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.16em] text-seller-gold-700">Product workflow</p>
          <p className="mt-0.5 text-base font-black tracking-tight text-seller-navy">Product setup</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
          <span className="text-[11px] font-medium text-seller-text-light">Select a step to open the product form</span>
          <span className="shrink-0 rounded-full border border-seller-border bg-seller-surface-soft px-3 py-1 text-[10px] font-black uppercase tracking-wider text-seller-text-secondary">
            Step {PHASE_INDEX[activeId] + 1} of {PHASES.length}
          </span>
        </div>
      </div>
      <div ref={listRef} role="tablist" aria-label="Product setup phases" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {PHASES.map((phase, i) => {
          const stat = stats[phase.id] || { total: 0, done: 0, errors: 0 };
          const state = phaseState(stat);
          const active = phase.id === activeId;
          const countTone = state === "error"
            ? "text-seller-burgundy-700"
            : state === "done"
              ? "text-seller-emerald-700"
              : "text-seller-text-light";
          return (
            <button
              key={phase.id}
              ref={active ? activeRef : undefined}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(phase.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={`group relative flex min-h-[138px] flex-col justify-between overflow-hidden rounded-[18px] border p-3.5 text-left text-seller-text-secondary transition-all duration-200 hover:-translate-y-0.5 hover:border-seller-gold-400 hover:bg-white hover:shadow-seller-sm active:scale-[.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400 focus-visible:ring-offset-2 sm:p-4 ${active ? "border-seller-gold-300 bg-seller-surface-soft/70" : "border-seller-border bg-seller-surface-soft/50"}`}
            >
              <span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-seller-gold-300 via-seller-gold-500 to-seller-gold-300" />
              <span className="flex w-full items-center gap-2.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-seller-navy text-[14px] font-black text-seller-gold-light transition-colors group-hover:bg-seller-gold-500 group-hover:text-seller-navy">
                  {phase.number}
                </span>
                <span className="text-[9px] font-bold uppercase tracking-wider text-seller-text-light">
                  Step {phase.number}
                </span>
              </span>
              <span className="mt-3 block min-w-0">
                <span className="block truncate text-[14px] font-black leading-5 text-seller-navy sm:text-base">{phase.label}</span>
                <span className="mt-0.5 block truncate text-[10px] font-medium text-seller-text-secondary sm:text-[11px]">{phase.description}</span>
              </span>
              <span className="mt-2 flex items-center justify-between gap-2">
                <span className={`text-[9px] font-bold tabular-nums sm:text-[10px] ${countTone}`}>
                  {state === "error" ? `${stat.errors} to fix` : `${stat.done} of ${stat.total} done`}
                </span>
                <span aria-hidden="true" className="text-[16px] leading-none text-seller-text-light transition group-hover:translate-x-0.5 group-hover:text-seller-gold-700">→</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
});

/* =========================================================
   SECTION CARD
========================================================= */

const SectionCard = memo(function SectionCard({ section, index, open, onToggle, errorCount, done, children }) {
  const state = errorCount ? "error" : done ? "done" : open ? "open" : "idle";
  const surface = {
    error: "border-seller-burgundy-200 shadow-[0_18px_45px_-36px_rgba(199,67,86,.8)]",
    done: "border-seller-emerald-200",
    open: "border-seller-gold-300 shadow-seller-sm",
    idle: "border-seller-border hover:border-seller-gold-200",
  }[state];
  const chip = { error: "bg-seller-burgundy-500 text-white", done: "bg-seller-emerald-500 text-white", open: "bg-seller-gold-500 text-white", idle: "bg-seller-navy text-seller-gold-300" }[state];
  const [impLabel, impClass] = IMPORTANCE[section.importance] || IMPORTANCE.optional;

  return (
    <section
      id={`section-${section.id}`}
      data-product-state={state}
      style={{ animationDelay: `${index * 50}ms` }}
      className={`seller-product-section relative scroll-mt-32 overflow-hidden rounded-[20px] border bg-white transition-all duration-300 animate-[sjr-in_.4s_ease-out_both] sm:scroll-mt-36 ${surface} ${state === "error" ? "animate-[sjr-shake_.35s_ease-in-out_1]" : ""}`}
    >
      <button
        id={`section-button-${section.id}`}
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={`section-panel-${section.id}`}
        className="flex min-h-[72px] w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-seller-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-seller-gold-400/60 sm:px-5"
      >
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[14px] font-black transition-colors duration-300 ${chip}`}>
          {state === "error" ? "!" : state === "done" ? "✓" : section.icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className={`text-[14px] font-black tracking-tight ${state === "error" ? "text-seller-burgundy-700" : "text-seller-text"}`}>{section.title}</span>
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${impClass}`}>{impLabel}</span>
            {errorCount > 0 && <span className="rounded-full bg-seller-burgundy-500 px-2 py-0.5 text-[10px] font-black text-white animate-[sjr-pop_.3s_ease-out_both]">{errorCount} to fix</span>}
            {done && !errorCount && <span className="rounded-full border border-seller-emerald-100 bg-seller-emerald-50 px-2 py-0.5 text-[10px] font-black text-seller-emerald-600 animate-[sjr-pop_.3s_ease-out_both]">Ready</span>}
          </span>
          <span className="mt-1 block truncate text-[11px] font-medium text-seller-text-light">{section.description}</span>
        </span>
        <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border transition-all duration-300 ${open ? "rotate-180 border-seller-gold-300 bg-seller-gold-50 text-seller-gold-deep" : "border-seller-border bg-white text-seller-text-light"}`}>
          <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 7.5 5 5 5-5" /></svg>
        </span>
      </button>

      <div id={`section-panel-${section.id}`} role="region" aria-labelledby={`section-button-${section.id}`} className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div className="overflow-hidden">
          {/* React 19: `inert` is a real boolean attribute — pass true/false, never "" */}
          <div inert={!open} className={`border-t border-seller-border-light px-3.5 pb-5 pt-4 transition-opacity duration-200 sm:px-5 sm:pb-6 ${open ? "opacity-100" : "opacity-0"}`}>
            {open && children}
          </div>
        </div>
      </div>
    </section>
  );
});

/* =========================================================
   PREVIEW + CHECKLIST + SIDE PANEL
========================================================= */

const PreviewPanel = memo(function PreviewPanel({ form, media }) {
  const b = form.basic ?? {};
  const price = numberValue(b.price) ?? 0;
  const oldPrice = numberValue(b.oldPrice) ?? 0;
  const discount = oldPrice > price && price > 0 ? Math.round(((oldPrice - price) / oldPrice) * 100) : 0;
  const stock = numberValue(b.stockQuantity);
  const low = numberValue(b.lowStockAlert);
  const stockState =
    stock === null ? ["Stock not set", "bg-seller-surface-muted text-seller-text-light"]
    : stock <= 0 ? ["Out of stock", "bg-seller-burgundy-100 text-seller-burgundy-700"]
    : low !== null && stock <= low ? [`Only ${stock} left`, "bg-seller-warning-100 text-seller-warning-700"]
    : ["In stock", "bg-seller-emerald-100 text-seller-emerald-700"];
  const main = Array.isArray(media) ? media.find((m) => m.type === "MAIN_IMAGE") : null;
  const image = main?.url || main?.previewUrl || "";
  const tags = Array.isArray(b.tags) ? b.tags.filter(hasValue).slice(0, 3) : [];

  return (
    <div className="overflow-hidden rounded-[20px] border border-seller-border bg-white shadow-seller-sm">
      <div className="relative h-44 overflow-hidden bg-gradient-to-br from-seller-gold-50 via-white to-seller-surface-muted">
        {image ? (
          <img src={image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
        ) : (
          <div className="grid h-full place-items-center"><div className="grid h-16 w-16 place-items-center rounded-2xl border border-seller-border bg-white/80 text-2xl">📦</div></div>
        )}
        {discount > 0 && <span key={discount} className="absolute left-3 top-3 rounded-full bg-seller-burgundy-500 px-2.5 py-1 text-[10px] font-black text-white animate-[sjr-pop_.3s_ease-out_both]">{discount}% off</span>}
        {hasValue(b.badge) && <span className="absolute right-3 top-3 max-w-[55%] truncate rounded-full bg-seller-navy px-2.5 py-1 text-[10px] font-black text-seller-gold-200">{b.badge}</span>}
      </div>
      <div className="space-y-3 p-4">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold text-seller-text-light">{hasValue(b.brand) ? b.brand : "Your brand"}</p>
          <h3 className={`mt-1 line-clamp-2 text-[15px] font-black leading-5 ${hasValue(b.name) ? "text-seller-text" : "text-seller-text-faint"}`}>{hasValue(b.name) ? b.name : "Your product name"}</h3>
          {hasValue(b.shortDescription) && <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-seller-text-light">{b.shortDescription}</p>}
        </div>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span key={price} className="text-[22px] font-black tabular-nums text-seller-navy animate-[sjr-pop_.25s_ease-out_both]">{price > 0 ? INR.format(price) : "₹ —"}</span>
          {discount > 0 && <span className="text-[12px] font-bold text-seller-text-faint line-through">{INR.format(oldPrice)}</span>}
          {hasValue(b.unit) && <span className="text-[11px] font-semibold text-seller-text-light">/ {b.unit}</span>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className={`rounded-full px-2 py-1 text-[10px] font-black ${stockState[1]}`}>{stockState[0]}</span>
          {hasValue(b.taxPercent) && <span className="rounded-full bg-seller-surface-muted px-2 py-1 text-[10px] font-black text-seller-text-secondary">GST {b.taxPercent}%</span>}
          {tags.map((t) => <span key={t} className="rounded-full border border-seller-gold-200 bg-seller-gold-50 px-2 py-1 text-[10px] font-black text-seller-gold-deep">{t}</span>)}
        </div>
      </div>
    </div>
  );
});

const Checklist = memo(function Checklist({ items, errors, onJump }) {
  return (
    <div className="space-y-0.5">
      {items.map((item) => {
        const bad = Boolean(errors?.[item.path]);
        const ok = item.ok && !bad;
        return (
          <button key={item.id} type="button" onClick={() => onJump(item.section, item.path)} className="group flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-2 text-left transition-colors hover:bg-seller-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400">
            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-black transition-colors ${bad ? "bg-seller-burgundy-500 text-white" : ok ? "bg-seller-emerald-500 text-white" : "border-2 border-seller-border-medium bg-white text-transparent"}`}>
              {bad ? "!" : ok ? "✓" : "·"}
            </span>
            <span className={`min-w-0 flex-1 truncate text-[11px] font-bold ${ok ? "text-seller-text-faint line-through" : bad ? "text-seller-burgundy-600" : "text-seller-text-secondary"}`}>{item.label}</span>
            <span aria-hidden="true" className="text-[12px] text-seller-border-medium transition group-hover:translate-x-0.5 group-hover:text-seller-gold-deep">→</span>
          </button>
        );
      })}
    </div>
  );
});

const SidePanel = memo(function SidePanel({ editing, percent, items, errors, form, media, savedAt, dirty, onJump, actions }) {
  const ready = percent === 100;
  const done = items.filter((i) => i.ok).length;
  return (
    <aside className="hidden min-w-0 xl:block xl:self-start">
      <div className="space-y-3 pb-4">
        <div className="flex items-center gap-3.5 rounded-[22px] bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light p-4 shadow-seller-royal">
          <ProgressRing percent={percent} size={60} dark />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-black text-white">{ready ? "Ready to publish" : "Almost there"}</p>
            <p className="mt-1 text-[11px] font-semibold text-white/60">{done} of {items.length} required done</p>
            <p className="mt-0.5 truncate text-[10px] text-white/40">{dirty ? "Changes not saved yet" : timeAgo(savedAt)}</p>
          </div>
        </div>
        <PreviewPanel form={form} media={media} />
        <div className="overflow-hidden rounded-[22px] border border-seller-border bg-white">
          <div className="border-b border-seller-border-light px-4 py-3">
            <p className="text-[12px] font-black text-seller-navy">Before you publish</p>
            <p className="mt-0.5 text-[11px] font-medium text-seller-text-light">Required information only</p>
          </div>
          <div className="p-2"><Checklist items={items} errors={errors} onJump={onJump} /></div>
        </div>
        <div className="space-y-2 rounded-[22px] border border-seller-border bg-white p-3">{actions}</div>
      </div>
    </aside>
  );
});

const InlinePreview = memo(function InlinePreview({ form, media }) {
  const [open, setOpen] = useState(false);
  const price = numberValue(form.basic?.price);
  return (
    <div className="xl:hidden">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="sjr-inline-preview" className="flex min-h-[56px] w-full items-center gap-3 rounded-[18px] border border-seller-border bg-white px-3 shadow-seller-xs transition active:scale-[.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-seller-gold-50 ring-1 ring-inset ring-seller-gold-200">👁</span>
        <span className="min-w-0 flex-1 text-left">
          <span className="block text-[12px] font-black text-seller-navy">Live preview</span>
          <span className="block truncate text-[10px] font-medium text-seller-text-light">
            {hasValue(form.basic?.name) ? form.basic.name : "See how buyers will see it"}{price !== null ? ` · ${INR.format(price)}` : ""}
          </span>
        </span>
        <svg className={`h-4 w-4 shrink-0 text-seller-text-light transition-transform duration-300 ${open ? "rotate-180" : ""}`} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 7.5 5 5 5-5" /></svg>
      </button>
      <div id="sjr-inline-preview" inert={!open} className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? "mt-2 grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div className="overflow-hidden sm:mx-auto sm:max-w-sm"><PreviewPanel form={form} media={media} /></div>
      </div>
    </div>
  );
});

const PhaseHeader = memo(function PhaseHeader({ phase, stat }) {
  const state = phaseState(stat);
  const tone = state === "done" ? "bg-seller-emerald-50 text-seller-emerald-600" : state === "error" ? "bg-seller-burgundy-50 text-seller-burgundy-600" : "bg-seller-gold-50 text-seller-gold-deep";
  return (
    <div className="flex items-center gap-3 rounded-[20px] border border-seller-border bg-white/80 px-3.5 py-3 backdrop-blur sm:px-4">
      <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-sm font-black ${tone}`}>{state === "done" ? "✓" : state === "error" ? "!" : phase.icon}</div>
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] font-black tracking-tight text-seller-navy">{phase.label}</h2>
        <p className="truncate text-[11px] font-medium text-seller-text-light">{phase.description}</p>
      </div>
      <p className="shrink-0 text-right text-[12px] font-black tabular-nums text-seller-text-secondary">{stat.done}/{stat.total}<span className="block text-[10px] font-semibold text-seller-text-light">done</span></p>
    </div>
  );
});

/* =========================================================
   TOAST + SAVING OVERLAY
========================================================= */

const TOAST_STYLES = {
  success: "border-seller-emerald-200 bg-seller-emerald-50 text-seller-emerald-800",
  error: "border-seller-burgundy-200 bg-seller-burgundy-50 text-seller-burgundy-800",
  info: "border-seller-sapphire-200 bg-seller-sapphire-50 text-seller-sapphire-800",
  warning: "border-seller-warning-200 bg-seller-warning-50 text-seller-warning-800",
};
const TOAST_ICONS = { success: "✓", error: "!", info: "i", warning: "⚠" };

const Toast = memo(function Toast({ toast }) {
  if (!toast) return null;
  return (
    <div key={toast.id} role="status" aria-live="polite" className={`fixed inset-x-0 z-[110] mx-auto flex w-[min(92vw,420px)] items-center gap-2.5 rounded-2xl border px-4 py-3 text-[12px] font-bold shadow-seller-lg animate-[sjr-toast_.3s_ease-out_both] bottom-[calc(10rem+env(safe-area-inset-bottom))] md:bottom-8 md:mr-6 md:ml-auto xl:mr-6 ${TOAST_STYLES[toast.tone] || TOAST_STYLES.info}`}>
      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/70 text-[10px] font-black">{TOAST_ICONS[toast.tone] || "i"}</span>
      <span className="min-w-0 flex-1">{toast.text}</span>
    </div>
  );
});

const SavingOverlay = memo(function SavingOverlay({ submitting, percent, step }) {
  useEffect(() => {
    if (!submitting) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [submitting]);
  if (!submitting) return null;
  const p = clamp(percent, 0, 100);
  return (
    <div role="dialog" aria-modal="true" aria-label="Publishing product" className="fixed inset-0 z-[120] flex items-end justify-center bg-seller-navy-deep/75 backdrop-blur-md animate-[sjr-fade_.2s_ease-out_both] sm:items-center sm:p-4">
      <div className="w-full overflow-hidden rounded-t-[30px] border border-seller-gold-500/25 bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light p-6 shadow-seller-modal [padding-bottom:calc(1.5rem+env(safe-area-inset-bottom))] animate-[sjr-sheet_.3s_ease-out_both] sm:w-[min(94vw,430px)] sm:rounded-[30px]">
        <div className="relative mx-auto grid h-16 w-16 place-items-center">
          <span aria-hidden="true" className="absolute h-16 w-16 rounded-full border-4 border-seller-gold-500/20 border-t-seller-gold-400 animate-[sjr-spin_.9s_linear_infinite]" />
          <span className="text-xl">📦</span>
        </div>
        <p className="mt-5 text-center text-[15px] font-black text-white">Publishing your product…</p>
        <p className="mt-1 text-center text-[11px] font-semibold text-white/60">{step || "Checking product information"}</p>
        <div role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} className="mt-5 h-2 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-gradient-to-r from-seller-gold-400 to-seller-gold-600 transition-[width] duration-500 ease-out" style={{ width: `${p}%` }} />
        </div>
        <p className="mt-2 text-center text-[11px] font-black tabular-nums text-seller-gold-300">{p}%</p>
      </div>
    </div>
  );
});

/* =========================================================
   SECTION RENDERER
========================================================= */

const SectionRenderer = memo(function SectionRenderer(props) {
  const { section, form, media, variants, set, errors, saving, onMediaChange, onVariantsChange } = props;
  const id = section.id;
  const value = form[id] ?? {};
  const productType = form.basic?.productType;
  const update = useCallback((next) => set(id, next), [set, id]);
  const list = Array.isArray(variants) ? variants : [];

  switch (id) {
    case "basic":
      return (
        <BasicInformation
          value={value} onChange={update} errors={errors} showAllErrors={props.showAllErrors} showActions={false} showSectionActions
          categories={props.categories} categoryLoading={props.categoryLoading}
          subcategories={props.subcategories} subcategoryLoading={props.subcategoryLoading}
          subSubcategories={props.subSubcategories} subSubcategoryLoading={props.subSubcategoryLoading}
          units={props.units} unitsLoading={props.unitsLoading} onCreateUnit={props.onCreateUnit}
          onCreateCategory={props.onCreateCategory} onCreateSubcategory={props.onCreateSubcategory}
          onCreateSubSubcategory={props.onCreateSubSubcategory}
          onCategoryChange={props.onCategoryChange} onSubcategoryChange={props.onSubcategoryChange}
          onSave={props.onSectionSave} onCancel={props.onSectionCancel}
          dirty={props.dirty} saving={saving} savingMode={props.savingMode}
        />
      );
    case "media":
      return (
        <ProductMedia
          value={Array.isArray(media) ? media : []}
          onChange={onMediaChange}
          onSave={props.onMediaSave}
          onCancel={props.onMediaCancel}
          disabled={saving || props.savingMedia}
          saving={props.savingMedia}
          showActions
        />
      );
    case "details": {
      const d = form.details ?? {};
      return (
        <ProductDetails
          value={{ ...d, usageSteps: Array.isArray(d.usageSteps) ? d.usageSteps : [] }}
          onChange={update}
          onSave={(data) => props.onSectionDataSave("details", data)}
          saving={saving}
          productType={productType}
          disabled={saving}
        />
      );
    }
    case "usageSteps":
      return (
        <ProductUsageStep
          value={Array.isArray(form.details?.usageSteps) ? form.details.usageSteps : []}
          onChange={(l) => set("details.usageSteps", l)}
          onSave={(data) => props.onSectionDataSave("usageSteps", data)}
          saving={saving}
          disabled={saving}
        />
      );
    case "variants":
      return (
        <ProductVariants
          variants={{
            list,
            count: list.length,
            duplicateSkus: [],
            add: () => onVariantsChange((current) => [...current, { id: uid(), name: "", sku: "", price: "", stock: "", oldPrice: "", unit: "PCS", image: "", imageFile: null, color: "", size: "", material: "", weight: "", status: "ACTIVE" }]),
            update: (vid, field, val) => onVariantsChange((current) => current.map((v) => (v.id === vid ? { ...v, [field]: val } : v))),
            remove: (vid) => onVariantsChange((current) => current.filter((v) => v.id !== vid)),
            duplicate: (vid) => {
              onVariantsChange((current) => {
                const i = current.findIndex((v) => v.id === vid);
                if (i < 0 || current.length >= 100) return current;
                const next = current.slice();
                next.splice(i + 1, 0, { ...current[i], id: uid() });
                return next;
              });
            },
            clear: () => onVariantsChange([]),
          }}
          errors={errors?.variants || {}}
          onSave={props.onVariantsSave}
          saving={saving}
          disabled={saving}
        />
      );
    case "specs":
      return (
        <ProductSpecifications
          value={flattenSpecs(form.specs)}
          onChange={(l) => set("specs", regroupSpecs(l))}
          onSave={(data) => props.onSectionDataSave("specifications", data)}
          saving={saving}
          disabled={saving}
        />
      );
    case "nutrition":
      return <ProductNutrition value={value} onChange={update} onSave={(data) => props.onSectionDataSave("nutrition", data)} saving={saving} productType={productType} disabled={saving} />;
    case "seller":
      return (
        <SellerInformation
          email={value.email || ""}
          phone={value.phone || ""}
          value={value}
          onChange={update}
          exists={Boolean(value.exists)}
          isProfileComplete={Boolean(value.isProfileComplete)}
          saving={Boolean(props.savingSeller)}
          disabled={saving}
          onSave={props.onSellerSave}
          onCancel={props.onSellerCancel}
          onReset={props.onSellerReset}
        />
      );
    case "shipping":
      return (
        <ProductShipping
          value={value}
          onChange={update}
          onSave={(data) => props.onSectionDataSave("shipping", data)}
          saving={saving}
          disabled={saving}
        />
      );
    case "offer": return <ProductOffers value={value} onChange={update} onSave={(data) => props.onSectionDataSave("offer", data)} saving={saving} disabled={saving} />;
    case "coupon":
      return (
        <ProductCoupon
          value={value}
          onChange={update}
          onSave={(data) => props.onSectionDataSave("coupon", data)}
          saving={saving}
          disabled={saving}
        />
      );
    case "reward":
      return (
        <ProductReward
          value={value}
          onChange={update}
          onSave={(data) => props.onSectionDataSave("reward", data)}
          saving={saving}
          disabled={saving}
        />
      );
    case "returns": return <ProductReturns value={value} onChange={update} onSave={(data) => props.onSectionDataSave("returns", data)} saving={saving} disabled={saving} />;
    case "warranty":
      return (
        <ProductWarranty
          value={value}
          onChange={update}
          onSave={(data) => props.onSectionDataSave("warranty", data)}
          saving={saving}
          disabled={saving}
        />
      );
    case "compliance":
      return (
        <ProductCompliance
          value={value}
          onChange={update}
          productType={productType}
          onSave={(data) => props.onSectionDataSave("compliance", data)}
          saving={saving}
          disabled={saving}
        />
      );
    default:
      return <div className="rounded-xl border border-dashed border-seller-border-medium bg-seller-surface-soft p-6 text-center text-[12px] font-semibold text-seller-text-light">Section “{id}” is not available yet.</div>;
  }
});

/* =========================================================
   MAIN
========================================================= */

export default function AddProduct() {
  useMotionStyles();
  const reduced = useReducedMotion();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { id: routeProductId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const editing = Boolean(routeProductId);
  const requestedPhase = searchParams.get("phase");
  const initialPhaseId = PHASE_BY_ID[requestedPhase] ? requestedPhase : "essentials";

  /* redux — product */
  const units = useSelector(selectProductUnits);
  const unitsLoading = useSelector(selectUnitLoading);
  const allCategories = useSelector(selectCategories);
  const rootCategories = useSelector(selectRootCategories);
  const categoriesLoaded = useSelector(selectCategoriesLoaded);
  const rootCategoriesLoaded = useSelector(selectRootCategoriesLoaded);
  const categoryLoading = useSelector(selectCategoryLoading);
  const createCategoryLoading = useSelector(selectCreateLoading);

  /* redux — seller profile */
  const sellerProfile = useSelector(selectSellerProfile);
  const sellerExists = useSelector(selectSellerProfileExists);
  const sellerProfileComplete = useSelector(selectSellerProfileComplete);
  const sellerProfileBusy = useSelector(selectProfileBusy);
  const sellerProfileError = useSelector(selectProfileMutationError);

  /* category state */
  const [subcategories, setSubcategories] = useState([]);
  const [subSubcategories, setSubSubcategories] = useState([]);
  const [subcategoryLoading, setSubcategoryLoading] = useState(false);
  const [subSubcategoryLoading, setSubSubcategoryLoading] = useState(false);

  /* form state */
  const [form, setForm] = useState(createDefaultForm);
  const [media, setMedia] = useState([]);
  const [variants, setVariants] = useState([]);
  const [errors, setErrors] = useState({});
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [savingMedia, setSavingMedia] = useState(false);
  const [savingSection, setSavingSection] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitProgress, setSubmitProgress] = useState(0);
  const [submitStep, setSubmitStep] = useState("");
  const [currentProductId, setCurrentProductId] = useState(routeProductId || null);
  const [currentProductStatus, setCurrentProductStatus] = useState("");
  const [loadState, setLoadState] = useState(editing ? "loading" : "ready");
  const [loadError, setLoadError] = useState("");

  /* ui state */
  const [phaseId, setPhaseId] = useState(initialPhaseId);
  const [direction, setDirection] = useState("next");
  const [openSections, setOpenSections] = useState(() => {
    const firstSection = PHASE_BY_ID[initialPhaseId].sections.find((id) => id !== "nutrition");
    return { [firstSection || "basic"]: true };
  });
  const [toast, setToast] = useState(null);
  const [warningOpen, setWarningOpen] = useState(false);
  const [submitErrorMessage, setSubmitErrorMessage] = useState("");
  const [discardOpen, setDiscardOpen] = useState(false);

  const toastTimer = useRef(null);
  const jumpTimer = useRef(null);
  const jumpToken = useRef(0);
  const submitLock = useRef(false);
  const contentRef = useRef(null);
  const originalMedia = useRef([]);
  const categoriesRef = useRef(allCategories);
  categoriesRef.current = allCategories;

  useEffect(() => () => { clearTimeout(toastTimer.current); clearTimeout(jumpTimer.current); }, []);

  /* `set` first — everything below depends on it */
  const set = useCallback((path, value) => {
    setForm((prev) => {
      const keys = String(path).split(".");
      const next = { ...prev };
      let cursor = next;
      for (let i = 0; i < keys.length - 1; i += 1) {
        cursor[keys[i]] = { ...(cursor[keys[i]] || {}) };
        cursor = cursor[keys[i]];
      }
      cursor[keys[keys.length - 1]] = value;
      return next;
    });
    setDirty(true);
  }, []);

  const showToast = useCallback((text, tone = "success") => {
    setToast({ id: Date.now(), text, tone });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  /* leaving with unsaved edits */
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /* initial data */
  useEffect(() => {
    dispatch(fetchProductUnits());
    if (!rootCategoriesLoaded) dispatch(fetchRootCategories());
    if (!categoriesLoaded) dispatch(fetchCategories());
  }, [dispatch, rootCategoriesLoaded, categoriesLoaded]);

  /* hydrate seller form from Redux */
  useEffect(() => {
    if (!sellerProfile) return;
    setForm((prev) => ({
      ...prev,
      seller: {
        ...prev.seller,
        storeName: sellerProfile.storeName || sellerProfile.businessName || prev.seller.storeName || "",
        businessName: sellerProfile.businessName || sellerProfile.storeName || prev.seller.businessName || "",
        fullName: sellerProfile.sellerName || sellerProfile.name || prev.seller.fullName || "",
        name: sellerProfile.sellerName || sellerProfile.name || prev.seller.name || "",
        email: sellerProfile.email || prev.seller.email || "",
        phone: sellerProfile.phone || prev.seller.phone || "",
        avatarUrl: sellerProfile.profileImage || sellerProfile.avatar || prev.seller.avatarUrl || "",
        bio: sellerProfile.businessDetails || prev.seller.bio || "",
        altPhone: sellerProfile.alternatePhone || prev.seller.altPhone || "",
        whatsappNumber: sellerProfile.whatsappNumber || prev.seller.whatsappNumber || "",
        address: sellerProfile.address || prev.seller.address || "",
        landmark: sellerProfile.landmark || prev.seller.landmark || "",
        area: sellerProfile.area || prev.seller.area || "",
        city: sellerProfile.city || prev.seller.city || "",
        state: sellerProfile.state || prev.seller.state || "",
        pincode: sellerProfile.pincode || prev.seller.pincode || "",
        country: sellerProfile.country || prev.seller.country || "India",
        businessType: sellerProfile.businessType || prev.seller.businessType || "",
        gstNumber: sellerProfile.gstNumber || prev.seller.gstNumber || "",
        panNumber: sellerProfile.panNumber || prev.seller.panNumber || "",
        exists: sellerExists,
        isProfileComplete: sellerProfileComplete,
      },
    }));
  }, [sellerProfile, sellerExists, sellerProfileComplete]);

  /* fetch seller profile once (a 404 is fine — first-time seller) */
  useEffect(() => {
    const request = dispatch(fetchSellerProfile());
    if (request && typeof request.unwrap === "function") {
      request.unwrap().catch(() => { /* first-time seller */ });
    }
  }, [dispatch]);

  /* surface seller profile save errors */
  useEffect(() => {
    if (sellerProfileError) showToast(String(sellerProfileError), "error");
  }, [sellerProfileError, showToast]);

  /* load product when editing */
  useEffect(() => {
    if (!routeProductId) return undefined;
    let active = true;

    dispatch(fetchProduct(routeProductId))
      .unwrap()
      .then((response) => {
        if (!active) return;
        const p = response?.data?.product ?? response?.product ?? response?.data ?? response;
        if (!p || typeof p !== "object" || Array.isArray(p)) throw new Error("The product response was empty or invalid.", { cause: response });

        const date = (v) => (v ? String(v).slice(0, 10) : "");
        const str = (v) => (v === null || v === undefined ? "" : String(v));
        const d = p.details || {};
        const n = p.nutrition || {};
        const s = p.shipping || {};
        const f = createDefaultForm();

        f.basic = {
          ...f.basic,
          name: p.name || "", productType: p.productType || "GENERAL", brand: p.brand || "", sku: p.sku || "",
          categoryId: p.categoryId || p.category?.id || "",
          subcategoryId: p.subcategoryId || p.subcategory?.id || "",
          subSubcategoryId: p.subSubcategoryId || p.subSubcategory?.id || "",
          badge: p.badge || "", shortDescription: p.shortDescription || "", description: p.description || "",
          batchNumber: p.batchNumber || "", fssaiLicenseNumber: p.fssaiLicenseNumber || "",
          manufacturer: p.manufacturer || "", countryOfOrigin: p.countryOfOrigin || "",
          tags: Array.isArray(p.tags) ? p.tags : [],
          price: str(p.price), oldPrice: str(p.oldPrice), discountPercent: str(p.discountPercent),
          taxPercent: str(p.taxPercent), currency: p.currency || "INR",
          stockQuantity: str(p.stockQuantity), lowStockAlert: str(p.lowStockAlert ?? 5),
          minimumOrderQty: str(p.minimumOrderQty ?? 1), unit: p.unit || "PCS",
          manufacturingDate: date(p.manufacturingDate), expiryDate: date(p.expiryDate), returnUntil: date(p.returnUntil),
        };

        const loadedMedia = normalizeMedia(p.media);
        originalMedia.current = loadedMedia.filter((m) => m._serverId);

        f.details = {
          ...f.details, ...d,
          highlights: Array.isArray(d.highlights) ? d.highlights : [],
          features: Array.isArray(d.features) ? d.features : [],
          usageSteps: Array.isArray(p.usageSteps) ? p.usageSteps : Array.isArray(d.usageSteps) ? d.usageSteps : [],
        };
        f.specs = Array.isArray(p.specifications) ? regroupSpecs(p.specifications) : p.specifications || {};
        f.nutrition = {
          ...f.nutrition, ...n,
          nutritionData:
            n.nutritionData && typeof n.nutritionData === "object" && !Array.isArray(n.nutritionData)
              ? Object.entries(n.nutritionData).map(([key, value]) => ({ key, value: str(value) }))
              : Array.isArray(n.nutritionData) ? n.nutritionData : [],
        };
        f.shipping = {
          ...f.shipping, ...s,
          shippingMethod: s.shippingMethod || "STANDARD",
          shippingRegions: Array.isArray(s.shippingRegions) ? s.shippingRegions : [],
          earliestDelivery: date(s.earliestDelivery), maximumDelivery: date(s.maximumDelivery),
        };
        f.offer = { ...f.offer, ...(p.offer || {}) };
        f.coupon = { ...f.coupon, ...(p.coupon || {}) };
        f.reward = { ...f.reward, ...(p.reward || {}) };
        f.returns = { ...f.returns, ...(p.returnPolicy || {}) };
        f.warranty = { ...f.warranty, ...(p.warranty || {}) };
        f.compliance = { ...f.compliance, ...(p.compliance || {}) };

        setForm((prev) => ({ ...f, seller: prev.seller }));
        setMedia(loadedMedia);
        setVariants(Array.isArray(p.variants) ? p.variants.map((v) => ({ ...v, price: str(v.price), oldPrice: str(v.oldPrice), stock: str(v.stock) })) : []);
        setCurrentProductId(String(p.id || routeProductId));
        setCurrentProductStatus(String(p.status || "").toUpperCase());
        setDirty(false);
        setSavedAt(null);
        setLoadState("ready");
      })
      .catch((e) => {
        if (!active) return;
        setLoadError(errMsg(e, "Unable to load this product."));
        setLoadState("error");
      });

    return () => { active = false; };
  }, [dispatch, routeProductId]);

  /* load existing category children when editing */
  useEffect(() => {
    if (loadState !== "ready" || !editing) return;
    const { categoryId, subcategoryId } = form.basic;
    if (categoryId) setSubcategories(allCategories.filter((c) => String(c.parentId) === String(categoryId)));
    if (subcategoryId) setSubSubcategories(allCategories.filter((c) => String(c.parentId) === String(subcategoryId)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadState, editing, allCategories]);

  /* =========================================================
     CATEGORIES
  ========================================================= */

  const loadChildren = useCallback(
    async (parentId, setList, setLoading) => {
      if (!parentId) { setList([]); return; }
      setLoading(true);
      try {
        const res = await dispatch(fetchCategoryChildren(parentId)).unwrap();
        const fresh = Array.isArray(res) ? res : res?.data?.categories ?? res?.categories ?? null;
        const source = Array.isArray(fresh) ? fresh : categoriesRef.current;
        setList(source.filter((c) => String(c.parentId) === String(parentId)));
      } catch {
        setList([]);
      } finally {
        setLoading(false);
      }
    },
    [dispatch]
  );

  const handleCategoryChange = useCallback((id) => { setSubSubcategories([]); return loadChildren(id, setSubcategories, setSubcategoryLoading); }, [loadChildren]);
  const handleSubcategoryChange = useCallback((id) => loadChildren(id, setSubSubcategories, setSubSubcategoryLoading), [loadChildren]);

  const makeCreator = useCallback(
    (label, parentKey, field, onCreated) => async (payload) => {
      const parentId = parentKey ? form.basic?.[parentKey] : undefined;
      if (parentKey && !parentId) throw new Error(`Please select a ${parentKey === "categoryId" ? "category" : "subcategory"} first.`);
      const name = (typeof payload === "string" ? payload : payload?.name || "").trim();
      if (!name) throw new Error(`${label} name is required.`);
      const result = await dispatch(createCategoryThunk(parentId ? { name, parentId } : { name })).unwrap();
      const created = result?.category || result?.data?.category || result?.data || result;
      if (created?.id) {
        set(`basic.${field}`, created.id);
        onCreated(created);
      }
      return created;
    },
    [dispatch, form.basic, set]
  );

  const onCreateCategory = useMemo(
    () => makeCreator("Category", null, "categoryId", (c) => { setSubcategories([]); setSubSubcategories([]); handleCategoryChange(c.id); }),
    [makeCreator, handleCategoryChange]
  );
  const onCreateSubcategory = useMemo(() => makeCreator("Subcategory", "categoryId", "subcategoryId", (c) => setSubcategories((p) => [...p, c])), [makeCreator]);
  const onCreateSubSubcategory = useMemo(() => makeCreator("Sub-subcategory", "subcategoryId", "subSubcategoryId", (c) => setSubSubcategories((p) => [...p, c])), [makeCreator]);

  const handleCreateUnit = useCallback(
    async (payload) => {
      try {
        const res = await dispatch(createProductUnit(payload)).unwrap();
        const unit = res?.data?.unit || res?.unit || res?.data || null;
        if (unit?.name) set("basic.unit", unit.name);
        return res;
      } catch (e) {
        throw new Error(errMsg(e, "Unable to create unit."), { cause: e });
      }
    },
    [dispatch, set]
  );

  const resetForm = useCallback(() => {
    setForm(createDefaultForm());
    setMedia([]); setVariants([]); setErrors({});
    setDirty(false); setSavedAt(null); setCurrentProductId(null);
    setSubcategories([]); setSubSubcategories([]);
  }, []);

  /* =========================================================
     SELLER PROFILE ACTIONS
  ========================================================= */

  const handleSellerSave = useCallback(async () => {
    const seller = form.seller || {};
    const payload = {
      sellerName: seller.fullName || seller.name || seller.storeName || "",
      businessName: seller.storeName || seller.businessName || "",
      address: seller.address || "",
      city: seller.city || "",
      state: seller.state || "",
      pincode: seller.pincode || "",
      country: seller.country || "India",
      landmark: seller.landmark || undefined,
      area: seller.area || undefined,
      profileImage: seller.avatarUrl || undefined,
      alternatePhone: seller.altPhone || undefined,
      whatsappNumber: seller.whatsappNumber || undefined,
      businessDetails: seller.bio || undefined,
      gstNumber: seller.gstNumber || undefined,
      panNumber: seller.panNumber || undefined,
    };

    try {
      if (!sellerExists) {
        await dispatch(createSellerProfile({ profileData: payload })).unwrap();
      } else if (sellerProfileComplete) {
        await dispatch(updateSellerProfile({ profileData: payload })).unwrap();
      } else {
        await dispatch(upsertSellerProfile({ profileData: payload })).unwrap();
      }
      showToast("Seller profile saved.", "success");
      return true;
    } catch (e) {
      showToast(errMsg(e, "Couldn't save seller profile."), "error");
      throw e;
    }
  }, [form.seller, sellerExists, sellerProfileComplete, dispatch, showToast]);

  const handleSellerCancel = useCallback(() => {
    setForm((prev) => ({
      ...prev,
      seller: {
        ...prev.seller,
        storeName: sellerProfile?.businessName || sellerProfile?.storeName || "",
        businessName: sellerProfile?.businessName || sellerProfile?.storeName || "",
        fullName: sellerProfile?.sellerName || sellerProfile?.name || "",
        name: sellerProfile?.sellerName || sellerProfile?.name || "",
        email: sellerProfile?.email || prev.seller.email || "",
        phone: sellerProfile?.phone || prev.seller.phone || "",
        avatarUrl: sellerProfile?.profileImage || sellerProfile?.avatar || "",
        bio: sellerProfile?.businessDetails || "",
        altPhone: sellerProfile?.alternatePhone || "",
        whatsappNumber: sellerProfile?.whatsappNumber || "",
        address: sellerProfile?.address || "",
        landmark: sellerProfile?.landmark || "",
        area: sellerProfile?.area || "",
        city: sellerProfile?.city || "",
        state: sellerProfile?.state || "",
        pincode: sellerProfile?.pincode || "",
        country: sellerProfile?.country || "India",
        businessType: sellerProfile?.businessType || "",
        gstNumber: sellerProfile?.gstNumber || "",
        panNumber: sellerProfile?.panNumber || "",
        exists: sellerExists,
        isProfileComplete: sellerProfileComplete,
      },
    }));
    showToast("Seller profile reset to last saved.", "info");
  }, [sellerProfile, sellerExists, sellerProfileComplete, showToast]);

  /* =========================================================
     COMPLETION + VALIDATION
  ========================================================= */

  const nutritionApplicable = isFood(form.basic?.productType);
  const hasMainImage = media.some((m) => m.type === "MAIN_IMAGE");

  const completion = useMemo(() => {
    const { basic: b = {}, seller = {}, details: d = {}, specs, nutrition: nu = {}, shipping, offer, coupon, reward, returns: ret = {}, warranty: w = {}, compliance: c = {} } = form;
    const price = numberValue(b.price);
    const items = [
      { id: "name", label: "Product name", section: "basic", path: "basic.name", ok: hasValue(b.name) },
      { id: "category", label: "Category", section: "basic", path: "basic.categoryId", ok: hasValue(b.categoryId) },
      { id: "price", label: "Price above ₹0", section: "basic", path: "basic.price", ok: price !== null && price > 0 },
      { id: "stock", label: "Stock quantity", section: "basic", path: "basic.stockQuantity", ok: numberValue(b.stockQuantity) !== null },
      { id: "unit", label: "Product unit", section: "basic", path: "basic.unit", ok: hasValue(b.unit) },
      { id: "description", label: "Description", section: "basic", path: "basic.description", ok: hasValue(b.description) },
      { id: "main-image", label: "Main product image", section: "media", path: "media.mainImage", ok: hasMainImage },
      { id: "seller", label: "Store or business name", section: "seller", path: "seller.storeName", ok: hasValue(seller.storeName) || hasValue(seller.businessName) },
    ];
    const completed = items.filter((i) => i.ok).length;
    const anyText = (...keys) => keys.some((k) => hasValue(d[k]));
    const steps = Array.isArray(d.usageSteps) ? d.usageSteps : [];
    const nd = nu.nutritionData;

    const done = {
      basic: items.filter((i) => i.section === "basic").every((i) => i.ok),
      media: hasMainImage,
      details: anyText("ingredients", "benefits", "usage", "careInstructions", "safetyWarning", "whatsInTheBox", "materials", "importantInformation") || (d.highlights?.length > 0) || (d.features?.length > 0),
      usageSteps: steps.some((s) => hasValue(s?.title) && hasValue(s?.description)),
      variants: variants.length > 0,
      specs: flattenSpecs(specs).some((s) => hasValue(s?.key) && hasValue(s?.value)),
      nutrition: nutritionApplicable
        ? hasValue(nu.ingredients) || hasValue(nu.netQuantity) || hasValue(nu.servingSize) || (Array.isArray(nd) ? nd.length > 0 : Boolean(nd && Object.keys(nd).length))
        : true,
      seller: hasValue(seller.storeName) || hasValue(seller.businessName),
      shipping: typeof shipping.shippingAvailable === "boolean" || hasValue(shipping.shippingCharge),
      offer: offer.enabled === true,
      coupon: coupon.enabled === true,
      reward: reward.enabled === true,
      returns: Boolean(ret.returnable || hasValue(ret.returnPolicy)),
      warranty: typeof w.available === "boolean" || hasValue(w.duration),
      compliance: hasValue(c.countryOfOrigin) || (Array.isArray(c.certifications) && c.certifications.length > 0),
    };
    return { items, completed, percent: Math.round((completed / items.length) * 100), done };
  }, [form, hasMainImage, variants.length, nutritionApplicable]);

  const validate = useCallback(() => {
    const found = {};
    completion.items.forEach((i) => { if (!i.ok) found[i.path] = `${i.label} is required.`; });
    Object.entries(validateBasicInfo(form.basic || {})).forEach(([field, message]) => {
      found[`basic.${field}`] = message;
    });
    const { offer, coupon } = form;
    if (offer.enabled) {
      if (!hasValue(offer.title)) found["offer.title"] = "Offer title is required.";
      if (!(numberValue(offer.value) > 0)) found["offer.value"] = "Offer value must be above 0.";
      if (!hasValue(offer.startDate) || !hasValue(offer.endDate)) found["offer.startDate"] = "Offer start and end dates are required.";
      else if (offer.endDate < offer.startDate) found["offer.endDate"] = "Offer must end after it starts.";
    }
    if (coupon.enabled) {
      if (!hasValue(coupon.code)) found["coupon.code"] = "Coupon code is required.";
      if (!(numberValue(coupon.discount) > 0)) found["coupon.discount"] = "Coupon discount must be above 0.";
      if (!hasValue(coupon.startDate) || !hasValue(coupon.endDate)) found["coupon.startDate"] = "Coupon start and end dates are required.";
    }
    return found;
  }, [completion.items, form]);

  useEffect(() => {
    if (!Object.keys(errors).length) return;
    const still = validate();
    setErrors((prev) => {
      const next = Object.fromEntries(Object.entries(prev).filter(([k]) => still[k]));
      return Object.keys(next).length === Object.keys(prev).length ? prev : next;
    });
  }, [validate, errors]);

  const errorCounts = useMemo(() => {
    const counts = {};
    Object.keys(errors).forEach((k) => { const s = k.split(".")[0]; counts[s] = (counts[s] || 0) + 1; });
    return counts;
  }, [errors]);

  const phaseStats = useMemo(
    () =>
      Object.fromEntries(
        PHASES.map((phase) => {
          const ids = phase.sections.filter((id) => id !== "nutrition" || nutritionApplicable);
          return [phase.id, {
            total: ids.length,
            done: ids.filter((id) => completion.done[id] && !errorCounts[id]).length,
            errors: ids.reduce((t, id) => t + (errorCounts[id] || 0), 0),
          }];
        })
      ),
    [completion.done, errorCounts, nutritionApplicable]
  );

  /* =========================================================
     NAVIGATION
  ========================================================= */

  const scrollToContent = useCallback(() => {
    contentRef.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }, [reduced]);

  const goToPhase = useCallback(
    (nextId, forced) => {
      if (!PHASE_BY_ID[nextId]) return;
      setDirection(forced || (PHASE_INDEX[nextId] < PHASE_INDEX[phaseId] ? "back" : "next"));
      setPhaseId(nextId);
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.set("phase", nextId);
        return next;
      }, { replace: true });
      setOpenSections((prev) => {
        const phase = PHASE_BY_ID[nextId];
        if (phase.sections.some((id) => prev[id])) return prev;
        const first = phase.sections.find((id) => id !== "nutrition" || nutritionApplicable);
        return first ? { ...prev, [first]: true } : prev;
      });
      window.setTimeout(scrollToContent, 60);
    },
    [phaseId, nutritionApplicable, scrollToContent, setSearchParams]
  );

  const toggleSection = useCallback((id) => setOpenSections((p) => ({ ...p, [id]: !p[id] })), []);

  const visibleIds = useMemo(
    () => (PHASE_BY_ID[phaseId]?.sections || []).filter((id) => id !== "nutrition" || nutritionApplicable),
    [phaseId, nutritionApplicable]
  );
  const setAllVisible = useCallback((open) => setOpenSections((p) => ({ ...p, ...Object.fromEntries(visibleIds.map((id) => [id, open])) })), [visibleIds]);

  const jumpTo = useCallback(
    (sectionId, path) => {
      const target = PHASE_OF[sectionId];
      if (target && target !== phaseId) {
        setDirection(PHASE_INDEX[target] < PHASE_INDEX[phaseId] ? "back" : "next");
        setPhaseId(target);
        setSearchParams((current) => {
          const next = new URLSearchParams(current);
          next.set("phase", target);
          return next;
        }, { replace: true });
      }
      setOpenSections((p) => ({ ...p, [sectionId]: true }));
      setWarningOpen(false);

      jumpToken.current += 1;
      const token = jumpToken.current;
      clearTimeout(jumpTimer.current);
      let tries = 0;
      const seek = () => {
        if (token !== jumpToken.current) return;
        tries += 1;
        const targetId = path ? VALIDATION_TARGET_IDS[path] : null;
        const dataPathTarget = path
          ? Array.from(document.querySelectorAll("[data-path]")).find(
              (node) => node.getAttribute("data-path") === path
            )
          : null;
        const el =
          (targetId ? document.getElementById(targetId) : null) ||
          dataPathTarget;
        if (el) {
          el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
          const focusable =
            el.matches?.('input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),[tabindex]:not([tabindex="-1"])')
              ? el
              : el.querySelector('input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),[tabindex]:not([tabindex="-1"])');
          focusable?.focus?.({ preventScroll: true });
        } else if (tries < 10) {
          jumpTimer.current = window.setTimeout(seek, 90);
        } else {
          const section = document.getElementById(`section-${sectionId}`);
          section?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
          const invalidField = section?.querySelector('[aria-invalid="true"]');
          invalidField?.focus?.({ preventScroll: true });
        }
      };
      jumpTimer.current = window.setTimeout(seek, 120);
    },
    [phaseId, reduced, setSearchParams]
  );

  /* =========================================================
     PAYLOADS
  ========================================================= */

  const buildProductPayload = useCallback(() => {
    const b = form.basic ?? {};
    const payload = {
      name: b.name || undefined, productType: b.productType || undefined, brand: b.brand || undefined,
      sku: b.sku || undefined, badge: b.badge || undefined, shortDescription: b.shortDescription || undefined,
      description: b.description || undefined, batchNumber: b.batchNumber || undefined,
      fssaiLicenseNumber: b.fssaiLicenseNumber || undefined, manufacturer: b.manufacturer || undefined,
      countryOfOrigin: b.countryOfOrigin || undefined, categoryId: b.categoryId || undefined,
      subcategoryId: b.subcategoryId || undefined, subSubcategoryId: b.subSubcategoryId || undefined,
      returnUntil: b.returnUntil || undefined, tags: Array.isArray(b.tags) ? b.tags : undefined,
      pricing: {
        price: optNum(b.price), oldPrice: optNum(b.oldPrice), discountPercent: optNum(b.discountPercent),
        taxPercent: optNum(b.taxPercent), currency: b.currency || "INR",
      },
      inventory: {
        stock: optNum(b.stockQuantity), lowStockAlert: optNum(b.lowStockAlert),
        unit: b.unit || "PCS", minimumOrderQty: optNum(b.minimumOrderQty),
      },
    };
    const dates = {};
    if (hasValue(b.manufacturingDate)) dates.manufacturingDate = b.manufacturingDate;
    if (hasValue(b.expiryDate)) dates.expiryDate = b.expiryDate;
    if (Object.keys(dates).length) payload.dates = dates;
    return payload;
  }, [form]);

  const buildChildSections = useCallback(() => {
    const pick = (src, keys) => Object.fromEntries(keys.filter((k) => hasValue(src?.[k])).map((k) => [k, src[k]]));
    const nonEmpty = (o) => (o && Object.keys(o).length ? o : null);
    const d = form.details ?? {};

    const details = { ...pick(d, ["ingredients", "benefits", "usage", "careInstructions", "safetyWarning", "whatsInTheBox", "materials", "importantInformation"]) };
    if (d.highlights?.length) details.highlights = d.highlights;
    if (d.features?.length) details.features = d.features;

    const usageSteps = (Array.isArray(d.usageSteps) ? d.usageSteps : [])
      .filter((s) => hasValue(s?.title) && hasValue(s?.description))
      .map((s, i) => ({ stepNumber: Number.isFinite(s.stepNumber) ? s.stepNumber : i + 1, title: String(s.title).trim(), description: String(s.description).trim() }));

    const variantList = variants
      .filter((v) => hasValue(v?.name) && hasValue(v?.sku))
      .map((v) => {
        const item = { name: String(v.name).trim(), sku: String(v.sku).trim().toUpperCase(), price: Number(v.price) || 0, stock: Number(v.stock) || 0 };
        if (hasValue(v.oldPrice)) item.oldPrice = Number(v.oldPrice);
        if (hasValue(v.unit)) item.unit = String(v.unit).trim().toUpperCase();
        if (hasValue(v.status)) item.status = String(v.status).trim().toUpperCase();
        Object.assign(item, pick(v, ["color", "size", "material", "weight", "image"]));
        if (v.imageFile) item.imageFile = v.imageFile;
        if (v.attributes && typeof v.attributes === "object") {
          const attrs = Object.fromEntries(Object.entries(v.attributes).filter(([, val]) => hasValue(val)));
          if (Object.keys(attrs).length) item.attributes = attrs;
        }
        return item;
      });

    const flat = flattenSpecs(form.specs);
    const specifications = flat.length
      ? flat.map((s, i) => ({ group: hasValue(s.group) ? s.group : undefined, key: s.key, value: s.value, sortOrder: Number.isFinite(s.sortOrder) ? s.sortOrder : i }))
      : null;

    let nutrition = null;
    if (nutritionApplicable) {
      const nu = form.nutrition ?? {};
      const n = pick(nu, ["vegType", "ingredients", "allergens", "servingSize", "netQuantity", "batchNumber", "fssaiLicense", "storageInstructions"]);
      const rows = Array.isArray(nu.nutritionData)
        ? nu.nutritionData.map((r) => [String(r?.key ?? "").trim(), r?.value]).filter(([k, v]) => k && hasValue(v))
        : Object.entries(nu.nutritionData || {}).filter(([, v]) => hasValue(v));
      if (rows.length) n.nutritionData = Object.fromEntries(rows);
      nutrition = nonEmpty(n);
    }

    const sh = form.shipping ?? {};
    const shipping = {
      shippingAvailable: sh.shippingAvailable !== false, freeShipping: Boolean(sh.freeShipping),
      codAvailable: Boolean(sh.codAvailable), autoIncreaseShipDate: Boolean(sh.autoIncreaseShipDate),
      shippingCharge: Number.isFinite(Number(sh.shippingCharge)) ? Number(sh.shippingCharge) : 0,
      ...pick(sh, ["packageType", "shippingMethod", "shippingFrom", "deliveryInformation", "shippingRestrictions", "earliestDelivery", "maximumDelivery"]),
    };
    ["weight", "length", "width", "height"].forEach((k) => { if (hasValue(sh[k])) shipping[k] = Number(sh[k]); });
    if (sh.shippingRegions?.length) shipping.shippingRegions = sh.shippingRegions;

    const o = form.offer ?? {};
    const offer = !o.enabled ? { enabled: false } : {
      enabled: true, title: o.title, type: o.type, value: Number(o.value), startDate: o.startDate, endDate: o.endDate,
      ...(Number.isFinite(Number(o.minimumQuantity)) && { minimumQuantity: Number(o.minimumQuantity) }),
      ...(hasValue(o.maximumDiscount) && { maximumDiscount: Number(o.maximumDiscount) }),
      ...(hasValue(o.usageLimit) && { usageLimit: Number(o.usageLimit) }),
    };

    const cp = form.coupon ?? {};
    const coupon = !cp.enabled ? { enabled: false } : {
      enabled: true, code: String(cp.code || "").trim().toUpperCase(), discount: Number(cp.discount),
      discountType: cp.discountType, startDate: cp.startDate, endDate: cp.endDate,
      ...(Number.isFinite(Number(cp.minimumOrderValue)) && { minimumOrderValue: Number(cp.minimumOrderValue) }),
      ...(hasValue(cp.maximumDiscount) && { maximumDiscount: Number(cp.maximumDiscount) }),
      ...(hasValue(cp.usageLimit) && { usageLimit: Number(cp.usageLimit) }),
      ...(Number.isFinite(Number(cp.perUserLimit)) && { perUserLimit: Number(cp.perUserLimit) }),
      ...(cp.applicableProducts?.length && { applicableProducts: cp.applicableProducts }),
      ...(cp.applicableCategories?.length && { applicableCategories: cp.applicableCategories }),
    };

    const rw = form.reward ?? {};
    const reward = {
      enabled: Boolean(rw.enabled), coinsEarned: Number(rw.coinsEarned) || 0,
      coinsRequiredToRedeem: Number(rw.coinsRequiredToRedeem) || 0, maximumCoinsRedeemable: Number(rw.maximumCoinsRedeemable) || 0,
      ...pick(rw, ["eligibilityRules"]),
    };

    const rt = form.returns ?? {};
    const returnPolicy = {
      cancellationAvailable: Boolean(rt.cancellationAvailable), returnable: Boolean(rt.returnable),
      replacementAvailable: Boolean(rt.replacementAvailable), refundAvailable: Boolean(rt.refundAvailable),
      ...pick(rt, ["nonReturnableConditions"]),
    };
    if (returnPolicy.cancellationAvailable) Object.assign(returnPolicy, pick(rt, ["cancellationPolicy"]));
    if (returnPolicy.returnable) {
      Object.assign(returnPolicy, pick(rt, ["returnPolicy", "returnConditions", "refundMethod"]));
      if (Number.isFinite(Number(rt.returnWindow)) && hasValue(rt.returnWindow)) returnPolicy.returnWindow = Number(rt.returnWindow);
    }
    if (returnPolicy.refundAvailable) Object.assign(returnPolicy, pick(rt, ["refundProcessingTime"]));

    const wr = form.warranty ?? {};
    const warranty = { available: Boolean(wr.available), ...pick(wr, ["duration", "type", "provider", "serviceCenter", "description", "conditions", "exclusions"]) };

    const cm = form.compliance ?? {};
    const compliance = pick(cm, ["bis", "isi", "ce", "rohs", "fssai", "countryOfOrigin", "manufacturer", "importer", "license", "regulatoryInformation", "safetyInformation"]);
    const certs = (cm.certifications || []).filter((c) => hasValue(c?.name) && hasValue(c?.number)).map((c) => ({ name: c.name, number: c.number }));
    if (certs.length) compliance.certifications = certs;

    return {
      mediaItems: media, specifications, nutrition, shipping, offer, coupon, reward, returnPolicy, warranty,
      variants: variantList.length ? variantList : null,
      details: nonEmpty(details),
      usageSteps: usageSteps.length ? usageSteps : null,
      compliance: nonEmpty(compliance),
    };
  }, [form, media, variants, nutritionApplicable]);

  /* =========================================================
     SAVE CHILD SECTIONS
  ========================================================= */

  const saveMediaSection = useCallback(async (productId, mediaItems) => {
    const run = (thunk) => dispatch(thunk).unwrap();
    const keep = new Set(mediaItems.map((m) => m._serverId).filter(Boolean).map(String));
    const removed = originalMedia.current.filter((m) => !keep.has(String(m._serverId)));
    for (const m of removed) await run(deleteProductMedia({ productId, mediaId: m._serverId }));

    const originals = new Map(originalMedia.current.map((m) => [String(m._serverId), m]));
    const changed = mediaItems.filter((m) => {
      const original = m._serverId && originals.get(String(m._serverId));
      return original && ["type", "url", "title", "altText", "sortOrder"].some((key) => original[key] !== m[key]);
    });
    for (const m of changed) {
      const mediaData = { type: m.type, url: m.url, sortOrder: m.sortOrder };
      if (m.title) mediaData.title = m.title;
      if (m.altText) mediaData.altText = m.altText;
      await run(updateProductMedia({ productId, mediaId: m._serverId, mediaData }));
    }

    const toForm = (m, fileField) => {
      const fd = new FormData();
      if (fileField && m.isFile === true && m.file) fd.append(fileField, m.file);
      else if (typeof m.url === "string" && m.url.trim()) {
        fd.append("url", m.url.trim());
        fd.append("type", m.type);
      } else {
        throw new Error(`The ${String(m.type || "product media").toLowerCase().replace(/_/g, " ")} has no file or URL to save.`);
      }
      if (fileField === "images") fd.append("type", m.type);
      if (m.title) fd.append("title", m.title);
      if (m.altText) fd.append("altText", m.altText);
      if (Number.isInteger(m.sortOrder)) fd.append("sortOrder", String(m.sortOrder));
      return fd;
    };

    const images = mediaItems
      .filter((m) => ["MAIN_IMAGE", "GALLERY_IMAGE"].includes(m.type) && !m._serverId)
      .sort((a, b) => a.type.localeCompare(b.type) || a.sortOrder - b.sortOrder);
    for (const m of images) {
      await run(addProductMedia({ productId, formData: toForm(m, "images") }));
    }

    const links = mediaItems.filter((m) =>
      m.type === "VIDEO" && !m._serverId && m.isFile !== true && typeof m.url === "string" && m.url.trim()
    );
    for (const m of links) {
      await run(addProductMedia({ productId, formData: toForm(m, null) }));
    }

    const videos = mediaItems
      .filter((m) => m.type === "VIDEO" && m.isFile === true && m.file)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    for (const m of videos) {
      await run(addProductVideo({ productId, formData: toForm(m, "video") }));
    }

    const res = await run(fetchProductMedia({ productId }));
    const fresh = res?.data?.media ?? res?.media ?? res?.data ?? res;
    if (!Array.isArray(fresh)) throw new Error("The saved product media could not be reloaded.", { cause: res });
    const normalized = normalizeMedia(fresh);
    originalMedia.current = normalized.filter((m) => m._serverId);
    setMedia(normalized);
    return normalized;
  }, [dispatch]);

  const saveVariantsSection = useCallback(async (productId, variantItems) => {
    const numericValue = (value) => (
      typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))
        ? Number(value)
        : value
    );
    const variantsForSave = variantItems.map((variant) => {
      if (!variant || typeof variant !== "object" || Array.isArray(variant)) return variant;
      return {
        ...variant,
        price: numericValue(variant.price),
        stock: numericValue(variant.stock),
        ...(Object.prototype.hasOwnProperty.call(variant, "oldPrice")
          ? { oldPrice: numericValue(variant.oldPrice) }
          : {}),
      };
    });
    const result = await dispatch(saveProductVariants({ productId, variants: variantsForSave })).unwrap();
    const savedVariants = result?.data?.variants ?? result?.variants;
    const includesFileUploads = variantItems.some((variant) => variant.imageFile);

    if (includesFileUploads && !Array.isArray(savedVariants)) {
      throw new Error("Variants were uploaded, but the saved image details could not be confirmed. Reload the product before retrying.");
    }

    if (Array.isArray(savedVariants)) {
      setVariants((current) => current.map((variant) => {
        const saved = savedVariants.find((item) =>
          (variant.id && item.id && String(item.id) === String(variant.id)) ||
          (variant.sku && item.sku && String(item.sku).toUpperCase() === String(variant.sku).toUpperCase()) ||
          (variant.name && item.name && String(item.name) === String(variant.name))
        );
        if (!saved) return variant;
        const next = { ...variant };
        delete next.imageFile;
        return { ...next, image: saved.image ?? variant.image ?? "" };
      }));
    }
    return result;
  }, [dispatch]);

  const saveChildSections = useCallback(
    async (productId) => {
      const c = buildChildSections();
      const steps = [];
      const add = (label, run, when = true) => when && steps.push({ label, run });
      const run = (thunk) => dispatch(thunk).unwrap();
      add("Saving product media", () => saveMediaSection(productId, c.mediaItems));

      add("Saving variants", () => saveVariantsSection(productId, c.variants), Boolean(c.variants));
      add("Saving specifications", () => run(saveProductSpecifications({ productId, specifications: c.specifications })), Boolean(c.specifications));
      add("Saving details", () => run(saveProductDetails({ productId, details: c.details })), Boolean(c.details));
      add("Saving usage steps", () => run(saveProductUsageSteps({ productId, usageSteps: c.usageSteps })), Boolean(c.usageSteps));
      add("Saving nutrition", () => run(saveProductNutrition({ productId, nutrition: c.nutrition })), Boolean(c.nutrition));
      add("Saving shipping", () => run(saveProductShipping({ productId, shipping: c.shipping })));
      add("Saving offer", () => run(saveProductOffer({ productId, offer: c.offer })));
      add("Saving coupon", () => run(saveProductCoupon({ productId, coupon: c.coupon })));
      add("Saving rewards", () => run(saveProductReward({ productId, reward: c.reward })));
      add("Saving return policy", () => run(saveProductReturnPolicy({ productId, returnPolicy: c.returnPolicy })));
      add("Saving warranty", () => run(saveProductWarranty({ productId, warranty: c.warranty })));
      add("Saving compliance", () => run(saveProductCompliance({ productId, compliance: c.compliance })), Boolean(c.compliance));

      let completed = 0;
      for (const step of steps) {
        setSubmitStep(step.label);
        await step.run();
        completed += 1;
        setSubmitProgress(Math.min(95, Math.round(10 + (completed / steps.length) * 80)));
      }
    },
    [buildChildSections, dispatch, saveMediaSection, saveVariantsSection]
  );

  /* =========================================================
     SAVE DRAFT / PUBLISH
  ========================================================= */

  const extractId = (a) => a?.data?.product?.id || a?.data?.id || a?.product?.id || a?.id || null;

  const handleSectionDataSave = useCallback(async (section, data) => {
    if (savingDraft || submitting || savingMedia || savingSection) {
      showToast("Wait for the current save to finish before saving this section.", "error");
      return false;
    }
    if (!currentProductId) {
      showToast("Save this product as a draft before saving individual sections.", "error");
      return false;
    }

    setSavingSection(section);
    try {
      if (section === "nutrition") {
        const childSections = buildChildSections();
        if (!childSections.nutrition) throw new Error("Nutrition information is not applicable or has no values to save.");
        await dispatch(saveProductNutrition({ productId: currentProductId, nutrition: childSections.nutrition })).unwrap();
      } else if (section === "details") {
        const childSections = buildChildSections();
        if (!childSections.details) throw new Error("Add at least one product detail before saving this section.");
        await dispatch(saveProductDetails({ productId: currentProductId, details: childSections.details })).unwrap();
      } else if (section === "offer") {
        const childSections = buildChildSections();
        await dispatch(saveProductOffer({ productId: currentProductId, offer: childSections.offer })).unwrap();
      } else if (section === "coupon") {
        if (!data?.value || typeof data.value !== "object" || Array.isArray(data.value)) {
          throw new Error("Coupon data is missing or invalid.");
        }
        const couponFields = [
          "enabled", "code", "discountType", "discount", "minimumOrderValue",
          "maximumDiscount", "startDate", "endDate", "usageLimit",
          "perUserLimit", "applicableProducts", "applicableCategories",
        ];
        const coupon = Object.fromEntries(
          couponFields
            .filter((field) => Object.prototype.hasOwnProperty.call(data.value, field))
            .map((field) => [field, data.value[field]])
        );
        for (const field of ["discount", "minimumOrderValue", "maximumDiscount", "usageLimit", "perUserLimit"]) {
          const fieldValue = coupon[field];
          if (typeof fieldValue === "string" && fieldValue.trim() !== "" && Number.isFinite(Number(fieldValue))) {
            coupon[field] = Number(fieldValue);
          }
        }
        await dispatch(saveProductCoupon({ productId: currentProductId, coupon })).unwrap();
      } else if (section === "reward") {
        if (!data?.value || typeof data.value !== "object" || Array.isArray(data.value)) {
          throw new Error("Reward data is missing or invalid.");
        }
        const rewardFields = [
          "enabled", "coinsEarned", "coinsRequiredToRedeem",
          "maximumCoinsRedeemable", "eligibilityRules",
        ];
        const reward = Object.fromEntries(
          rewardFields
            .filter((field) => Object.prototype.hasOwnProperty.call(data.value, field))
            .map((field) => [field, data.value[field]])
        );
        for (const field of ["coinsEarned", "coinsRequiredToRedeem", "maximumCoinsRedeemable"]) {
          const fieldValue = reward[field];
          if (typeof fieldValue === "string" && fieldValue.trim() !== "" && Number.isInteger(Number(fieldValue))) {
            reward[field] = Number(fieldValue);
          }
        }
        await dispatch(saveProductReward({ productId: currentProductId, reward })).unwrap();
      } else if (section === "warranty") {
        if (!data?.value || typeof data.value !== "object" || Array.isArray(data.value)) {
          throw new Error("Warranty data is missing or invalid.");
        }
        const warrantyFields = [
          "available", "duration", "type", "provider", "serviceCenter",
          "description", "conditions", "exclusions",
        ];
        const warranty = Object.fromEntries(
          warrantyFields
            .filter((field) => Object.prototype.hasOwnProperty.call(data.value, field))
            .map((field) => [field, data.value[field]])
        );
        await dispatch(saveProductWarranty({ productId: currentProductId, warranty })).unwrap();
      } else if (section === "compliance") {
        if (!data?.value || typeof data.value !== "object" || Array.isArray(data.value)) {
          throw new Error("Compliance data is missing or invalid.");
        }
        const complianceFields = [
          "bis", "isi", "ce", "rohs", "fssai", "countryOfOrigin", "manufacturer",
          "importer", "license", "regulatoryInformation", "safetyInformation", "certifications",
        ];
        const compliance = Object.fromEntries(
          complianceFields
            .filter((field) => Object.prototype.hasOwnProperty.call(data.value, field))
            .map((field) => [field, data.value[field]])
        );
        await dispatch(saveProductCompliance({ productId: currentProductId, compliance })).unwrap();
      } else if (section === "returns") {
        if (!data?.value || typeof data.value !== "object" || Array.isArray(data.value)) {
          throw new Error("Return policy data is missing or invalid.");
        }
        const returnFields = [
          "cancellationAvailable", "cancellationPolicy", "returnable", "returnWindow",
          "returnPolicy", "returnConditions", "refundMethod", "replacementAvailable",
          "refundAvailable", "refundProcessingTime", "nonReturnableConditions",
        ];
        const returnPolicy = Object.fromEntries(
          returnFields
            .filter((field) => Object.prototype.hasOwnProperty.call(data.value, field))
            .map((field) => [field, data.value[field]])
        );
        if (
          typeof returnPolicy.returnWindow === "string" &&
          returnPolicy.returnWindow.trim() !== "" &&
          Number.isInteger(Number(returnPolicy.returnWindow))
        ) {
          returnPolicy.returnWindow = Number(returnPolicy.returnWindow);
        }
        await dispatch(saveProductReturnPolicy({ productId: currentProductId, returnPolicy })).unwrap();
      } else if (section === "usageSteps") {
        const steps = Array.isArray(data?.value) ? data.value : [];
        const usageSteps = steps
          .filter((step) => hasValue(step?.title) && hasValue(step?.description))
          .map((step, index) => ({
            stepNumber: Number.isFinite(step.stepNumber) ? step.stepNumber : index + 1,
            title: String(step.title).trim(),
            description: String(step.description).trim(),
          }));
        await dispatch(saveProductUsageSteps({ productId: currentProductId, usageSteps })).unwrap();
      } else if (section === "specifications") {
        if (!Array.isArray(data?.value)) throw new Error("Specification data is missing or invalid.");
        const specifications = data.value
          .filter((spec) => hasValue(spec?.key) && hasValue(spec?.value))
          .map((spec, index) => ({
            ...(hasValue(spec.group) ? { group: String(spec.group).trim() } : {}),
            key: String(spec.key).trim(),
            value: String(spec.value).trim(),
            sortOrder: Number.isInteger(spec.sortOrder) ? spec.sortOrder : index,
          }));
        await dispatch(saveProductSpecifications({ productId: currentProductId, specifications })).unwrap();
      } else if (section === "shipping") {
        if (!data?.value || typeof data.value !== "object" || Array.isArray(data.value)) {
          throw new Error("Shipping data is missing or invalid.");
        }
        const shippingFields = [
          "shippingAvailable", "freeShipping", "codAvailable", "autoIncreaseShipDate",
          "shippingCharge", "weight", "length", "width", "height", "packageType",
          "shippingMethod", "shippingFrom", "deliveryInformation", "earliestDelivery",
          "maximumDelivery", "shippingRegions", "shippingRestrictions",
        ];
        const shipping = Object.fromEntries(
          shippingFields
            .filter((field) => Object.prototype.hasOwnProperty.call(data.value, field))
            .map((field) => [field, data.value[field]])
        );
        await dispatch(saveProductShipping({ productId: currentProductId, shipping })).unwrap();
      } else {
        throw new Error(`Saving the ${section} section separately is not supported.`);
      }
      setSavedAt(Date.now());
      const sectionLabel = {
        returns: "Return policy",
        usageSteps: "Usage steps",
        details: "Product details",
        specifications: "Product specifications",
        shipping: "Product shipping",
        coupon: "Product coupon",
      }[section] || `${section[0].toUpperCase()}${section.slice(1)}`;
      showToast(`${sectionLabel} saved.`, "success");
      return true;
    } catch (error) {
      showToast(errMsg(error, `Couldn't save ${section}. Try again.`), "error");
      return false;
    } finally {
      setSavingSection("");
    }
  }, [savingDraft, submitting, savingMedia, savingSection, currentProductId, buildChildSections, dispatch, showToast]);

  const handleVariantsSave = useCallback(async (data) => {
    if (savingDraft || submitting || savingMedia || savingSection) {
      showToast("Wait for the current save to finish before saving variants.", "error");
      return false;
    }
    if (!currentProductId) {
      showToast("Save this product as a draft before saving variants.", "error");
      return false;
    }
    if (!Array.isArray(data?.variants)) {
      showToast("Variant data is missing or invalid.", "error");
      return false;
    }

    setSavingSection("variants");
    try {
      await saveVariantsSection(currentProductId, data.variants);
      setSavedAt(Date.now());
      showToast("Product variants saved.", "success");
      return true;
    } catch (error) {
      showToast(errMsg(error, "Couldn't save product variants. Try again."), "error");
      return false;
    } finally {
      setSavingSection("");
    }
  }, [savingDraft, submitting, savingMedia, savingSection, currentProductId, saveVariantsSection, showToast]);

  const handleMediaSave = useCallback(async () => {
    if (savingDraft || submitting || savingMedia || savingSection) {
      throw new Error("Wait for the current save to finish before saving media.");
    }
    if (!currentProductId) {
      throw new Error("Save this product as a draft before saving media separately.");
    }

    setSavingMedia(true);
    try {
      const savedMedia = await saveMediaSection(currentProductId, media);
      setSavedAt(Date.now());
      return savedMedia;
    } finally {
      setSavingMedia(false);
    }
  }, [savingDraft, submitting, savingMedia, savingSection, currentProductId, saveMediaSection, media]);

  const handleSaveDraft = useCallback(async () => {
    if (savingDraft || submitting || savingMedia || savingSection) return;
    if (loadState !== "ready") return showToast("Wait for the product to finish loading before saving.", "error");

    try {
      setSavingDraft(true);
      setSubmitProgress(5);
      setSubmitStep("Saving draft");
      const productData = buildProductPayload();
      let productId = currentProductId;

      if (!productId) {
        productId = extractId(await dispatch(createProductDraft({ productData })).unwrap());
        if (!productId) throw new Error("Draft was created but no product ID was returned.");
        setCurrentProductId(productId);
        setCurrentProductStatus("DRAFT");
      } else if (currentProductStatus === "DRAFT") {
        await dispatch(updateProductDraft({ productId, productData })).unwrap();
      } else {
        await dispatch(updateProduct({ productId, productData })).unwrap();
      }

      await saveChildSections(productId);
      setSavedAt(Date.now());
      setDirty(false);
      showToast(currentProductStatus === "DRAFT" || !editing ? "Draft saved." : "Changes saved.", "success");
    } catch (e) {
      showToast(errMsg(e, "Couldn't save. Check your connection and try again."), "error");
    } finally {
      setSavingDraft(false);
      setSubmitProgress(0);
      setSubmitStep("");
    }
  }, [savingDraft, submitting, savingMedia, savingSection, loadState, buildProductPayload, currentProductId, currentProductStatus, editing, dispatch, saveChildSections, showToast]);

  const handleSubmit = useCallback(async () => {
    if (submitLock.current || submitting || savingDraft || savingMedia || savingSection) return;
    if (loadState !== "ready") return showToast("Wait for the product to finish loading before publishing.", "error");

    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) {
      setSubmitErrorMessage("");
      setWarningOpen(true);
      return;
    }

    submitLock.current = true;
    setSubmitErrorMessage("");
    try {
      setSubmitting(true);
      setSubmitProgress(5);
      setSubmitStep("Checking product information");
      const productData = buildProductPayload();
      let productId = currentProductId;
      const editingPublished = Boolean(routeProductId && currentProductStatus !== "DRAFT");

      if (!productId) {
        productId = extractId(await dispatch(createProduct({ productData, submit: false })).unwrap());
        if (!productId) throw new Error("Product was created but no product ID was returned.");
        setCurrentProductId(productId);
        setCurrentProductStatus("DRAFT");
      } else if (editingPublished) {
        await dispatch(updateProduct({ productId, productData, submit: true })).unwrap();
      } else if (routeProductId) {
        await dispatch(updateProductDraft({ productId, productData })).unwrap();
      }

      setSubmitProgress(10);
      await saveChildSections(productId);

      if (!editingPublished) {
        setSubmitStep("Submitting for review");
        setSubmitProgress(96);
        await dispatch(submitProductDraft({ productId, productData: {} })).unwrap();
      }

      setSubmitProgress(100);
      setSubmitStep("Done");
      setSavedAt(Date.now());
      setDirty(false);
      if (editingPublished) setCurrentProductStatus("PENDING");
      showToast("Published. Your product is now in review.", "success");
    } catch (e) {
      setSubmitErrorMessage(
        errMsg(e, "Couldn't publish. Your entries are safe — try again.")
      );
      setWarningOpen(true);
    } finally {
      setSubmitting(false);
      setSubmitProgress(0);
      setSubmitStep("");
      submitLock.current = false;
    }
  }, [submitting, savingDraft, savingMedia, savingSection, loadState, validate, buildProductPayload, currentProductId, currentProductStatus, routeProductId, dispatch, saveChildSections, showToast]);

  /* =========================================================
     DISCARD + SMALL HANDLERS
  ========================================================= */

  const confirmDiscard = useCallback(() => {
    setDiscardOpen(false);
    if (routeProductId) { setDirty(false); navigate(`/seller/products/${routeProductId}`); return; }
    resetForm();
    setOpenSections({ basic: true });
    setPhaseId("essentials");
    setDirection("back");
    showToast("Form cleared.", "info");
  }, [navigate, resetForm, routeProductId, showToast]);

  const askDiscard = useCallback(() => setDiscardOpen(true), []);
  const handleMediaChange = useCallback((next) => { setMedia(Array.isArray(next) ? next : []); setDirty(true); }, []);
  const handleMediaCancel = useCallback(() => {
    setMedia((current) => normalizeMedia(originalMedia.current.length ? originalMedia.current : current.filter((item) => item._serverId)));
  }, []);
  const handleVariantsChange = useCallback((next) => {
    setVariants((current) => {
      const updated = typeof next === "function" ? next(current) : next;
      return Array.isArray(updated) ? updated : [];
    });
    setDirty(true);
  }, []);
  const handleSectionSave = useCallback(({ isDraft } = {}) => (isDraft ? handleSaveDraft() : handleSubmit()), [handleSaveDraft, handleSubmit]);
  const handleBack = useCallback(() => (dirty ? setDiscardOpen(true) : navigate("/seller/products")), [dirty, navigate]);

  /* =========================================================
     DERIVED
  ========================================================= */

  const busy = submitting || savingDraft || savingMedia || Boolean(savingSection);
  const ready = completion.percent === 100;
  const issueCount = Object.keys(errors).length;
  const phaseAnim = direction === "back" ? "animate-[sjr-prev_.34s_ease-out_both]" : "animate-[sjr-next_.34s_ease-out_both]";
  const actionProps = { editing, busy, submitting, savingDraft, ready, onDraft: handleSaveDraft, onCancel: askDiscard, onSubmit: handleSubmit };

  /* loading / error screen (edit mode) */
  if (editing && loadState !== "ready") {
    return (
      <div data-sjr-studio className="grid min-h-[60vh] place-items-center bg-seller-cream px-4 py-12 text-seller-text">
        <div role={loadState === "error" ? "alert" : "status"} aria-live="polite" className="w-full max-w-lg rounded-3xl border border-seller-border bg-white p-7 text-center shadow-seller-royal sm:p-9">
          {loadState === "loading" ? (
            <>
              <Spinner className="mx-auto h-8 w-8 border-seller-navy/20 border-t-seller-navy" />
              <h1 className="mt-5 text-lg font-black text-seller-navy">Loading your product</h1>
              <p className="mt-2 text-sm text-seller-text-light">Getting everything ready so you can edit safely.</p>
            </>
          ) : (
            <>
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-seller-burgundy-50 text-xl font-black text-seller-burgundy-600">!</span>
              <h1 className="mt-5 text-lg font-black text-seller-navy">We couldn’t load this product</h1>
              <p className="mt-2 text-sm text-seller-text-secondary">{loadError}</p>
              <button type="button" onClick={() => navigate("/seller/products")} className="mt-6 min-h-11 rounded-xl bg-seller-navy px-5 text-sm font-bold text-white transition hover:bg-seller-navy-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400 focus-visible:ring-offset-2">
                Back to products
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  /* =========================================================
     RENDER
  ========================================================= */

  const phasePosition = PHASE_INDEX[phaseId];
  const phase = PHASE_BY_ID[phaseId];

  return (
    <div data-sjr-studio className="seller-product-studio min-h-screen bg-seller-cream text-seller-text selection:bg-seller-gold-200 selection:text-seller-navy">
      <TopBar dirty={dirty} savedAt={savedAt} {...actionProps} />

      <div className="mx-auto w-full max-w-[1900px] px-3 pb-[calc(9rem+env(safe-area-inset-bottom))] pt-2 sm:px-4 sm:pt-3 md:pb-10 xl:px-6 xl:pt-4">
        <ProductHeader percent={completion.percent} savedAt={savedAt} dirty={dirty} onBack={handleBack} editing={editing} />
        {issueCount > 0 && (
          <button type="button" onClick={() => setWarningOpen(true)} className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-seller-burgundy-200 bg-seller-burgundy-50 px-4 py-3 text-left animate-[sjr-in_.3s_ease-out_both] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-burgundy-300">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-seller-burgundy-500 text-[12px] font-black text-white">!</span>
            <span className="min-w-0 flex-1 text-[12px] font-bold text-seller-burgundy-800">
              {issueCount} {issueCount === 1 ? "item needs" : "items need"} your attention before publishing. <span className="underline">See list</span>
            </span>
          </button>
        )}

        <div className="mt-3 lg:mt-5">
          <PhaseTabs activeId={phaseId} stats={phaseStats} onSelect={goToPhase} />
        </div>

        <div className="mt-3 grid grid-cols-1 gap-4 lg:mt-5 xl:grid-cols-[minmax(0,1fr)_320px] xl:gap-5 2xl:grid-cols-[minmax(0,1fr)_360px] 2xl:gap-6">
          <main ref={contentRef} className="min-w-0 scroll-mt-24">
            <InlinePreview form={form} media={media} />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 xl:mt-0">
              <div className="flex items-center gap-1.5">
                {[["Expand all", true], ["Collapse all", false]].map(([label, open]) => (
                  <button key={label} type="button" onClick={() => setAllVisible(open)} className="min-h-[36px] rounded-full border border-seller-border bg-white px-3.5 text-[11px] font-black text-seller-text-secondary transition hover:border-seller-gold-300 hover:bg-seller-gold-50 hover:text-seller-gold-deep active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400">
                    {label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-bold tabular-nums text-seller-text-light">{completion.completed} of {completion.items.length} required done</span>
            </div>

            <form onSubmit={(e) => e.preventDefault()} noValidate autoComplete="off" className="mt-3 sm:mt-4">
              <div key={`${phaseId}-${direction}`} className={`space-y-3 sm:space-y-4 ${phaseAnim}`}>
                <PhaseHeader phase={phase} stat={phaseStats[phaseId] || { total: 0, done: 0, errors: 0 }} />

                {visibleIds.map((sectionId, index) => {
                  const section = SECTION_BY_ID[sectionId];
                  return (
                    <SectionCard
                      key={sectionId}
                      section={section}
                      index={index}
                      open={Boolean(openSections[sectionId])}
                      onToggle={() => toggleSection(sectionId)}
                      errorCount={errorCounts[sectionId] || 0}
                      done={Boolean(completion.done[sectionId])}
                    >
                      <div className="product-form-fields">
                        <SectionRenderer
                          section={section} form={form} media={media} variants={variants} set={set} errors={errors}
                          showAllErrors={warningOpen}
                          categories={rootCategories.length > 0 ? rootCategories : allCategories} categoryLoading={categoryLoading}
                          subcategories={subcategories} subcategoryLoading={subcategoryLoading}
                          subSubcategories={subSubcategories} subSubcategoryLoading={subSubcategoryLoading}
                          units={units} unitsLoading={unitsLoading} onCreateUnit={handleCreateUnit}
                          onCreateCategory={onCreateCategory} onCreateSubcategory={onCreateSubcategory} onCreateSubSubcategory={onCreateSubSubcategory}
                          onCategoryChange={handleCategoryChange} onSubcategoryChange={handleSubcategoryChange}
                          onMediaChange={handleMediaChange} onVariantsChange={handleVariantsChange}
                          onMediaSave={handleMediaSave} onMediaCancel={handleMediaCancel} savingMedia={savingMedia}
                          onSectionDataSave={handleSectionDataSave}
                          onVariantsSave={handleVariantsSave}
                          onSectionSave={handleSectionSave} onSectionCancel={askDiscard}
                          onSellerSave={handleSellerSave}
                          onSellerCancel={handleSellerCancel}
                          onSellerReset={handleSellerCancel}
                          savingSeller={sellerProfileBusy}
                          dirty={dirty} saving={busy || createCategoryLoading}
                          savingMode={submitting ? "submit" : savingDraft ? "draft" : null}
                        />
                      </div>
                    </SectionCard>
                  );
                })}

                <div className="flex items-center justify-between gap-2 pt-1">
                  {phasePosition > 0 ? (
                    <button type="button" onClick={() => goToPhase(PHASES[phasePosition - 1].id, "back")} className="min-h-[46px] rounded-xl border border-seller-border-medium bg-white px-4 text-[12px] font-black text-seller-text-secondary transition hover:bg-seller-surface-hover active:scale-[.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400">
                      ← Back
                    </button>
                  ) : <span />}
                  {phasePosition < PHASES.length - 1 ? (
                    <button type="button" onClick={() => goToPhase(PHASES[phasePosition + 1].id, "next")} className="group inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-seller-gold-600/30 bg-gradient-to-br from-seller-gold-400 to-seller-gold-600 px-5 text-[12px] font-black text-seller-navy-deep shadow-seller-gold transition-all hover:-translate-y-0.5 active:translate-y-0 active:scale-[.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-500 focus-visible:ring-offset-2">
                      Next: {PHASES[phasePosition + 1].label}
                      <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">→</span>
                    </button>
                  ) : (
                    <button type="button" onClick={handleSubmit} disabled={busy} className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-seller-gold-600/30 bg-gradient-to-br from-seller-gold-400 to-seller-gold-600 px-5 text-[12px] font-black text-seller-navy-deep shadow-seller-gold transition-all hover:-translate-y-0.5 active:scale-[.98] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-500 focus-visible:ring-offset-2">
                      {ready ? "✓" : "→"} Publish product
                    </button>
                  )}
                </div>
              </div>
            </form>
          </main>

          <SidePanel
            editing={editing} percent={completion.percent} items={completion.items} errors={errors}
            form={form} media={media} savedAt={savedAt} dirty={dirty} onJump={jumpTo}
            actions={
              <>
                <button
                  type="button" onClick={handleSubmit} disabled={busy} aria-busy={submitting || undefined}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-seller-gold-600/30 bg-gradient-to-br from-seller-gold-400 to-seller-gold-600 px-4 text-[12px] font-black text-seller-navy-deep shadow-seller-gold transition-all hover:-translate-y-0.5 hover:shadow-seller-gold-lg active:translate-y-0 active:scale-[.98] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-500 focus-visible:ring-offset-2"
                >
                  {submitting ? <Spinner className="h-4 w-4 border-seller-navy-deep/20 border-t-seller-navy-deep" /> : <span aria-hidden="true">{ready ? "✓" : "→"}</span>}
                  {submitting ? "Publishing…" : "Publish product"}
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={handleSaveDraft} disabled={busy} className="min-h-[44px] rounded-xl border border-seller-navy/15 bg-seller-navy-soft text-[11px] font-black text-seller-navy transition hover:bg-seller-navy-pale active:scale-[.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-navy-light">
                    {savingDraft ? "Saving…" : editing ? "Save changes" : "Save draft"}
                  </button>
                  <button type="button" onClick={askDiscard} disabled={busy} className="min-h-[44px] rounded-xl border border-seller-border-medium bg-white text-[11px] font-black text-seller-text-secondary transition hover:border-seller-burgundy-200 hover:bg-seller-burgundy-50 hover:text-seller-burgundy-600 active:scale-[.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-burgundy-300">
                    Cancel
                  </button>
                </div>
              </>
            }
          />
        </div>
      </div>

      <MobileDock dirty={dirty} savedAt={savedAt} percent={completion.percent} {...actionProps} />

      <WarningPopup
        open={warningOpen && (issueCount > 0 || Boolean(submitErrorMessage))}
        tone="warning"
        title={
          issueCount > 0
            ? issueCount === 1
              ? "1 thing needs fixing"
              : `${issueCount} things need fixing`
            : "Couldn't publish product"
        }
        description={
          issueCount > 0
            ? "Select an issue to go to its field and fix it."
            : "Your entries are safe. Review this message and try again."
        }
        items={[
          ...Object.entries(errors).map(([field, detail]) => ({
            label:
              VALIDATION_LABELS[field] ||
              field.split(".").pop().replace(/([a-z0-9])([A-Z])/g, "$1 $2"),
            detail,
            path: field,
          })),
          ...(submitErrorMessage
            ? [{ label: "Submission message", detail: submitErrorMessage }]
            : []),
        ]}
        onItemClick={(item) => {
          if (!item.path) return;
          setWarningOpen(false);
          const [sectionId] = item.path.split(".");
          jumpTo(sectionId, item.path);
        }}
        confirmLabel="Got it"
        cancelLabel={null}
        onClose={() => {
          setWarningOpen(false);
          setSubmitErrorMessage("");
        }}
        onConfirm={() => {
          setWarningOpen(false);
          setSubmitErrorMessage("");
          const path = Object.keys(errors)[0];
          if (path) jumpTo(path.split(".")[0], path);
        }}
      />

      <WarningPopup
        open={discardOpen}
        tone="danger"
        title={editing ? "Discard your changes?" : "Discard this product?"}
        description={editing ? "Your unsaved edits will be lost and you’ll return to the product page." : "Everything you’ve entered will be cleared. This can’t be undone."}
        confirmLabel={editing ? "Discard changes" : "Discard"}
        cancelLabel="Keep editing"
        onClose={() => setDiscardOpen(false)}
        onConfirm={confirmDiscard}
      />

      <SavingOverlay submitting={submitting} percent={submitProgress} step={submitStep} />
      <Toast toast={toast} />
    </div>
  );
}