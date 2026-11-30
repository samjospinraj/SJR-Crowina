/* =========================================================
   src/dashboards/seller/products/pages/components/utils/productInitialState.js
   State shape + master data + path helpers + enum map
   ---------------------------------------------------------
   FIXES IN THIS REVISION
   ---------------------------------------------------------
   • FALLBACK_LIMITS now mirrors productValidation.js LIMITS
     exactly for every group it names.
   • Removed keys from FALLBACK_LIMITS that don't exist in
     LIMITS (galleryCount, imageMB, etc.).
   • Removed `nutrition.foodCategory` (backend removed it).
   • Renamed `nutrition.dietType` → `nutrition.vegType`.
   • Dropped `returns.returnUntil` (backend removed it).
   • Added `returns.refundAvailable`.
   • Renamed `returns.replacement` → `returns.replacementAvailable`.
   • Added `returns.returnWindow` with default 7.
   • Added `shipping.autoIncreaseShipDate`.
   • `warranty.available` default is now `false`.
   • `returns.returnable` default is now `false`.
   • `basic.status` default is now `"Draft"`.
   • Dropped dead fields: `basic.warranty`, `seller.verified`,
     `compliance.notes`.
   • `PRODUCT_STATUS_ENUM` aligned with the backend enum.
   • `VARIANT_STATUS_OPTIONS` no longer includes DRAFT.
   • `REFUND_METHODS` expanded to match the validator.
   • `DIET_TYPES` renamed to `VEG_TYPES`, "Vegan" removed.
   • `createEmptyVariant` now includes `attributes: {}`.
   • `setPath` guards against non-object intermediates.
   • `productTypeEnum` prefix matching is now unambiguous.
   • `migrateDraft` handles the new renames.
   • FALLBACK_LIMITS is deep-frozen.
========================================================= */

/* =========================================================
   UID
========================================================= */

let seq = 0;

export const uid = (prefix = "id") =>
  `${prefix}_${Date.now().toString(36)}_${(seq++).toString(36)}`;

/* =========================================================
   PRODUCT TYPE
========================================================= */

export const PRODUCT_TYPE_MAP = Object.freeze([
  { enum: "FOOD_DAIRY",  label: "Food & Dairy" },
  { enum: "GROCERY",     label: "Grocery" },
  { enum: "ELECTRONICS", label: "Electronics" },
  { enum: "MOBILES",     label: "Mobiles" },
  { enum: "FASHION",     label: "Fashion" },
  { enum: "FURNITURE",   label: "Furniture" },
  { enum: "BEAUTY",      label: "Beauty" },
  { enum: "SPORTS",      label: "Sports" },
  { enum: "AUTOMOTIVE",  label: "Automotive" },
  { enum: "BOOKS",       label: "Books" },
  { enum: "TOYS",        label: "Toys" },
  { enum: "JEWELLERY",   label: "Jewellery" },
  { enum: "PET",         label: "Pet" },
  { enum: "GARDEN",      label: "Garden" },
  { enum: "DIGITAL",     label: "Digital" },
  { enum: "GENERAL",     label: "General" },
]);

/* O(1) enum lookups — built once, never rebuilt. */
const PRODUCT_TYPE_BY_ENUM = new Map(
  PRODUCT_TYPE_MAP.map((t) => [t.enum, t])
);
const PRODUCT_TYPE_BY_LABEL = new Map(
  PRODUCT_TYPE_MAP.map((t) => [t.label.toLowerCase(), t])
);

export const ALL_PRODUCT_TYPE_ENUMS  = Object.freeze(PRODUCT_TYPE_MAP.map((t) => t.enum));
export const ALL_PRODUCT_TYPE_LABELS = Object.freeze(PRODUCT_TYPE_MAP.map((t) => t.label));
export const PRODUCT_TYPES           = ALL_PRODUCT_TYPE_LABELS;

export const productTypeLabel = (enumValue) => {
  if (!enumValue) return "";
  const found = PRODUCT_TYPE_BY_ENUM.get(enumValue);
  return found ? found.label : enumValue;
};

export const productTypeEnum = (labelOrEnum) => {
  if (!labelOrEnum) return "";
  const raw = String(labelOrEnum).trim();
  const upper = raw.toUpperCase();

  const byEnum = PRODUCT_TYPE_BY_ENUM.get(upper);
  if (byEnum) return byEnum.enum;

  const lower = raw.toLowerCase();
  const byLabel = PRODUCT_TYPE_BY_LABEL.get(lower);
  if (byLabel) return byLabel.enum;

  /* ✅ Unambiguous prefix match only. */
  const matches = PRODUCT_TYPE_MAP.filter(
    (t) =>
      t.label.toLowerCase().startsWith(lower) ||
      t.enum.toLowerCase().startsWith(lower)
  );
  if (matches.length === 1) return matches[0].enum;

  return "";
};

/* =========================================================
   CATEGORY TREE — REMOVED
   ---------------------------------------------------------
   Categories come exclusively from the backend via
   useCategories() + categorySlice.
========================================================= */

/* =========================================================
   OPTION LISTS
========================================================= */

export const UNITS = Object.freeze([
  "PCS", "KG", "G", "MG", "L", "ML", "PACK", "BOX",
  "DOZEN", "PAIR", "SET", "METER", "CM", "SQ.FT", "BUNDLE",
  "BOTTLE", "TRAY",
]);

export const STATUS_OPTIONS = Object.freeze([
  "Active", "Draft", "Inactive", "Out of Stock", "Coming Soon",
]);

/**
 * Backend enum is: DRAFT | PENDING | ACTIVE | INACTIVE | REJECTED.
 */
export const PRODUCT_STATUS_ENUM = Object.freeze({
  Active: "ACTIVE",
  Draft: "DRAFT",
  Inactive: "INACTIVE",
  "Out of Stock": "INACTIVE",
  "Coming Soon": "INACTIVE",
});

/** ✅ Variant status options — backend only has ACTIVE / INACTIVE. */
export const VARIANT_STATUS_OPTIONS = Object.freeze([
  { value: "ACTIVE",   label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
]);

/** Offer & coupon discount types — uppercase enums. */
export const OFFER_TYPE_OPTIONS = Object.freeze([
  { value: "PERCENTAGE", label: "Percentage (%)" },
  { value: "FLAT",       label: "Flat (₹)" },
]);

export const COUPON_DISCOUNT_TYPE_OPTIONS = Object.freeze([
  { value: "FLAT",       label: "Flat (₹)" },
  { value: "PERCENTAGE", label: "Percentage (%)" },
]);

export const SHIPPING_METHODS = Object.freeze([
  "Standard", "Express", "Same Day", "Courier", "Pickup Only", "Digital Delivery",
]);

/** ✅ Matches the validator's REFUND_METHOD_ENUMS. */
export const REFUND_METHODS = Object.freeze([
  { value: "ORIGINAL_PAYMENT", label: "Original Payment Method" },
  { value: "BANK_TRANSFER",    label: "Bank Transfer" },
  { value: "UPI",              label: "UPI" },
  { value: "NEFT",             label: "NEFT" },
  { value: "IMPS",             label: "IMPS" },
  { value: "RTGS",             label: "RTGS" },
  { value: "WALLET",           label: "Wallet" },
  { value: "STORE_CREDIT",     label: "Store Credit" },
  { value: "REPLACEMENT",      label: "Replacement" },
  { value: "CASH",             label: "Cash" },
  { value: "CHEQUE",           label: "Cheque" },
  { value: "OTHER",            label: "Other" },
]);

export const WARRANTY_TYPES = Object.freeze([
  "Manufacturer", "Seller", "Brand Authorized", "Third Party", "International",
]);

export const CERTIFICATIONS = Object.freeze([
  "BIS", "ISI", "CE", "RoHS", "FSSAI", "ISO 9001", "FDA", "FCC", "Energy Star", "Organic",
]);

export const FOOD_CATEGORIES = Object.freeze([
  "Staples", "Dairy", "Bakery", "Snacks", "Beverages",
  "Frozen", "Sweets", "Spices", "Ready to Eat", "Organic",
]);

/**
 * Backend enum is: VEG | NON_VEG | EGG | NOT_APPLICABLE
 */
export const VEG_TYPES = Object.freeze([
  { value: "VEG",            label: "Veg" },
  { value: "NON_VEG",        label: "Non-Veg" },
  { value: "EGG",            label: "Egg" },
  { value: "NOT_APPLICABLE", label: "Not Applicable" },
]);

/* Backward-compat alias — remove once consumers migrate. */
export const DIET_TYPES = Object.freeze(VEG_TYPES.map((v) => v.label));

/* =========================================================
   RESPONSE-TIME PRESETS
========================================================= */

export const RESPONSE_TIME_PRESETS = Object.freeze([
  "Within 1 hour",
  "Within 2 hours",
  "Same day",
  "Within 24 hours",
]);

/* =========================================================
   FALLBACK LIMITS
========================================================= */

const deepFreeze = (obj) => {
  if (!obj || typeof obj !== "object") return obj;
  Object.values(obj).forEach((v) => {
    if (v && typeof v === "object" && !Object.isFrozen(v)) deepFreeze(v);
  });
  return Object.freeze(obj);
};

export const FALLBACK_LIMITS = deepFreeze({
  /* Basic */
  name:            { min: 2,   max: 180 },
  productType:     { min: 2,   max: 40 },
  brand:           { min: 2,   max: 120 },
  sku:             { min: 2,   max: 100 },
  badge:           { min: 2,   max: 60 },
  manufacturer:    { min: 2,   max: 180 },
  countryOfOrigin: { min: 2,   max: 100 },
  seller:          { min: 0,   max: 150 },

  price:           { min: 0.01, max: 9_999_999_999.99 },
  oldPrice:        { min: 0.01, max: 9_999_999_999.99 },
  discount:        { min: 0,   max: 100 },
  gst:             { min: 0,   max: 100 },
  stock:           { min: 0,   max: 1_000_000_000 },
  lowStockAlert:   { min: 0,   max: 1_000_000_000 },
  minOrderQty:     { min: 1,   max: 10 },

  subDescription:  { min: 5,   max: 500 },
  description:     { min: 20,  max: 10_000 },

  unit:            { min: 1,   max: 40 },

  batchNumber:     { min: 1,   max: 100 },
  fssaiProduct:    { min: 5,   max: 100 },
  fssai:           { min: 5,   max: 100 },
  tags:            { count: 20, itemMax: 40 },

  /* Details */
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

  /* Variants */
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
  variantWeight:   { min: 0,    max: 1_000_000 },
  variantImage:    { min: 1,    max: 1000 },

  /* Specifications */
  specsCount:      { max: 100 },
  specKey:         { min: 2, max: 120 },
  specValue:       { min: 1, max: 5000 },
  specGroup:       { min: 2, max: 100 },

  /* Nutrition */
  nutritionLabel:  { min: 1, max: 100 },
  nutritionValue:  { min: 1, max: 100 },
  allergens:       { min: 2, max: 5000 },
  servingSize:     { min: 1, max: 100 },
  netQuantity:     { min: 1, max: 100 },
  batchNumberNut:  { min: 2, max: 100 },
  fssaiLicense:    { min: 2, max: 100 },
  storage:         { min: 2, max: 5000 },

  /* Offers */
  offerTitle:      { min: 2,    max: 180 },
  offerValue:      { min: 0.01, max: 9_999_999_999.99 },
  offerValuePct:   { min: 0.01, max: 100 },
  offerMinQty:     { min: 1,    max: 1_000_000 },
  offerMaxDisc:    { min: 0.01, max: 9_999_999_999.99 },
  offerUsageLimit: { min: 1,    max: 1_000_000 },

  /* Coupon */
  couponCode:        { min: 3,    max: 80 },
  couponMinOrder:    { min: 0,    max: 9_999_999_999.99 },
  couponDiscount:    { min: 0.01, max: 9_999_999_999.99 },
  couponDiscountPct: { min: 0.01, max: 100 },
  couponMax:         { min: 0.01, max: 9_999_999_999.99 },
  couponUsageLimit:  { min: 1,    max: 1_000_000 },
  couponPerUser:     { min: 1,    max: 1000 },

  /* Reward Coins */
  coinsEarned:    { min: 0, max: 1_000_000_000 },
  coinsRequired:  { min: 0, max: 1_000_000_000 },
  coinsMaxRedeem: { min: 0, max: 1_000_000_000 },

  /* Shipping */
  shipCharge:       { min: 0,     max: 9_999_999_999.99 },
  shippingMethod:   { min: 2,     max: 100 },
  shippingShipFrom: { min: 2,     max: 180 },
  shippingInfo:     { min: 2,     max: 5000 },
  shipWeight:       { min: 0.001, max: 1_000_000 },
  shipLength:       { min: 0.1,   max: 100_000 },
  shipWidth:        { min: 0.1,   max: 100_000 },
  shipHeight:       { min: 0.1,   max: 100_000 },
  packageType:      { min: 2,     max: 100 },
  shippingRegions:  { min: 2,     max: 1000 },
  shippingRestrict: { min: 2,     max: 2000 },

  /* Returns */
  cancelPolicy:     { min: 2, max: 5000 },
  returnPolicy:     { min: 2, max: 5000 },
  returnConditions: { min: 2, max: 5000 },
  nonReturnable:    { min: 2, max: 5000 },
  refundMethod:     { min: 2, max: 100 },
  refundTime:       { min: 2, max: 200 },

  /* Warranty */
  warrantyDuration:    { min: 2, max: 100 },
  warrantyType:        { min: 2, max: 100 },
  warrantyProvider:    { min: 2, max: 100 },
  warrantyDescription: { min: 2, max: 5000 },
  warrantyConditions:  { min: 2, max: 5000 },
  warrantyExclusions:  { min: 2, max: 5000 },
  warrantyService:     { min: 2, max: 500 },

  /* Compliance */
  certificationsCount: { max: 20 },
  certificationName:   { min: 2, max: 100 },
  certificationNumber: { min: 2, max: 100 },
  complianceFieldValue:{ min: 2, max: 120 },
  complianceCountry:   { min: 2, max: 100 },
  complianceImporter:  { min: 2, max: 180 },
  complianceLicense:   { min: 2, max: 120 },
  complianceRegulatory:{ min: 2, max: 5000 },
  complianceSafety:    { min: 2, max: 5000 },

  /* Seller (client-side display only) */
  storeName:    { min: 2, max: 120 },
  rating:       { min: 0, max: 5 },
  location:     { min: 2, max: 100 },
  responseRate: { min: 0, max: 100 },
  responseTime: { min: 2, max: 60 },
  support:      { min: 5, max: 200 },
});

/* =========================================================
   ROW FACTORIES
========================================================= */

export const createEmptyVariant = () => ({
  id: uid("var"),
  name: "",
  sku: "",
  price: "",
  oldPrice: "",
  stock: "",
  unit: "PCS",
  status: "ACTIVE",
  image: "",
  color: "",
  size: "",
  material: "",
  weight: "",
  /* ✅ attribute bag — backend accepts up to 50 keys */
  attributes: {},
});

export const createEmptySpec = () => ({ id: uid("spec"), key: "", value: "" });
export const createEmptyStep = () => ({ id: uid("step"), value: "" });
export const createEmptyNutrition = () => ({ id: uid("nut"), label: "", value: "" });

/* =========================================================
   INITIAL STATE
========================================================= */

export const initialProductState = {
  basic: {
    name: "",
    productType: "",
    category: "",
    subcategory: "",
    subSubcategory: "",
    brand: "",
    sku: "",
    seller: "",
    /* ✅ default to Draft — the backend rejects client-supplied status. */
    status: "Draft",
    price: "",
    oldPrice: "",
    discount: "",
    gst: "",
    stock: "",
    lowStockAlert: "5",
    unit: "PCS",
    minOrderQty: "1",
    badge: "",
    tags: [],
    manufacturingDate: "",
    expiryDate: "",
    returnUntil: "",
    countryOfOrigin: "",
    manufacturer: "",
    batchNumber: "",
    fssai: "",
    subDescription: "",
    description: "",
  },

  media: {
    mainImage: { src: "", url: "", name: "", file: null, isFile: false },
    gallery: [],
    videos: [],
  },

  details: {
    highlights: "",
    features: "",
    materials: "",
    ingredients: "",
    benefits: "",
    usage: "",
    usageSteps: [createEmptyStep()],
    careInstructions: "",
    importantInformation: "",
    safety: "",
    inBox: "",
  },

  variants: [],

  specs: {
    technical: [createEmptySpec()],
    design: [],
    performance: [],
    additional: [],
  },

  nutrition: {
    /* ✅ `foodCategory` removed — backend no longer has it. */
    /* ✅ `dietType` renamed to `vegType` to match the backend. */
    vegType: "",
    ingredients: "",
    allergens: "",
    /* Row-form nutrition editor. */
    nutrition: [createEmptyNutrition()],
    servingSize: "",
    netQuantity: "",
    batchNumber: "",
    fssai: "",
    storage: "",
  },

  seller: {
    storeName: "",
    rating: "",
    location: "",
    responseRate: "",
    responseTime: "",
    support: "",
  },

  shipping: {
    freeShipping: false,
    available: true,
    /* ✅ backend model has this */
    autoIncreaseShipDate: false,
    info: "",
    method: "Standard",
    charge: "",
    earliest: "",
    maximum: "",
    shipFrom: "",
    cod: true,
    weight: "",
    length: "",
    width: "",
    height: "",
    packageType: "",
    deliveryTime: "",
    regions: "",
    restrictions: "",
  },

  offers: {
    /* Offer */
    offerEnabled: false,
    offerTitle: "",
    offerType: "PERCENTAGE",
    offerValue: "",
    offerStart: "",
    offerEnd: "",
    offerMinimumQuantity: "",
    offerMaximumDiscount: "",
    offerUsageLimit: "",

    /* Coupon */
    couponEnabled: false,
    couponCode: "",
    couponDiscountType: "PERCENTAGE",
    couponDiscount: "",
    couponMinOrder: "",
    couponMaxDiscount: "",
    couponStart: "",
    couponEnd: "",
    couponUsageLimit: "",
    couponPerUserLimit: "",

    /* Reward Coins */
    coinsEnabled: false,
    coinsEarned: "",
    coinsRequired: "",
    coinsMaxRedeem: "",
    eligibilityRules: "",
  },

  returns: {
    cancelAvailable: true,
    cancelPolicy: "",
    /* ✅ default false — returns are opt-in. */
    returnable: false,
    returnPolicy: "",
    returnConditions: "",
    nonReturnableConditions: "",
    refundMethod: "ORIGINAL_PAYMENT",
    refundAvailable: false,
    refundProcessingTime: "",
    /* ✅ renamed from `replacement` to match the backend. */
    replacementAvailable: false,
    /* ✅ backend accepts returnWindow 1–365; default 7. */
    returnWindow: 7,
  },

  warranty: {
    /* ✅ default false — the backend requires four fields when
       available === true, and drafts shouldn't imply a warranty. */
    available: false,
    duration: "",
    type: "Manufacturer",
    provider: "",
    description: "",
    conditions: "",
    exclusions: "",
    serviceCenter: "",
  },

  compliance: {
    certifications: [],
    bis: "",
    isi: "",
    ce: "",
    rohs: "",
    fssai: "",
    countryOfOrigin: "",
    manufacturer: "",
    importer: "",
    license: "",
    regulatoryInformation: "",
    safetyInformation: "",
    certNumber: "",
  },
};

/* =========================================================
   FRESH-CLONE FACTORY
========================================================= */

export const makeInitialProductState = () => ({
  basic: { ...initialProductState.basic, tags: [] },

  media: {
    mainImage: { src: "", url: "", name: "", file: null, isFile: false },
    gallery: [],
    videos: [],
  },

  details: {
    ...initialProductState.details,
    usageSteps: [createEmptyStep()],
  },

  variants: [],

  specs: {
    technical: [createEmptySpec()],
    design: [],
    performance: [],
    additional: [],
  },

  nutrition: {
    ...initialProductState.nutrition,
    nutrition: [createEmptyNutrition()],
  },

  seller: { ...initialProductState.seller },
  shipping: { ...initialProductState.shipping },
  offers: { ...initialProductState.offers },
  returns: { ...initialProductState.returns },
  warranty: { ...initialProductState.warranty },
  compliance: {
    ...initialProductState.compliance,
    certifications: [],
  },
});

/* =========================================================
   IMMUTABLE PATH HELPERS
========================================================= */

export const getPath = (obj, path) =>
  path.split(".").reduce((acc, key) => (acc == null ? acc : acc[key]), obj);

const isMergeableContainer = (v) => v !== null && typeof v === "object";

export const setPath = (obj, path, value) => {
  const keys = path.split(".");
  const root = Array.isArray(obj) ? [...obj] : { ...obj };
  let cursor = root;

  for (let i = 0; i < keys.length - 1; i += 1) {
    const key = keys[i];
    const current = cursor[key];

    /* ✅ Guard against non-container intermediates. */
    if (Array.isArray(current)) {
      cursor[key] = [...current];
    } else if (isMergeableContainer(current)) {
      cursor[key] = { ...current };
    } else {
      cursor[key] = {};
    }

    cursor = cursor[key];
  }

  cursor[keys[keys.length - 1]] = value;
  return root;
};

/* =========================================================
   DRAFT MIGRATION
========================================================= */

export const migrateDraft = (draft) => {
  if (!draft || typeof draft !== "object" || !draft.basic) return draft;

  /* Product type enum migration */
  const current = draft.basic.productType;
  const nextType = ALL_PRODUCT_TYPE_ENUMS.includes(current)
    ? current
    : productTypeEnum(current) || "";

  /* Offer type migration ("Percent" → "PERCENTAGE") */
  const currentOfferType = draft.offers?.offerType;
  let nextOfferType = currentOfferType;
  if (currentOfferType) {
    const upper = String(currentOfferType).toUpperCase();
    if (upper === "PERCENT" || upper === "PERCENTAGE") nextOfferType = "PERCENTAGE";
    else if (upper === "FLAT") nextOfferType = "FLAT";
  }

  /* Refund method migration ("Original Payment Method" → enum) */
  const currentRefund = draft.returns?.refundMethod;
  let nextRefund = currentRefund;
  if (currentRefund && !String(currentRefund).includes("_")) {
    const match = REFUND_METHODS.find(
      (m) => m.label.toLowerCase() === String(currentRefund).toLowerCase()
    );
    if (match) nextRefund = match.value;
  }

  /* ✅ dietType → vegType rename */
  const incomingNutrition = draft.nutrition || {};
  const migratedVegType =
    incomingNutrition.vegType !== undefined
      ? incomingNutrition.vegType
      : incomingNutrition.dietType ?? "";

  /* ✅ replacement → replacementAvailable rename */
  const incomingReturns = draft.returns || {};
  const migratedReplacement =
    incomingReturns.replacementAvailable !== undefined
      ? incomingReturns.replacementAvailable
      : incomingReturns.replacement ?? false;

  /* ✅ refundAvailable default */
  const migratedRefundAvailable =
    incomingReturns.refundAvailable !== undefined
      ? incomingReturns.refundAvailable
      : false;

  /* ✅ returnWindow default when missing */
  const migratedReturnWindow =
    typeof incomingReturns.returnWindow === "number" &&
    incomingReturns.returnWindow > 0
      ? incomingReturns.returnWindow
      : 7;

  /* ✅ autoIncreaseShipDate default */
  const incomingShipping = draft.shipping || {};
  const migratedAutoIncrease =
    incomingShipping.autoIncreaseShipDate !== undefined
      ? incomingShipping.autoIncreaseShipDate
      : false;

  /* Merge missing sections from the fresh factory. */
  const base = makeInitialProductState();

  return {
    ...base,
    ...draft,

    basic: {
      ...base.basic,
      ...(draft.basic || {}),
      productType: nextType,
      tags: Array.isArray(draft.basic?.tags) ? draft.basic.tags : [],
    },

    media: {
      ...base.media,
      ...(draft.media || {}),
      mainImage: {
        ...base.media.mainImage,
        ...((draft.media || {}).mainImage || {}),
      },
      gallery: Array.isArray(draft.media?.gallery) ? draft.media.gallery : [],
      videos: Array.isArray(draft.media?.videos) ? draft.media.videos : [],
    },

    details: {
      ...base.details,
      ...(draft.details || {}),
      usageSteps: Array.isArray(draft.details?.usageSteps)
        ? draft.details.usageSteps
        : base.details.usageSteps,
    },

    specs: {
      ...base.specs,
      ...(draft.specs || {}),
    },

    nutrition: {
      ...base.nutrition,
      ...incomingNutrition,
      vegType: migratedVegType,
      nutrition: Array.isArray(incomingNutrition.nutrition)
        ? incomingNutrition.nutrition
        : base.nutrition.nutrition,
      /* ✅ drop legacy foodCategory */
      foodCategory: undefined,
    },

    seller: {
      ...base.seller,
      ...(draft.seller || {}),
    },

    shipping: {
      ...base.shipping,
      ...incomingShipping,
      autoIncreaseShipDate: migratedAutoIncrease,
    },

    offers: {
      ...base.offers,
      ...(draft.offers || {}),
      offerType: nextOfferType ?? base.offers.offerType,
    },

    returns: {
      ...base.returns,
      ...incomingReturns,
      refundMethod: nextRefund ?? base.returns.refundMethod,
      replacementAvailable: migratedReplacement,
      refundAvailable: migratedRefundAvailable,
      returnWindow: migratedReturnWindow,
      /* ✅ drop legacy fields */
      replacement: undefined,
      returnUntil: undefined,
    },

    warranty: {
      ...base.warranty,
      ...(draft.warranty || {}),
    },

    compliance: {
      ...base.compliance,
      ...(draft.compliance || {}),
      certifications: Array.isArray(draft.compliance?.certifications)
        ? draft.compliance.certifications
        : [],
      /* ✅ drop legacy fields */
      notes: undefined,
    },

    variants: Array.isArray(draft.variants) ? draft.variants : [],
  };
};

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default {
  uid,
  PRODUCT_TYPE_MAP,
  ALL_PRODUCT_TYPE_ENUMS,
  ALL_PRODUCT_TYPE_LABELS,
  PRODUCT_TYPES,
  productTypeLabel,
  productTypeEnum,
  UNITS,
  STATUS_OPTIONS,
  PRODUCT_STATUS_ENUM,
  VARIANT_STATUS_OPTIONS,
  OFFER_TYPE_OPTIONS,
  COUPON_DISCOUNT_TYPE_OPTIONS,
  SHIPPING_METHODS,
  REFUND_METHODS,
  WARRANTY_TYPES,
  CERTIFICATIONS,
  FOOD_CATEGORIES,
  VEG_TYPES,
  DIET_TYPES,
  RESPONSE_TIME_PRESETS,
  FALLBACK_LIMITS,
  createEmptyVariant,
  createEmptySpec,
  createEmptyStep,
  createEmptyNutrition,
  initialProductState,
  makeInitialProductState,
  getPath,
  setPath,
  migrateDraft,
};