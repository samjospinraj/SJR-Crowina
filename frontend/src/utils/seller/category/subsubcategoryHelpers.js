"use strict";

/* =========================================================
   CATEGORY HELPERS (Optimized for Speed)
========================================================= */

/* =========================================================
   NORMALIZE ID
========================================================= */
export const normalizeId = (value) => {
  if (value == null || value === "") {
    return "";
  }
  return String(value);
};

/* =========================================================
   GET ID
========================================================= */
export const getId = (item) => {
  if (!item) return null;
  return (
    item.id ??
    item._id ??
    item.categoryId ??
    item.subcategoryId ??
    item.subSubcategoryId ??
    null
  );
};

/* =========================================================
   GET NAME
========================================================= */
export const getName = (item) => {
  if (!item) return "";
  return (
    item.name ??
    item.categoryName ??
    item.subcategoryName ??
    item.subSubcategoryName ??
    item.title ??
    ""
  );
};

/* =========================================================
   GET IMAGE
========================================================= */
export const getImage = (item) => {
  if (!item) return "";

  const image =
    item.image ??
    item.imageUrl ??
    item.imageURL ??
    item.imagePath ??
    "";

  // Handle nested image objects (e.g., { url: "..." })
  if (typeof image === "object" && image !== null) {
    return image.url ?? image.path ?? image.src ?? "";
  }

  return image;
};

/* =========================================================
   GET CHILDREN
========================================================= */
export const getChildren = (item, childrenMap) => {
  const id = normalizeId(getId(item));
  if (!id) return [];

  const children = childrenMap?.[id];
  return Array.isArray(children) ? children : [];
};

/* =========================================================
   PRODUCT USAGE / LOCK DETECTION
========================================================= */
export const isItemUsedByProduct = (item) => {
  if (!item) return false;

  // 1. Explicit boolean flags (Fastest)
  if (item.isLocked === true || item.locked === true) return true;
  if (
    item.isUsed === true ||
    item.usedByProduct === true ||
    item.hasProducts === true
  ) {
    return true;
  }

  // 2. Product counts (Avoids Number() coercion overhead)
  if (
    item.productCount > 0 ||
    item.productsCount > 0 ||
    item.usedInProducts > 0 ||
    item.usageCount > 0
  ) {
    return true;
  }

  // 3. Array lengths (Optional chaining is extremely fast)
  if (
    item.products?.length > 0 ||
    item.productIds?.length > 0 ||
    item.usedByProducts?.length > 0
  ) {
    return true;
  }

  return false;
};