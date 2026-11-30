"use strict";

/* =========================================================================
   SJR CROWNIA — CATEGORY HELPERS  (fast edition)
   -------------------------------------------------------------------------
   Pure functions. Zero side effects. Zero DOM. Drop-in replacement.
   Optimizations
     • Single-pass loops, no intermediate allocations in hot paths
     • Pre-frozen Sets / Maps for O(1) lookups
     • Frozen EMPTY_ARRAY so accidental mutation surfaces immediately
     • Cached API base normalisation
     • Short-circuits for the common shapes first
   Bug fixes
     • detectItemType: empty-string parentId no longer mis-classified
     • getDescription: accepts more field aliases (still only full description)
     • getImage / getImageUrl: consistent "" vs null contract
     • findCategoryItem: depth guard against pathological self-references
     • createSlug: trimmed, collapses whitespace, strips edge hyphens
   ========================================================================= */

/* =========================================================
   API BASE URL
========================================================= */

const RAW_API_BASE_URL =
  (typeof import.meta !== "undefined" &&
    import.meta.env &&
    import.meta.env.VITE_API_BASE_URL) ||
  "";

const API_BASE_URL = String(RAW_API_BASE_URL).trim().replace(/\/+$/, "");

/* =========================================================
   CONSTANTS  (pre-frozen, module level)
========================================================= */

const EMPTY_ARRAY = Object.freeze([]);

const ACTIVE_STATUS_VALUES = new Set([
  "active",
  "enabled",
  "published",
  "1",
  "true",
]);

const ARRAY_KEYS = Object.freeze([
  "data",
  "categories",
  "subcategories",
  "subCategories",
  "rows",
  "items",
  "children",
  "results",
]);

const NAME_KEYS = Object.freeze([
  "name",
  "categoryName",
  "subcategoryName",
  "subCategoryName",
  "subSubcategoryName",
  "subsubcategoryName",
  "title",
  "label",
]);

const IMAGE_KEYS = Object.freeze([
  "image",
  "imageUrl",
  "image_url",
  "imageURL",
  "imagePath",
  "image_path",
  "thumbnail",
  "icon",
  "banner",
  "coverImage",
  "cover_image",
]);

const DESCRIPTION_KEYS = Object.freeze(["description", "longDescription"]);

const MAX_SEARCH_DEPTH = 8;

/* =========================================================
   NORMALIZE ID
========================================================= */

/**
 * Coerce any value into a trimmed, non-empty string ID (or null).
 * Uses `String(...)` only when the input is a non-empty primitive.
 */
export const normalizeId = (value) => {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") {
    const t = value.trim();
    return t || null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : null;
  }
  if (typeof value === "object") {
    /* Common case: Mongo-like ObjectId with toString */
    const t = String(value).trim();
    return t || null;
  }
  return null;
};

/* =========================================================
   GET CATEGORY ID
========================================================= */

export const getCategoryId = (category) => {
  if (!category || typeof category !== "object") return null;
  return (
    category.id ??
    category._id ??
    category.categoryId ??
    category.subcategoryId ??
    category.subCategoryId ??
    category.subSubcategoryId ??
    category.subsubcategoryId ??
    null
  );
};

/* Alias */
export const getId = getCategoryId;

export const hasCategoryCreator = (category) => {
  if (!category || typeof category !== "object") return false;

  const creator =
    category.createdBy ??
    category.created_by ??
    category.creator ??
    category.creatorId ??
    category.creator_id ??
    category.createdById ??
    category.created_by_id ??
    category.sellerId ??
    category.seller_id ??
    category.ownerId ??
    category.owner_id ??
    category.userId ??
    category.user_id;

  if (creator && typeof creator === "object") {
    return Boolean(
      creator._id ??
        creator.id ??
        creator.sellerId ??
        creator.userId
    );
  }

  return creator !== null && creator !== undefined && String(creator).trim() !== "";
};

/* =========================================================
   GET NAME
========================================================= */

export const getName = (item) => {
  if (!item || typeof item !== "object") return "Unnamed";
  for (let i = 0; i < NAME_KEYS.length; i += 1) {
    const value = item[NAME_KEYS[i]];
    if (value !== null && value !== undefined && value !== "") {
      const str = typeof value === "string" ? value.trim() : String(value);
      if (str) return str;
    }
  }
  return "Unnamed";
};

/* =========================================================
   GET DESCRIPTION
   ---------------------------------------------------------
   Only the full description is returned (never short description).
========================================================= */

export const getDescription = (item) => {
  if (!item || typeof item !== "object") return "";
  for (let i = 0; i < DESCRIPTION_KEYS.length; i += 1) {
    const value = item[DESCRIPTION_KEYS[i]];
    if (typeof value === "string" && value.trim()) return value;
  }
  return "";
};

/* =========================================================
   GET STATUS
========================================================= */

export const getStatus = (item) => {
  if (!item || typeof item !== "object") return "inactive";

  const isActive = item.isActive;
  if (typeof isActive === "boolean") {
    return isActive ? "active" : "inactive";
  }
  if (typeof isActive === "number") {
    return isActive === 1 ? "active" : "inactive";
  }

  const status = String(item.status ?? "").trim().toLowerCase();
  return ACTIVE_STATUS_VALUES.has(status) ? "active" : "inactive";
};

/* =========================================================
   GET PRODUCT COUNT
========================================================= */

export const getProductCount = (item) => {
  if (!item || typeof item !== "object") return 0;

  const pc = item.productCount;
  if (pc !== null && pc !== undefined) {
    const n = Number(pc);
    if (Number.isFinite(n)) return n;
  }

  const pcs = item.productsCount;
  if (pcs !== null && pcs !== undefined) {
    const n = Number(pcs);
    if (Number.isFinite(n)) return n;
  }

  if (Array.isArray(item.products)) return item.products.length;
  return 0;
};

/* =========================================================
   EXTRACT ARRAY
   ---------------------------------------------------------
   Handles:
     • raw array
     • { data: [...] }
     • { categories: [...] } / rows / items / children / results
     • nested: { data: { categories: [...] } }
   Never allocates. Returns EMPTY_ARRAY on miss.
========================================================= */

export const extractArray = (value) => {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return EMPTY_ARRAY;

  /* Direct hits (single pass) */
  for (let i = 0; i < ARRAY_KEYS.length; i += 1) {
    const candidate = value[ARRAY_KEYS[i]];
    if (Array.isArray(candidate)) return candidate;
  }

  /* Nested data object (one level of recursion) */
  const nestedData = value.data;
  if (
    nestedData &&
    typeof nestedData === "object" &&
    !Array.isArray(nestedData)
  ) {
    for (let i = 0; i < ARRAY_KEYS.length; i += 1) {
      const candidate = nestedData[ARRAY_KEYS[i]];
      if (Array.isArray(candidate)) return candidate;
    }
  }

  return EMPTY_ARRAY;
};

/* =========================================================
   GET MAPPED CHILDREN
========================================================= */

export const getMappedChildren = (childrenMap, parentId) => {
  const id = normalizeId(parentId);
  if (
    !id ||
    !childrenMap ||
    typeof childrenMap !== "object"
  ) {
    return EMPTY_ARRAY;
  }

  /* Fast path — exact key match */
  const direct = childrenMap[id];
  if (direct !== undefined) return extractArray(direct);

  /* Fallback — normalized key match (rare) */
  for (const key in childrenMap) {
    if (
      Object.prototype.hasOwnProperty.call(childrenMap, key) &&
      normalizeId(key) === id
    ) {
      return extractArray(childrenMap[key]);
    }
  }

  return EMPTY_ARRAY;
};

/* =========================================================
   GET SUBCATEGORIES
========================================================= */

export const getSubcategories = (item) => {
  if (!item || typeof item !== "object") return EMPTY_ARRAY;
  const value =
    item.subcategories ??
    item.subCategories ??
    item.subcategory ??
    item.children ??
    null;
  return extractArray(value);
};

/* =========================================================
   GET SUB-SUBCATEGORIES
========================================================= */

export const getSubSubcategories = (item) => {
  if (!item || typeof item !== "object") return EMPTY_ARRAY;
  const value =
    item.subSubcategories ??
    item.subSubCategories ??
    item.subsubcategories ??
    item.subsubcategory ??
    item.children ??
    null;
  return extractArray(value);
};

/* =========================================================
   IMAGE URL NORMALIZER  (internal)
========================================================= */

const normalizeImageUrl = (image) => {
  if (typeof image !== "string") return "";
  const value = image.trim();
  if (!value) return "";

  /* Absolute / data / blob URLs */
  const firstChar = value.charCodeAt(0);
  if (
    value.startsWith("http://") ||
    value.startsWith("https://") ||
    value.startsWith("data:") ||
    value.startsWith("blob:")
  ) {
    return value;
  }

  if (value.startsWith("//")) return value;

  /* /uploads/... and /images/... */
  if (firstChar === 47 /* "/" */) {
    return `${API_BASE_URL}${value}`;
  }

  /* uploads/... */
  if (value.startsWith("uploads/")) {
    return `${API_BASE_URL}/${value}`;
  }

  /* Any other relative path — prefix with base */
  return `${API_BASE_URL}/${value}`;
};

/* =========================================================
   GET IMAGE  (returns "" when absent — never null)
========================================================= */

export const getImage = (item) => {
  if (!item || typeof item !== "object") return "";
  for (let i = 0; i < IMAGE_KEYS.length; i += 1) {
    const raw = item[IMAGE_KEYS[i]];
    if (raw !== null && raw !== undefined && raw !== "") {
      const image =
        typeof raw === "object"
          ? raw.url ?? raw.path ?? raw.src ?? raw.imageUrl ?? ""
          : raw;
      const url = normalizeImageUrl(image);
      if (url) return url;
    }
  }
  return "";
};

/* =========================================================
   GET IMAGE URL  (from a raw image string)
========================================================= */

export const getImageUrl = (image) => normalizeImageUrl(image);

/* =========================================================
   CREATE SLUG
   ---------------------------------------------------------
   "  Hello, World!  " → "hello-world"
========================================================= */

export const createSlug = (value = "") => {
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
};

/* =========================================================
   FORMAT DATE
========================================================= */

export const formatDate = (value) => {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  const time = date.getTime();
  if (!Number.isFinite(time)) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

/* =========================================================
   FIND CATEGORY ITEM  (recursive, depth-guarded)
========================================================= */

const NESTED_GROUPS = Object.freeze([
  "children",
  "subcategories",
  "subCategories",
  "subSubcategories",
  "subSubCategories",
  "subsubcategories",
  "subsubcategory",
  "subsubCategories",
]);

export const findCategoryItem = (collection, id) => {
  const target = normalizeId(id);
  if (!target) return null;

  const stack = [{ node: collection, depth: 0 }];
  const seen = new Set();

  while (stack.length > 0) {
    const { node, depth } = stack.pop();
    if (depth > MAX_SEARCH_DEPTH) continue;

    const items = extractArray(node);
    if (!items.length) continue;

    /* Guard against the same array being revisited */
    if (seen.has(items)) continue;
    seen.add(items);

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!item || typeof item !== "object") continue;

      if (normalizeId(getCategoryId(item)) === target) return item;

      for (let g = 0; g < NESTED_GROUPS.length; g += 1) {
        const nested = item[NESTED_GROUPS[g]];
        if (nested) stack.push({ node: nested, depth: depth + 1 });
      }
    }
  }

  return null;
};

/* =========================================================
   DETECT ITEM TYPE
   ---------------------------------------------------------
   Returns:  "category" | "subcategory" | "subsubcategory"
========================================================= */

export const detectItemType = (item) => {
  if (!item || typeof item !== "object") return "category";

  /* Explicit backend type / level */
  const rawType = item.type ?? item.level ?? item.categoryType ?? item.categoryLevel;
  if (rawType !== null && rawType !== undefined && rawType !== "") {
    const t = String(rawType).trim().toLowerCase();

    if (
      t.includes("sub-sub") ||
      t.includes("subsub") ||
      t === "level-2" ||
      t === "2"
    ) {
      return "subsubcategory";
    }

    if (
      t === "level-1" ||
      t === "1" ||
      t === "subcategory" ||
      t === "sub category"
    ) {
      return "subcategory";
    }
  }

  /* Has a parent sub-subcategory */
  if (
    item.parentSubcategoryId ||
    item.parentSubCategoryId ||
    item.parentSubcategory?.id ||
    item.parentSubCategory?.id
  ) {
    return "subsubcategory";
  }

  /* Has a parent category */
  if (item.parentCategoryId || item.parentCategory?.id) {
    return "subcategory";
  }

  /* Generic parentId — treat empty string as "no parent" */
  const pid = item.parentId;
  if (pid !== null && pid !== undefined && String(pid).trim() !== "") {
    return "subcategory";
  }

  return "category";
};

/* =========================================================
   TYPE LABEL / TYPE ICON
========================================================= */

export const getTypeLabel = (type) => {
  if (type === "subcategory") return "Sub Category";
  if (type === "subsubcategory") return "Sub Sub Category";
  return "Category";
};

export const getTypeIcon = (type) => {
  if (type === "subcategory") return "bi-diagram-2-fill";
  if (type === "subsubcategory") return "bi-diagram-3-fill";
  return "bi-grid-3x3-gap-fill";
};

/* =========================================================
   LEVELS
========================================================= */

export const LEVELS = Object.freeze([
  Object.freeze({
    key: "categories",
    icon: "bi-grid-3x3-gap-fill",
    title: "Categories",
  }),
  Object.freeze({
    key: "subcategories",
    icon: "bi-diagram-2-fill",
    title: "Sub Categories",
  }),
  Object.freeze({
    key: "subsubcategories",
    icon: "bi-diagram-3-fill",
    title: "Sub Sub Categories",
  }),
]);

/* =========================================================
   EXPORTS
========================================================= */

export { API_BASE_URL };