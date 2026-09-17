"use strict";

/* =========================================================
   INTERNAL HELPERS
========================================================= */

/**
 * Convert a value into a clean non-empty string.
 */
function toCleanString(value) {
  if (value == null) return "";
  return String(value).trim();
}

// Pre-compiled Sets for O(1) boolean string lookups
const TRUE_STRINGS = new Set(["true", "1", "yes", "active"]);
const FALSE_STRINGS = new Set(["false", "0", "no", "inactive"]);

/**
 * Convert common boolean representations safely.
 */
function toBoolean(value, fallback = false) {
  if (value == null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (TRUE_STRINGS.has(normalized)) return true;
    if (FALSE_STRINGS.has(normalized)) return false;
  }

  return Boolean(value);
}

/**
 * Safely extract an ID from an object.
 */
function getNestedId(value) {
  if (!value) return null;

  if (typeof value === "string" || typeof value === "number") {
    return normalizeId(value);
  }

  if (typeof value !== "object") return null;

  return normalizeId(
    value?.id ??
      value?._id ??
      value?.categoryId ??
      value?.subcategoryId ??
      value?.subSubcategoryId ??
      value?.uuid ??
      null
  );
}

/* =========================================================
   BASIC ID HELPERS
========================================================= */

/**
 * Convert any valid ID value into a clean string.
 */
export function normalizeId(value) {
  if (value == null || value === "") return null;
  const id = String(value).trim();
  return id || null;
}

/* =========================================================
   GENERIC ITEM ID
========================================================= */

/**
 * Get an ID from different API response shapes.
 */
export function getId(item) {
  if (!item) return null;
  return normalizeId(
    item?.id ??
      item?._id ??
      item?.categoryId ??
      item?.subcategoryId ??
      item?.subSubcategoryId ??
      item?.uuid ??
      null
  );
}

export const getItemId = getId;

/* =========================================================
   GENERIC ITEM NAME
========================================================= */

/**
 * Get a category/subcategory name.
 */
export function getName(item) {
  if (!item) return "";
  return toCleanString(
    item?.name ??
      item?.categoryName ??
      item?.subcategoryName ??
      item?.subSubcategoryName ??
      item?.title ??
      ""
  );
}

export const getItemName = getName;

/* =========================================================
   DESCRIPTION
========================================================= */

/**
 * Get description.
 */
export function getItemDescription(item) {
  if (!item) return "";
  return toCleanString(item?.description ?? "");
}

/* =========================================================
   CATEGORY ID
========================================================= */

export function getCategoryId(category) {
  if (!category) return null;
  return normalizeId(
    category?.id ??
      category?._id ??
      category?.categoryId ??
      category?.uuid ??
      null
  );
}

/* =========================================================
   CATEGORY NAME
========================================================= */

export function getCategoryName(category) {
  if (!category) return "";
  return toCleanString(
    category?.name ?? category?.categoryName ?? category?.title ?? ""
  );
}

/* =========================================================
   CHILDREN
========================================================= */

/**
 * Get child categories/subcategories from different
 * possible API response structures.
 */
export function getCategoryChildren(category) {
  if (!category) return [];
  
  if (Array.isArray(category?.subcategories)) return category.subcategories;
  if (Array.isArray(category?.subCategories)) return category.subCategories;
  if (Array.isArray(category?.children)) return category.children;

  return [];
}

/* =========================================================
   CREATOR
========================================================= */

/**
 * Get the creator ID of a category/subcategory.
 */
export function getCreatorId(item) {
  if (!item) return null;
  return normalizeId(
    item?.createdBy ??
      item?.creatorId ??
      item?.createdBySellerId ??
      item?.sellerId ??
      item?.ownerId ??
      item?.seller?.id ??
      item?.seller?._id ??
      item?.seller?.sellerId ??
      null
  );
}

/* =========================================================
   SELLER ID
========================================================= */

export function getSellerId(seller) {
  if (!seller) return null;
  return normalizeId(
    seller?.id ??
      seller?._id ??
      seller?.sellerId ??
      seller?.userId ??
      seller?.uuid ??
      null
  );
}

/* =========================================================
   IMAGE URL
========================================================= */

/**
 * Get image URL from different backend/API shapes.
 */
export function getImageUrl(item) {
  if (!item) return "";

  const candidates = [
    item?.image,
    item?.imageUrl,
    item?.imageURL,
    item?.categoryImage,
    item?.imagePath,
    item?.url,
  ];

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    if (!candidate) continue;

    // Direct string / number
    if (typeof candidate === "string" || typeof candidate === "number") {
      const value = String(candidate).trim();
      if (value) return value;
      continue;
    }

    // Nested image object
    if (typeof candidate === "object") {
      const nestedUrl = 
        candidate?.url ??
        candidate?.imageUrl ??
        candidate?.imageURL ??
        candidate?.path ??
        candidate?.src ??
        candidate?.location;
        
      if (nestedUrl) {
        const value = String(nestedUrl).trim();
        if (value) return value;
      }
    }
  }

  return "";
}

export const getItemImage = getImageUrl;

/* =========================================================
   LOCK STATE
========================================================= */

/**
 * Determine whether a category/subcategory is locked.
 */
export function isItemLocked(item) {
  if (!item) return false;

  // Explicit backend lock (direct boolean check is faster than toBoolean)
  if (item?.isLocked === true || item?.locked === true) return true;

  // Product usage count
  const rawProductCount = item?.productCount ?? item?.productsCount ?? item?.usageCount ?? 0;
  const productCount = Number(rawProductCount);

  if (Number.isFinite(productCount) && productCount > 0) return true;

  // Array checks
  if (Array.isArray(item?.productIds) && item.productIds.length > 0) return true;
  if (Array.isArray(item?.usedByProducts) && item.usedByProducts.length > 0) return true;
  if (Array.isArray(item?.products) && item.products.length > 0) return true;

  return false;
}

/* =========================================================
   ACTIVE STATE
========================================================= */

/**
 * Return active state safely.
 */
export function isItemActive(item) {
  if (!item) return true;
  if (item?.isActive === undefined || item?.isActive === null) return true;
  return toBoolean(item.isActive, true);
}

/* =========================================================
   API MESSAGE
========================================================= */

/**
 * Extract a useful API error/success message.
 */
export function getApiMessage(response, fallback = "Something went wrong.") {
  const safeFallback = toCleanString(fallback) || "Something went wrong.";
  if (!response) return safeFallback;

  const candidates = [
    response?.message,
    response?.data?.message,
    response?.error,
    response?.data?.error,
    response?.detail,
    response?.data?.detail,
  ];

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
    if (typeof candidate === "number") {
      return String(candidate);
    }
  }

  return safeFallback;
}

/* =========================================================
   SELLER TOKEN
========================================================= */

/**
 * Get seller JWT token.
 */
export function getSellerToken() {
  if (typeof window === "undefined") return "";

  const keys = [
    "sjr_crownia_seller_token",
    "sellerToken",
    "seller_token",
    "token",
  ];

  const readStorage = (storage) => {
    if (!storage) return "";
    try {
      for (let i = 0; i < keys.length; i++) {
        const token = storage.getItem(keys[i]);
        if (token) {
          const normalizedToken = token.trim();
          if (normalizedToken) return normalizedToken;
        }
      }
    } catch (error) {
      console.warn("Storage access error:", error);
    }
    return "";
  };

  return readStorage(window.localStorage) || readStorage(window.sessionStorage);
}

/* =========================================================
   CHILD BY ID
========================================================= */

/**
 * Find a direct child/subcategory by ID.
 */
export function getChildById(category, childId) {
  const normalizedChildId = normalizeId(childId);
  if (!normalizedChildId) return null;

  const children = getCategoryChildren(category);
  if (!children.length) return null;

  return children.find((child) => getId(child) === normalizedChildId) ?? null;
}

/* =========================================================
   FIND CATEGORY BY ID
========================================================= */

/**
 * Find a root category by ID.
 */
export function findCategoryById(categories, categoryId) {
  if (!Array.isArray(categories)) return null;

  const normalizedId = normalizeId(categoryId);
  if (!normalizedId) return null;

  return categories.find((category) => getCategoryId(category) === normalizedId) ?? null;
}

/* =========================================================
   FIND SUBCATEGORY BY ID
========================================================= */

/**
 * Find a subcategory and include its parent category.
 */
export function findSubcategoryById(categories, subcategoryId) {
  if (!Array.isArray(categories)) return null;

  const normalizedId = normalizeId(subcategoryId);
  if (!normalizedId) return null;

  for (let i = 0; i < categories.length; i++) {
    const category = categories[i];
    const child = getChildById(category, normalizedId);

    if (child) {
      return {
        ...child,
        categoryId: getCategoryId(category),
        category,
      };
    }
  }

  return null;
}

/* =========================================================
   SIBLING NAME CHECK
========================================================= */

/**
 * Check whether an item with the same name already exists.
 */
export function hasDuplicateName(items, name, excludeId = null) {
  if (!Array.isArray(items) || items.length === 0) return false;

  const normalizedName = name ? String(name).trim().toLowerCase() : "";
  if (!normalizedName) return false;

  const normalizedExcludeId = excludeId != null ? String(excludeId).trim() : null;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item) continue;

    const itemId = getId(item);
    if (normalizedExcludeId && itemId === normalizedExcludeId) continue;

    const itemName = getName(item).toLowerCase();
    if (itemName === normalizedName) return true;
  }

  return false;
}

/* =========================================================
   OPTIONAL UTILITY EXPORTS
========================================================= */

/**
 * Find an item by generic ID from an array.
 */
export function findItemById(items, itemId) {
  if (!Array.isArray(items)) return null;

  const normalizedId = normalizeId(itemId);
  if (!normalizedId) return null;

  return items.find((item) => getId(item) === normalizedId) ?? null;
}

/**
 * Check whether an ID exists in an array.
 */
export function hasItemId(items, itemId) {
  return Boolean(findItemById(items, itemId));
}