// src/utils/seller/productHelpers.js

/* =========================================================
   ID GENERATOR
========================================================= */

export const createId = (prefix = "item") => {
  return `${prefix}-${Date.now()}-${Math.random()
    .toString(36)
    .substring(2, 9)}`;
};


/* =========================================================
   EMPTY VARIANT
========================================================= */

export const createEmptyVariant = () => ({
  id: createId("variant"),

  name: "",
  sku: "",

  price: "",
  stock: "",

  attributes: [
    {
      name: "",
      value: "",
    },
  ],
});


/* =========================================================
   EMPTY SPECIFICATION
========================================================= */

export const createEmptySpecification = () => ({
  id: createId("specification"),

  key: "",
  value: "",
});


/* =========================================================
   EMPTY NUTRITION
========================================================= */

export const createEmptyNutrition = () => ({
  id: createId("nutrition"),

  key: "",
  value: "",
  unit: "",
});


/* =========================================================
   EMPTY USAGE STEP
========================================================= */

export const createEmptyUsageStep = () => ({
  id: createId("usage-step"),

  value: "",
});


/* =========================================================
   EMPTY GALLERY IMAGE
========================================================= */

export const createEmptyGalleryImage = () => ({
  id: createId("gallery"),

  url: "",
  source: "url",
  file: null,
  preview: "",
});


/* =========================================================
   EMPTY PRODUCT VIDEO
========================================================= */

export const createEmptyProductVideo = () => ({
  id: createId("video"),

  url: "",
  source: "url",

  file: null,

  thumbnail: "",
  thumbnailFile: null,

  title: "",

  preview: "",
});


/* =========================================================
   PRODUCT TYPES
========================================================= */

export const PRODUCT_TYPES = [
  "Food",
  "Dairy",
  "Grocery",
  "Beverage",
  "Bakery",
  "Snacks",

  "Fashion",
  "Footwear",
  "Bags & Accessories",

  "Electronics",
  "Mobiles",
  "Laptops",
  "Computers",
  "Cameras",
  "Audio",
  "Home Appliances",

  "Furniture",
  "Home & Living",
  "Kitchen",
  "Home Decor",

  "Beauty",
  "Personal Care",
  "Health & Wellness",

  "Sports",
  "Fitness",
  "Outdoor",

  "Automotive",
  "Books",
  "Toys",
  "Jewellery",
  "Watches",

  "Pet Supplies",
  "Office Supplies",
  "Tools & Hardware",

  "General Product",
];


/* =========================================================
   PRODUCT STATUS
========================================================= */

export const PRODUCT_STATUSES = [
  "Active",
  "Draft",
  "Out of Stock",
  "Inactive",
];


/* =========================================================
   BADGES
========================================================= */

export const PRODUCT_BADGES = [
  "",
  "Best Seller",
  "New",
  "Featured",
  "Trending",
  "Limited Stock",
  "Hot Deal",
  "Special Offer",
];


/* =========================================================
   SHIPPING METHODS
========================================================= */

export const SHIPPING_METHODS = [
  "Standard",
  "Express",
  "Same Day",
  "Next Day",
  "Scheduled",
  "Other",
];


/* =========================================================
   FOOD CATEGORIES
========================================================= */

export const FOOD_CATEGORIES = [
  "Dairy",
  "Bakery",
  "Grocery",
  "Beverage",
  "Snacks",
  "Fruits",
  "Vegetables",
  "Frozen Food",
  "Meat",
  "Seafood",
  "Ready to Eat",
  "Organic",
  "Other",
];


/* =========================================================
   FOOD TYPE
========================================================= */

export const FOOD_TYPES = [
  "Vegetarian",
  "Non-Vegetarian",
  "Vegan",
  "Egg",
  "Jain",
  "Other",
];


/* =========================================================
   REFUND METHODS
========================================================= */

export const REFUND_METHODS = [
  "Original Payment",
  "Wallet",
  "Replacement",
  "Exchange",
  "Other",
];


/* =========================================================
   WARRANTY TYPES
========================================================= */

export const WARRANTY_TYPES = [
  "Manufacturer",
  "Seller",
  "Brand",
  "No Warranty",
];


/* =========================================================
   CREATE INITIAL PRODUCT
========================================================= */

export const createInitialProduct = () => ({
  /* =======================================================
     BASIC INFORMATION
  ======================================================== */

  basic: {
    productName: "",

    productType: "General Product",

    category: "",

    subcategory: "",

    brand: "",

    sku: "",

    seller: "",

    productStatus: "Draft",

    price: "",

    oldPrice: "",

    discount: "",

    tax: "",

    gst: "",

    stockQuantity: "",

    lowStockAlert: "",

    unit: "",

    minimumOrderQuantity: "1",

    badge: "",

    tags: [],

    manufacturingDate: "",

    bestBefore: "",

    expiryDate: "",

    returnUntil: "",

    warranty: "",

    subDescription: "",

    description: "",
  },


  /* =======================================================
     PRODUCT MEDIA
  ======================================================== */

  media: {
    mainImage: {
      url: "",
      source: "url",
      file: null,
      preview: "",
    },

    galleryImages: [],

    videos: [],
  },


  /* =======================================================
     PRODUCT DETAILS
  ======================================================== */

  details: {
    ingredients: "",

    benefits: "",

    usage: "",

    usageSteps: [
      createEmptyUsageStep(),
    ],

    careInstructions: "",

    safetyWarning: "",
  },


  /* =======================================================
     VARIANTS
  ======================================================== */

  variants: [],


  /* =======================================================
     SPECIFICATIONS
  ======================================================== */

  specifications: {
    technical: [
      createEmptySpecification(),
    ],

    design: [
      createEmptySpecification(),
    ],

    performance: [
      createEmptySpecification(),
    ],

    additional: [
      createEmptySpecification(),
    ],
  },


  /* =======================================================
     FOOD / DAIRY / NUTRITION
  ======================================================== */

  nutrition: {
    enabled: false,

    foodCategory: "",

    foodType: "Vegetarian",

    ingredients: "",

    allergens: "",

    nutritionValues: [],

    servingSize: "",

    netQuantity: "",

    batchNumber: "",

    fssaiNumber: "",

    storageInstructions: "",

    preparationInstructions: "",

    shelfLife: "",

    countryOfOrigin: "",
  },


  /* =======================================================
     SELLER INFORMATION
  ======================================================== */

  sellerInformation: {
    verifiedSeller: false,

    rating: "0",

    location: "",

    responseRate: "",

    responseTime: "",

    experience: "",

    storeName: "",

    contactSupport: "",
  },


  /* =======================================================
     SHIPPING
  ======================================================== */

  shipping: {
    freeShipping: false,

    shippingAvailable: true,

    deliveryInformation: "",

    earliestDelivery: "",

    maximumDelivery: "",

    shippingFrom: "",

    shippingMethod: "Standard",

    shippingCharge: "",

    estimatedShippingTime: "",

    cashOnDelivery: false,

    codAvailable: false,
  },


  /* =======================================================
     CANCEL & RETURN
  ======================================================== */

  cancelReturn: {
    cancellationAvailable: false,

    cancellationPolicy: "",

    returnable: false,

    returnUntil: "",

    returnPolicy: "",

    returnConditions: "",

    refundMethod: "Original Payment",
  },


  /* =======================================================
     OFFERS
  ======================================================== */

  offers: {
    enabled: false,

    title: "",

    description: "",

    type: "Percentage",

    value: "",

    startDate: "",

    endDate: "",
  },


  /* =======================================================
     COUPONS
  ======================================================== */

  coupons: {
    enabled: false,

    code: "",

    description: "",

    discountType: "Percentage",

    discountValue: "",

    minimumOrderValue: "",

    maximumDiscount: "",

    usageLimit: "",

    startDate: "",

    endDate: "",
  },


  /* =======================================================
     REWARD COINS
  ======================================================== */

  rewardCoins: {
    enabled: false,

    coins: "",

    minimumOrderValue: "",

    maximumCoins: "",
  },


  /* =======================================================
     WARRANTY
  ======================================================== */

  warrantyDetails: {
    warrantyAvailable: false,

    duration: "",

    type: "Manufacturer",

    provider: "",

    description: "",
  },


  /* =======================================================
     COMPLIANCE
  ======================================================== */

  compliance: {
    certifications: "",

    licenses: "",

    countryOfOrigin: "",

    manufacturer: "",

    importer: "",

    packer: "",

    marketer: "",
  },


  /* =======================================================
     SEO
  ======================================================== */

  seo: {
    metaTitle: "",

    metaDescription: "",

    keywords: [],

    slug: "",

    canonicalUrl: "",
  },


  /* =======================================================
     SYSTEM INFORMATION
  ======================================================== */

  system: {
    createdAt: "",

    updatedAt: "",

    createdBy: "",

    version: 1,
  },
});


/* =========================================================
   RESET PRODUCT
========================================================= */

export const resetProduct = () => {
  return createInitialProduct();
};


/* =========================================================
   CLONE PRODUCT
========================================================= */

export const cloneProduct = (product) => {
  if (!product) {
    return createInitialProduct();
  }

  return JSON.parse(
    JSON.stringify(product)
  );
};


/* =========================================================
   NORMALIZE PRODUCT
   Useful before sending product to backend
========================================================= */

export const normalizeProduct = (product) => {
  const initial = createInitialProduct();

  return {
    ...initial,

    ...product,

    basic: {
      ...initial.basic,
      ...(product?.basic || {}),
    },

    media: {
      ...initial.media,
      ...(product?.media || {}),
      galleryImages:
        Array.isArray(
          product?.media?.galleryImages
        )
          ? product.media.galleryImages
          : [],

      videos:
        Array.isArray(
          product?.media?.videos
        )
          ? product.media.videos
          : [],
    },

    details: {
      ...initial.details,
      ...(product?.details || {}),
      usageSteps:
        Array.isArray(
          product?.details?.usageSteps
        )
          ? product.details.usageSteps
          : [],
    },

    variants:
      Array.isArray(product?.variants)
        ? product.variants
        : [],

    specifications: {
      ...initial.specifications,
      ...(product?.specifications || {}),
    },

    nutrition: {
      ...initial.nutrition,
      ...(product?.nutrition || {}),
      nutritionValues:
        Array.isArray(
          product?.nutrition?.nutritionValues
        )
          ? product.nutrition.nutritionValues
          : [],
    },

    sellerInformation: {
      ...initial.sellerInformation,
      ...(product?.sellerInformation || {}),
    },

    shipping: {
      ...initial.shipping,
      ...(product?.shipping || {}),
    },

    cancelReturn: {
      ...initial.cancelReturn,
      ...(product?.cancelReturn || {}),
    },

    offers: {
      ...initial.offers,
      ...(product?.offers || {}),
    },

    coupons: {
      ...initial.coupons,
      ...(product?.coupons || {}),
    },

    rewardCoins: {
      ...initial.rewardCoins,
      ...(product?.rewardCoins || {}),
    },

    warrantyDetails: {
      ...initial.warrantyDetails,
      ...(product?.warrantyDetails || {}),
    },

    compliance: {
      ...initial.compliance,
      ...(product?.compliance || {}),
    },

    seo: {
      ...initial.seo,
      ...(product?.seo || {}),
    },
  };
};


/* =========================================================
   EXPORT DEFAULT
========================================================= */

export default {
  createId,
  createInitialProduct,
  createEmptyVariant,
  createEmptySpecification,
  createEmptyNutrition,
  createEmptyUsageStep,
  createEmptyGalleryImage,
  createEmptyProductVideo,
  normalizeProduct,
  cloneProduct,
  resetProduct,

  PRODUCT_TYPES,
  PRODUCT_STATUSES,
  PRODUCT_BADGES,
  SHIPPING_METHODS,
  FOOD_CATEGORIES,
  FOOD_TYPES,
  REFUND_METHODS,
  WARRANTY_TYPES,
};