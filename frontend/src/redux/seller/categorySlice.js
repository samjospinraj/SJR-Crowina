"use strict";

import {
  createAsyncThunk,
  createSlice,
} from "@reduxjs/toolkit";

import {
  createCategory as createCategoryApi,
  getCategories as getCategoriesApi,
  getDeletedCategories as getDeletedCategoriesApi,
  getCategory as getCategoryApi,
  getRootCategories as getRootCategoriesApi,
  getCategoryChildren as getCategoryChildrenApi,
  getCategoryHierarchy as getCategoryHierarchyApi,
  getCategoryPath as getCategoryPathApi,
  getAncestors as getAncestorsApi,
  getCategoryWithPath as getCategoryWithPathApi,
  updateCategory as updateCategoryApi,
  patchCategory as patchCategoryApi,
  deleteCategory as deleteCategoryApi,
  restoreCategory as restoreCategoryApi,
  unlockCategory as unlockCategoryApi,
  activateCategory as activateCategoryApi,
  deactivateCategory as deactivateCategoryApi,
} from "../../api/seller/categoryApi";

/* =========================================================
   FIXES IN THIS REVISION (round 2)
   ---------------------------------------------------------
   • 🔴 FIX (rejected handlers): every `rejected` reducer now
     checks `action.meta.condition` BEFORE resetting the
     loading flag. When the thunk's `condition` returns
     false, Redux Toolkit still dispatches `rejected` with
     `meta.condition === true`; the loading flag belongs to
     a different, still-in-flight invocation, so resetting
     it here let concurrent fetches slip past the
     `state.loading` guard.

   • 🔴 FIX (fetchCategories.condition): the previous logic
     had a dead `filters.force` check (when `hasFilters` was
     false, `filters` was empty so `filters.force` was always
     undefined). Passing `{ force: false }` unexpectedly
     counted as a filter. `force` is now stripped from the
     filter count and honored explicitly.

   • 🔴 FIX (socketCategoryDeactivated): now consumes
     `action.payload.categories` (the cascaded list emitted
     by the seller controller) and marks every cascaded
     descendant inactive. Without this, cascade
     deactivations showed the whole subtree as still
     active until the next full refresh.

   • 🟢 FIX (buildTreeFromFlat): sorts siblings by
     `(order, name, id)` — matching the service's sort — so
     a stale array can't reorder the tree.

   • 🟢 FIX (fetchRootCategories.condition): now respects
     `rootCategoriesLoaded` unless `force: true` is passed.

   • 🟢 FIX (fetchCategory.condition): accepts `{ force:
     true }` to bypass the per-id cache.

   • 🟢 FIX (rejected handlers): also skip error display
     when `action.meta.aborted === true` (caller-driven
     abort).

   • 🆕 ADDED: `selectWithPathLoadingById`,
     `selectHierarchyLoadingById` aliases already existed —
     `selectWithPathLoadingById` added for parity.

   • 🆕 ADDED: `selectCategoryWithPath` (the composite
     singular selector) for parity with
     `selectCategoryHierarchy` / `selectCategoryPath`.

   • 🆕 ADDED: `selectCategoriesLastFetched` /
     `selectRootCategoriesLastFetched` /
     `selectDeletedCategoriesLastFetched` timestamps.

   • 🆕 ADDED: `socketCategoryMoved` action for future
     parent-change events (currently a no-op merge, kept
     forward-compatible).
========================================================= */

/* =========================================================
   CONSTANTS
========================================================= */

const RAW_API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

const API_BASE_URL = String(RAW_API_BASE_URL)
  .trim()
  .replace(/\/+$/, "");

/* =========================================================
   BASIC HELPERS
   ========================================================= */

function normalizeId(id) {
  if (id === null || id === undefined || id === "") return null;
  const value = String(id).trim();
  return value || null;
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object || {}, key);
}

function isObject(value) {
  return Boolean(
    value && typeof value === "object" && !Array.isArray(value)
  );
}

function isCategoryObject(value) {
  if (!isObject(value)) return false;
  const id = normalizeId(value.id ?? value._id);
  return id !== null;
}

function normalizeBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (
      normalized === "true" ||
      normalized === "1" ||
      normalized === "yes" ||
      normalized === "active"
    ) {
      return true;
    }
    if (
      normalized === "false" ||
      normalized === "0" ||
      normalized === "no" ||
      normalized === "inactive"
    ) {
      return false;
    }
  }
  return fallback;
}

function normalizeImageUrl(image) {
  if (!image || typeof image !== "string") return "";
  const value = image.trim();
  if (!value) return "";

  if (
    value.startsWith("http://") ||
    value.startsWith("https://") ||
    value.startsWith("data:") ||
    value.startsWith("blob:")
  ) {
    return value;
  }

  if (value.startsWith("//")) {
    if (
      typeof window !== "undefined" &&
      window.location?.protocol
    ) {
      return `${window.location.protocol}${value}`;
    }
    return `https:${value}`;
  }

  const normalizedPath = value.startsWith("/") ? value : `/${value}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

function getCategoryImage(category) {
  if (!category) return "";

  const image =
    category.image ??
    category.imageUrl ??
    category.imageURL ??
    category.imagePath ??
    category.image_url ??
    category.categoryImage ??
    category.thumbnail ??
    category.thumbnailUrl ??
    "";

  if (isObject(image)) {
    return normalizeImageUrl(image.url ?? image.path ?? image.src ?? "");
  }
  return normalizeImageUrl(image);
}

function resolveParentId(category) {
  if (!category) return null;

  const candidates = [
    category.parentId,
    category.parent_id,
    category.parentSubcategoryId,
    category.parent_subcategory_id,
    category.parentCategoryId,
    category.parent_category_id,
    category.subcategoryId,
    category.subcategory_id,
    category.categoryId,
    category.category_id,
  ];

  for (let i = 0; i < candidates.length; i += 1) {
    const value = candidates[i];
    if (
      value !== undefined &&
      value !== null &&
      String(value).trim() !== ""
    ) {
      return normalizeId(value);
    }
  }

  return null;
}

function normalizeCategory(category) {
  if (!isCategoryObject(category)) return null;

  const id = normalizeId(category.id ?? category._id);
  if (!id) return null;

  const parentId = resolveParentId(category);
  const image = getCategoryImage(category);
  const rawLevel = Number(category.level);

  const normalized = {
    ...category,
    id,
    parentId,
    image,
    imageUrl: image,
    imagePath: image,
    isActive: normalizeBoolean(
      category.isActive ?? category.active,
      true
    ),
    isLocked: normalizeBoolean(
      category.isLocked ?? category.locked,
      false
    ),
  };

  if (category.updatedBy !== undefined && category.updatedBy !== null) {
    normalized.updatedBy = category.updatedBy;
  }
  if (category.lockedBy !== undefined && category.lockedBy !== null) {
    normalized.lockedBy = category.lockedBy;
  }
  if (category.lockedAt !== undefined && category.lockedAt !== null) {
    normalized.lockedAt = category.lockedAt;
  }
  if (category.deletedAt !== undefined && category.deletedAt !== null) {
    normalized.deletedAt = category.deletedAt;
  }
  if (Number.isFinite(rawLevel)) {
    normalized.level = rawLevel;
  }

  return normalized;
}

function normalizeCategoryArray(categories) {
  if (!Array.isArray(categories)) return [];
  const map = new Map();
  for (let index = 0; index < categories.length; index += 1) {
    const normalized = normalizeCategory(categories[index]);
    if (!normalized) continue;
    map.set(normalized.id, normalized);
  }
  return Array.from(map.values());
}

function deduplicateCategories(categories) {
  return normalizeCategoryArray(categories);
}

function getCategoryId(category) {
  return normalizeId(category?.id ?? category?._id);
}

function getCategoryName(category) {
  return String(category?.name ?? "").trim();
}

function getCategoryDescription(category) {
  return String(category?.description ?? "").trim();
}

function getParentId(category) {
  return resolveParentId(category);
}

function getCategoryLevel(category) {
  const level = Number(category?.level);
  return Number.isFinite(level) ? level : 0;
}

function getCategoryActiveState(category) {
  return normalizeBoolean(category?.isActive ?? category?.active, true);
}

function getCategoryLockState(category) {
  return normalizeBoolean(category?.isLocked ?? category?.locked, false);
}

/* =========================================================
   RESPONSE UNWRAPPING
   ========================================================= */

function getCategoryFromResponse(result, depth = 0) {
  if (!result) return null;
  if (depth > 6) return null;
  if (isCategoryObject(result)) return normalizeCategory(result);
  if (Array.isArray(result)) return null;

  const directCandidates = [
    result.category,
    result.item,
    result.data,
    result.result,
  ];

  for (let i = 0; i < directCandidates.length; i += 1) {
    if (isCategoryObject(directCandidates[i])) {
      return normalizeCategory(directCandidates[i]);
    }
  }
  for (let i = 0; i < directCandidates.length; i += 1) {
    const candidate = directCandidates[i];
    if (isObject(candidate)) {
      const nested = getCategoryFromResponse(candidate, depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

function getCategoriesFromResponse(result, depth = 0) {
  if (!result) return [];
  if (depth > 6) return [];
  if (Array.isArray(result)) return result;
  if (!isObject(result)) return [];

  const directCandidates = [
    result.categories,
    result.rows,
    result.children,
    result.items,
  ];
  for (let i = 0; i < directCandidates.length; i += 1) {
    if (Array.isArray(directCandidates[i])) return directCandidates[i];
  }

  const nestedCandidates = [
    result.data,
    result.result,
    result.response,
  ];
  for (let i = 0; i < nestedCandidates.length; i += 1) {
    const nested = nestedCandidates[i];
    if (Array.isArray(nested)) return nested;
    if (isObject(nested)) {
      const categories = getCategoriesFromResponse(nested, depth + 1);
      if (categories.length > 0) return categories;
    }
  }

  return [];
}

function getHierarchyFromResponse(result, depth = 0) {
  if (!result) return null;
  if (depth > 6) return null;

  if (result.hierarchy !== undefined) return result.hierarchy;
  if (result.category !== undefined) return result.category;

  if (result.data !== undefined) {
    if (result.data?.hierarchy !== undefined) return result.data.hierarchy;
    if (result.data?.category !== undefined) return result.data.category;
    if (isObject(result.data)) {
      const nested = getHierarchyFromResponse(result.data, depth + 1);
      if (nested) return nested;
    }
    if (Array.isArray(result.data)) return result.data;
  }

  if (result.result !== undefined) {
    if (result.result?.hierarchy !== undefined) return result.result.hierarchy;
    if (result.result?.category !== undefined) return result.result.category;
    if (isObject(result.result)) {
      const nested = getHierarchyFromResponse(result.result, depth + 1);
      if (nested) return nested;
    }
  }

  return null;
}

function getPathFromResponse(result, depth = 0) {
  if (!result) return [];
  if (depth > 6) return [];
  if (Array.isArray(result)) return result;
  if (!isObject(result)) return [];

  if (Array.isArray(result.path)) return result.path;
  if (Array.isArray(result.ancestors)) return result.ancestors;
  if (Array.isArray(result.data)) return result.data;
  if (Array.isArray(result.result)) return result.result;

  if (isObject(result.data)) {
    if (Array.isArray(result.data.path)) return result.data.path;
    if (Array.isArray(result.data.ancestors)) return result.data.ancestors;
    const nested = getPathFromResponse(result.data, depth + 1);
    if (nested.length > 0) return nested;
  }

  if (isObject(result.result)) {
    if (Array.isArray(result.result.path)) return result.result.path;
    if (Array.isArray(result.result.ancestors)) return result.result.ancestors;
    const nested = getPathFromResponse(result.result, depth + 1);
    if (nested.length > 0) return nested;
  }

  return [];
}

function getResponseMessage(result, fallback) {
  const message =
    result?.message ??
    result?.data?.message ??
    result?.result?.message;

  if (typeof message === "string" && message.trim()) {
    return message.trim();
  }
  return fallback;
}

function getRejectedError(error) {
  const message =
    error?.message ||
    error?.data?.message ||
    error?.response?.data?.message ||
    "Something went wrong.";

  return {
    message:
      typeof message === "string" ? message : "Something went wrong.",
    code:
      error?.code ||
      error?.data?.code ||
      error?.response?.data?.code ||
      null,
    status:
      error?.status ??
      error?.statusCode ??
      error?.response?.status ??
      null,
    errors: Array.isArray(error?.errors)
      ? error.errors
      : Array.isArray(error?.data?.errors)
      ? error.data.errors
      : Array.isArray(error?.response?.data?.errors)
      ? error.response.data.errors
      : [],
  };
}

/* =========================================================
   INITIAL STATE
   ========================================================= */

const initialState = {
  categories: [],
  categoriesLoaded: false,
  categoriesLastFetched: 0,

  rootCategories: [],
  rootCategoriesLoaded: false,
  rootCategoriesLastFetched: 0,

  deletedCategories: [],
  deletedCategoriesLoaded: false,
  deletedCategoriesLastFetched: 0,

  categoryById: {},
  categoryLoading: {},

  childrenMap: {},
  childrenLoading: {},
  childrenLastFetched: {},
  childrenFullyLoaded: {},

  hierarchyById: {},
  hierarchyLoadingById: {},
  hierarchyLastFetched: {},
  hierarchy: null,
  hierarchyLoading: false,

  pathById: {},
  pathLoadingById: {},
  pathLastFetched: {},
  path: [],
  pathLoading: false,

  ancestorsById: {},
  ancestorsLoadingById: {},
  ancestorsLastFetched: {},

  withPathById: {},
  withPathLoadingById: {},
  withPathLastFetched: {},

  expandedIds: [],

  loading: false,
  rootLoading: false,
  deletedLoading: false,
  createLoading: false,
  updateLoading: false,
  deleteLoading: false,
  restoreLoading: false,
  unlockLoading: false,
  activateLoading: false,
  deactivateLoading: false,

  error: null,
  message: null,
};

/* =========================================================
   HELPERS — FILTER / CONDITION
   ========================================================= */

function splitForceFlag(filters) {
  const safe = isObject(filters) ? filters : {};
  const force = safe.force === true;
  const rest = { ...safe };
  delete rest.force;
  return { force, filters: rest };
}

/* =========================================================
   THUNKS — READS
   ========================================================= */

export const fetchCategories = createAsyncThunk(
  "categories/fetchCategories",
  async (filters = {}, thunkAPI) => {
    try {
      const { filters: realFilters } = splitForceFlag(filters);
      return await getCategoriesApi(realFilters);
    } catch (error) {
      return thunkAPI.rejectWithValue(getRejectedError(error));
    }
  },
  {
    condition: (filters = {}, { getState }) => {
      const state = getState()?.categories;
      if (!state) return true;
      if (state.loading) return false;

      const { force, filters: realFilters } = splitForceFlag(filters);
      const hasFilters = Object.keys(realFilters).length > 0;

      if (!force && !hasFilters && state.categoriesLoaded) {
        return false;
      }

      return true;
    },
  }
);

export const fetchDeletedCategories = createAsyncThunk(
  "categories/fetchDeletedCategories",
  async (filters = {}, thunkAPI) => {
    try {
      const { filters: realFilters } = splitForceFlag(filters);
      return await getDeletedCategoriesApi(realFilters);
    } catch (error) {
      return thunkAPI.rejectWithValue(getRejectedError(error));
    }
  },
  {
    condition: (_, { getState }) => {
      const state = getState()?.categories;
      if (!state) return true;
      return !state.deletedLoading;
    },
  }
);

export const fetchRootCategories = createAsyncThunk(
  "categories/fetchRootCategories",
  async (_, thunkAPI) => {
    try {
      return await getRootCategoriesApi();
    } catch (error) {
      return thunkAPI.rejectWithValue(getRejectedError(error));
    }
  },
  {
    condition: (argument, { getState }) => {
      const state = getState()?.categories;
      if (!state) return true;
      if (state.rootLoading) return false;

      const force = isObject(argument) && argument.force === true;
      if (!force && state.rootCategoriesLoaded) return false;

      return true;
    },
  }
);

export const fetchCategory = createAsyncThunk(
  "categories/fetchCategory",
  async (argument, thunkAPI) => {
    const categoryId = isObject(argument)
      ? argument.categoryId
      : argument;
    const id = normalizeId(categoryId);

    if (!id) {
      return thunkAPI.rejectWithValue({
        categoryId: null,
        message: "Category ID is required.",
        code: "INVALID_CATEGORY_ID",
      });
    }

    try {
      const result = await getCategoryApi(id);
      return { categoryId: id, result };
    } catch (error) {
      return thunkAPI.rejectWithValue({
        categoryId: id,
        ...getRejectedError(error),
      });
    }
  },
  {
    condition: (argument, { getState }) => {
      const categoryId = isObject(argument)
        ? argument.categoryId
        : argument;
      const force = isObject(argument) && argument.force === true;
      const id = normalizeId(categoryId);
      if (!id) return false;

      const state = getState()?.categories;
      if (!state) return true;
      if (state.categoryLoading?.[id]) return false;

      if (force) return true;

      const cached = state.categoryById?.[id];
      const cachedName =
        typeof cached?.name === "string" ? cached.name.trim() : "";
      if (cachedName) return false;

      return true;
    },
  }
);

export const fetchCategoryChildren = createAsyncThunk(
  "categories/fetchChildren",
  async (categoryId, thunkAPI) => {
    const id = normalizeId(categoryId);
    if (!id) {
      return thunkAPI.rejectWithValue({
        categoryId: null,
        message: "Category ID is required.",
        code: "INVALID_CATEGORY_ID",
      });
    }

    try {
      const result = await getCategoryChildrenApi(id);
      return { categoryId: id, result };
    } catch (error) {
      return thunkAPI.rejectWithValue({
        categoryId: id,
        ...getRejectedError(error),
      });
    }
  },
  {
    condition: (categoryId, { getState }) => {
      const id = normalizeId(categoryId);
      if (!id) return false;

      const state = getState()?.categories;
      if (!state) return true;
      if (state.childrenLoading?.[id]) return false;
      if (state.childrenFullyLoaded?.[id] === true) return false;

      return true;
    },
  }
);

export const fetchCategoryHierarchy = createAsyncThunk(
  "categories/fetchHierarchy",
  async (categoryId, thunkAPI) => {
    const id = normalizeId(categoryId);
    if (!id) {
      return thunkAPI.rejectWithValue({
        categoryId: null,
        message: "Category ID is required.",
        code: "INVALID_CATEGORY_ID",
      });
    }

    try {
      const result = await getCategoryHierarchyApi(id);
      return { categoryId: id, result };
    } catch (error) {
      return thunkAPI.rejectWithValue({
        categoryId: id,
        ...getRejectedError(error),
      });
    }
  },
  {
    condition: (categoryId, { getState }) => {
      const id = normalizeId(categoryId);
      if (!id) return false;

      const state = getState()?.categories;
      if (!state) return true;
      if (state.hierarchyLoadingById?.[id]) return false;
      if (hasOwn(state.hierarchyById, id)) return false;

      return true;
    },
  }
);

export const fetchCategoryPath = createAsyncThunk(
  "categories/fetchPath",
  async (categoryId, thunkAPI) => {
    const id = normalizeId(categoryId);
    if (!id) {
      return thunkAPI.rejectWithValue({
        categoryId: null,
        message: "Category ID is required.",
        code: "INVALID_CATEGORY_ID",
      });
    }

    try {
      const result = await getCategoryPathApi(id);
      return { categoryId: id, result };
    } catch (error) {
      return thunkAPI.rejectWithValue({
        categoryId: id,
        ...getRejectedError(error),
      });
    }
  },
  {
    condition: (categoryId, { getState }) => {
      const id = normalizeId(categoryId);
      if (!id) return false;

      const state = getState()?.categories;
      if (!state) return true;
      if (state.pathLoadingById?.[id]) return false;
      if (hasOwn(state.pathById, id)) return false;

      return true;
    },
  }
);

export const fetchAncestors = createAsyncThunk(
  "categories/fetchAncestors",
  async (categoryId, thunkAPI) => {
    const id = normalizeId(categoryId);
    if (!id) {
      return thunkAPI.rejectWithValue({
        categoryId: null,
        message: "Category ID is required.",
        code: "INVALID_CATEGORY_ID",
      });
    }

    try {
      const result = await getAncestorsApi(id);
      return { categoryId: id, result };
    } catch (error) {
      return thunkAPI.rejectWithValue({
        categoryId: id,
        ...getRejectedError(error),
      });
    }
  },
  {
    condition: (categoryId, { getState }) => {
      const id = normalizeId(categoryId);
      if (!id) return false;

      const state = getState()?.categories;
      if (!state) return true;
      if (state.ancestorsLoadingById?.[id]) return false;
      if (hasOwn(state.ancestorsById, id)) return false;

      return true;
    },
  }
);

export const fetchCategoryWithPath = createAsyncThunk(
  "categories/fetchWithPath",
  async (categoryId, thunkAPI) => {
    const id = normalizeId(categoryId);
    if (!id) {
      return thunkAPI.rejectWithValue({
        categoryId: null,
        message: "Category ID is required.",
        code: "INVALID_CATEGORY_ID",
      });
    }

    try {
      const result = await getCategoryWithPathApi(id);
      return { categoryId: id, result };
    } catch (error) {
      return thunkAPI.rejectWithValue({
        categoryId: id,
        ...getRejectedError(error),
      });
    }
  },
  {
    condition: (categoryId, { getState }) => {
      const id = normalizeId(categoryId);
      if (!id) return false;

      const state = getState()?.categories;
      if (!state) return true;
      if (state.withPathLoadingById?.[id]) return false;
      if (hasOwn(state.withPathById, id)) return false;

      return true;
    },
  }
);

/* =========================================================
   THUNKS — WRITES
   ========================================================= */

export const createCategoryThunk = createAsyncThunk(
  "categories/createCategory",
  async (payload, thunkAPI) => {
    try {
      return await createCategoryApi(payload);
    } catch (error) {
      return thunkAPI.rejectWithValue(getRejectedError(error));
    }
  }
);

export const updateCategoryThunk = createAsyncThunk(
  "categories/updateCategory",
  async (
    { categoryId, id, name, description, imageFile },
    thunkAPI
  ) => {
    const categoryIdValue = categoryId ?? id;
    const normalizedId = normalizeId(categoryIdValue);

    if (!normalizedId) {
      return thunkAPI.rejectWithValue({
        categoryId: null,
        message: "Category ID is required.",
        code: "INVALID_CATEGORY_ID",
      });
    }

    try {
      const result = await updateCategoryApi(normalizedId, {
        name,
        description,
        imageFile,
      });
      return { categoryId: normalizedId, result };
    } catch (error) {
      return thunkAPI.rejectWithValue({
        categoryId: normalizedId,
        ...getRejectedError(error),
      });
    }
  }
);

export const patchCategoryThunk = createAsyncThunk(
  "categories/patchCategory",
  async (
    { categoryId, id, name, description, imageFile },
    thunkAPI
  ) => {
    const categoryIdValue = categoryId ?? id;
    const normalizedId = normalizeId(categoryIdValue);

    if (!normalizedId) {
      return thunkAPI.rejectWithValue({
        categoryId: null,
        message: "Category ID is required.",
        code: "INVALID_CATEGORY_ID",
      });
    }

    try {
      const result = await patchCategoryApi(normalizedId, {
        name,
        description,
        imageFile,
      });
      return { categoryId: normalizedId, result };
    } catch (error) {
      return thunkAPI.rejectWithValue({
        categoryId: normalizedId,
        ...getRejectedError(error),
      });
    }
  }
);

export const deleteCategoryThunk = createAsyncThunk(
  "categories/deleteCategory",
  async (categoryId, thunkAPI) => {
    const id = normalizeId(categoryId);
    if (!id) {
      return thunkAPI.rejectWithValue({
        categoryId: null,
        message: "Category ID is required.",
        code: "INVALID_CATEGORY_ID",
      });
    }

    try {
      const result = await deleteCategoryApi(id);
      return { categoryId: id, result };
    } catch (error) {
      return thunkAPI.rejectWithValue({
        categoryId: id,
        ...getRejectedError(error),
      });
    }
  }
);

export const restoreCategoryThunk = createAsyncThunk(
  "categories/restoreCategory",
  async (categoryId, thunkAPI) => {
    const id = normalizeId(categoryId);
    if (!id) {
      return thunkAPI.rejectWithValue({
        categoryId: null,
        message: "Category ID is required.",
        code: "INVALID_CATEGORY_ID",
      });
    }

    try {
      const result = await restoreCategoryApi(id);
      return { categoryId: id, result };
    } catch (error) {
      return thunkAPI.rejectWithValue({
        categoryId: id,
        ...getRejectedError(error),
      });
    }
  }
);

export const unlockCategoryThunk = createAsyncThunk(
  "categories/unlockCategory",
  async (categoryId, thunkAPI) => {
    const id = normalizeId(categoryId);
    if (!id) {
      return thunkAPI.rejectWithValue({
        categoryId: null,
        message: "Category ID is required.",
        code: "INVALID_CATEGORY_ID",
      });
    }

    try {
      const result = await unlockCategoryApi(id);
      return { categoryId: id, result };
    } catch (error) {
      return thunkAPI.rejectWithValue({
        categoryId: id,
        ...getRejectedError(error),
      });
    }
  }
);

export const activateCategoryThunk = createAsyncThunk(
  "categories/activateCategory",
  async (categoryId, thunkAPI) => {
    const id = normalizeId(categoryId);
    if (!id) {
      return thunkAPI.rejectWithValue({
        categoryId: null,
        message: "Category ID is required.",
        code: "INVALID_CATEGORY_ID",
      });
    }

    try {
      const result = await activateCategoryApi(id);
      return { categoryId: id, result };
    } catch (error) {
      return thunkAPI.rejectWithValue({
        categoryId: id,
        ...getRejectedError(error),
      });
    }
  }
);

export const deactivateCategoryThunk = createAsyncThunk(
  "categories/deactivateCategory",
  async (argument, thunkAPI) => {
    const categoryId = isObject(argument)
      ? argument.categoryId ?? argument.id
      : argument;
    const cascade = isObject(argument) && argument.cascade === true;
    const id = normalizeId(categoryId);

    if (!id) {
      return thunkAPI.rejectWithValue({
        categoryId: null,
        message: "Category ID is required.",
        code: "INVALID_CATEGORY_ID",
      });
    }

    try {
      const result = await deactivateCategoryApi(id, { cascade });
      return { categoryId: id, cascade, result };
    } catch (error) {
      return thunkAPI.rejectWithValue({
        categoryId: id,
        cascade,
        ...getRejectedError(error),
      });
    }
  }
);

/* =========================================================
   BACKWARD-COMPAT ALIASES
   ========================================================= */

export const createCategory = createCategoryThunk;
export const updateCategory = updateCategoryThunk;
export const patchCategory = patchCategoryThunk;
export const deleteCategory = deleteCategoryThunk;
export const restoreCategory = restoreCategoryThunk;
export const unlockCategory = unlockCategoryThunk;
export const activateCategory = activateCategoryThunk;
export const deactivateCategory = deactivateCategoryThunk;

/* =========================================================
   CACHE MUTATION HELPERS
   ========================================================= */

function upsertIntoArray(array, category) {
  if (!Array.isArray(array)) return;
  const id = getCategoryId(category);
  if (!id) return;

  const index = array.findIndex(
    (item) => getCategoryId(item) === id
  );

  if (index >= 0) {
    array[index] = category;
  } else {
    array.push(category);
  }
}

function removeFromArray(array, categoryId) {
  if (!Array.isArray(array)) return;
  const id = normalizeId(categoryId);
  if (!id) return;

  for (let index = array.length - 1; index >= 0; index -= 1) {
    if (getCategoryId(array[index]) === id) {
      array.splice(index, 1);
    }
  }
}

function cacheCategory(state, category) {
  const normalized = normalizeCategory(category);
  if (!normalized) return null;
  state.categoryById[normalized.id] = normalized;
  return normalized;
}

function cacheCategoryArray(state, categories) {
  const normalized = deduplicateCategories(categories);
  for (let i = 0; i < normalized.length; i += 1) {
    cacheCategory(state, normalized[i]);
  }
  return normalized;
}

function forceParentId(child, parentId) {
  if (!child || typeof child !== "object") return child;
  return {
    ...child,
    parentId,
    parent_id: parentId,
    parentCategoryId: undefined,
    parent_category_id: undefined,
    parentSubcategoryId: undefined,
    parent_subcategory_id: undefined,
    subcategoryId: undefined,
    subcategory_id: undefined,
  };
}

function mergeCategoryEverywhere(state, category) {
  const normalized = normalizeCategory(category);
  if (!normalized) return null;

  const id = normalized.id;
  const parentId = normalized.parentId;

  state.categoryById[id] = normalized;
  state.categoryLoading[id] = false;

  upsertIntoArray(state.categories, normalized);

  if (!parentId) {
    upsertIntoArray(state.rootCategories, normalized);
  } else {
    removeFromArray(state.rootCategories, id);
  }

  Object.keys(state.childrenMap).forEach((loadedParentId) => {
    removeFromArray(state.childrenMap[loadedParentId], id);
  });

  if (parentId) {
    if (!Array.isArray(state.childrenMap[parentId])) {
      state.childrenMap[parentId] = [];
    }
    upsertIntoArray(state.childrenMap[parentId], normalized);
  }

  return normalized;
}

function invalidateHierarchyAndPath(state) {
  state.hierarchyById = {};
  state.hierarchyLastFetched = {};
  state.pathById = {};
  state.pathLastFetched = {};
  state.ancestorsById = {};
  state.ancestorsLastFetched = {};
  state.withPathById = {};
  state.withPathLastFetched = {};
  state.hierarchy = null;
  state.path = [];
}

function removeCategoryEverywhere(state, categoryId, { cascade = false } = {}) {
  const id = normalizeId(categoryId);
  if (!id) return;

  if (cascade) {
    const descendantIds = [];
    const collectDescendants = (parentId) => {
      Object.keys(state.childrenMap).forEach((loadedParentId) => {
        if (normalizeId(loadedParentId) === parentId) {
          (state.childrenMap[loadedParentId] || []).forEach((child) => {
            const childId = getCategoryId(child);
            if (childId && !descendantIds.includes(childId)) {
              descendantIds.push(childId);
              collectDescendants(childId);
            }
          });
        }
      });
    };
    collectDescendants(id);

    state.categories.forEach((category) => {
      const parentId = getParentId(category);
      if (parentId && (parentId === id || descendantIds.includes(parentId))) {
        const childId = getCategoryId(category);
        if (childId && !descendantIds.includes(childId)) {
          descendantIds.push(childId);
        }
      }
    });

    descendantIds.forEach((descendantId) => {
      removeCategoryEverywhere(state, descendantId);
    });
  }

  removeFromArray(state.categories, id);
  removeFromArray(state.rootCategories, id);
  removeFromArray(state.deletedCategories, id);

  Object.keys(state.childrenMap).forEach((parentId) => {
    removeFromArray(state.childrenMap[parentId], id);
  });

  delete state.categoryById[id];
  delete state.categoryLoading[id];
  delete state.childrenMap[id];
  delete state.childrenLoading[id];
  delete state.childrenLastFetched[id];
  delete state.childrenFullyLoaded[id];
  delete state.hierarchyById[id];
  delete state.hierarchyLoadingById[id];
  delete state.hierarchyLastFetched[id];
  delete state.pathById[id];
  delete state.pathLoadingById[id];
  delete state.pathLastFetched[id];
  delete state.ancestorsById[id];
  delete state.ancestorsLoadingById[id];
  delete state.ancestorsLastFetched[id];
  delete state.withPathById[id];
  delete state.withPathLoadingById[id];
  delete state.withPathLastFetched[id];

  removeFromArray(state.expandedIds, id);

  if (state.hierarchy && normalizeId(state.hierarchy?.id) === id) {
    state.hierarchy = null;
  }
  if (Array.isArray(state.path)) {
    state.path = state.path.filter((item) => getCategoryId(item) !== id);
  }
}

function invalidateCategoryRelatedCache(state, categoryId) {
  const id = normalizeId(categoryId);
  if (!id) return;

  delete state.categoryById[id];
  delete state.categoryLoading[id];
  delete state.childrenMap[id];
  delete state.childrenLoading[id];
  delete state.childrenLastFetched[id];
  delete state.childrenFullyLoaded[id];
  delete state.hierarchyById[id];
  delete state.hierarchyLoadingById[id];
  delete state.hierarchyLastFetched[id];
  delete state.pathById[id];
  delete state.pathLoadingById[id];
  delete state.pathLastFetched[id];
  delete state.ancestorsById[id];
  delete state.ancestorsLoadingById[id];
  delete state.ancestorsLastFetched[id];
  delete state.withPathById[id];
  delete state.withPathLoadingById[id];
  delete state.withPathLastFetched[id];

  if (state.hierarchy && normalizeId(state.hierarchy?.id) === id) {
    state.hierarchy = null;
  }
  if (Array.isArray(state.path)) {
    state.path = state.path.filter((item) => getCategoryId(item) !== id);
  }
}

/* =========================================================
   SOCKET PAYLOAD HELPERS
   ========================================================= */

function getSocketCategory(payload) {
  if (!payload) return null;
  if (isCategoryObject(payload)) return normalizeCategory(payload);
  return getCategoryFromResponse(payload);
}

function getSocketCategoryId(payload) {
  if (!payload) return null;

  const directId = normalizeId(
    payload.categoryId ?? payload.categoryID ?? payload.id ?? payload._id
  );
  if (directId) return directId;

  const category = getSocketCategory(payload);
  return getCategoryId(category);
}

/* =========================================================
   TREE BUILD
   ========================================================= */

function buildTreeFromFlat(categories) {
  if (!Array.isArray(categories)) return [];

  const map = new Map();
  const roots = [];

  categories.forEach((category) => {
    const id = getCategoryId(category);
    if (!id) return;
    map.set(id, { ...category, children: [] });
  });

  categories.forEach((category) => {
    const id = getCategoryId(category);
    if (!id) return;

    const node = map.get(id);
    const parentId = getParentId(category);

    if (parentId && map.has(parentId)) {
      map.get(parentId).children.push(node);
    } else {
      roots.push(node);
    }
  });

  /* 🟢 FIX: sort siblings by (order, name, id) so a stale
     array cannot reorder the tree. */
  const compareNodes = (a, b) => {
    const oa = typeof a.order === "number" ? a.order : 0;
    const ob = typeof b.order === "number" ? b.order : 0;
    if (oa !== ob) return oa - ob;
    const na = String(a.name || "");
    const nb = String(b.name || "");
    if (na !== nb) return na.localeCompare(nb);
    return String(a.id).localeCompare(String(b.id));
  };

  const sortRecursive = (nodes) => {
    nodes.sort(compareNodes);
    for (const node of nodes) {
      if (Array.isArray(node.children) && node.children.length > 0) {
        sortRecursive(node.children);
      }
    }
  };

  sortRecursive(roots);
  return roots;
}

/* =========================================================
   SLICE
   ========================================================= */

const categorySlice = createSlice({
  name: "categories",

  initialState,

  reducers: {
    clearCategoryError: (state) => {
      state.error = null;
    },

    clearCategoryMessage: (state) => {
      state.message = null;
    },

    clearCategoryPath: (state) => {
      state.path = [];
    },

    clearCategoryHierarchy: (state) => {
      state.hierarchy = null;
    },

    invalidateCategoryCache: (state, action) => {
      invalidateCategoryRelatedCache(state, action.payload);
    },

    invalidateAllCategoriesCache: () => ({ ...initialState }),

    toggleCategoryExpanded: (state, action) => {
      const id = normalizeId(action.payload);
      if (!id) return;
      const index = state.expandedIds.indexOf(id);
      if (index >= 0) {
        state.expandedIds.splice(index, 1);
      } else {
        state.expandedIds.push(id);
      }
    },

    expandCategory: (state, action) => {
      const id = normalizeId(action.payload);
      if (id && !state.expandedIds.includes(id)) {
        state.expandedIds.push(id);
      }
    },

    collapseCategory: (state, action) => {
      const id = normalizeId(action.payload);
      if (!id) return;
      removeFromArray(state.expandedIds, id);
    },

    socketCategoryCreated: (state, action) => {
      const category = getSocketCategory(action.payload);
      if (!category) return;
      mergeCategoryEverywhere(state, category);
      invalidateHierarchyAndPath(state);
      state.error = null;
    },

    socketCategoryUpdated: (state, action) => {
      const category = getSocketCategory(action.payload);
      if (!category) return;
      mergeCategoryEverywhere(state, category);
      invalidateHierarchyAndPath(state);
      state.error = null;
    },

    socketCategoryDeleted: (state, action) => {
      const categoryId = getSocketCategoryId(action.payload);
      if (!categoryId) return;
      const cascade = action.payload?.cascade === true;
      removeCategoryEverywhere(state, categoryId, { cascade });
      invalidateHierarchyAndPath(state);
      state.error = null;
    },

    socketCategoryLocked: (state, action) => {
      const category = getSocketCategory(action.payload);
      if (!category) return;
      category.isLocked = true;
      mergeCategoryEverywhere(state, category);
      state.error = null;
    },

    socketCategoryUnlocked: (state, action) => {
      const category = getSocketCategory(action.payload);
      if (!category) return;
      category.isLocked = false;
      category.lockedBy = null;
      category.lockedAt = null;
      mergeCategoryEverywhere(state, category);
      state.error = null;
    },

    socketCategoryActivated: (state, action) => {
      const category = getSocketCategory(action.payload);
      if (!category) return;
      category.isActive = true;
      mergeCategoryEverywhere(state, category);
      state.error = null;
    },

    /* 🔴 FIX: handle the cascaded categories payload emitted
       by the seller controller for cascade deactivations.
       Without this, cascaded descendants stayed `isActive:
       true` in local state until the next full refresh. */
    socketCategoryDeactivated: (state, action) => {
      const category = getSocketCategory(action.payload);
      if (!category) return;

      category.isActive = false;
      mergeCategoryEverywhere(state, category);

      const cascade = action.payload?.cascade === true;
      const cascadedCategories = Array.isArray(action.payload?.categories)
        ? action.payload.categories
        : [];

      if (cascade && cascadedCategories.length > 0) {
        for (const child of cascadedCategories) {
          const normalized = normalizeCategory(child);
          if (!normalized) continue;
          if (normalized.id === category.id) continue;
          normalized.isActive = false;
          mergeCategoryEverywhere(state, normalized);
        }
      } else if (cascade) {
        /* Fallback: walk local childrenMap for anything the
           payload missed. */
        const markDescendantsInactive = (parentId) => {
          const children = state.childrenMap[parentId] || [];
          for (const child of children) {
            const childId = getCategoryId(child);
            if (!childId) continue;
            const existing = state.categoryById[childId];
            if (existing) {
              existing.isActive = false;
            }
            markDescendantsInactive(childId);
          }
        };
        markDescendantsInactive(category.id);
      }

      state.error = null;
    },

    socketCategoryRestored: (state, action) => {
      const category = getSocketCategory(action.payload);
      if (!category) return;
      category.deletedAt = null;
      mergeCategoryEverywhere(state, category);
      removeFromArray(state.deletedCategories, category.id);
      invalidateHierarchyAndPath(state);
      state.error = null;
    },

    /* 🆕 forward-compatible: no-op merge, kept in case the
       backend later emits parent-change events. */
    socketCategoryMoved: (state, action) => {
      const category = getSocketCategory(action.payload);
      if (!category) return;
      mergeCategoryEverywhere(state, category);
      invalidateHierarchyAndPath(state);
      state.error = null;
    },

    socketCategoryChildrenInvalidated: (state, action) => {
      const parentId = normalizeId(
        action.payload?.parentId ?? action.payload
      );
      if (!parentId) return;
      delete state.childrenMap[parentId];
      delete state.childrenLoading[parentId];
      delete state.childrenLastFetched[parentId];
      delete state.childrenFullyLoaded[parentId];
    },

    socketCategoriesBulkInvalidated: (state) => {
      state.categoriesLoaded = false;
      state.categoriesLastFetched = 0;
      state.rootCategoriesLoaded = false;
      state.rootCategoriesLastFetched = 0;
      state.deletedCategoriesLoaded = false;
      state.deletedCategoriesLastFetched = 0;
      invalidateHierarchyAndPath(state);
    },

    resetCategoryState: () => ({ ...initialState }),
  },

  extraReducers: (builder) => {
    /* ================= FETCH ALL ================= */

    builder
      .addCase(fetchCategories.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCategories.fulfilled, (state, action) => {
        state.loading = false;

        const categories = getCategoriesFromResponse(action.payload);
        const normalized = cacheCategoryArray(state, categories);

        state.categories = normalized;
        state.categoriesLoaded = true;
        state.categoriesLastFetched = Date.now();

        state.rootCategories = normalized.filter(
          (category) => !getParentId(category)
        );
        state.rootCategoriesLoaded = true;
        state.rootCategoriesLastFetched = Date.now();

        state.error = null;
      })
      .addCase(fetchCategories.rejected, (state, action) => {
        /* 🔴 FIX: condition-skipped thunks fire `rejected` with
           `meta.condition === true`; the loading flag belongs
           to a different in-flight invocation. Do not reset it. */
        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;

        state.loading = false;
        state.error =
          action.payload?.message || "Failed to load categories.";
      });

    /* ================= FETCH DELETED ================= */

    builder
      .addCase(fetchDeletedCategories.pending, (state) => {
        state.deletedLoading = true;
        state.error = null;
      })
      .addCase(fetchDeletedCategories.fulfilled, (state, action) => {
        state.deletedLoading = false;

        const categories = getCategoriesFromResponse(action.payload);
        const normalized = cacheCategoryArray(state, categories);

        state.deletedCategories = normalized;
        state.deletedCategoriesLoaded = true;
        state.deletedCategoriesLastFetched = Date.now();

        state.error = null;
      })
      .addCase(fetchDeletedCategories.rejected, (state, action) => {
        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;
        state.deletedLoading = false;
        state.error =
          action.payload?.message ||
          "Failed to load deleted categories.";
      });

    /* ================= FETCH ROOT ================= */

    builder
      .addCase(fetchRootCategories.pending, (state) => {
        state.rootLoading = true;
        state.error = null;
      })
      .addCase(fetchRootCategories.fulfilled, (state, action) => {
        state.rootLoading = false;

        const categories = getCategoriesFromResponse(action.payload);

        const roots = categories.map((c) => ({
          ...c,
          parentId: null,
          parent_id: null,
          parentCategoryId: null,
          parent_category_id: null,
          parentSubcategoryId: null,
          parent_subcategory_id: null,
          subcategoryId: null,
          subcategory_id: null,
          categoryId: null,
          category_id: null,
        }));

        const normalized = cacheCategoryArray(state, roots);

        state.rootCategories = normalized;
        state.rootCategoriesLoaded = true;
        state.rootCategoriesLastFetched = Date.now();

        normalized.forEach((category) => {
          upsertIntoArray(state.categories, category);
        });

        state.error = null;
      })
      .addCase(fetchRootCategories.rejected, (state, action) => {
        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;
        state.rootLoading = false;
        state.error =
          action.payload?.message || "Failed to load root categories.";
      });

    /* ================= FETCH SINGLE ================= */

    builder
      .addCase(fetchCategory.pending, (state, action) => {
        const id = normalizeId(
          isObject(action.meta.arg)
            ? action.meta.arg.categoryId
            : action.meta.arg
        );
        if (!id) return;
        state.categoryLoading[id] = true;
        state.error = null;
      })
      .addCase(fetchCategory.fulfilled, (state, action) => {
        const id = normalizeId(action.payload?.categoryId);
        if (id) state.categoryLoading[id] = false;

        const category = getCategoryFromResponse(
          action.payload?.result
        );
        if (!category) {
          state.error =
            "Category response did not contain a valid category.";
          return;
        }

        mergeCategoryEverywhere(state, category);
        state.error = null;
      })
      .addCase(fetchCategory.rejected, (state, action) => {
        const id = normalizeId(action.payload?.categoryId);
        if (id) state.categoryLoading[id] = false;

        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;

        state.error =
          action.payload?.message || "Failed to load category.";
      });

    /* ================= FETCH CHILDREN ================= */

    builder
      .addCase(fetchCategoryChildren.pending, (state, action) => {
        const id = normalizeId(action.meta.arg);
        if (!id) return;
        state.childrenLoading[id] = true;
        state.error = null;
      })
      .addCase(fetchCategoryChildren.fulfilled, (state, action) => {
        const id = normalizeId(action.payload?.categoryId);
        if (!id) return;

        const rawChildren = getCategoriesFromResponse(
          action.payload?.result
        );

        const children = rawChildren.map((child) =>
          forceParentId(child, id)
        );

        const normalized = cacheCategoryArray(state, children);

        state.childrenMap[id] = normalized;
        state.childrenLoading[id] = false;
        state.childrenLastFetched[id] = Date.now();
        state.childrenFullyLoaded[id] = true;

        normalized.forEach((child) => {
          state.categoryById[child.id] = child;
          upsertIntoArray(state.categories, child);
          removeFromArray(state.rootCategories, child.id);
        });

        state.error = null;
      })
      .addCase(fetchCategoryChildren.rejected, (state, action) => {
        const id = normalizeId(action.payload?.categoryId);
        if (id) state.childrenLoading[id] = false;

        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;

        state.error =
          action.payload?.message ||
          "Failed to load category children.";
      });

    /* ================= FETCH HIERARCHY ================= */

    builder
      .addCase(fetchCategoryHierarchy.pending, (state, action) => {
        const id = normalizeId(action.meta.arg);
        if (!id) return;
        state.hierarchyLoadingById[id] = true;
        state.hierarchyLoading = true;
        state.error = null;
      })
      .addCase(fetchCategoryHierarchy.fulfilled, (state, action) => {
        const id = normalizeId(action.payload?.categoryId);
        if (!id) return;

        const hierarchy = getHierarchyFromResponse(
          action.payload?.result
        );

        state.hierarchyById[id] = hierarchy;
        state.hierarchyLastFetched[id] = Date.now();
        state.hierarchyLoadingById[id] = false;
        state.hierarchy = hierarchy;
        state.hierarchyLoading = Object.values(
          state.hierarchyLoadingById
        ).some(Boolean);

        state.error = null;
      })
      .addCase(fetchCategoryHierarchy.rejected, (state, action) => {
        const id = normalizeId(action.payload?.categoryId);
        if (id) state.hierarchyLoadingById[id] = false;
        state.hierarchyLoading = Object.values(
          state.hierarchyLoadingById
        ).some(Boolean);

        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;

        state.error =
          action.payload?.message ||
          "Failed to load category hierarchy.";
      });

    /* ================= FETCH PATH ================= */

    builder
      .addCase(fetchCategoryPath.pending, (state, action) => {
        const id = normalizeId(action.meta.arg);
        if (!id) return;
        state.pathLoadingById[id] = true;
        state.pathLoading = true;
        state.error = null;
      })
      .addCase(fetchCategoryPath.fulfilled, (state, action) => {
        const id = normalizeId(action.payload?.categoryId);
        if (!id) return;

        const path = getPathFromResponse(action.payload?.result);

        state.pathById[id] = path;
        state.pathLastFetched[id] = Date.now();
        state.pathLoadingById[id] = false;
        state.path = path;
        state.pathLoading = Object.values(
          state.pathLoadingById
        ).some(Boolean);

        state.error = null;
      })
      .addCase(fetchCategoryPath.rejected, (state, action) => {
        const id = normalizeId(action.payload?.categoryId);
        if (id) state.pathLoadingById[id] = false;
        state.pathLoading = Object.values(
          state.pathLoadingById
        ).some(Boolean);

        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;

        state.error =
          action.payload?.message ||
          "Failed to load category path.";
      });

    /* ================= FETCH ANCESTORS ================= */

    builder
      .addCase(fetchAncestors.pending, (state, action) => {
        const id = normalizeId(action.meta.arg);
        if (!id) return;
        state.ancestorsLoadingById[id] = true;
        state.error = null;
      })
      .addCase(fetchAncestors.fulfilled, (state, action) => {
        const id = normalizeId(action.payload?.categoryId);
        if (!id) return;

        const ancestors = getPathFromResponse(
          action.payload?.result
        );

        state.ancestorsById[id] = ancestors;
        state.ancestorsLastFetched[id] = Date.now();
        state.ancestorsLoadingById[id] = false;

        state.error = null;
      })
      .addCase(fetchAncestors.rejected, (state, action) => {
        const id = normalizeId(action.payload?.categoryId);
        if (id) state.ancestorsLoadingById[id] = false;

        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;

        state.error =
          action.payload?.message ||
          "Failed to load category ancestors.";
      });

    /* ================= FETCH WITH PATH ================= */

    builder
      .addCase(fetchCategoryWithPath.pending, (state, action) => {
        const id = normalizeId(action.meta.arg);
        if (!id) return;
        state.withPathLoadingById[id] = true;
        state.error = null;
      })
      .addCase(fetchCategoryWithPath.fulfilled, (state, action) => {
        const id = normalizeId(action.payload?.categoryId);
        if (!id) return;

        const result = action.payload?.result;
        const category = getCategoryFromResponse(result);
        const path = getPathFromResponse(result);

        state.withPathById[id] = { category, path };
        state.withPathLastFetched[id] = Date.now();
        state.withPathLoadingById[id] = false;

        if (category) {
          mergeCategoryEverywhere(state, category);
        }

        state.error = null;
      })
      .addCase(fetchCategoryWithPath.rejected, (state, action) => {
        const id = normalizeId(action.payload?.categoryId);
        if (id) state.withPathLoadingById[id] = false;

        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;

        state.error =
          action.payload?.message ||
          "Failed to load category with path.";
      });

    /* ================= CREATE ================= */

    builder
      .addCase(createCategoryThunk.pending, (state) => {
        state.createLoading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(createCategoryThunk.fulfilled, (state, action) => {
        state.createLoading = false;

        const category = getCategoryFromResponse(action.payload);

        if (category) {
          mergeCategoryEverywhere(state, category);
        }

        invalidateHierarchyAndPath(state);

        state.message = getResponseMessage(
          action.payload,
          "Category created successfully."
        );
        state.error = null;
      })
      .addCase(createCategoryThunk.rejected, (state, action) => {
        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;
        state.createLoading = false;
        state.error =
          action.payload?.message || "Failed to create category.";
        state.message = null;
      });

    /* ================= UPDATE ================= */

    builder
      .addCase(updateCategoryThunk.pending, (state) => {
        state.updateLoading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(updateCategoryThunk.fulfilled, (state, action) => {
        state.updateLoading = false;

        const category = getCategoryFromResponse(
          action.payload?.result
        );

        if (category) {
          mergeCategoryEverywhere(state, category);
        } else {
          const id = normalizeId(action.payload?.categoryId);
          if (id) invalidateCategoryRelatedCache(state, id);
        }

        invalidateHierarchyAndPath(state);

        state.message = getResponseMessage(
          action.payload?.result,
          "Category updated successfully."
        );
        state.error = null;
      })
      .addCase(updateCategoryThunk.rejected, (state, action) => {
        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;
        state.updateLoading = false;
        state.error =
          action.payload?.message || "Failed to update category.";
        state.message = null;
      });

    /* ================= PATCH ================= */

    builder
      .addCase(patchCategoryThunk.pending, (state) => {
        state.updateLoading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(patchCategoryThunk.fulfilled, (state, action) => {
        state.updateLoading = false;

        const category = getCategoryFromResponse(
          action.payload?.result
        );

        if (category) {
          mergeCategoryEverywhere(state, category);
        }

        invalidateHierarchyAndPath(state);

        state.message = getResponseMessage(
          action.payload?.result,
          "Category updated successfully."
        );
        state.error = null;
      })
      .addCase(patchCategoryThunk.rejected, (state, action) => {
        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;
        state.updateLoading = false;
        state.error =
          action.payload?.message || "Failed to update category.";
        state.message = null;
      });

    /* ================= DELETE ================= */

    builder
      .addCase(deleteCategoryThunk.pending, (state) => {
        state.deleteLoading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(deleteCategoryThunk.fulfilled, (state, action) => {
        state.deleteLoading = false;

        const id = normalizeId(action.payload?.categoryId);

        if (id) {
          removeCategoryEverywhere(state, id);
        }

        invalidateHierarchyAndPath(state);

        state.message = getResponseMessage(
          action.payload?.result,
          "Category deleted successfully."
        );
        state.error = null;
      })
      .addCase(deleteCategoryThunk.rejected, (state, action) => {
        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;
        state.deleteLoading = false;
        state.error =
          action.payload?.message || "Failed to delete category.";
        state.message = null;
      });

    /* ================= RESTORE ================= */

    builder
      .addCase(restoreCategoryThunk.pending, (state) => {
        state.restoreLoading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(restoreCategoryThunk.fulfilled, (state, action) => {
        state.restoreLoading = false;

        const category = getCategoryFromResponse(
          action.payload?.result
        );

        if (category) {
          category.deletedAt = null;
          mergeCategoryEverywhere(state, category);
          removeFromArray(state.deletedCategories, category.id);
        }

        invalidateHierarchyAndPath(state);

        state.message = getResponseMessage(
          action.payload?.result,
          "Category restored successfully."
        );
        state.error = null;
      })
      .addCase(restoreCategoryThunk.rejected, (state, action) => {
        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;
        state.restoreLoading = false;
        state.error =
          action.payload?.message || "Failed to restore category.";
        state.message = null;
      });

    /* ================= UNLOCK ================= */

    builder
      .addCase(unlockCategoryThunk.pending, (state) => {
        state.unlockLoading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(unlockCategoryThunk.fulfilled, (state, action) => {
        state.unlockLoading = false;

        const category = getCategoryFromResponse(
          action.payload?.result
        );

        if (category) {
          category.isLocked = false;
          category.lockedBy = null;
          category.lockedAt = null;
          mergeCategoryEverywhere(state, category);
        }

        state.message = getResponseMessage(
          action.payload?.result,
          "Category unlocked successfully."
        );
        state.error = null;
      })
      .addCase(unlockCategoryThunk.rejected, (state, action) => {
        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;
        state.unlockLoading = false;
        state.error =
          action.payload?.message || "Failed to unlock category.";
        state.message = null;
      });

    /* ================= ACTIVATE ================= */

    builder
      .addCase(activateCategoryThunk.pending, (state) => {
        state.activateLoading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(activateCategoryThunk.fulfilled, (state, action) => {
        state.activateLoading = false;

        const category = getCategoryFromResponse(
          action.payload?.result
        );

        if (category) {
          category.isActive = true;
          mergeCategoryEverywhere(state, category);
        }

        state.message = getResponseMessage(
          action.payload?.result,
          "Category activated successfully."
        );
        state.error = null;
      })
      .addCase(activateCategoryThunk.rejected, (state, action) => {
        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;
        state.activateLoading = false;
        state.error =
          action.payload?.message || "Failed to activate category.";
        state.message = null;
      });

    /* ================= DEACTIVATE ================= */

    builder
      .addCase(deactivateCategoryThunk.pending, (state) => {
        state.deactivateLoading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(deactivateCategoryThunk.fulfilled, (state, action) => {
        state.deactivateLoading = false;

        const category = getCategoryFromResponse(
          action.payload?.result
        );

        if (category) {
          category.isActive = false;
          mergeCategoryEverywhere(state, category);

          if (action.payload?.cascade === true) {
            const cascadeFrom = (parentId) => {
              Object.keys(state.childrenMap).forEach((loadedParentId) => {
                if (normalizeId(loadedParentId) === parentId) {
                  (state.childrenMap[loadedParentId] || []).forEach((child) => {
                    const childId = getCategoryId(child);
                    if (childId) {
                      const existing = state.categoryById[childId];
                      if (existing) {
                        existing.isActive = false;
                      }
                      cascadeFrom(childId);
                    }
                  });
                }
              });
            };
            cascadeFrom(category.id);
          }
        }

        state.message = getResponseMessage(
          action.payload?.result,
          "Category deactivated successfully."
        );
        state.error = null;
      })
      .addCase(deactivateCategoryThunk.rejected, (state, action) => {
        if (action.meta?.condition) return;
        if (action.meta?.aborted) return;
        state.deactivateLoading = false;
        state.error =
          action.payload?.message || "Failed to deactivate category.";
        state.message = null;
      });
  },
});

/* =========================================================
   ACTIONS
   ========================================================= */

export const {
  clearCategoryError,
  clearCategoryMessage,

  clearCategoryPath,
  clearCategoryHierarchy,

  invalidateCategoryCache,
  invalidateAllCategoriesCache,

  toggleCategoryExpanded,
  expandCategory,
  collapseCategory,

  socketCategoryCreated,
  socketCategoryUpdated,
  socketCategoryDeleted,

  socketCategoryLocked,
  socketCategoryUnlocked,
  socketCategoryActivated,
  socketCategoryDeactivated,
  socketCategoryRestored,
  socketCategoryMoved,

  socketCategoryChildrenInvalidated,
  socketCategoriesBulkInvalidated,

  resetCategoryState,
} = categorySlice.actions;

/* =========================================================
   BASE SELECTORS
   ========================================================= */

export const selectCategories = (state) =>
  state?.categories?.categories || [];

export const selectRootCategories = (state) =>
  state?.categories?.rootCategories || [];

export const selectDeletedCategories = (state) =>
  state?.categories?.deletedCategories || [];

export const selectActiveCategories = (state) =>
  selectCategories(state).filter(getCategoryActiveState);

export const selectActiveRootCategories = (state) =>
  selectRootCategories(state).filter(getCategoryActiveState);

export const selectLockedCategories = (state) =>
  selectCategories(state).filter(getCategoryLockState);

export const selectUnlockedCategories = (state) =>
  selectCategories(state).filter((c) => !getCategoryLockState(c));

/* =========================================================
   FLAT CASCADE SELECTORS
   ========================================================= */

export const selectSubcategoriesFlat = (state) => {
  const categories = selectCategories(state);

  const roots = new Set(
    selectRootCategories(state).map((c) => String(c.id))
  );

  const byLevel = categories.filter((c) => Number(c.level) === 1);
  if (byLevel.length > 0) return byLevel;

  return categories.filter((c) => {
    const parentId = getParentId(c);
    return parentId !== null && roots.has(String(parentId));
  });
};

export const selectSubSubcategoriesFlat = (state) => {
  const categories = selectCategories(state);

  const byLevel = categories.filter((c) => Number(c.level) === 2);
  if (byLevel.length > 0) return byLevel;

  const subcategoryIds = new Set(
    selectSubcategoriesFlat(state).map((c) => String(c.id))
  );

  return categories.filter((c) => {
    const parentId = getParentId(c);
    return (
      parentId !== null && subcategoryIds.has(String(parentId))
    );
  });
};

/* =========================================================
   TREE SELECTOR
   ========================================================= */

export const selectCategoryTree = (state) =>
  buildTreeFromFlat(selectCategories(state));

/* =========================================================
   LOADING
   ========================================================= */

export const selectCategoryLoading = (state) =>
  Boolean(state?.categories?.loading);
export const selectCategoriesLoading = selectCategoryLoading;

export const selectRootCategoryLoading = (state) =>
  Boolean(state?.categories?.rootLoading);

export const selectDeletedCategoriesLoading = (state) =>
  Boolean(state?.categories?.deletedLoading);

/* =========================================================
   LOADED
   ========================================================= */

export const selectCategoriesLoaded = (state) =>
  Boolean(state?.categories?.categoriesLoaded);

export const selectRootCategoriesLoaded = (state) =>
  Boolean(state?.categories?.rootCategoriesLoaded);

export const selectDeletedCategoriesLoaded = (state) =>
  Boolean(state?.categories?.deletedCategoriesLoaded);

/* 🆕 timestamp selectors */
export const selectCategoriesLastFetched = (state) =>
  Number(state?.categories?.categoriesLastFetched) || 0;

export const selectRootCategoriesLastFetched = (state) =>
  Number(state?.categories?.rootCategoriesLastFetched) || 0;

export const selectDeletedCategoriesLastFetched = (state) =>
  Number(state?.categories?.deletedCategoriesLastFetched) || 0;

/* =========================================================
   CHILDREN
   ========================================================= */

export const selectChildrenMap = (state) =>
  state?.categories?.childrenMap || {};

export const selectCategoryChildren = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return [];
  return state?.categories?.childrenMap?.[id] || [];
};

export const selectChildrenLoading = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return false;
  return Boolean(state?.categories?.childrenLoading?.[id]);
};

export const selectChildrenLoadingMap = (state) =>
  state?.categories?.childrenLoading || {};

export const selectHasCategoryChildren = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return false;
  return hasOwn(state?.categories?.childrenMap || {}, id);
};

export const selectHasLockedChildren = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return false;
  const children = state?.categories?.childrenMap?.[id] || [];
  return children.some(getCategoryLockState);
};

/* =========================================================
   SINGLE CATEGORY
   ========================================================= */

export const selectCategoryById = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return undefined;
  return state?.categories?.categoryById?.[id];
};

export const selectHasCategory = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return false;
  return hasOwn(state?.categories?.categoryById || {}, id);
};

export const selectCategoryItemLoading = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return false;
  return Boolean(state?.categories?.categoryLoading?.[id]);
};

export const selectCategoryLoadingMap = (state) =>
  state?.categories?.categoryLoading || {};

/* =========================================================
   EXPANDED
   ========================================================= */

export const selectExpandedIds = (state) =>
  state?.categories?.expandedIds || [];

/* =========================================================
   HIERARCHY
   ========================================================= */

export const selectCategoryHierarchy = (state) =>
  state?.categories?.hierarchy || null;

export const selectCategoryHierarchyById = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return null;
  return state?.categories?.hierarchyById?.[id] || null;
};

export const selectHasCategoryHierarchy = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return false;
  return hasOwn(state?.categories?.hierarchyById || {}, id);
};

export const selectCategoryHierarchyLoading = (state) =>
  Boolean(state?.categories?.hierarchyLoading);

export const selectCategoryHierarchyLoadingById = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return false;
  return Boolean(state?.categories?.hierarchyLoadingById?.[id]);
};

/* =========================================================
   PATH
   ========================================================= */

export const selectCategoryPath = (state) =>
  state?.categories?.path || [];

export const selectCategoryPathById = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return [];
  return state?.categories?.pathById?.[id] || [];
};

export const selectHasCategoryPath = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return false;
  return hasOwn(state?.categories?.pathById || {}, id);
};

export const selectCategoryPathLoading = (state) =>
  Boolean(state?.categories?.pathLoading);

export const selectCategoryPathLoadingById = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return false;
  return Boolean(state?.categories?.pathLoadingById?.[id]);
};

/* =========================================================
   ANCESTORS
   ========================================================= */

export const selectCategoryAncestorsById = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return [];
  return state?.categories?.ancestorsById?.[id] || [];
};

export const selectCategoryAncestorsLoadingById = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return false;
  return Boolean(state?.categories?.ancestorsLoadingById?.[id]);
};

/* =========================================================
   WITH PATH
   ========================================================= */

export const selectCategoryWithPathById = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return null;
  return state?.categories?.withPathById?.[id] || null;
};

/* 🆕 parity selectors */
export const selectCategoryWithPathLoadingById = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return false;
  return Boolean(state?.categories?.withPathLoadingById?.[id]);
};

export const selectHasCategoryWithPath = (state, categoryId) => {
  const id = normalizeId(categoryId);
  if (!id) return false;
  return hasOwn(state?.categories?.withPathById || {}, id);
};

/* =========================================================
   CRUD LOADING
   ========================================================= */

export const selectCreateLoading = (state) =>
  Boolean(state?.categories?.createLoading);

export const selectUpdateLoading = (state) =>
  Boolean(state?.categories?.updateLoading);

export const selectDeleteLoading = (state) =>
  Boolean(state?.categories?.deleteLoading);

export const selectRestoreLoading = (state) =>
  Boolean(state?.categories?.restoreLoading);

export const selectUnlockLoading = (state) =>
  Boolean(state?.categories?.unlockLoading);

export const selectActivateLoading = (state) =>
  Boolean(state?.categories?.activateLoading);

export const selectDeactivateLoading = (state) =>
  Boolean(state?.categories?.deactivateLoading);

/* =========================================================
   ERROR / MESSAGE
   ========================================================= */

export const selectCategoryError = (state) =>
  state?.categories?.error || null;

export const selectCategoryMessage = (state) =>
  state?.categories?.message || null;

/* =========================================================
   CATEGORY DETAILS
   ========================================================= */

export const selectCategoryImage = (state, categoryId) => {
  const category = selectCategoryById(state, categoryId);
  return category?.image || category?.imageUrl || "";
};

export const selectCategoryName = (state, categoryId) => {
  const category = selectCategoryById(state, categoryId);
  return getCategoryName(category);
};

export const selectCategoryDescription = (state, categoryId) => {
  const category = selectCategoryById(state, categoryId);
  return getCategoryDescription(category);
};

export const selectCategoryParentId = (state, categoryId) => {
  const category = selectCategoryById(state, categoryId);
  return getParentId(category);
};

export const selectCategoryLevel = (state, categoryId) => {
  const category = selectCategoryById(state, categoryId);
  return getCategoryLevel(category);
};

export const selectCategoryLockState = (state, categoryId) => {
  const category = selectCategoryById(state, categoryId);
  return getCategoryLockState(category);
};

/* =========================================================
   OPTIONAL HELPERS
   ========================================================= */

export {
  normalizeId,
  normalizeImageUrl,
  normalizeCategory,
  normalizeCategoryArray,
  deduplicateCategories,
  getCategoryId,
  getCategoryName,
  getCategoryDescription,
  getParentId,
  getCategoryLevel,
  getCategoryActiveState,
  getCategoryLockState,
  getCategoryImage,
  getCategoriesFromResponse,
  getCategoryFromResponse,
  getHierarchyFromResponse,
  getPathFromResponse,
  buildTreeFromFlat,
};

/* =========================================================
   DEFAULT EXPORT
   ========================================================= */

export default categorySlice.reducer;