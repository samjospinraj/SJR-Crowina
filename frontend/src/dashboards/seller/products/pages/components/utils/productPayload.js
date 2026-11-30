/* =========================================================
   src/pages/seller/product/utils/productPayload.js
   Normalises the form into an API-ready payload.
   ---------------------------------------------------------
   FIXES IN THIS REVISION
   ---------------------------------------------------------
   • `productType` is SENT (backend requires it). The old
     comment claiming otherwise was wrong — the backend
     validator requires it and reads it for nutrition
     applicability.
   • `status` and `isDraft` removed — backend rejects both
     as SERVER_CONTROLLED fields.
   • `nutrition.foodCategory` removed — backend removed it.
   • `nutrition.vegType` reads vegType OR dietType.
   • `nutrition.manufacturingDate` / `expiryDate` NOT sent —
     removed from the backend nutrition model.
   • `returnPolicy.returnUntil` removed — backend removed it.
   • `returnPolicy` now sends `refundAvailable`.
   • `returnPolicy.refundProcessingTime` gated on
     refundAvailable.
   • `returnPolicy.replacementAvailable` reads either name.
   • `shipping` field names aligned with the backend:
       deliveryTime     → dropped
       regions          → shippingRegions (array)
       restrictions     → shippingRestrictions
       autoIncreaseShipDate → added
   • `details.highlights` / `details.features` sent as
     ARRAYS, not strings.
   • All details text caps raised to match backend maximums.
   • `variants[].attributes` included.
   • `reward.eligibilityRules` included.
   • `specifications` caps raised to match backend.
   • `warranty`, `returnPolicy`, `compliance` are only
     emitted when they contain meaningful data.
   • `sections.*` flags reflect the above.
   • `bool()` now handles "false" / "0" / "no" correctly.
   • `dateOnlyOrNull()` normalises via Date, not string slice.
   • `numOrNull()` treats booleans as null.
   • `tags` deduped case-insensitively.
   • `certifications` deduped case-insensitively.
   • `media.videos[].thumbnail` renamed to `thumbnailUrl`.
   • `product.currency` added (defaults to INR).
========================================================= */

/* =========================================================
   COERCION HELPERS
========================================================= */

const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const numOrNull = (v) => {
  if (v === "" || v === null || v === undefined) return null;
  if (typeof v === "boolean") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const intOrNull = (v) => {
  if (v === "" || v === null || v === undefined) return null;
  if (typeof v === "boolean") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : null;
};

/* ✅ robust bool — handles "false", "0", "no" */
const bool = (v) => {
  if (v === true || v === false) return v;
  if (typeof v === "number") return v !== 0;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    if (s === "" || s === "false" || s === "0" || s === "no" || s === "off") {
      return false;
    }
    return true;
  }
  return Boolean(v);
};

const text = (v) => String(v ?? "").trim();

const textOrNull = (v) => {
  const t = text(v);
  return t === "" ? null : t;
};

const upper = (v) => text(v).toUpperCase();

const upperOrNull = (v) => {
  const t = upper(v);
  return t === "" ? null : t;
};

/* ✅ full ISO timestamp for offer/coupon date-time fields */
const dateOrNull = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

/* ✅ YYYY-MM-DD via Date normalisation (not string slicing) */
const dateOnlyOrNull = (v) => {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const arr = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});

/** Safely fetch a section from the form. */
const safeSection = (form, key) =>
  form && typeof form === "object" ? obj(form[key]) : {};

/** Slice a string and cap at a max length, without producing "" for null. */
const sliceOrNull = (v, max) => {
  const t = textOrNull(v);
  return t === null ? null : t.slice(0, max);
};

/**
 * Split a multi-line string into a trimmed, non-empty array of
 * strings, capped at `maxItems`, each item capped at `itemMax`.
 * Also accepts an existing array.
 */
const toLines = (v, maxItems = Infinity, itemMax = Infinity) => {
  const raw = Array.isArray(v) ? v : typeof v === "string" ? v.split(/\r?\n/) : [];
  const out = [];
  for (const line of raw) {
    const t = text(line);
    if (!t) continue;
    out.push(t.slice(0, itemMax));
    if (out.length >= maxItems) break;
  }
  return out;
};

/**
 * Split a comma / newline / pipe separated string into an array
 * of trimmed, non-empty strings.
 */
const toList = (v, maxItems = Infinity, itemMax = Infinity) => {
  if (Array.isArray(v)) {
    const out = [];
    for (const item of v) {
      const t = text(item);
      if (!t) continue;
      out.push(t.slice(0, itemMax));
      if (out.length >= maxItems) break;
    }
    return out;
  }
  if (typeof v !== "string") return [];
  const parts = v.split(/[,\n|]/);
  const out = [];
  for (const part of parts) {
    const t = text(part);
    if (!t) continue;
    out.push(t.slice(0, itemMax));
    if (out.length >= maxItems) break;
  }
  return out;
};

/* =========================================================
   CERTIFICATIONS
   ---------------------------------------------------------
   Normalises anything the form might hold into the backend
   shape: [{ name: string, number: string }].
   Accepts: strings, {name, number}, {label, value}, mixed.
========================================================= */

const buildCertifications = (formCompliance) => {
  const raw = arr(obj(formCompliance).certifications);
  const commonNumber = text(obj(formCompliance).certNumber);

  const out = [];
  for (const item of raw) {
    let name = "";
    let number = "";

    if (typeof item === "string") {
      name = text(item);
    } else if (item && typeof item === "object") {
      name = text(item.name ?? item.label ?? "");
      number = text(item.number ?? item.value ?? "");
    }

    if (!name) continue;

    const finalNumber =
      number ||
      (commonNumber && commonNumber.length >= 2 ? commonNumber : name);

    out.push({
      name: name.slice(0, 120),
      number: (finalNumber.slice(0, 120) || "N/A"),
    });
  }

  /* ✅ case-insensitive dedupe */
  const seen = new Set();
  const deduped = [];
  for (const c of out) {
    const k = `${c.name.toLowerCase()}::${c.number.toLowerCase()}`;
    if (seen.has(k)) continue;
    seen.add(k);
    deduped.push(c);
  }
  return deduped;
};

/* =========================================================
   ENUM NORMALISERS
========================================================= */

const normaliseVegType = (v) => {
  const d = upper(v);
  if (!d) return null;
  if (d === "VEG" || d === "VEGETARIAN" || d === "VEGAN") return "VEG";
  if (d === "NON-VEG" || d === "NON_VEG" || d === "NONVEG") return "NON_VEG";
  if (d === "EGG" || d === "EGGS") return "EGG";
  if (d === "NOT_APPLICABLE" || d === "NOT APPLICABLE" || d === "NA") {
    return "NOT_APPLICABLE";
  }
  return null;
};

const normaliseOfferType = (v) => {
  const u = upper(v);
  return u === "FLAT" ? "FLAT" : "PERCENTAGE";
};

const normaliseCouponType = (v) => {
  const u = upper(v);
  return u === "FLAT" ? "FLAT" : "PERCENTAGE";
};

const normaliseRefundMethod = (v) => {
  const u = upper(v);
  if (!u) return null;
  /* Already an enum? */
  if (u.includes("_")) return u;
  /* Label fallback → enum */
  const map = {
    "ORIGINAL PAYMENT METHOD": "ORIGINAL_PAYMENT",
    "ORIGINAL PAYMENT": "ORIGINAL_PAYMENT",
    "BANK TRANSFER": "BANK_TRANSFER",
    "STORE CREDIT": "STORE_CREDIT",
    UPI: "UPI",
    NEFT: "NEFT",
    IMPS: "IMPS",
    RTGS: "RTGS",
    WALLET: "WALLET",
    REPLACEMENT: "REPLACEMENT",
    CASH: "CASH",
    CHEQUE: "CHEQUE",
  };
  /* ✅ fall back to the uppercased value rather than null */
  return map[u] || u.replace(/\s+/g, "_");
};

/* =========================================================
   MAIN BUILDER
========================================================= */

export function buildProductPayload({ form, media, isDraft = false }) {
  /* ---- Safe section access (never throws) ---- */
  const safeForm = obj(form);
  const safeMedia = obj(media);

  const basic      = safeSection(safeForm, "basic");
  const details    = safeSection(safeForm, "details");
  const specs      = safeSection(safeForm, "specs");
  const nutrition  = safeSection(safeForm, "nutrition");
  const shipping   = safeSection(safeForm, "shipping");
  const offers     = safeSection(safeForm, "offers");
  const returnsSec = safeSection(safeForm, "returns");
  const warranty   = safeSection(safeForm, "warranty");
  const compliance = safeSection(safeForm, "compliance");

  const variants = arr(safeForm.variants);

  /* =========================================================
     MAIN PRODUCT PAYLOAD
     ---------------------------------------------------------
     ✅ `productType` IS sent — the backend requires it.
     ✅ `status` and `isDraft` are NOT sent — backend rejects
        them as SERVER_CONTROLLED fields.
  ========================================================= */
  const productPayload = {
    /* ---------------- IDENTITY ---------------- */
    name: text(basic.name),
    productType: upperOrNull(basic.productType),
    brand: textOrNull(basic.brand),
    sku: upperOrNull(basic.sku),
    batchNumber: textOrNull(basic.batchNumber),
    fssaiLicenseNumber: upperOrNull(basic.fssai),

    /* ---------------- CATEGORY HIERARCHY ---------------- */
    categoryId: textOrNull(basic.category),
    subcategoryId: textOrNull(basic.subcategory),
    subSubcategoryId: textOrNull(
      basic.subSubcategory ?? basic.subSubCategory
    ),

    /* ---------------- PRICING ---------------- */
    price: num(basic.price),
    oldPrice: numOrNull(basic.oldPrice),
    discountPercent: numOrNull(basic.discount),
    taxPercent: numOrNull(basic.gst),
    currency: upper(basic.currency) || "INR",

    /* ---------------- INVENTORY ---------------- */
    stockQuantity: intOrNull(basic.stock) ?? 0,
    lowStockAlert: intOrNull(basic.lowStockAlert) ?? 5,
    minimumOrderQty: intOrNull(basic.minOrderQty) ?? 1,
    unit: text(basic.unit) || "PCS",

    /* ---------------- BADGE / TAGS ---------------- */
    badge: textOrNull(basic.badge),
    tags: (() => {
      const seen = new Set();
      const out = [];
      for (const raw of arr(basic.tags)) {
        const t = text(raw);
        if (!t) continue;
        const k = t.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(t);
        if (out.length >= 20) break;
      }
      return out;
    })(),

    /* ---------------- DATES ---------------- */
    manufacturingDate: dateOnlyOrNull(basic.manufacturingDate),
    expiryDate: dateOnlyOrNull(basic.expiryDate),
    returnUntil: dateOnlyOrNull(basic.returnUntil),

    /* ---------------- TEXTS ---------------- */
    shortDescription: sliceOrNull(basic.subDescription, 500),
    description: text(basic.description),

    /* ---------------- MANUFACTURER / ORIGIN ---------------- */
    manufacturer: textOrNull(basic.manufacturer),
    countryOfOrigin: textOrNull(basic.countryOfOrigin),
  };

  /* =========================================================
     MEDIA — orchestrator uploads each item separately
     ---------------------------------------------------------
     `mainImage` is a STRING here (used only as a presence flag
     by payload.sections.media). The live media object is read
     directly by the submit orchestrator.
  ========================================================= */
  const mainImageSrc =
    obj(safeMedia.mainImage).src || text(safeMedia.mainImageUrl) || "";

  const mediaPayload = {
    mainImage: mainImageSrc,
    gallery: arr(safeMedia.gallery)
      .map((g) => (typeof g === "string" ? g : g?.src || ""))
      .filter(Boolean)
      .slice(0, 5),
    videos: arr(safeMedia.videos)
      .map((v) => {
        if (typeof v === "string") {
          return { url: v, thumbnailUrl: "", title: "" };
        }
        const url = v?.src || v?.url || "";
        /* ✅ backend field is thumbnailUrl, not thumbnail */
        const thumbnailUrl =
          typeof v?.thumbnailUrl === "string"
            ? v.thumbnailUrl
            : typeof v?.thumbnail === "string"
            ? v.thumbnail
            : "";
        const title = text(v?.title);
        return { url, thumbnailUrl, title };
      })
      .filter((v) => v.url || v.thumbnailUrl)
      .slice(0, 5),
  };

  /* =========================================================
     DETAILS  (POST /:productId/details)
     ---------------------------------------------------------
     ✅ highlights / features are ARRAYS.
     ✅ All caps match backend maximums.
  ========================================================= */
  const detailsPayload = {
    ingredients: sliceOrNull(details.ingredients, 10000),
    benefits: sliceOrNull(details.benefits, 10000),
    usage: sliceOrNull(details.usage, 10000),
    careInstructions: sliceOrNull(details.careInstructions, 10000),
    safetyWarning: sliceOrNull(details.safety, 10000),
    whatsInTheBox: sliceOrNull(details.inBox, 10000),
    materials: sliceOrNull(details.materials, 2000),
    importantInformation: sliceOrNull(details.importantInformation, 10000),
    highlights: toLines(details.highlights, 20, 200),
    features: toLines(details.features, 30, 200),
  };

  /* =========================================================
     USAGE STEPS  (POST /:productId/usage-steps)
  ========================================================= */
  const usageStepsPayload = arr(details.usageSteps)
    .map((s) => {
      const title = text(s?.title ?? s?.value);
      const description = text(s?.description ?? s?.value);
      if (!title || !description) return null;
      return {
        title: title.slice(0, 150),
        description: description.slice(0, 5000),
      };
    })
    .filter(Boolean)
    /* ✅ renumber sequentially after filtering */
    .map((s, i) => ({ ...s, stepNumber: i + 1 }));

  /* =========================================================
     VARIANTS  (POST /:productId/variants)
  ========================================================= */
  const variantsPayload = variants
    .map((v) => {
      const name = text(v?.name);
      if (!name) return null;
      return {
        name,
        sku: upperOrNull(v?.sku),
        price: numOrNull(v?.price),
        oldPrice: numOrNull(v?.oldPrice),
        stock: intOrNull(v?.stock) ?? 0,
        unit: text(v?.unit) || "PCS",
        status: upper(v?.status) || "ACTIVE",
        image: textOrNull(v?.image),
        color: textOrNull(v?.color),
        size: textOrNull(v?.size),
        material: textOrNull(v?.material),
        weight: textOrNull(v?.weight),
        /* ✅ attributes forwarded (object, max 50 keys) */
        attributes:
          v?.attributes && typeof v.attributes === "object"
            ? v.attributes
            : undefined,
      };
    })
    .filter(Boolean);

  /* =========================================================
     SPECIFICATIONS  (POST /:productId/specifications)
     Global sortOrder across all groups.
     ✅ caps raised to match the backend.
  ========================================================= */
  const specificationsPayload = [];
  let specOrder = 0;
  for (const [group, rows] of Object.entries(specs)) {
    for (const r of arr(rows)) {
      const k = text(r?.key);
      const val = text(r?.value);
      if (!k || !val) continue;
      specificationsPayload.push({
        group: text(group).slice(0, 100) || null,
        key: k.slice(0, 120),
        value: val.slice(0, 5000),
        sortOrder: specOrder++,
      });
    }
  }

  /* =========================================================
     NUTRITION  (POST /:productId/nutrition)
     ---------------------------------------------------------
     ✅ foodCategory NOT sent — backend removed it.
     ✅ vegType reads vegType OR dietType.
  ========================================================= */
  const nutritionRows = arr(nutrition.nutrition)
    .filter((n) => text(n?.label) && text(n?.value))
    .map((n) => [
      text(n.label).slice(0, 100),
      text(n.value).slice(0, 200),
    ]);

  const nutritionPayload = {
    vegType: normaliseVegType(nutrition.vegType ?? nutrition.dietType),
    ingredients: sliceOrNull(nutrition.ingredients, 10000),
    allergens: sliceOrNull(nutrition.allergens, 5000),
    nutritionData: Object.fromEntries(nutritionRows),
    servingSize: textOrNull(nutrition.servingSize),
    netQuantity: textOrNull(nutrition.netQuantity),
    batchNumber: textOrNull(nutrition.batchNumber),
    fssaiLicense: upperOrNull(nutrition.fssai),
    storageInstructions: sliceOrNull(nutrition.storage, 5000),
  };

  /* =========================================================
     SHIPPING  (POST /:productId/shipping)
     ---------------------------------------------------------
     ✅ Field names aligned with the backend model:
       deliveryInformation, shippingMethod, shippingCharge,
       earliestDelivery, maximumDelivery, shippingFrom,
       codAvailable, weight/length/width/height,
       packageType, shippingRegions[], shippingRestrictions,
       autoIncreaseShipDate, freeShipping, shippingAvailable.
     ✅ `regions` string is now split into `shippingRegions[]`.
     ✅ `deliveryTime` is dropped (not a backend field).
  ========================================================= */
  const shippingPayload = {
    freeShipping: bool(shipping.freeShipping),
    shippingAvailable: bool(shipping.available),
    autoIncreaseShipDate: bool(shipping.autoIncreaseShipDate),
    deliveryInformation: sliceOrNull(shipping.info, 5000),
    shippingMethod: textOrNull(shipping.method),
    shippingCharge: bool(shipping.freeShipping)
      ? 0
      : num(shipping.charge, 0),
    earliestDelivery: dateOnlyOrNull(shipping.earliest),
    maximumDelivery: dateOnlyOrNull(shipping.maximum),
    shippingFrom: textOrNull(shipping.shipFrom),
    codAvailable: bool(shipping.cod),

    weight: numOrNull(shipping.weight),
    length: numOrNull(shipping.length),
    width: numOrNull(shipping.width),
    height: numOrNull(shipping.height),
    packageType: textOrNull(shipping.packageType),
    shippingRegions: toList(shipping.regions, 100, 100),
    shippingRestrictions: sliceOrNull(shipping.restrictions, 5000),
  };

  /* =========================================================
     OFFER  (PUT /:productId/offer)
  ========================================================= */
  const offerPayload = offers.offerEnabled
    ? {
        enabled: true,
        title: text(offers.offerTitle),
        type: normaliseOfferType(offers.offerType),
        value: numOrNull(offers.offerValue),
        startDate: dateOrNull(offers.offerStart),
        endDate: dateOrNull(offers.offerEnd),
        minimumQuantity: intOrNull(offers.offerMinimumQuantity) ?? 1,
        maximumDiscount: numOrNull(offers.offerMaximumDiscount),
        usageLimit: intOrNull(offers.offerUsageLimit),
      }
    : null;

  /* =========================================================
     COUPON  (PUT /:productId/coupon)
  ========================================================= */
  const couponPayload = offers.couponEnabled
    ? {
        enabled: true,
        code: upper(offers.couponCode),
        discountType: normaliseCouponType(offers.couponDiscountType),
        discount: numOrNull(offers.couponDiscount),
        minimumOrderValue: num(offers.couponMinOrder, 0),
        maximumDiscount: numOrNull(offers.couponMaxDiscount),
        startDate: dateOrNull(offers.couponStart),
        endDate: dateOrNull(offers.couponEnd),
        usageLimit: intOrNull(offers.couponUsageLimit),
        perUserLimit: intOrNull(offers.couponPerUserLimit) ?? 1,
      }
    : null;

  /* =========================================================
     REWARD  (POST /:productId/reward)
     ✅ eligibilityRules forwarded.
  ========================================================= */
  const rewardPayload = offers.coinsEnabled
    ? {
        enabled: true,
        coinsEarned: intOrNull(offers.coinsEarned) ?? 0,
        coinsRequiredToRedeem: intOrNull(offers.coinsRequired) ?? 0,
        maximumCoinsRedeemable: intOrNull(offers.coinsMaxRedeem) ?? 0,
        eligibilityRules: sliceOrNull(offers.eligibilityRules, 5000),
      }
    : null;

  /* =========================================================
     RETURN POLICY  (POST /:productId/return-policy)
     ---------------------------------------------------------
     ✅ `returnUntil` NOT sent — backend removed it.
     ✅ `refundAvailable` included.
     ✅ `refundProcessingTime` gated on refundAvailable.
     ✅ `replacementAvailable` reads either form name.
  ========================================================= */
  const refundAvailable = bool(returnsSec.refundAvailable);
  const returnable = bool(returnsSec.returnable);
  const cancellationAvailable = bool(returnsSec.cancelAvailable);

  const returnPolicyPayload = {
    cancellationAvailable,
    cancellationPolicy: sliceOrNull(returnsSec.cancelPolicy, 5000),
    returnable,
    returnPolicy: sliceOrNull(returnsSec.returnPolicy, 5000),
    returnConditions: sliceOrNull(returnsSec.returnConditions, 5000),
    nonReturnableConditions: sliceOrNull(
      returnsSec.nonReturnableConditions,
      5000
    ),
    refundMethod: normaliseRefundMethod(returnsSec.refundMethod),
    refundAvailable,
    refundProcessingTime: refundAvailable
      ? sliceOrNull(returnsSec.refundProcessingTime, 100)
      : null,
    replacementAvailable: bool(
      returnsSec.replacementAvailable ?? returnsSec.replacement
    ),
  };

  /* =========================================================
     WARRANTY  (POST /:productId/warranty)
  ========================================================= */
  const warrantyPayload = {
    available: bool(warranty.available),
    duration: sliceOrNull(warranty.duration, 80),
    type: sliceOrNull(warranty.type, 80),
    provider: sliceOrNull(warranty.provider, 180),
    description: sliceOrNull(warranty.description, 5000),
    conditions: sliceOrNull(warranty.conditions, 5000),
    exclusions: sliceOrNull(warranty.exclusions, 5000),
    serviceCenter: sliceOrNull(warranty.serviceCenter, 500),
  };

  /* =========================================================
     COMPLIANCE  (POST /:productId/compliance)
  ========================================================= */
  const compliancePayload = {
    certifications: buildCertifications(compliance),
    bis: textOrNull(compliance.bis),
    isi: textOrNull(compliance.isi),
    ce: textOrNull(compliance.ce),
    rohs: textOrNull(compliance.rohs),
    fssai: upperOrNull(compliance.fssai),
    countryOfOrigin: textOrNull(compliance.countryOfOrigin),
    manufacturer: textOrNull(compliance.manufacturer),
    importer: textOrNull(compliance.importer),
    license: textOrNull(compliance.license),
    regulatoryInformation: sliceOrNull(
      compliance.regulatoryInformation,
      5000
    ),
    safetyInformation: sliceOrNull(compliance.safetyInformation, 5000),
  };

  /* =========================================================
     SECTION PRESENCE FLAGS
     ---------------------------------------------------------
     `warranty`, `returnPolicy`, `compliance` are only sent
     when they contain meaningful data. This prevents the
     orchestrator from creating empty rows on every save.
  ========================================================= */

  const hasMeaningfulWarranty =
    warrantyPayload.available === true ||
    warrantyPayload.duration ||
    warrantyPayload.type ||
    warrantyPayload.provider ||
    warrantyPayload.description ||
    warrantyPayload.conditions ||
    warrantyPayload.exclusions ||
    warrantyPayload.serviceCenter;

  const hasMeaningfulReturnPolicy =
    returnPolicyPayload.cancellationAvailable === true ||
    returnPolicyPayload.returnable === true ||
    returnPolicyPayload.refundAvailable === true ||
    returnPolicyPayload.replacementAvailable === true ||
    returnPolicyPayload.cancellationPolicy ||
    returnPolicyPayload.returnPolicy ||
    returnPolicyPayload.returnConditions ||
    returnPolicyPayload.nonReturnableConditions ||
    returnPolicyPayload.refundMethod ||
    returnPolicyPayload.refundProcessingTime;

  const hasMeaningfulCompliance =
    compliancePayload.certifications.length > 0 ||
    compliancePayload.bis ||
    compliancePayload.isi ||
    compliancePayload.ce ||
    compliancePayload.rohs ||
    compliancePayload.fssai ||
    compliancePayload.countryOfOrigin ||
    compliancePayload.manufacturer ||
    compliancePayload.importer ||
    compliancePayload.license ||
    compliancePayload.regulatoryInformation ||
    compliancePayload.safetyInformation;

  const nutritionHasData = (() => {
    for (const v of Object.values(nutritionPayload)) {
      if (v == null) continue;
      if (typeof v === "object") {
        if (Object.keys(v).length > 0) return true;
      } else {
        return true;
      }
    }
    return false;
  })();

  const shippingHasData = (() => {
    for (const v of Object.values(shippingPayload)) {
      if (v == null) continue;
      if (Array.isArray(v)) {
        if (v.length > 0) return true;
      } else if (typeof v === "boolean") {
        if (v === true) return true;
      } else if (typeof v === "number") {
        if (v !== 0) return true;
      } else if (v !== "") {
        return true;
      }
    }
    return false;
  })();

  /* =========================================================
     FINAL RETURN
  ========================================================= */
  const payload = {
    product: productPayload,
    media: mediaPayload,
    details: detailsPayload,
    usageSteps: usageStepsPayload,
    variants: variantsPayload,
    specifications: specificationsPayload,
    nutrition: nutritionPayload,
    shipping: shippingPayload,
    offer: offerPayload,
    coupon: couponPayload,
    reward: rewardPayload,
    returnPolicy: returnPolicyPayload,
    warranty: warrantyPayload,
    compliance: compliancePayload,
  };

  payload.sections = {
    media: Boolean(
      mediaPayload.mainImage ||
        mediaPayload.gallery.length ||
        mediaPayload.videos.length
    ),
    details: Object.values(detailsPayload).some((v) => {
      if (v == null) return false;
      if (Array.isArray(v)) return v.length > 0;
      return true;
    }),
    usageSteps: usageStepsPayload.length > 0,
    variants: variantsPayload.length > 0,
    specifications: specificationsPayload.length > 0,
    nutrition: nutritionHasData,
    shipping: shippingHasData,
    offer: offerPayload !== null,
    coupon: couponPayload !== null,
    reward: rewardPayload !== null,
    returnPolicy: hasMeaningfulReturnPolicy,
    warranty: hasMeaningfulWarranty,
    compliance: hasMeaningfulCompliance,
  };

  return payload;
}

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default buildProductPayload;