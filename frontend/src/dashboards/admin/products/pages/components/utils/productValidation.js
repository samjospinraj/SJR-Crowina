/* =========================================================
   src/dashboards/seller/products/pages/components/utils/productValidation.js
   Single source of truth — mirrors backend Sequelize models
   ---------------------------------------------------------
   FIXES IN THIS REVISION
   ---------------------------------------------------------
   • isBlank() treats whitespace-only strings as blank.
   • isUrl() rejects protocol-relative URLs (//host/...).
   • Dates are compared as UTC timestamps, not strings.
   • variantWeight uses a NUMERIC range (grams).
   • couponDiscountType, couponStart, couponEnd are REQUIRED
     when the coupon is enabled.
   • Percentage coupons are range-checked against
     { min: 0.01, max: 100 }.
   • returnUntil removed from required fields — the backend
     no longer accepts it.
   • foodCategory removed from nutrition validation.
   • nutrition reads vegType (falling back to dietType) and
     nutritionData (falling back to nutrition[]).
   • ✅ Nutrition FSSAI uses LIMITS.fssaiLicense (min 2),
     NOT LIMITS.fssaiProduct (min 5).
   • compliance.certifications accepts BOTH string[] and
     { name, number }[] shapes.
   • warranty.serviceCenter is required when warranty.available.
   • refundProcessingTime is required when refundAvailable.
   • Discount cross-check relaxed: only fires when the user
     has explicitly entered a discount AND it disagrees with
     the derived discount by > 1%.
   • scopeErrors trims the trailing dot from the prefix.
   • Section shape guards: every sub-section is coerced to a
     plain object.
========================================================= */

/* =========================================================
   ENUM WHITELISTS (pre-computed for O(1) lookup)
========================================================= */

const PRODUCT_TYPE_ENUMS = new Set([
  "FOOD_DAIRY", "GROCERY", "ELECTRONICS", "MOBILES", "FASHION",
  "FURNITURE", "BEAUTY", "SPORTS", "AUTOMOTIVE", "BOOKS",
  "TOYS", "JEWELLERY", "PET", "GARDEN", "DIGITAL", "GENERAL",
]);

const OFFER_TYPE_ENUMS  = new Set(["FLAT", "PERCENTAGE"]);
const COUPON_TYPE_ENUMS = new Set(["FLAT", "PERCENTAGE"]);
const VARIANT_STATUSES  = new Set(["ACTIVE", "INACTIVE", "DRAFT"]);
const VEG_TYPE_ENUMS    = new Set(["VEG", "NON_VEG", "EGG", "NOT_APPLICABLE"]);

const REFUND_METHOD_ENUMS = new Set([
  "ORIGINAL_PAYMENT", "BANK_TRANSFER", "UPI", "NEFT", "IMPS", "RTGS",
  "WALLET", "STORE_CREDIT", "REPLACEMENT", "CASH", "CHEQUE", "OTHER",
]);

/* =========================================================
   LIMITS — mirror backend models EXACTLY
========================================================= */

export const LIMITS = Object.freeze({
  /* PRODUCT (basic) */
  name:            { min: 2,     max: 180 },
  productType:     { min: 2,     max: 40  },
  brand:           { min: 2,     max: 120 },
  sku:             { min: 2,     max: 100 },
  badge:           { min: 2,     max: 60  },
  manufacturer:    { min: 2,     max: 180 },
  countryOfOrigin: { min: 2,     max: 100 },
  seller:          { min: 0,     max: 150 },

  price:           { min: 0.01,  max: 9_999_999_999.99 },
  oldPrice:        { min: 0.01,  max: 9_999_999_999.99 },
  discount:        { min: 0,     max: 100 },
  gst:             { min: 0,     max: 100 },
  stock:           { min: 0,     max: 1_000_000_000 },
  lowStockAlert:   { min: 0,     max: 1_000_000_000 },
  minOrderQty:     { min: 1,     max: 10 },

  subDescription:  { min: 5,     max: 500 },
  description:     { min: 20,    max: 10_000 },

  unit:            { min: 1,     max: 40 },

  batchNumber:     { min: 1,     max: 100 },
  fssaiProduct:    { min: 5,     max: 100 },
  fssai:           { min: 5,     max: 100 },

  tags:            { count: 20,  itemMax: 40 },

  /* SELLER */
  storeName:       { min: 2,     max: 120 },
  rating:          { min: 0,     max: 5   },
  location:        { min: 2,     max: 100 },
  responseRate:    { min: 0,     max: 100 },
  responseTime:    { min: 2,     max: 60  },
  support:         { min: 5,     max: 200 },

  /* DETAILS */
  ingredients:          { min: 2, max: 10_000 },
  benefits:             { min: 2, max: 10_000 },
  usage:                { min: 2, max: 10_000 },
  careInstructions:     { min: 2, max: 10_000 },
  safety:               { min: 2, max: 10_000 },
  inBox:                { min: 2, max: 10_000 },

  highlights:           { min: 2, max: 10_000 },
  features:             { min: 2, max: 10_000 },
  materials:            { min: 2, max: 10_000 },
  importantInformation: { min: 2, max: 10_000 },

  usageStepTitle:       { min: 2, max: 150 },
  usageStepDesc:        { min: 5, max: 5000 },

  /* VARIANTS */
  variantsCount:   { max: 100 },
  variantName:     { min: 2,    max: 120 },
  variantSku:      { min: 2,    max: 100 },
  variantPrice:    { min: 0.01, max: 9_999_999_999.99 },
  variantStock:    { min: 0,    max: 1_000_000_000 },
  variantOldPrice: { min: 0.01, max: 9_999_999_999.99 },
  variantUnit:     { min: 1,    max: 40 },
  variantColor:    { min: 2,    max: 80 },
  variantSize:     { min: 1,    max: 80 },
  variantMaterial: { min: 2,    max: 100 },

  /* ✅ Weight is NUMERIC (grams), not string length. */
  variantWeight:   { min: 0,    max: 1_000_000 },

  variantImage:    { min: 1,    max: 1000 },

  /* SPECIFICATIONS */
  specsCount:      { max: 100 },
  specKey:         { min: 2,  max: 120 },
  specValue:       { min: 1,  max: 5000 },
  specGroup:       { min: 2,  max: 100 },

  /* NUTRITION */
  nutritionLabel:  { min: 1,  max: 100 },
  nutritionValue:  { min: 1,  max: 100 },
  /* Kept for backward-compat only — backend removed foodCategory. */
  foodCategory:    { min: 0,  max: 100 },
  allergens:       { min: 2,  max: 5000 },
  servingSize:     { min: 1,  max: 100 },
  netQuantity:     { min: 1,  max: 100 },
  batchNumberNut:  { min: 2,  max: 100 },
  /* ✅ nutrition-specific FSSAI min is 2, not 5. */
  fssaiLicense:    { min: 2,  max: 100 },
  storage:         { min: 2,  max: 5000 },

  /* OFFERS */
  offerTitle:      { min: 2,    max: 180 },
  offerValue:      { min: 0.01, max: 9_999_999_999.99 },
  offerValuePct:   { min: 0.01, max: 100 },
  offerMinQty:     { min: 1,    max: 1_000_000 },
  offerMaxDisc:    { min: 0.01, max: 9_999_999_999.99 },
  offerUsageLimit: { min: 1,    max: 1_000_000 },

  /* COUPON */
  couponCode:      { min: 3,    max: 80 },
  couponMinOrder:  { min: 0,    max: 9_999_999_999.99 },
  couponDiscount:  { min: 0.01, max: 9_999_999_999.99 },
  couponDiscountPct: { min: 0.01, max: 100 },
  couponMax:       { min: 0.01, max: 9_999_999_999.99 },
  couponUsageLimit:{ min: 1,    max: 1_000_000 },
  couponPerUser:   { min: 1,    max: 1000 },

  /* REWARD COINS */
  coinsEarned:     { min: 0,  max: 1_000_000_000 },
  coinsRequired:   { min: 0,  max: 1_000_000_000 },
  coinsMaxRedeem:  { min: 0,  max: 1_000_000_000 },

  /* SHIPPING */
  shipCharge:      { min: 0,     max: 9_999_999_999.99 },
  shippingMethod:  { min: 2,     max: 100 },
  shippingShipFrom:{ min: 2,     max: 180 },
  shippingInfo:    { min: 2,     max: 5000 },

  shippingEarliest:{ min: 0,     max: 100 },
  shippingMaximum: { min: 0,     max: 100 },

  shipWeight:      { min: 0.001, max: 1_000_000 },
  shipLength:      { min: 0.1,   max: 100_000 },
  shipWidth:       { min: 0.1,   max: 100_000 },
  shipHeight:      { min: 0.1,   max: 100_000 },
  packageType:     { min: 2,     max: 100 },
  deliveryTime:    { min: 2,     max: 200 },
  shippingRegions: { min: 2,     max: 1000 },
  shippingRestrict:{ min: 2,     max: 2000 },

  /* RETURNS */
  cancelPolicy:    { min: 2,  max: 5000 },
  returnPolicy:    { min: 2,  max: 5000 },
  returnConditions:{ min: 2,  max: 5000 },
  nonReturnable:   { min: 2,  max: 5000 },
  refundMethod:    { min: 2,  max: 100 },
  refundTime:      { min: 2,  max: 200 },
  /* Kept for backward-compat only — backend removed returnUntil. */
  returnUntil:     { min: 0,  max: 100 },

  /* WARRANTY */
  warrantyDuration:   { min: 2,  max: 100 },
  warrantyType:       { min: 2,  max: 100 },
  warrantyProvider:   { min: 2,  max: 100 },
  warrantyDescription:{ min: 2,  max: 5000 },
  warrantyConditions: { min: 2,  max: 5000 },
  warrantyExclusions: { min: 2,  max: 5000 },
  warrantyService:    { min: 2,  max: 500 },

  /* COMPLIANCE */
  certificationsCount: { max: 20 },
  certificationName:   { min: 2, max: 100 },
  certificationNumber: { min: 2, max: 100 },
  complianceFieldValue:{ min: 2, max: 120 },
  complianceCountry:   { min: 2, max: 100 },
  complianceImporter:  { min: 2, max: 180 },
  complianceLicense:   { min: 2, max: 120 },
  complianceRegulatory:{ min: 2, max: 5000 },
  complianceSafety:    { min: 2, max: 5000 },
});

/* =========================================================
   FALLBACK LIMITS + readLimit()
========================================================= */

export const FALLBACK_LIMITS = Object.freeze({
  min: 0,
  max: 9999,
});

/** Safely resolve a limit group; always returns { min, max }. */
export function readLimit(group) {
  if (!group) return FALLBACK_LIMITS;
  const src = LIMITS[group];
  if (!src || typeof src !== "object") return FALLBACK_LIMITS;
  return {
    min: typeof src.min === "number" ? src.min : FALLBACK_LIMITS.min,
    max: typeof src.max === "number" ? src.max : FALLBACK_LIMITS.max,
    ...(typeof src.count === "number" ? { count: src.count } : null),
    ...(typeof src.itemMax === "number" ? { itemMax: src.itemMax } : null),
  };
}

/** Returns true if a limits group exists. */
export function hasLimit(group) {
  return Boolean(LIMITS[group] && typeof LIMITS[group] === "object");
}

/** List of all limit group names. */
export const LIMIT_GROUPS = Object.freeze(Object.keys(LIMITS));

/* =========================================================
   MEDIA LIMITS
========================================================= */

export const MEDIA_LIMITS = Object.freeze({
  mainImage: 1,
  gallery:   5,
  videos:    5,
  total:     16,
  imageMB:   5,
  videoMB:   50,
});

/* =========================================================
   INTERNAL HELPERS
========================================================= */

/* ✅ whitespace-only strings are blank */
const isBlank = (v) => {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  return false;
};

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

/* Coerce a sub-section into a plain object. */
const asObject = (v) => (isPlainObject(v) ? v : {});

const toNum = (v) => {
  if (isBlank(v)) return NaN;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
};

/* ✅ rejects protocol-relative URLs (//host/...) */
const isUrl = (v) => {
  if (typeof v !== "string") return false;
  const s = v.trim();
  if (!s) return false;
  if (/^https?:\/\/[^\s]+$/i.test(s)) return true;
  if (s.startsWith("/") && !s.startsWith("//")) {
    return /^\/[^\s\\][^\s\\]*$/.test(s);
  }
  return false;
};

/* ✅ strict date-only parser → UTC timestamp (ms) */
const toDateTimestamp = (v) => {
  if (typeof v !== "string") {
    if (v instanceof Date) return Number.isFinite(v.getTime()) ? v.getTime() : NaN;
    return NaN;
  }
  const s = v.trim();
  if (!s) return NaN;

  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) {
    const t = Date.parse(s);
    return Number.isFinite(t) ? t : NaN;
  }
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return NaN;
  }
  return d.getTime();
};

const push = (errors, list, path, section, label, message) => {
  if (errors[path]) return;
  errors[path] = message;
  list.push({ path, section, label, message });
};

const rangeCheck = (errors, list, path, section, label, value, rule) => {
  if (isBlank(value) || !rule) return;
  const text = String(value).trim();

  if (rule.min != null && text.length < rule.min) {
    push(errors, list, path, section, label,
      `Minimum ${rule.min} characters required`);
    return;
  }
  if (rule.max != null && text.length > rule.max) {
    push(errors, list, path, section, label,
      `Maximum ${rule.max} characters allowed`);
  }
};

const numberCheck = (errors, list, path, section, label, value, rule) => {
  if (isBlank(value) || !rule) return;
  const n = toNum(value);

  if (Number.isNaN(n)) {
    push(errors, list, path, section, label, "Must be a valid number");
    return;
  }
  if (rule.min != null && n < rule.min) {
    push(errors, list, path, section, label, `Minimum value is ${rule.min}`);
    return;
  }
  if (rule.max != null && n > rule.max) {
    push(errors, list, path, section, label, `Maximum value is ${rule.max}`);
  }
};

const integerCheck = (errors, list, path, section, label, value, rule) => {
  if (isBlank(value)) return;
  const n = toNum(value);
  if (Number.isNaN(n)) {
    push(errors, list, path, section, label, "Must be a valid number");
    return;
  }
  if (!Number.isInteger(n)) {
    push(errors, list, path, section, label, "Must be an integer");
    return;
  }
  numberCheck(errors, list, path, section, label, n, rule);
};

/* ✅ robust weight check — accepts a number, or a string like
   "500", "500 g", "1.5 kg" (converts kg → g). */
const weightCheck = (errors, list, path, section, label, value, rule) => {
  if (isBlank(value) || !rule) return;

  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) {
      push(errors, list, path, section, label, "Must be a valid weight");
      return;
    }
    if (rule.min != null && value < rule.min) {
      push(errors, list, path, section, label, `Minimum value is ${rule.min}`);
      return;
    }
    if (rule.max != null && value > rule.max) {
      push(errors, list, path, section, label, `Maximum value is ${rule.max}`);
    }
    return;
  }

  if (typeof value !== "string") {
    push(errors, list, path, section, label, "Must be a valid weight");
    return;
  }

  const s = value.trim();
  if (!s) return;

  if (/^\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    numberCheck(errors, list, path, section, label, n, rule);
    return;
  }

  const m = /^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)$/.exec(s);
  if (!m) {
    push(errors, list, path, section, label, "Must be a valid weight");
    return;
  }

  const n = Number(m[1]);
  const unit = m[2].toLowerCase();

  let grams = n;
  if (["kg", "kgs", "kilogram", "kilograms"].includes(unit)) grams = n * 1000;
  else if (["mg", "milligram", "milligrams"].includes(unit)) grams = n / 1000;
  else if (["g", "gm", "gms", "gram", "grams"].includes(unit)) grams = n;
  else {
    push(errors, list, path, section, label, "Unsupported weight unit");
    return;
  }

  if (rule.min != null && grams < rule.min) {
    push(errors, list, path, section, label, `Minimum value is ${rule.min}g`);
    return;
  }
  if (rule.max != null && grams > rule.max) {
    push(errors, list, path, section, label, `Maximum value is ${rule.max}g`);
  }
};

/* =========================================================
   MAIN VALIDATOR
========================================================= */

export function validateProduct({ form, media } = {}) {
  const errors = {};
  const list = [];

  /* Guard against partially-loaded form */
  const safeForm = asObject(form);
  const safeMedia = asObject(media);

  const b          = asObject(safeForm.basic);
  const details    = asObject(safeForm.details);
  const specs      = asObject(safeForm.specs);
  const nutrition  = asObject(safeForm.nutrition);
  const seller     = asObject(safeForm.seller);
  const shipping   = asObject(safeForm.shipping);
  const offers     = asObject(safeForm.offers);
  const returnsSec = asObject(safeForm.returns);
  const warranty   = asObject(safeForm.warranty);
  const compliance = asObject(safeForm.compliance);
  const variants   = Array.isArray(safeForm.variants) ? safeForm.variants : [];

  /* =======================================================
     REQUIRED (*) FIELDS
  ======================================================= */
  const required = [
    ["basic.name",        "basic", "Product Name",       b.name,        "Product name is required"],
    ["basic.productType", "basic", "Product Type",       b.productType, "Select a product type"],
    ["basic.category",    "basic", "Category",           b.category,    "Select a category"],
    ["basic.price",       "basic", "Price",              b.price,       "Price is required"],
    ["basic.stock",       "basic", "Stock Quantity",     b.stock,       "Stock quantity is required"],
    ["basic.unit",        "basic", "Unit / Measurement", b.unit,        "Select a unit of measurement"],
    ["basic.description", "basic", "Main Description",   b.description, "Main description is required"],
  ];
  for (const [path, section, label, value, message] of required) {
    if (isBlank(value)) push(errors, list, path, section, label, message);
  }

  /* Main Image * */
  if (isBlank(safeMedia.mainImage?.src)) {
    push(errors, list, "media.mainImage", "media", "Main Image",
      "Main product image is required");
  }

  /* =======================================================
     PRODUCT TYPE ENUM
  ======================================================= */
  if (!isBlank(b.productType) &&
      !PRODUCT_TYPE_ENUMS.has(String(b.productType).trim().toUpperCase())) {
    push(errors, list, "basic.productType", "basic", "Product Type",
      "Invalid product type selected");
  }

  /* =======================================================
     UNIT
  ======================================================= */
  if (!isBlank(b.unit)) {
    const u = String(b.unit).trim().toUpperCase();
    rangeCheck(errors, list, "basic.unit", "basic", "Unit", u, LIMITS.unit);
    if (!/^[A-Z0-9][A-Z0-9 ._/-]*$/.test(u)) {
      push(errors, list, "basic.unit", "basic", "Unit",
        "Unit contains invalid characters");
    }
  }

  /* =======================================================
     STRING RANGES
  ======================================================= */
  rangeCheck(errors, list, "basic.name",            "basic", "Product Name",     b.name,             LIMITS.name);
  rangeCheck(errors, list, "basic.brand",           "basic", "Brand",            b.brand,            LIMITS.brand);
  rangeCheck(errors, list, "basic.sku",             "basic", "SKU",              b.sku,              LIMITS.sku);
  rangeCheck(errors, list, "basic.badge",           "basic", "Badge",            b.badge,            LIMITS.badge);
  rangeCheck(errors, list, "basic.manufacturer",    "basic", "Manufacturer",     b.manufacturer,     LIMITS.manufacturer);
  rangeCheck(errors, list, "basic.countryOfOrigin", "basic", "Country",          b.countryOfOrigin,  LIMITS.countryOfOrigin);
  rangeCheck(errors, list, "basic.subDescription",  "basic", "Sub Description",  b.subDescription,   LIMITS.subDescription);
  rangeCheck(errors, list, "basic.description",     "basic", "Main Description", b.description,      LIMITS.description);
  rangeCheck(errors, list, "basic.batchNumber",     "basic", "Batch Number",     b.batchNumber,      LIMITS.batchNumber);
  rangeCheck(errors, list, "basic.fssai",           "basic", "FSSAI License",    b.fssai,            LIMITS.fssaiProduct);

  if (!isBlank(b.sku) && !/^[A-Z0-9_-]+$/i.test(String(b.sku).trim())) {
    push(errors, list, "basic.sku", "basic", "SKU",
      "SKU may only contain letters, numbers, hyphens and underscores");
  }

  /* =======================================================
     NUMBER RANGES
  ======================================================= */
  numberCheck (errors, list, "basic.price",         "basic", "Price",             b.price,         LIMITS.price);
  numberCheck (errors, list, "basic.oldPrice",      "basic", "Old Price",         b.oldPrice,      LIMITS.oldPrice);
  numberCheck (errors, list, "basic.discount",      "basic", "Discount %",        b.discount,      LIMITS.discount);
  numberCheck (errors, list, "basic.gst",           "basic", "GST / Tax",         b.gst,           LIMITS.gst);
  integerCheck(errors, list, "basic.stock",         "basic", "Stock Quantity",    b.stock,         LIMITS.stock);
  integerCheck(errors, list, "basic.lowStockAlert", "basic", "Low Stock Alert",   b.lowStockAlert, LIMITS.lowStockAlert);
  integerCheck(errors, list, "basic.minOrderQty",   "basic", "Minimum Order Qty", b.minOrderQty,   LIMITS.minOrderQty);

  /* =======================================================
     CROSS-FIELD RULES
  ======================================================= */
  const price         = toNum(b.price);
  const oldPrice      = toNum(b.oldPrice);
  const discount      = toNum(b.discount);
  const stock         = toNum(b.stock);
  const lowStockAlert = toNum(b.lowStockAlert);
  const minOrderQty   = toNum(b.minOrderQty);

  if (!Number.isNaN(price) && !Number.isNaN(oldPrice) && oldPrice > 0 && oldPrice < price) {
    push(errors, list, "basic.oldPrice", "basic", "Old Price",
      "Old price must be greater than or equal to the selling price");
  }

  if (
    !Number.isNaN(price) &&
    !Number.isNaN(oldPrice) &&
    !Number.isNaN(discount) &&
    discount > 0 &&
    oldPrice > 0 &&
    oldPrice > price
  ) {
    const derived = ((oldPrice - price) / oldPrice) * 100;
    if (Math.abs(derived - discount) > 1) {
      push(errors, list, "basic.discount", "basic", "Discount %",
        "Discount does not match the current and old price");
    }
  }

  if (!Number.isNaN(discount) && discount > 0 && (isBlank(b.oldPrice) || Number.isNaN(oldPrice))) {
    push(errors, list, "basic.oldPrice", "basic", "Old Price",
      "Old price is required when a discount is set");
  }

  if (!Number.isNaN(stock) && !Number.isNaN(lowStockAlert) && lowStockAlert > stock) {
    push(errors, list, "basic.lowStockAlert", "basic", "Low Stock Alert",
      "Low stock alert cannot be greater than stock quantity");
  }
  if (!Number.isNaN(stock) && !Number.isNaN(minOrderQty) && minOrderQty > stock) {
    push(errors, list, "basic.minOrderQty", "basic", "Minimum Order Qty",
      "Minimum order quantity cannot exceed available stock");
  }

  /* =======================================================
     TAGS
  ======================================================= */
  if (Array.isArray(b.tags)) {
    if (b.tags.length > LIMITS.tags.count) {
      push(errors, list, "basic.tags", "basic", "Tags",
        `Maximum ${LIMITS.tags.count} tags allowed`);
    }
    b.tags.forEach((tag, i) => {
      const t = String(tag ?? "").trim();
      if (!t) {
        push(errors, list, `basic.tags.${i}`, "basic", `Tag ${i + 1}`,
          "Empty tags are not allowed");
      } else if (t.length > LIMITS.tags.itemMax) {
        push(errors, list, `basic.tags.${i}`, "basic", `Tag ${i + 1}`,
          `Maximum ${LIMITS.tags.itemMax} characters per tag`);
      }
    });
  }

  /* =======================================================
     DATES (strict, UTC-based)
  ======================================================= */
  const todayUtc = (() => {
    const now = new Date();
    return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  })();

  const mfgTs    = toDateTimestamp(b.manufacturingDate);
  const expTs    = toDateTimestamp(b.expiryDate);
  const returnTs = toDateTimestamp(b.returnUntil);

  if (!Number.isNaN(mfgTs) && !Number.isNaN(expTs) && expTs <= mfgTs) {
    push(errors, list, "basic.expiryDate", "basic", "Best Before / Expiry",
      "Expiry must be after the manufacturing date");
  }
  if (!Number.isNaN(mfgTs) && mfgTs > todayUtc) {
    push(errors, list, "basic.manufacturingDate", "basic", "Manufacturing Date",
      "Manufacturing date cannot be in the future");
  }
  if (!Number.isNaN(returnTs) && !Number.isNaN(expTs) && returnTs > expTs) {
    push(errors, list, "basic.returnUntil", "basic", "Return Until",
      "Return date cannot be after the expiry date");
  }

  /* =======================================================
     MEDIA
  ======================================================= */
  const galleryArr   = Array.isArray(safeMedia.gallery) ? safeMedia.gallery : [];
  const videosArr    = Array.isArray(safeMedia.videos)  ? safeMedia.videos  : [];
  const galleryCount = galleryArr.length;
  const videoCount   = videosArr.length;
  const mainCount    = safeMedia.mainImage?.src ? 1 : 0;

  if (galleryCount > MEDIA_LIMITS.gallery) {
    push(errors, list, "media.gallery", "media", "Gallery Images",
      `Maximum ${MEDIA_LIMITS.gallery} gallery images allowed`);
  }
  if (videoCount > MEDIA_LIMITS.videos) {
    push(errors, list, "media.videos", "media", "Product Videos",
      `Maximum ${MEDIA_LIMITS.videos} videos allowed`);
  }
  if (mainCount + galleryCount + videoCount > MEDIA_LIMITS.total) {
    push(errors, list, "media.total", "media", "Total Media",
      `Maximum ${MEDIA_LIMITS.total} media items allowed`);
  }

  videosArr.forEach((video, index) => {
    if (video?.url && !isUrl(video.url)) {
      push(errors, list, `media.videos.${index}.url`, "media", `Video ${index + 1}`,
        "Enter a valid video URL");
    }
    if (video?.thumbnail && !isUrl(video.thumbnail)) {
      push(errors, list, `media.videos.${index}.thumbnail`, "media",
        `Video ${index + 1} Thumbnail`, "Enter a valid thumbnail URL");
    }
  });

  /* =======================================================
     DETAILS
  ======================================================= */
  rangeCheck(errors, list, "details.ingredients",      "details", "Ingredients",       details.ingredients,      LIMITS.ingredients);
  rangeCheck(errors, list, "details.benefits",         "details", "Benefits",          details.benefits,         LIMITS.benefits);
  rangeCheck(errors, list, "details.usage",            "details", "Usage",             details.usage,            LIMITS.usage);
  rangeCheck(errors, list, "details.careInstructions", "details", "Care Instructions", details.careInstructions, LIMITS.careInstructions);
  rangeCheck(errors, list, "details.safety",           "details", "Safety",            details.safety,           LIMITS.safety);
  rangeCheck(errors, list, "details.inBox",            "details", "In The Box",        details.inBox,            LIMITS.inBox);
  rangeCheck(errors, list, "details.highlights",       "details", "Highlights",        details.highlights,       LIMITS.highlights);
  rangeCheck(errors, list, "details.features",         "details", "Features",          details.features,         LIMITS.features);
  rangeCheck(errors, list, "details.materials",        "details", "Materials",         details.materials,        LIMITS.materials);
  rangeCheck(errors, list, "details.importantInformation", "details", "Important Information",
    details.importantInformation, LIMITS.importantInformation);

  (Array.isArray(details.usageSteps) ? details.usageSteps : []).forEach((step, i) => {
    const val = String(step?.value || "").trim();
    if (!val) return;
    if (val.length < LIMITS.usageStepTitle.min) {
      push(errors, list, `details.usageSteps.${i}`, "details", `Step ${i + 1}`,
        `Minimum ${LIMITS.usageStepTitle.min} characters required`);
    } else if (val.length > LIMITS.usageStepDesc.max) {
      push(errors, list, `details.usageSteps.${i}`, "details", `Step ${i + 1}`,
        `Maximum ${LIMITS.usageStepDesc.max} characters allowed`);
    }
  });

  /* =======================================================
     VARIANTS
  ======================================================= */
  if (variants.length > LIMITS.variantsCount.max) {
    push(errors, list, "variants", "variants", "Variants",
      `Maximum ${LIMITS.variantsCount.max} variants allowed`);
  }

  const seenVariantSku = new Set();

  variants.forEach((variant, index) => {
    const base = `variants.${index}`;
    const v = asObject(variant);

    const hasAny = Object.entries(v).some(
      ([k, val]) => k !== "id" && !isBlank(val)
    );
    if (!hasAny) return;

    if (isBlank(v.name)) {
      push(errors, list, `${base}.name`, "variants", `Variant ${index + 1} Name`,
        "Variant name is required");
    } else {
      rangeCheck(errors, list, `${base}.name`, "variants",
        `Variant ${index + 1} Name`, v.name, LIMITS.variantName);
    }

    if (isBlank(v.sku)) {
      push(errors, list, `${base}.sku`, "variants", `Variant ${index + 1} SKU`,
        "Variant SKU is required");
    } else {
      const sku = String(v.sku).trim().toUpperCase();
      rangeCheck(errors, list, `${base}.sku`, "variants",
        `Variant ${index + 1} SKU`, sku, LIMITS.variantSku);
      if (!/^[A-Z0-9_-]+$/i.test(sku)) {
        push(errors, list, `${base}.sku`, "variants", `Variant ${index + 1} SKU`,
          "SKU may only contain letters, numbers, hyphens and underscores");
      } else if (seenVariantSku.has(sku)) {
        push(errors, list, `${base}.sku`, "variants", `Variant ${index + 1} SKU`,
          "Duplicate variant SKU");
      } else {
        seenVariantSku.add(sku);
      }
    }

    if (isBlank(v.price)) {
      push(errors, list, `${base}.price`, "variants", `Variant ${index + 1} Price`,
        "Variant price is required");
    } else {
      numberCheck(errors, list, `${base}.price`, "variants",
        `Variant ${index + 1} Price`, v.price, LIMITS.variantPrice);
    }

    if (isBlank(v.stock)) {
      push(errors, list, `${base}.stock`, "variants", `Variant ${index + 1} Stock`,
        "Variant stock is required");
    } else {
      integerCheck(errors, list, `${base}.stock`, "variants",
        `Variant ${index + 1} Stock`, v.stock, LIMITS.variantStock);
    }

    if (!isBlank(v.oldPrice)) {
      const vp = toNum(v.price);
      const vo = toNum(v.oldPrice);
      numberCheck(errors, list, `${base}.oldPrice`, "variants",
        `Variant ${index + 1} Old Price`, v.oldPrice, LIMITS.variantOldPrice);
      if (!Number.isNaN(vp) && !Number.isNaN(vo) && vo < vp) {
        push(errors, list, `${base}.oldPrice`, "variants",
          `Variant ${index + 1} Old Price`,
          "Old price cannot be lower than selling price");
      }
    }

    if (!isBlank(v.unit))
      rangeCheck(errors, list, `${base}.unit`, "variants", `Variant ${index + 1} Unit`, v.unit, LIMITS.variantUnit);

    if (!isBlank(v.status)) {
      const s = String(v.status).trim().toUpperCase();
      if (!VARIANT_STATUSES.has(s)) {
        push(errors, list, `${base}.status`, "variants", `Variant ${index + 1} Status`,
          `Status must be one of: ${[...VARIANT_STATUSES].join(", ")}`);
      }
    }

    if (!isBlank(v.color))
      rangeCheck(errors, list, `${base}.color`, "variants", `Variant ${index + 1} Color`, v.color, LIMITS.variantColor);
    if (!isBlank(v.size))
      rangeCheck(errors, list, `${base}.size`, "variants", `Variant ${index + 1} Size`, v.size, LIMITS.variantSize);
    if (!isBlank(v.material))
      rangeCheck(errors, list, `${base}.material`, "variants", `Variant ${index + 1} Material`, v.material, LIMITS.variantMaterial);

    /* ✅ weight is numeric (grams) */
    if (!isBlank(v.weight))
      weightCheck(errors, list, `${base}.weight`, "variants", `Variant ${index + 1} Weight`, v.weight, LIMITS.variantWeight);

    if (!isBlank(v.image)) {
      rangeCheck(errors, list, `${base}.image`, "variants", `Variant ${index + 1} Image`, v.image, LIMITS.variantImage);
      if (!isUrl(v.image) && !/^blob:/i.test(String(v.image))) {
        push(errors, list, `${base}.image`, "variants", `Variant ${index + 1} Image`,
          "Enter a valid image URL");
      }
    }
  });

  /* =======================================================
     SPECIFICATIONS
  ======================================================= */
  let totalSpecs = 0;
  Object.entries(specs).forEach(([group, rows]) => {
    const rowsArr = Array.isArray(rows) ? rows : [];
    totalSpecs += rowsArr.length;
    rowsArr.forEach((row, index) => {
      const r = asObject(row);
      const hasKey   = !isBlank(r.key);
      const hasValue = !isBlank(r.value);
      if (!hasKey && !hasValue) return;

      const base = `specs.${group}.${index}`;

      if (!hasKey) {
        push(errors, list, `${base}.key`, "specs", "Specification Key",
          "Specification name is required");
      } else {
        rangeCheck(errors, list, `${base}.key`, "specs", "Specification Key", r.key, LIMITS.specKey);
      }

      if (!hasValue) {
        push(errors, list, `${base}.value`, "specs", "Specification Value",
          "Specification value is required");
      } else {
        rangeCheck(errors, list, `${base}.value`, "specs", "Specification Value", r.value, LIMITS.specValue);
      }

      if (!isBlank(r.group)) {
        rangeCheck(errors, list, `${base}.group`, "specs", "Specification Group",
          r.group, LIMITS.specGroup);
      }
    });
  });

  if (totalSpecs > LIMITS.specsCount.max) {
    push(errors, list, "specs", "specs", "Specifications",
      `Maximum ${LIMITS.specsCount.max} specifications allowed`);
  }

  /* =======================================================
     NUTRITION
     ---------------------------------------------------------
     ✅ `foodCategory` is NOT validated.
     ✅ `vegType` is read first; `dietType` is accepted as an
        alias for backward-compat.
  ======================================================= */
  rangeCheck(errors, list, "nutrition.ingredients", "nutrition", "Ingredients",  nutrition.ingredients, LIMITS.ingredients);
  rangeCheck(errors, list, "nutrition.allergens",   "nutrition", "Allergens",    nutrition.allergens,   LIMITS.allergens);
  rangeCheck(errors, list, "nutrition.servingSize", "nutrition", "Serving Size", nutrition.servingSize, LIMITS.servingSize);
  rangeCheck(errors, list, "nutrition.netQuantity", "nutrition", "Net Quantity", nutrition.netQuantity, LIMITS.netQuantity);
  rangeCheck(errors, list, "nutrition.batchNumber", "nutrition", "Batch Number", nutrition.batchNumber, LIMITS.batchNumberNut);
  rangeCheck(errors, list, "nutrition.storage",     "nutrition", "Storage",      nutrition.storage,     LIMITS.storage);

  const vegTypeRaw = nutrition.vegType ?? nutrition.dietType;
  if (!isBlank(vegTypeRaw)) {
    const v = String(vegTypeRaw).trim().toUpperCase().replace("-", "_");
    if (!VEG_TYPE_ENUMS.has(v)) {
      push(errors, list, "nutrition.vegType", "nutrition", "Veg Type",
        `Veg type must be one of: ${[...VEG_TYPE_ENUMS].join(", ")}`);
    }
  }

  if (!isBlank(nutrition.fssai)) {
    const v = String(nutrition.fssai).trim();
    /* ✅ nutrition FSSAI uses LIMITS.fssaiLicense (min 2) */
    rangeCheck(errors, list, "nutrition.fssai", "nutrition", "FSSAI License",
      v, LIMITS.fssaiLicense);
    if (!/^[A-Z0-9./_-]+$/i.test(v)) {
      push(errors, list, "nutrition.fssai", "nutrition", "FSSAI License",
        "FSSAI license contains invalid characters");
    }
  }

  if (!isBlank(nutrition.batchNumber)) {
    const v = String(nutrition.batchNumber).trim();
    if (!/^[A-Za-z0-9_./-]+$/.test(v)) {
      push(errors, list, "nutrition.batchNumber", "nutrition", "Batch Number",
        "Batch number contains invalid characters");
    }
  }

  const nutritionRows = Array.isArray(nutrition.nutrition)
    ? nutrition.nutrition
    : Array.isArray(nutrition.nutritionData)
    ? nutrition.nutritionData
    : [];

  nutritionRows.forEach((row, index) => {
    const r = asObject(row);
    const hasAny = !isBlank(r.label) || !isBlank(r.value);
    if (!hasAny) return;

    const base = `nutrition.nutrition.${index}`;

    if (isBlank(r.label)) {
      push(errors, list, `${base}.label`, "nutrition", `Nutrition Row ${index + 1}`,
        "Nutrient label is required");
    } else {
      rangeCheck(errors, list, `${base}.label`, "nutrition",
        `Nutrition Row ${index + 1} Label`, r.label, LIMITS.nutritionLabel);
    }
    if (isBlank(r.value)) {
      push(errors, list, `${base}.value`, "nutrition", `Nutrition Row ${index + 1}`,
        "Nutrient value is required");
    } else {
      rangeCheck(errors, list, `${base}.value`, "nutrition",
        `Nutrition Row ${index + 1} Value`, r.value, LIMITS.nutritionValue);
    }
  });

  /* =======================================================
     SELLER (client-side display only)
  ======================================================= */
  rangeCheck(errors, list, "seller.storeName",    "seller", "Store Name",       seller.storeName,    LIMITS.storeName);
  rangeCheck(errors, list, "seller.location",     "seller", "Location",         seller.location,     LIMITS.location);
  rangeCheck(errors, list, "seller.responseTime", "seller", "Response Time",    seller.responseTime, LIMITS.responseTime);
  rangeCheck(errors, list, "seller.support",      "seller", "Customer Support", seller.support,      LIMITS.support);

  if (!isBlank(seller.rating)) {
    numberCheck(errors, list, "seller.rating", "seller", "Seller Rating",
      seller.rating, LIMITS.rating);
  }
  if (!isBlank(seller.responseRate)) {
    integerCheck(errors, list, "seller.responseRate", "seller", "Response Rate",
      seller.responseRate, LIMITS.responseRate);
  }

  /* =======================================================
     SHIPPING
  ======================================================= */
  rangeCheck(errors, list, "shipping.info",     "shipping", "Delivery Info",   shipping.info,     LIMITS.shippingInfo);
  rangeCheck(errors, list, "shipping.shipFrom", "shipping", "Shipping From",   shipping.shipFrom, LIMITS.shippingShipFrom);
  rangeCheck(errors, list, "shipping.method",   "shipping", "Shipping Method", shipping.method,   LIMITS.shippingMethod);
  numberCheck(errors, list, "shipping.charge",  "shipping", "Shipping Charge", shipping.charge,   LIMITS.shipCharge);

  if (!isBlank(shipping.weight))
    numberCheck(errors, list, "shipping.weight", "shipping", "Weight", shipping.weight, LIMITS.shipWeight);
  if (!isBlank(shipping.length))
    numberCheck(errors, list, "shipping.length", "shipping", "Length", shipping.length, LIMITS.shipLength);
  if (!isBlank(shipping.width))
    numberCheck(errors, list, "shipping.width",  "shipping", "Width",  shipping.width,  LIMITS.shipWidth);
  if (!isBlank(shipping.height))
    numberCheck(errors, list, "shipping.height", "shipping", "Height", shipping.height, LIMITS.shipHeight);

  if (!isBlank(shipping.packageType))
    rangeCheck(errors, list, "shipping.packageType", "shipping", "Package Type", shipping.packageType, LIMITS.packageType);
  if (!isBlank(shipping.deliveryTime))
    rangeCheck(errors, list, "shipping.deliveryTime", "shipping", "Delivery Time", shipping.deliveryTime, LIMITS.deliveryTime);
  if (!isBlank(shipping.regions))
    rangeCheck(errors, list, "shipping.regions", "shipping", "Shipping Regions", shipping.regions, LIMITS.shippingRegions);
  if (!isBlank(shipping.restrictions))
    rangeCheck(errors, list, "shipping.restrictions", "shipping", "Shipping Restrictions", shipping.restrictions, LIMITS.shippingRestrict);

  /* ✅ UTC-based date comparison */
  const earliestTs = toDateTimestamp(shipping.earliest);
  const maximumTs  = toDateTimestamp(shipping.maximum);
  if (!Number.isNaN(earliestTs) && !Number.isNaN(maximumTs) && maximumTs < earliestTs) {
    push(errors, list, "shipping.maximum", "shipping", "Maximum Delivery",
      "Maximum delivery must be after the earliest delivery");
  }

  if (shipping.available && !shipping.freeShipping && isBlank(shipping.charge)) {
    push(errors, list, "shipping.charge", "shipping", "Shipping Charge",
      "Shipping charge is required when shipping is not free");
  }
  if (shipping.freeShipping && !isBlank(shipping.charge) && Number(shipping.charge) !== 0) {
    push(errors, list, "shipping.charge", "shipping", "Shipping Charge",
      "Shipping charge must be 0 when free shipping is enabled");
  }

  /* =======================================================
     OFFERS (offer + coupon + coins)
  ======================================================= */
  if (offers.offerEnabled) {
    if (isBlank(offers.offerTitle)) {
      push(errors, list, "offers.offerTitle", "offers", "Offer Title", "Offer title is required");
    } else {
      rangeCheck(errors, list, "offers.offerTitle", "offers", "Offer Title", offers.offerTitle, LIMITS.offerTitle);
    }

    if (isBlank(offers.offerType)) {
      push(errors, list, "offers.offerType", "offers", "Offer Type", "Offer type is required");
    } else {
      const t = String(offers.offerType).trim().toUpperCase();
      if (!OFFER_TYPE_ENUMS.has(t)) {
        push(errors, list, "offers.offerType", "offers", "Offer Type",
          `Offer type must be one of: ${[...OFFER_TYPE_ENUMS].join(", ")}`);
      }
    }

    const rule = String(offers.offerType).trim().toUpperCase() === "PERCENTAGE"
      ? LIMITS.offerValuePct
      : LIMITS.offerValue;
    numberCheck(errors, list, "offers.offerValue", "offers", "Offer Value", offers.offerValue, rule);

    if (isBlank(offers.offerStart)) {
      push(errors, list, "offers.offerStart", "offers", "Offer Start Date", "Start date is required");
    }
    if (isBlank(offers.offerEnd)) {
      push(errors, list, "offers.offerEnd", "offers", "Offer End Date", "End date is required");
    }

    const offerStartTs = toDateTimestamp(offers.offerStart);
    const offerEndTs   = toDateTimestamp(offers.offerEnd);
    if (!Number.isNaN(offerStartTs) && !Number.isNaN(offerEndTs) && offerEndTs <= offerStartTs) {
      push(errors, list, "offers.offerEnd", "offers", "Offer End Date",
        "End date must be after the start date");
    }

    if (!isBlank(offers.offerMinimumQuantity))
      integerCheck(errors, list, "offers.offerMinimumQuantity", "offers", "Minimum Quantity",
        offers.offerMinimumQuantity, LIMITS.offerMinQty);
    if (!isBlank(offers.offerMaximumDiscount))
      numberCheck(errors, list, "offers.offerMaximumDiscount", "offers", "Maximum Discount",
        offers.offerMaximumDiscount, LIMITS.offerMaxDisc);
    if (!isBlank(offers.offerUsageLimit))
      integerCheck(errors, list, "offers.offerUsageLimit", "offers", "Usage Limit",
        offers.offerUsageLimit, LIMITS.offerUsageLimit);
  }

  if (offers.couponEnabled) {
    /* ✅ Coupon code — required */
    const code = String(offers.couponCode || "").trim().toUpperCase();
    if (!code) {
      push(errors, list, "offers.couponCode", "offers", "Coupon Code", "Coupon code is required");
    } else if (!/^[A-Z0-9_-]{3,80}$/.test(code)) {
      push(errors, list, "offers.couponCode", "offers", "Coupon Code",
        "Use 3–80 letters, digits, hyphens or underscores");
    }

    /* ✅ Discount type — required */
    if (isBlank(offers.couponDiscountType)) {
      push(errors, list, "offers.couponDiscountType", "offers", "Discount Type",
        "Discount type is required");
    } else {
      const t = String(offers.couponDiscountType).trim().toUpperCase();
      if (!COUPON_TYPE_ENUMS.has(t)) {
        push(errors, list, "offers.couponDiscountType", "offers", "Discount Type",
          `Discount type must be one of: ${[...COUPON_TYPE_ENUMS].join(", ")}`);
      }
    }

    numberCheck(errors, list, "offers.couponMinOrder", "offers", "Minimum Order Value",
      offers.couponMinOrder, LIMITS.couponMinOrder);

    /* ✅ Percentage coupons are capped at 100 */
    const discountRule =
      String(offers.couponDiscountType).trim().toUpperCase() === "PERCENTAGE"
        ? LIMITS.couponDiscountPct
        : LIMITS.couponDiscount;

    numberCheck(errors, list, "offers.couponDiscount", "offers", "Coupon Discount",
      offers.couponDiscount, discountRule);

    numberCheck(errors, list, "offers.couponMaxDiscount", "offers", "Maximum Discount",
      offers.couponMaxDiscount, LIMITS.couponMax);

    const min = toNum(offers.couponDiscount);
    const max = toNum(offers.couponMaxDiscount);
    if (!Number.isNaN(min) && !Number.isNaN(max) && max > 0 && max < min) {
      push(errors, list, "offers.couponMaxDiscount", "offers", "Maximum Discount",
        "Maximum discount cannot be less than the discount");
    }

    /* ✅ Start / end dates — required */
    if (isBlank(offers.couponStart)) {
      push(errors, list, "offers.couponStart", "offers", "Coupon Start Date",
        "Start date is required");
    }
    if (isBlank(offers.couponEnd)) {
      push(errors, list, "offers.couponEnd", "offers", "Coupon End Date",
        "End date is required");
    }

    const couponStartTs = toDateTimestamp(offers.couponStart);
    const couponEndTs   = toDateTimestamp(offers.couponEnd);
    if (!Number.isNaN(couponStartTs) && !Number.isNaN(couponEndTs) && couponEndTs <= couponStartTs) {
      push(errors, list, "offers.couponEnd", "offers", "Coupon End Date",
        "End date must be after the start date");
    }

    if (!isBlank(offers.couponUsageLimit))
      integerCheck(errors, list, "offers.couponUsageLimit", "offers", "Usage Limit",
        offers.couponUsageLimit, LIMITS.couponUsageLimit);
    if (!isBlank(offers.couponPerUserLimit))
      integerCheck(errors, list, "offers.couponPerUserLimit", "offers", "Per User Limit",
        offers.couponPerUserLimit, LIMITS.couponPerUser);
  }

  if (offers.coinsEnabled) {
    integerCheck(errors, list, "offers.coinsEarned",    "offers", "Coins Earned",         offers.coinsEarned,    LIMITS.coinsEarned);
    integerCheck(errors, list, "offers.coinsRequired",  "offers", "Coins Required",       offers.coinsRequired,  LIMITS.coinsRequired);
    integerCheck(errors, list, "offers.coinsMaxRedeem", "offers", "Max Coins Redeemable", offers.coinsMaxRedeem, LIMITS.coinsMaxRedeem);

    const required  = toNum(offers.coinsRequired);
    const maxRedeem = toNum(offers.coinsMaxRedeem);
    if (!Number.isNaN(required) && !Number.isNaN(maxRedeem) && required > 0 && maxRedeem > required) {
      push(errors, list, "offers.coinsMaxRedeem", "offers", "Maximum Coins Redeemable",
        "Cannot exceed coins required to redeem");
    }
  }

  /* =======================================================
     RETURNS
     ---------------------------------------------------------
     ✅ `returnUntil` is NOT required.
  ======================================================= */
  if (returnsSec.cancelAvailable) {
    if (isBlank(returnsSec.cancelPolicy)) {
      push(errors, list, "returns.cancelPolicy", "returns", "Cancellation Policy",
        "Cancellation policy is required");
    } else {
      rangeCheck(errors, list, "returns.cancelPolicy", "returns", "Cancellation Policy",
        returnsSec.cancelPolicy, LIMITS.cancelPolicy);
    }
  } else if (!isBlank(returnsSec.cancelPolicy)) {
    rangeCheck(errors, list, "returns.cancelPolicy", "returns", "Cancellation Policy",
      returnsSec.cancelPolicy, LIMITS.cancelPolicy);
  }

  if (returnsSec.returnable) {
    if (isBlank(returnsSec.returnPolicy)) {
      push(errors, list, "returns.returnPolicy", "returns", "Return Policy",
        "Return policy is required");
    } else {
      rangeCheck(errors, list, "returns.returnPolicy", "returns", "Return Policy",
        returnsSec.returnPolicy, LIMITS.returnPolicy);
    }

    if (isBlank(returnsSec.returnConditions)) {
      push(errors, list, "returns.returnConditions", "returns", "Return Conditions",
        "Return conditions are required");
    } else {
      rangeCheck(errors, list, "returns.returnConditions", "returns", "Return Conditions",
        returnsSec.returnConditions, LIMITS.returnConditions);
    }

    if (isBlank(returnsSec.refundMethod)) {
      push(errors, list, "returns.refundMethod", "returns", "Refund Method",
        "Refund method is required");
    } else if (!REFUND_METHOD_ENUMS.has(String(returnsSec.refundMethod).trim().toUpperCase())) {
      push(errors, list, "returns.refundMethod", "returns", "Refund Method",
        `Refund method must be one of: ${[...REFUND_METHOD_ENUMS].join(", ")}`);
    }
  } else {
    rangeCheck(errors, list, "returns.returnPolicy", "returns", "Return Policy",
      returnsSec.returnPolicy, LIMITS.returnPolicy);
    rangeCheck(errors, list, "returns.returnConditions", "returns", "Return Conditions",
      returnsSec.returnConditions, LIMITS.returnConditions);
  }

  rangeCheck(errors, list, "returns.nonReturnableConditions", "returns", "Non-Returnable Conditions",
    returnsSec.nonReturnableConditions, LIMITS.nonReturnable);
  rangeCheck(errors, list, "returns.refundProcessingTime", "returns", "Refund Processing Time",
    returnsSec.refundProcessingTime, LIMITS.refundTime);

  /* ✅ refundProcessingTime is required when refundAvailable */
  if (returnsSec.refundAvailable && isBlank(returnsSec.refundProcessingTime)) {
    push(errors, list, "returns.refundProcessingTime", "returns", "Refund Processing Time",
      "Refund processing time is required when refunds are available");
  }

  /* ✅ replacementAvailable requires returnable */
  if (returnsSec.replacementAvailable && !returnsSec.returnable) {
    push(errors, list, "returns.replacementAvailable", "returns", "Replacement",
      "Replacement can be enabled only when the product is returnable");
  }

  /* =======================================================
     WARRANTY
  ======================================================= */
  if (warranty.available) {
    if (isBlank(warranty.duration)) {
      push(errors, list, "warranty.duration", "warranty", "Warranty Duration",
        "Warranty duration is required");
    } else {
      rangeCheck(errors, list, "warranty.duration", "warranty", "Warranty Duration",
        warranty.duration, LIMITS.warrantyDuration);
    }
    if (isBlank(warranty.type)) {
      push(errors, list, "warranty.type", "warranty", "Warranty Type",
        "Warranty type is required");
    }
    if (isBlank(warranty.provider)) {
      push(errors, list, "warranty.provider", "warranty", "Warranty Provider",
        "Warranty provider is required");
    }
    /* ✅ serviceCenter is required by the backend when available */
    if (isBlank(warranty.serviceCenter)) {
      push(errors, list, "warranty.serviceCenter", "warranty", "Service Center",
        "Service center is required when warranty is available");
    }
  } else if (!isBlank(warranty.duration)) {
    rangeCheck(errors, list, "warranty.duration", "warranty", "Warranty Duration",
      warranty.duration, LIMITS.warrantyDuration);
  }

  rangeCheck(errors, list, "warranty.type",          "warranty", "Warranty Type",        warranty.type,          LIMITS.warrantyType);
  rangeCheck(errors, list, "warranty.provider",      "warranty", "Warranty Provider",    warranty.provider,      LIMITS.warrantyProvider);
  rangeCheck(errors, list, "warranty.description",   "warranty", "Warranty Description", warranty.description,   LIMITS.warrantyDescription);
  rangeCheck(errors, list, "warranty.conditions",    "warranty", "Warranty Conditions",  warranty.conditions,    LIMITS.warrantyConditions);
  rangeCheck(errors, list, "warranty.exclusions",    "warranty", "Warranty Exclusions",  warranty.exclusions,    LIMITS.warrantyExclusions);
  rangeCheck(errors, list, "warranty.serviceCenter", "warranty", "Service Center",       warranty.serviceCenter, LIMITS.warrantyService);

  /* =======================================================
     COMPLIANCE
     ---------------------------------------------------------
     ✅ certifications accepts BOTH:
          - string[]                     (legacy)
          - { name, number }[]           (backend shape)
  ======================================================= */
  if (Array.isArray(compliance.certifications)) {
    if (compliance.certifications.length > LIMITS.certificationsCount.max) {
      push(errors, list, "compliance.certifications", "compliance", "Certifications",
        `A maximum of ${LIMITS.certificationsCount.max} certifications is allowed`);
    }

    compliance.certifications.forEach((cert, i) => {
      const path = `compliance.certifications.${i}`;

      if (typeof cert === "string") {
        const n = cert.trim();
        if (!n) return;
        if (n.length > LIMITS.certificationName.max) {
          push(errors, list, path, "compliance", `Certification ${i + 1}`,
            `Maximum ${LIMITS.certificationName.max} characters allowed`);
        }
        return;
      }

      const c = asObject(cert);
      const name   = String(c.name || "").trim();
      const number = String(c.number || "").trim();

      if (!name && !number) return;

      if (!name) {
        push(errors, list, `${path}.name`, "compliance", `Certification ${i + 1} Name`,
          "Certification name is required");
      } else if (name.length < LIMITS.certificationName.min) {
        push(errors, list, `${path}.name`, "compliance", `Certification ${i + 1} Name`,
          `Minimum ${LIMITS.certificationName.min} characters required`);
      } else if (name.length > LIMITS.certificationName.max) {
        push(errors, list, `${path}.name`, "compliance", `Certification ${i + 1} Name`,
          `Maximum ${LIMITS.certificationName.max} characters allowed`);
      }

      if (!number) {
        push(errors, list, `${path}.number`, "compliance", `Certification ${i + 1} Number`,
          "Certification number is required");
      } else if (number.length < LIMITS.certificationNumber.min) {
        push(errors, list, `${path}.number`, "compliance", `Certification ${i + 1} Number`,
          `Minimum ${LIMITS.certificationNumber.min} characters required`);
      } else if (number.length > LIMITS.certificationNumber.max) {
        push(errors, list, `${path}.number`, "compliance", `Certification ${i + 1} Number`,
          `Maximum ${LIMITS.certificationNumber.max} characters allowed`);
      }
    });
  }

  rangeCheck(errors, list, "compliance.bis",    "compliance", "BIS Number",   compliance.bis,    LIMITS.complianceFieldValue);
  rangeCheck(errors, list, "compliance.isi",    "compliance", "ISI Number",   compliance.isi,    LIMITS.complianceFieldValue);
  rangeCheck(errors, list, "compliance.ce",     "compliance", "CE Number",    compliance.ce,     LIMITS.complianceFieldValue);
  rangeCheck(errors, list, "compliance.rohs",   "compliance", "RoHS Number",  compliance.rohs,   LIMITS.complianceFieldValue);
  rangeCheck(errors, list, "compliance.fssai",  "compliance", "FSSAI Number", compliance.fssai,  LIMITS.complianceFieldValue);
  rangeCheck(errors, list, "compliance.countryOfOrigin", "compliance", "Country of Origin",
    compliance.countryOfOrigin, LIMITS.complianceCountry);
  rangeCheck(errors, list, "compliance.manufacturer", "compliance", "Manufacturer",
    compliance.manufacturer, LIMITS.manufacturer);
  rangeCheck(errors, list, "compliance.importer", "compliance", "Importer",
    compliance.importer, LIMITS.complianceImporter);
  rangeCheck(errors, list, "compliance.license", "compliance", "License",
    compliance.license, LIMITS.complianceLicense);
  rangeCheck(errors, list, "compliance.regulatoryInformation", "compliance", "Regulatory Information",
    compliance.regulatoryInformation, LIMITS.complianceRegulatory);
  rangeCheck(errors, list, "compliance.safetyInformation", "compliance", "Safety Information",
    compliance.safetyInformation, LIMITS.complianceSafety);

  return { errors, list, isValid: list.length === 0 };
}

/* =========================================================
   SCOPE ERRORS TO A SECTION
========================================================= */

export function scopeErrors(errors, prefix) {
  const out = {};
  if (!errors || typeof errors !== "object") return out;
  if (typeof prefix !== "string") return out;

  /* ✅ trim trailing dots so callers can pass "basic" or "basic." */
  const clean = prefix.replace(/\.+$/, "");
  const start = clean ? `${clean}.` : "";

  for (const key of Object.keys(errors)) {
    if (!start) {
      out[key] = errors[key];
      continue;
    }
    if (key.startsWith(start)) {
      out[key.slice(start.length)] = errors[key];
    }
  }
  return out;
}

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default validateProduct;