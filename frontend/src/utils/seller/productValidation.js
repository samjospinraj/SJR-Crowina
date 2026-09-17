// src/utils/seller/productValidation.js

/* =========================================================
   PRODUCT VALIDATION
   Universal Seller Product Form
========================================================= */


/* =========================================================
   CONSTANTS
========================================================= */

const MAX_GALLERY_IMAGES = 5;
const MAX_PRODUCT_VIDEOS = 5;

const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_SIZE = 100 * 1024 * 1024; // 100 MB

const IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
];

const VIDEO_TYPES = [
  "video/mp4",
  "video/webm",
  "video/ogg",
  "video/quicktime",
];


/* =========================================================
   PRODUCT TYPES
========================================================= */

const FOOD_PRODUCT_TYPES = [
  "Food",
  "Dairy",
  "Grocery",
  "Beverage",
  "Bakery",
  "Snacks",
];


/* =========================================================
   HELPERS
========================================================= */

const isEmpty = (value) => {
  if (value === null || value === undefined) {
    return true;
  }

  if (typeof value === "string") {
    return value.trim() === "";
  }

  if (Array.isArray(value)) {
    return value.length === 0;
  }

  return false;
};


const isNumber = (value) => {
  if (value === null || value === undefined || value === "") {
    return false;
  }

  return !Number.isNaN(Number(value));
};


const isPositiveNumber = (value) => {
  if (!isNumber(value)) {
    return false;
  }

  return Number(value) >= 0;
};


const isPositiveInteger = (value) => {
  if (!isNumber(value)) {
    return false;
  }

  return (
    Number(value) >= 0 &&
    Number.isInteger(Number(value))
  );
};


const isValidUrl = (value) => {
  if (isEmpty(value)) {
    return false;
  }

  try {
    const url = new URL(value);

    return (
      url.protocol === "http:" ||
      url.protocol === "https:"
    );
  } catch {
    return false;
  }
};


const isValidDate = (value) => {
  if (isEmpty(value)) {
    return false;
  }

  const date = new Date(value);

  return !Number.isNaN(date.getTime());
};


const getDate = (value) => {
  if (!isValidDate(value)) {
    return null;
  }

  return new Date(value);
};


const addError = (
  errors,
  messages,
  field,
  message
) => {
  if (!errors[field]) {
    errors[field] = message;
    messages.push(message);
  }
};


const addInlineError = (
  errors,
  field,
  message
) => {
  if (!errors[field]) {
    errors[field] = message;
  }
};


/* =========================================================
   FILE VALIDATION
========================================================= */

const validateImageFile = (
  file,
  field,
  errors,
  messages
) => {
  if (!file) {
    return;
  }

  if (!IMAGE_TYPES.includes(file.type)) {
    addError(
      errors,
      messages,
      field,
      "Only JPG, JPEG, PNG, WEBP or GIF image files are allowed."
    );
  }

  if (file.size > MAX_IMAGE_SIZE) {
    addError(
      errors,
      messages,
      field,
      "Image file size must not exceed 10 MB."
    );
  }
};


const validateVideoFile = (
  file,
  field,
  errors,
  messages
) => {
  if (!file) {
    return;
  }

  if (!VIDEO_TYPES.includes(file.type)) {
    addError(
      errors,
      messages,
      field,
      "Only MP4, WEBM, OGG or MOV video files are allowed."
    );
  }

  if (file.size > MAX_VIDEO_SIZE) {
    addError(
      errors,
      messages,
      field,
      "Video file size must not exceed 100 MB."
    );
  }
};


/* =========================================================
   BASIC INFORMATION
========================================================= */

const validateBasicInformation = (
  product,
  errors,
  messages
) => {
  const basic = product?.basic || {};

  /* Product Name */

  if (isEmpty(basic.productName)) {
    addError(
      errors,
      messages,
      "basic.productName",
      "Product Name is required."
    );
  }


  /* Product Type */

  if (isEmpty(basic.productType)) {
    addError(
      errors,
      messages,
      "basic.productType",
      "Product Type is required."
    );
  }


  /* Category */

  if (isEmpty(basic.category)) {
    addError(
      errors,
      messages,
      "basic.category",
      "Category is required."
    );
  }


  /* Subcategory */

  if (isEmpty(basic.subcategory)) {
    addError(
      errors,
      messages,
      "basic.subcategory",
      "Subcategory is required."
    );
  }


  /* Seller */

  if (isEmpty(basic.seller)) {
    addError(
      errors,
      messages,
      "basic.seller",
      "Seller is required."
    );
  }


  /* Price */

  if (isEmpty(basic.price)) {
    addError(
      errors,
      messages,
      "basic.price",
      "Price is required."
    );
  } else if (!isPositiveNumber(basic.price)) {
    addError(
      errors,
      messages,
      "basic.price",
      "Price must be a valid positive number."
    );
  }


  /* Old Price */

  if (
    !isEmpty(basic.oldPrice) &&
    !isPositiveNumber(basic.oldPrice)
  ) {
    addError(
      errors,
      messages,
      "basic.oldPrice",
      "Old Price must be a valid number."
    );
  }


  /* Old Price > Price */

  if (
    !isEmpty(basic.oldPrice) &&
    isPositiveNumber(basic.oldPrice) &&
    isPositiveNumber(basic.price) &&
    Number(basic.oldPrice) < Number(basic.price)
  ) {
    addError(
      errors,
      messages,
      "basic.oldPrice",
      "Old Price should not be lower than Price."
    );
  }


  /* Discount */

  if (
    !isEmpty(basic.discount) &&
    !isPositiveNumber(basic.discount)
  ) {
    addError(
      errors,
      messages,
      "basic.discount",
      "Discount must be a valid number."
    );
  }


  /* Tax */

  if (
    !isEmpty(basic.tax) &&
    !isPositiveNumber(basic.tax)
  ) {
    addError(
      errors,
      messages,
      "basic.tax",
      "Tax must be a valid number."
    );
  }


  /* GST */

  if (
    !isEmpty(basic.gst) &&
    !isPositiveNumber(basic.gst)
  ) {
    addError(
      errors,
      messages,
      "basic.gst",
      "GST must be a valid number."
    );
  }


  /* Stock */

  if (isEmpty(basic.stockQuantity)) {
    addError(
      errors,
      messages,
      "basic.stockQuantity",
      "Stock Quantity is required."
    );
  } else if (
    !isPositiveInteger(basic.stockQuantity)
  ) {
    addError(
      errors,
      messages,
      "basic.stockQuantity",
      "Stock Quantity must be a valid whole number."
    );
  }


  /* Low Stock Alert */

  if (
    !isEmpty(basic.lowStockAlert) &&
    !isPositiveInteger(basic.lowStockAlert)
  ) {
    addError(
      errors,
      messages,
      "basic.lowStockAlert",
      "Low Stock Alert must be a whole number."
    );
  }


  /* Minimum Order Quantity */

  if (
    !isEmpty(basic.minimumOrderQuantity) &&
    !isPositiveInteger(
      basic.minimumOrderQuantity
    )
  ) {
    addError(
      errors,
      messages,
      "basic.minimumOrderQuantity",
      "Minimum Order Quantity must be a whole number."
    );
  }


  /* Manufacturing Date */

  if (
    !isEmpty(basic.manufacturingDate) &&
    !isValidDate(basic.manufacturingDate)
  ) {
    addError(
      errors,
      messages,
      "basic.manufacturingDate",
      "Manufacturing Date is invalid."
    );
  }


  /* Best Before */

  if (
    !isEmpty(basic.bestBefore) &&
    !isValidDate(basic.bestBefore)
  ) {
    addError(
      errors,
      messages,
      "basic.bestBefore",
      "Best Before / Expiry date is invalid."
    );
  }


  /* Return Until */

  if (
    !isEmpty(basic.returnUntil) &&
    !isValidDate(basic.returnUntil)
  ) {
    addError(
      errors,
      messages,
      "basic.returnUntil",
      "Return Until date is invalid."
    );
  }


  /* Date Order */

  const manufacturingDate =
    getDate(basic.manufacturingDate);

  const bestBefore =
    getDate(basic.bestBefore);

  const returnUntil =
    getDate(basic.returnUntil);


  if (
    manufacturingDate &&
    bestBefore &&
    bestBefore < manufacturingDate
  ) {
    addError(
      errors,
      messages,
      "basic.bestBefore",
      "Best Before date cannot be before Manufacturing Date."
    );
  }


  if (
    manufacturingDate &&
    returnUntil &&
    returnUntil < manufacturingDate
  ) {
    addError(
      errors,
      messages,
      "basic.returnUntil",
      "Return Until date cannot be before Manufacturing Date."
    );
  }


  /* Main Description */

  if (isEmpty(basic.description)) {
    addError(
      errors,
      messages,
      "basic.description",
      "Main Description is required."
    );
  }
};


/* =========================================================
   PRODUCT MEDIA
========================================================= */

const validateMedia = (
  product,
  errors,
  messages
) => {
  const media = product?.media || {};

  const mainImage = media.mainImage || {};


  /* Main Image */

  const hasMainImage =
    !isEmpty(mainImage.url) ||
    !!mainImage.file ||
    !isEmpty(mainImage.preview);


  if (!hasMainImage) {
    addError(
      errors,
      messages,
      "media.mainImage",
      "Main Image is required."
    );
  }


  /* Main Image URL */

  if (
    !isEmpty(mainImage.url) &&
    !isValidUrl(mainImage.url)
  ) {
    addError(
      errors,
      messages,
      "media.mainImage.url",
      "Main Image URL is invalid."
    );
  }


  /* Main Image File */

  if (mainImage.file) {
    validateImageFile(
      mainImage.file,
      "media.mainImage",
      errors,
      messages
    );
  }


  /* Gallery */

  const galleryImages =
    Array.isArray(media.galleryImages)
      ? media.galleryImages
      : [];


  if (
    galleryImages.length >
    MAX_GALLERY_IMAGES
  ) {
    addError(
      errors,
      messages,
      "media.galleryImages",
      "Maximum 5 gallery images are allowed."
    );
  }


  galleryImages.forEach(
    (image, index) => {
      if (
        !isEmpty(image.url) &&
        !isValidUrl(image.url)
      ) {
        addInlineError(
          errors,
          `media.galleryImages.${index}.url`,
          `Gallery image ${index + 1} URL is invalid.`
        );

        messages.push(
          `Gallery image ${index + 1} URL is invalid.`
        );
      }

      if (image.file) {
        validateImageFile(
          image.file,
          `media.galleryImages.${index}`,
          errors,
          messages
        );
      }

      const hasImage =
        !isEmpty(image.url) ||
        !!image.file ||
        !isEmpty(image.preview);

      if (!hasImage) {
        addError(
          errors,
          messages,
          `media.galleryImages.${index}`,
          `Gallery image ${index + 1} is empty.`
        );
      }
    }
  );


  /* Videos */

  const videos =
    Array.isArray(media.videos)
      ? media.videos
      : [];


  if (
    videos.length >
    MAX_PRODUCT_VIDEOS
  ) {
    addError(
      errors,
      messages,
      "media.videos",
      "Maximum 5 product videos are allowed."
    );
  }


  videos.forEach(
    (video, index) => {
      const hasVideo =
        !isEmpty(video.url) ||
        !!video.file ||
        !isEmpty(video.preview);


      if (!hasVideo) {
        addError(
          errors,
          messages,
          `media.videos.${index}`,
          `Product video ${index + 1} is empty.`
        );
      }


      if (
        !isEmpty(video.url) &&
        !isValidUrl(video.url)
      ) {
        addError(
          errors,
          messages,
          `media.videos.${index}.url`,
          `Product video ${index + 1} URL is invalid.`
        );
      }


      if (video.file) {
        validateVideoFile(
          video.file,
          `media.videos.${index}`,
          errors,
          messages
        );
      }


      if (video.thumbnailFile) {
        validateImageFile(
          video.thumbnailFile,
          `media.videos.${index}.thumbnail`,
          errors,
          messages
        );
      }
    }
  );
};


/* =========================================================
   PRODUCT DETAILS
========================================================= */

const validateProductDetails = (
  product,
  errors,
  messages
) => {
  const details =
    product?.details || {};

  const usageSteps =
    Array.isArray(details.usageSteps)
      ? details.usageSteps
      : [];


  usageSteps.forEach(
    (step, index) => {
      if (
        !step ||
        isEmpty(step.value)
      ) {
        addError(
          errors,
          messages,
          `details.usageSteps.${index}`,
          `Usage Step ${index + 1} cannot be empty.`
        );
      }
    }
  );
};


/* =========================================================
   VARIANTS
========================================================= */

const validateVariants = (
  product,
  errors,
  messages
) => {
  const variants =
    Array.isArray(product?.variants)
      ? product.variants
      : [];


  variants.forEach(
    (variant, index) => {
      if (isEmpty(variant.name)) {
        addError(
          errors,
          messages,
          `variants.${index}.name`,
          `Variant ${index + 1} name is required.`
        );
      }


      if (
        !isEmpty(variant.price) &&
        !isPositiveNumber(
          variant.price
        )
      ) {
        addError(
          errors,
          messages,
          `variants.${index}.price`,
          `Variant ${index + 1} price is invalid.`
        );
      }


      if (
        !isEmpty(variant.stock) &&
        !isPositiveInteger(
          variant.stock
        )
      ) {
        addError(
          errors,
          messages,
          `variants.${index}.stock`,
          `Variant ${index + 1} stock must be a whole number.`
        );
      }


      const attributes =
        Array.isArray(
          variant.attributes
        )
          ? variant.attributes
          : [];


      attributes.forEach(
        (attribute, attributeIndex) => {
          const hasName =
            !isEmpty(attribute?.name);

          const hasValue =
            !isEmpty(attribute?.value);


          if (
            (hasName && !hasValue) ||
            (!hasName && hasValue)
          ) {
            addError(
              errors,
              messages,
              `variants.${index}.attributes.${attributeIndex}`,
              `Variant ${index + 1} attribute name and value must both be filled.`
            );
          }
        }
      );
    }
  );
};


/* =========================================================
   SPECIFICATIONS
========================================================= */

const validateSpecificationGroup = (
  group,
  groupName,
  errors,
  messages
) => {
  if (!Array.isArray(group)) {
    return;
  }


  group.forEach(
    (item, index) => {
      const hasKey =
        !isEmpty(item?.key);

      const hasValue =
        !isEmpty(item?.value);


      if (
        (hasKey && !hasValue) ||
        (!hasKey && hasValue)
      ) {
        addError(
          errors,
          messages,
          `specifications.${groupName}.${index}`,
          `${groupName} specification ${index + 1} must have both Key and Value.`
        );
      }
    }
  );
};


const validateSpecifications = (
  product,
  errors,
  messages
) => {
  const specifications =
    product?.specifications || {};


  validateSpecificationGroup(
    specifications.technical,
    "technical",
    errors,
    messages
  );


  validateSpecificationGroup(
    specifications.design,
    "design",
    errors,
    messages
  );


  validateSpecificationGroup(
    specifications.performance,
    "performance",
    errors,
    messages
  );


  validateSpecificationGroup(
    specifications.additional,
    "additional",
    errors,
    messages
  );
};


/* =========================================================
   FOOD / DAIRY / NUTRITION
========================================================= */

const validateNutrition = (
  product,
  errors,
  messages
) => {
  const nutrition =
    product?.nutrition || {};


  const isFoodProduct =
    FOOD_PRODUCT_TYPES.includes(
      product?.basic?.productType
    );


  if (!isFoodProduct) {
    return;
  }


  const nutritionValues =
    Array.isArray(
      nutrition.nutritionValues
    )
      ? nutrition.nutritionValues
      : [];


  nutritionValues.forEach(
    (item, index) => {
      const hasKey =
        !isEmpty(item?.key);

      const hasValue =
        !isEmpty(item?.value);


      if (
        (hasKey && !hasValue) ||
        (!hasKey && hasValue)
      ) {
        addError(
          errors,
          messages,
          `nutrition.nutritionValues.${index}`,
          `Nutrition row ${index + 1} must have Key and Value.`
        );
      }
    }
  );


  /* Food-specific date check */

  const manufacturingDate =
    getDate(
      product?.basic?.manufacturingDate
    );

  const expiryDate =
    getDate(
      product?.basic?.bestBefore
    );


  if (
    manufacturingDate &&
    expiryDate &&
    expiryDate < manufacturingDate
  ) {
    addError(
      errors,
      messages,
      "basic.bestBefore",
      "Food expiry / best-before date cannot be before manufacturing date."
    );
  }
};


/* =========================================================
   SELLER INFORMATION
========================================================= */

const validateSellerInformation = (
  product,
  errors,
  messages
) => {
  const seller =
    product?.sellerInformation || {};


  if (
    !isEmpty(seller.rating)
  ) {
    if (
      !isNumber(seller.rating) ||
      Number(seller.rating) < 0 ||
      Number(seller.rating) > 5
    ) {
      addError(
        errors,
        messages,
        "sellerInformation.rating",
        "Seller rating must be between 0 and 5."
      );
    }
  }


  if (
    !isEmpty(seller.responseRate)
  ) {
    const responseRate =
      String(
        seller.responseRate
      ).replace("%", "");


    if (
      !isNumber(responseRate) ||
      Number(responseRate) < 0 ||
      Number(responseRate) > 100
    ) {
      addError(
        errors,
        messages,
        "sellerInformation.responseRate",
        "Response rate must be between 0% and 100%."
      );
    }
  }
};


/* =========================================================
   SHIPPING
========================================================= */

const validateShipping = (
  product,
  errors,
  messages
) => {
  const shipping =
    product?.shipping || {};


  if (
    !isEmpty(shipping.shippingCharge) &&
    !isPositiveNumber(
      shipping.shippingCharge
    )
  ) {
    addError(
      errors,
      messages,
      "shipping.shippingCharge",
      "Shipping charge must be a valid number."
    );
  }


  if (
    !isEmpty(
      shipping.earliestDelivery
    ) &&
    !isValidDate(
      shipping.earliestDelivery
    )
  ) {
    addError(
      errors,
      messages,
      "shipping.earliestDelivery",
      "Earliest Delivery date is invalid."
    );
  }


  if (
    !isEmpty(
      shipping.maximumDelivery
    ) &&
    !isValidDate(
      shipping.maximumDelivery
    )
  ) {
    addError(
      errors,
      messages,
      "shipping.maximumDelivery",
      "Maximum Delivery date is invalid."
    );
  }


  const earliest =
    getDate(
      shipping.earliestDelivery
    );

  const maximum =
    getDate(
      shipping.maximumDelivery
    );


  if (
    earliest &&
    maximum &&
    maximum < earliest
  ) {
    addError(
      errors,
      messages,
      "shipping.maximumDelivery",
      "Maximum Delivery date cannot be before Earliest Delivery date."
    );
  }
};


/* =========================================================
   CANCEL & RETURN
========================================================= */

const validateCancelReturn = (
  product,
  errors,
  messages
) => {
  const cancelReturn =
    product?.cancelReturn || {};


  if (
    cancelReturn.cancellationAvailable &&
    isEmpty(
      cancelReturn.cancellationPolicy
    )
  ) {
    addError(
      errors,
      messages,
      "cancelReturn.cancellationPolicy",
      "Cancellation Policy is required when cancellation is enabled."
    );
  }


  if (
    cancelReturn.returnable &&
    isEmpty(
      cancelReturn.returnPolicy
    )
  ) {
    addError(
      errors,
      messages,
      "cancelReturn.returnPolicy",
      "Return Policy is required when return is enabled."
    );
  }


  if (
    !isEmpty(
      cancelReturn.returnUntil
    ) &&
    !isValidDate(
      cancelReturn.returnUntil
    )
  ) {
    addError(
      errors,
      messages,
      "cancelReturn.returnUntil",
      "Return Until date is invalid."
    );
  }
};


/* =========================================================
   OFFERS
========================================================= */

const validateOffers = (
  product,
  errors,
  messages
) => {
  const offers =
    product?.offers || {};


  if (!offers.enabled) {
    return;
  }


  if (
    isEmpty(offers.title)
  ) {
    addError(
      errors,
      messages,
      "offers.title",
      "Offer title is required when offers are enabled."
    );
  }


  if (
    isEmpty(offers.value)
  ) {
    addError(
      errors,
      messages,
      "offers.value",
      "Offer value is required."
    );
  } else if (
    !isPositiveNumber(
      offers.value
    )
  ) {
    addError(
      errors,
      messages,
      "offers.value",
      "Offer value must be a valid number."
    );
  }


  if (
    !isEmpty(offers.startDate) &&
    !isValidDate(offers.startDate)
  ) {
    addError(
      errors,
      messages,
      "offers.startDate",
      "Offer start date is invalid."
    );
  }


  if (
    !isEmpty(offers.endDate) &&
    !isValidDate(offers.endDate)
  ) {
    addError(
      errors,
      messages,
      "offers.endDate",
      "Offer end date is invalid."
    );
  }
};


/* =========================================================
   COUPONS
========================================================= */

const validateCoupons = (
  product,
  errors,
  messages
) => {
  const coupons =
    product?.coupons || {};


  if (!coupons.enabled) {
    return;
  }


  if (
    isEmpty(coupons.code)
  ) {
    addError(
      errors,
      messages,
      "coupons.code",
      "Coupon code is required when coupons are enabled."
    );
  }


  if (
    isEmpty(coupons.discountValue)
  ) {
    addError(
      errors,
      messages,
      "coupons.discountValue",
      "Coupon discount value is required."
    );
  } else if (
    !isPositiveNumber(
      coupons.discountValue
    )
  ) {
    addError(
      errors,
      messages,
      "coupons.discountValue",
      "Coupon discount value must be a valid number."
    );
  }


  if (
    !isEmpty(
      coupons.minimumOrderValue
    ) &&
    !isPositiveNumber(
      coupons.minimumOrderValue
    )
  ) {
    addError(
      errors,
      messages,
      "coupons.minimumOrderValue",
      "Minimum order value must be a valid number."
    );
  }


  if (
    !isEmpty(
      coupons.maximumDiscount
    ) &&
    !isPositiveNumber(
      coupons.maximumDiscount
    )
  ) {
    addError(
      errors,
      messages,
      "coupons.maximumDiscount",
      "Maximum discount must be a valid number."
    );
  }


  if (
    !isEmpty(coupons.startDate) &&
    !isValidDate(coupons.startDate)
  ) {
    addError(
      errors,
      messages,
      "coupons.startDate",
      "Coupon start date is invalid."
    );
  }


  if (
    !isEmpty(coupons.endDate) &&
    !isValidDate(coupons.endDate)
  ) {
    addError(
      errors,
      messages,
      "coupons.endDate",
      "Coupon end date is invalid."
    );
  }
};


/* =========================================================
   REWARD COINS
========================================================= */

const validateRewardCoins = (
  product,
  errors,
  messages
) => {
  const rewardCoins =
    product?.rewardCoins || {};


  if (!rewardCoins.enabled) {
    return;
  }


  if (
    isEmpty(rewardCoins.coins)
  ) {
    addError(
      errors,
      messages,
      "rewardCoins.coins",
      "Reward Coins value is required."
    );
  } else if (
    !isPositiveInteger(
      rewardCoins.coins
    )
  ) {
    addError(
      errors,
      messages,
      "rewardCoins.coins",
      "Reward Coins must be a whole number."
    );
  }
};


/* =========================================================
   WARRANTY
========================================================= */

const validateWarranty = (
  product,
  errors,
  messages
) => {
  const warranty =
    product?.warrantyDetails || {};


  if (!warranty.warrantyAvailable) {
    return;
  }


  if (
    isEmpty(warranty.duration)
  ) {
    addError(
      errors,
      messages,
      "warrantyDetails.duration",
      "Warranty duration is required."
    );
  }


  if (
    isEmpty(warranty.provider)
  ) {
    addError(
      errors,
      messages,
      "warrantyDetails.provider",
      "Warranty provider is required."
    );
  }
};


/* =========================================================
   COMPLIANCE
========================================================= */

const validateCompliance = (
  product,
  errors,
  messages
) => {
  const compliance =
    product?.compliance || {};


  if (
    !isEmpty(
      compliance.certifications
    ) &&
    compliance.certifications.length >
      2000
  ) {
    addError(
      errors,
      messages,
      "compliance.certifications",
      "Certifications information is too long."
    );
  }


  if (
    !isEmpty(
      compliance.countryOfOrigin
    ) &&
    compliance.countryOfOrigin.length >
      150
  ) {
    addError(
      errors,
      messages,
      "compliance.countryOfOrigin",
      "Country of Origin is too long."
    );
  }
};


/* =========================================================
   SEO
========================================================= */

const validateSeo = (
  product,
  errors,
  messages
) => {
  const seo =
    product?.seo || {};


  if (
    !isEmpty(seo.metaTitle) &&
    seo.metaTitle.length > 70
  ) {
    addError(
      errors,
      messages,
      "seo.metaTitle",
      "SEO Meta Title should not exceed 70 characters."
    );
  }


  if (
    !isEmpty(seo.metaDescription) &&
    seo.metaDescription.length > 170
  ) {
    addError(
      errors,
      messages,
      "seo.metaDescription",
      "SEO Meta Description should not exceed 170 characters."
    );
  }


  if (
    !isEmpty(seo.canonicalUrl) &&
    !isValidUrl(seo.canonicalUrl)
  ) {
    addError(
      errors,
      messages,
      "seo.canonicalUrl",
      "Canonical URL is invalid."
    );
  }


  if (
    !isEmpty(seo.slug)
  ) {
    const validSlug =
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/;


    if (
      !validSlug.test(seo.slug)
    ) {
      addError(
        errors,
        messages,
        "seo.slug",
        "SEO slug may contain lowercase letters, numbers and hyphens only."
      );
    }
  }
};


/* =========================================================
   MAIN VALIDATION FUNCTION
========================================================= */

export const validateProduct = (
  product
) => {
  const errors = {};
  const messages = [];


  if (!product) {
    return {
      isValid: false,

      errors: {
        product: "Product data is missing.",
      },

      messages: [
        "Product data is missing.",
      ],
    };
  }


  /* =======================================================
     RUN ALL VALIDATORS
  ======================================================== */

  validateBasicInformation(
    product,
    errors,
    messages
  );


  validateMedia(
    product,
    errors,
    messages
  );


  validateProductDetails(
    product,
    errors,
    messages
  );


  validateVariants(
    product,
    errors,
    messages
  );


  validateSpecifications(
    product,
    errors,
    messages
  );


  validateNutrition(
    product,
    errors,
    messages
  );


  validateSellerInformation(
    product,
    errors,
    messages
  );


  validateShipping(
    product,
    errors,
    messages
  );


  validateCancelReturn(
    product,
    errors,
    messages
  );


  validateOffers(
    product,
    errors,
    messages
  );


  validateCoupons(
    product,
    errors,
    messages
  );


  validateRewardCoins(
    product,
    errors,
    messages
  );


  validateWarranty(
    product,
    errors,
    messages
  );


  validateCompliance(
    product,
    errors,
    messages
  );


  validateSeo(
    product,
    errors,
    messages
  );


  /* =======================================================
     REMOVE DUPLICATE MESSAGES
  ======================================================== */

  const uniqueMessages = [
    ...new Set(messages),
  ];


  /* =======================================================
     RESULT
  ======================================================== */

  return {
    isValid:
      Object.keys(errors).length === 0,

    errors,

    messages: uniqueMessages,
  };
};


/* =========================================================
   QUICK VALIDATION
========================================================= */

export const isProductValid = (
  product
) => {
  return validateProduct(
    product
  ).isValid;
};


/* =========================================================
   GET PRODUCT ERRORS
========================================================= */

export const getProductErrors = (
  product
) => {
  return validateProduct(
    product
  ).errors;
};


/* =========================================================
   GET VALIDATION MESSAGES
========================================================= */

export const getProductValidationMessages = (
  product
) => {
  return validateProduct(
    product
  ).messages;
};


/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default validateProduct;