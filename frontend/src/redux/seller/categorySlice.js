"use strict";

import {
  createAsyncThunk,
  createSlice,
} from "@reduxjs/toolkit";

import {
  createCategory as createCategoryApi,
  getCategories as getCategoriesApi,
  getCategory as getCategoryApi,
  getRootCategories as getRootCategoriesApi,
  getCategoryChildren as getCategoryChildrenApi,
  getCategoryHierarchy as getCategoryHierarchyApi,
  getCategoryPath as getCategoryPathApi,
  updateCategory as updateCategoryApi,
  deleteCategory as deleteCategoryApi,
} from "../../api/seller/categoryApi";

/* =========================================================
   CONSTANTS
========================================================= */

const RAW_API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5000";

const API_BASE_URL = String(RAW_API_BASE_URL)
  .trim()
  .replace(/\/+$/, "");

/* =========================================================
   BASIC HELPERS
========================================================= */

function normalizeId(id) {
  if (
    id === null ||
    id === undefined ||
    id === ""
  ) {
    return null;
  }

  const value = String(id).trim();

  return value || null;
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(
    object || {},
    key
  );
}

function isObject(value) {
  return Boolean(
    value &&
      typeof value === "object" &&
      !Array.isArray(value)
  );
}

/* =========================================================
   CATEGORY OBJECT
========================================================= */

function isCategoryObject(value) {
  if (!isObject(value)) {
    return false;
  }

  const id = normalizeId(
    value.id ?? value._id
  );

  return id !== null;
}

/* =========================================================
   BOOLEAN
========================================================= */

function normalizeBoolean(
  value,
  fallback = false
) {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return fallback;
  }

  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number") {
    return value !== 0;
  }

  if (typeof value === "string") {
    const normalized =
      value.trim().toLowerCase();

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

/* =========================================================
   IMAGE URL
========================================================= */

function normalizeImageUrl(image) {
  if (
    !image ||
    typeof image !== "string"
  ) {
    return "";
  }

  const value = image.trim();

  if (!value) {
    return "";
  }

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

  const normalizedPath =
    value.startsWith("/")
      ? value
      : `/${value}`;

  return `${API_BASE_URL}${normalizedPath}`;
}

/* =========================================================
   CATEGORY IMAGE
========================================================= */

function getCategoryImage(category) {
  if (!category) {
    return "";
  }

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
    return normalizeImageUrl(
      image.url ??
        image.path ??
        image.src ??
        ""
    );
  }

  return normalizeImageUrl(image);
}

/* =========================================================
   CATEGORY NORMALIZATION
========================================================= */

function normalizeCategory(category) {
  if (!isCategoryObject(category)) {
    return null;
  }

  const id = normalizeId(
    category.id ?? category._id
  );

  if (!id) {
    return null;
  }

  const parentId = normalizeId(
    category.parentId ??
      category.parent_id ??
      category.parentSubcategoryId ??
      category.parentCategoryId ??
      category.categoryId
  );

  const image =
    getCategoryImage(category);

  const rawLevel = Number(
    category.level
  );

  const normalized = {
    ...category,

    id,

    parentId,

    image,

    imageUrl: image,

    imagePath: image,

    isActive: normalizeBoolean(
      category.isActive ??
        category.active,
      true
    ),
  };

  if (Number.isFinite(rawLevel)) {
    normalized.level = rawLevel;
  }

  return normalized;
}

/* =========================================================
   CATEGORY ARRAY NORMALIZATION
========================================================= */

function normalizeCategoryArray(
  categories
) {
  if (!Array.isArray(categories)) {
    return [];
  }

  const map = new Map();

  for (
    let index = 0;
    index < categories.length;
    index += 1
  ) {
    const normalized =
      normalizeCategory(
        categories[index]
      );

    if (!normalized) {
      continue;
    }

    map.set(
      normalized.id,
      normalized
    );
  }

  return Array.from(
    map.values()
  );
}

function deduplicateCategories(
  categories
) {
  return normalizeCategoryArray(
    categories
  );
}

/* =========================================================
   CATEGORY FIELD HELPERS
========================================================= */

function getCategoryId(category) {
  return normalizeId(
    category?.id ??
      category?._id
  );
}

function getCategoryName(category) {
  return String(
    category?.name ?? ""
  ).trim();
}

function getCategoryDescription(
  category
) {
  return String(
    category?.description ?? ""
  ).trim();
}

function getParentId(category) {
  return normalizeId(
    category?.parentId ??
      category?.parent_id ??
      category?.parentSubcategoryId ??
      category?.parentCategoryId ??
      category?.categoryId
  );
}

function getCategoryLevel(category) {
  const level = Number(
    category?.level
  );

  return Number.isFinite(level)
    ? level
    : 0;
}

function getCategoryActiveState(
  category
) {
  return normalizeBoolean(
    category?.isActive ??
      category?.active,
    true
  );
}

/* =========================================================
   RESPONSE UNWRAPPER
========================================================= */

/*
  Supports:

  actual category

  {
    category: actualCategory
  }

  {
    data: {
      category: actualCategory
    }
  }

  {
    result: {
      category: actualCategory
    }
  }

  {
    data: {
      data: {
        category: actualCategory
      }
    }
*/

function getCategoryFromResponse(
  result,
  depth = 0
) {
  if (!result) {
    return null;
  }

  if (depth > 6) {
    return null;
  }

  if (
    isCategoryObject(result)
  ) {
    return normalizeCategory(
      result
    );
  }

  if (Array.isArray(result)) {
    return null;
  }

  const directCandidates = [
    result.category,
    result.item,
    result.data,
    result.result,
  ];

  for (
    let index = 0;
    index <
    directCandidates.length;
    index += 1
  ) {
    const candidate =
      directCandidates[index];

    if (
      isCategoryObject(candidate)
    ) {
      return normalizeCategory(
        candidate
      );
    }
  }

  for (
    let index = 0;
    index <
    directCandidates.length;
    index += 1
  ) {
    const candidate =
      directCandidates[index];

    if (isObject(candidate)) {
      const nested =
        getCategoryFromResponse(
          candidate,
          depth + 1
        );

      if (nested) {
        return nested;
      }
    }
  }

  return null;
}

/* =========================================================
   CATEGORY ARRAY RESPONSE
========================================================= */

function getCategoriesFromResponse(
  result,
  depth = 0
) {
  if (!result) {
    return [];
  }

  if (depth > 6) {
    return [];
  }

  if (Array.isArray(result)) {
    return result;
  }

  if (!isObject(result)) {
    return [];
  }

  const directCandidates = [
    result.categories,
    result.rows,
    result.children,
    result.items,
  ];

  for (
    let index = 0;
    index <
    directCandidates.length;
    index += 1
  ) {
    if (
      Array.isArray(
        directCandidates[index]
      )
    ) {
      return directCandidates[index];
    }
  }

  const nestedCandidates = [
    result.data,
    result.result,
    result.response,
  ];

  for (
    let index = 0;
    index <
    nestedCandidates.length;
    index += 1
  ) {
    const nested =
      nestedCandidates[index];

    if (Array.isArray(nested)) {
      return nested;
    }

    if (isObject(nested)) {
      const categories =
        getCategoriesFromResponse(
          nested,
          depth + 1
        );

      if (categories.length > 0) {
        return categories;
      }
    }
  }

  return [];
}

/* =========================================================
   HIERARCHY RESPONSE
========================================================= */

function getHierarchyFromResponse(
  result,
  depth = 0
) {
  if (!result) {
    return null;
  }

  if (depth > 6) {
    return null;
  }

  /*
    Direct hierarchy object
  */

  if (
    result.hierarchy !== undefined
  ) {
    return result.hierarchy;
  }

  /*
    Backend service returns:

    {
      success: true,
      category: hierarchy
    }
  */

  if (
    result.category !== undefined
  ) {
    return result.category;
  }

  /*
    Nested data
  */

  if (
    result.data !== undefined
  ) {
    if (
      result.data?.hierarchy !==
      undefined
    ) {
      return result.data.hierarchy;
    }

    if (
      result.data?.category !==
      undefined
    ) {
      return result.data.category;
    }

    if (
      isObject(result.data)
    ) {
      const nested =
        getHierarchyFromResponse(
          result.data,
          depth + 1
        );

      if (nested) {
        return nested;
      }
    }

    if (
      Array.isArray(result.data)
    ) {
      return result.data;
    }
  }

  /*
    Nested result
  */

  if (
    result.result !== undefined
  ) {
    if (
      result.result?.hierarchy !==
      undefined
    ) {
      return result.result.hierarchy;
    }

    if (
      result.result?.category !==
      undefined
    ) {
      return result.result.category;
    }

    if (
      isObject(result.result)
    ) {
      const nested =
        getHierarchyFromResponse(
          result.result,
          depth + 1
        );

      if (nested) {
        return nested;
      }
    }
  }

  return null;
}

/* =========================================================
   PATH RESPONSE
========================================================= */

function getPathFromResponse(
  result,
  depth = 0
) {
  if (!result) {
    return [];
  }

  if (depth > 6) {
    return [];
  }

  if (Array.isArray(result)) {
    return result;
  }

  if (!isObject(result)) {
    return [];
  }

  if (
    Array.isArray(result.path)
  ) {
    return result.path;
  }

  if (
    Array.isArray(result.data)
  ) {
    return result.data;
  }

  if (
    Array.isArray(result.result)
  ) {
    return result.result;
  }

  if (
    isObject(result.data)
  ) {
    if (
      Array.isArray(
        result.data.path
      )
    ) {
      return result.data.path;
    }

    const nested =
      getPathFromResponse(
        result.data,
        depth + 1
      );

    if (nested.length > 0) {
      return nested;
    }
  }

  if (
    isObject(result.result)
  ) {
    if (
      Array.isArray(
        result.result.path
      )
    ) {
      return result.result.path;
    }

    const nested =
      getPathFromResponse(
        result.result,
        depth + 1
      );

    if (nested.length > 0) {
      return nested;
    }
  }

  return [];
}

/* =========================================================
   RESPONSE MESSAGE
========================================================= */

function getResponseMessage(
  result,
  fallback
) {
  const message =
    result?.message ??
    result?.data?.message ??
    result?.result?.message;

  if (
    typeof message === "string" &&
    message.trim()
  ) {
    return message.trim();
  }

  return fallback;
}

/* =========================================================
   ERROR
========================================================= */

function getRejectedError(error) {
  const message =
    error?.message ||
    error?.data?.message ||
    error?.response?.data?.message ||
    "Something went wrong.";

  return {
    message:
      typeof message === "string"
        ? message
        : "Something went wrong.",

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

    errors:
      Array.isArray(error?.errors)
        ? error.errors
        : Array.isArray(
            error?.data?.errors
          )
          ? error.data.errors
          : Array.isArray(
              error?.response?.data?.errors
            )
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

  expandedIds: [],

  loading: false,

  rootLoading: false,

  createLoading: false,

  updateLoading: false,

  deleteLoading: false,

  error: null,

  message: null,
};

/* =========================================================
   FETCH ALL CATEGORIES
========================================================= */

export const fetchCategories =
  createAsyncThunk(
    "categories/fetchCategories",

    async (
      filters = {},
      thunkAPI
    ) => {
      try {
        const result =
          await getCategoriesApi(
            filters
          );

        return result;
      } catch (error) {
        return thunkAPI.rejectWithValue(
          getRejectedError(error)
        );
      }
    },

    {
      condition: (
        filters = {},
        { getState }
      ) => {
        const state =
          getState()?.categories;

        if (!state) {
          return true;
        }

        if (state.loading) {
          return false;
        }

        const hasFilters =
          isObject(filters) &&
          Object.keys(filters).length > 0;

        if (
          state.categoriesLoaded &&
          !hasFilters
        ) {
          return false;
        }

        return true;
      },
    }
  );

/* =========================================================
   FETCH ROOT CATEGORIES
========================================================= */

export const fetchRootCategories =
  createAsyncThunk(
    "categories/fetchRootCategories",

    async (_, thunkAPI) => {
      try {
        return await getRootCategoriesApi();
      } catch (error) {
        return thunkAPI.rejectWithValue(
          getRejectedError(error)
        );
      }
    },

    {
      condition: (
        _,
        { getState }
      ) => {
        const state =
          getState()?.categories;

        if (!state) {
          return true;
        }

        if (state.rootLoading) {
          return false;
        }

        return true;
      },
    }
  );

/* =========================================================
   FETCH SINGLE CATEGORY
========================================================= */

export const fetchCategory =
  createAsyncThunk(
    "categories/fetchCategory",

    async (
      argument,
      thunkAPI
    ) => {
      const categoryId =
        isObject(argument)
          ? argument.categoryId
          : argument;

      const id =
        normalizeId(categoryId);

      if (!id) {
        return thunkAPI.rejectWithValue({
          categoryId: null,

          message:
            "Category ID is required.",

          code:
            "INVALID_CATEGORY_ID",
        });
      }

      try {
        const result =
          await getCategoryApi(id);

        return {
          categoryId: id,

          result,
        };
      } catch (error) {
        return thunkAPI.rejectWithValue({
          categoryId: id,

          ...getRejectedError(error),
        });
      }
    },

    {
      condition: (
        argument,
        { getState }
      ) => {
        const categoryId =
          isObject(argument)
            ? argument.categoryId
            : argument;

        const id =
          normalizeId(categoryId);

        if (!id) {
          return false;
        }

        const state =
          getState()?.categories;

        if (!state) {
          return true;
        }

        if (
          state.categoryLoading?.[id]
        ) {
          return false;
        }

        if (
          hasOwn(
            state.categoryById,
            id
          )
        ) {
          return false;
        }

        return true;
      },
    }
  );

/* =========================================================
   FETCH CHILDREN
========================================================= */

export const fetchCategoryChildren =
  createAsyncThunk(
    "categories/fetchChildren",

    async (
      categoryId,
      thunkAPI
    ) => {
      const id =
        normalizeId(categoryId);

      if (!id) {
        return thunkAPI.rejectWithValue({
          categoryId: null,

          message:
            "Category ID is required.",

          code:
            "INVALID_CATEGORY_ID",
        });
      }

      try {
        const result =
          await getCategoryChildrenApi(
            id
          );

        return {
          categoryId: id,

          result,
        };
      } catch (error) {
        return thunkAPI.rejectWithValue({
          categoryId: id,

          ...getRejectedError(error),
        });
      }
    },

    {
      condition: (
        categoryId,
        { getState }
      ) => {
        const id =
          normalizeId(categoryId);

        if (!id) {
          return false;
        }

        const state =
          getState()?.categories;

        if (!state) {
          return true;
        }

        if (
          state.childrenLoading?.[id]
        ) {
          return false;
        }

        /*
          Only skip if the parent has actually
          been completely loaded from backend.
        */

        if (
          state.childrenFullyLoaded?.[id] ===
          true
        ) {
          return false;
        }

        return true;
      },
    }
  );

/* =========================================================
   FETCH HIERARCHY
========================================================= */

export const fetchCategoryHierarchy =
  createAsyncThunk(
    "categories/fetchHierarchy",

    async (
      categoryId,
      thunkAPI
    ) => {
      const id =
        normalizeId(categoryId);

      if (!id) {
        return thunkAPI.rejectWithValue({
          categoryId: null,

          message:
            "Category ID is required.",

          code:
            "INVALID_CATEGORY_ID",
        });
      }

      try {
        const result =
          await getCategoryHierarchyApi(
            id
          );

        return {
          categoryId: id,

          result,
        };
      } catch (error) {
        return thunkAPI.rejectWithValue({
          categoryId: id,

          ...getRejectedError(error),
        });
      }
    },

    {
      condition: (
        categoryId,
        { getState }
      ) => {
        const id =
          normalizeId(categoryId);

        if (!id) {
          return false;
        }

        const state =
          getState()?.categories;

        if (!state) {
          return true;
        }

        if (
          state.hierarchyLoadingById?.[id]
        ) {
          return false;
        }

        if (
          hasOwn(
            state.hierarchyById,
            id
          )
        ) {
          return false;
        }

        return true;
      },
    }
  );

/* =========================================================
   FETCH PATH
========================================================= */

export const fetchCategoryPath =
  createAsyncThunk(
    "categories/fetchPath",

    async (
      categoryId,
      thunkAPI
    ) => {
      const id =
        normalizeId(categoryId);

      if (!id) {
        return thunkAPI.rejectWithValue({
          categoryId: null,

          message:
            "Category ID is required.",

          code:
            "INVALID_CATEGORY_ID",
        });
      }

      try {
        const result =
          await getCategoryPathApi(id);

        return {
          categoryId: id,

          result,
        };
      } catch (error) {
        return thunkAPI.rejectWithValue({
          categoryId: id,

          ...getRejectedError(error),
        });
      }
    },

    {
      condition: (
        categoryId,
        { getState }
      ) => {
        const id =
          normalizeId(categoryId);

        if (!id) {
          return false;
        }

        const state =
          getState()?.categories;

        if (!state) {
          return true;
        }

        if (
          state.pathLoadingById?.[id]
        ) {
          return false;
        }

        if (
          hasOwn(
            state.pathById,
            id
          )
        ) {
          return false;
        }

        return true;
      },
    }
  );

/* =========================================================
   CREATE
========================================================= */

export const createCategoryThunk =
  createAsyncThunk(
    "categories/createCategory",

    async (
      payload,
      thunkAPI
    ) => {
      try {
        return await createCategoryApi(
          payload
        );
      } catch (error) {
        return thunkAPI.rejectWithValue(
          getRejectedError(error)
        );
      }
    }
  );

/* =========================================================
   UPDATE
========================================================= */

export const updateCategoryThunk =
  createAsyncThunk(
    "categories/updateCategory",

    async (
      {
        categoryId,
        id,
        name,
        description,
        imageFile,
      },
      thunkAPI
    ) => {
      const categoryIdValue =
        categoryId ?? id;

      const normalizedId =
        normalizeId(
          categoryIdValue
        );

      if (!normalizedId) {
        return thunkAPI.rejectWithValue({
          categoryId: null,

          message:
            "Category ID is required.",

          code:
            "INVALID_CATEGORY_ID",
        });
      }

      try {
        const result =
          await updateCategoryApi(
            normalizedId,
            {
              name,
              description,
              imageFile,
            }
          );

        return {
          categoryId:
            normalizedId,

          result,
        };
      } catch (error) {
        return thunkAPI.rejectWithValue({
          categoryId:
            normalizedId,

          ...getRejectedError(error),
        });
      }
    }
  );

/* =========================================================
   DELETE
========================================================= */

export const deleteCategoryThunk =
  createAsyncThunk(
    "categories/deleteCategory",

    async (
      categoryId,
      thunkAPI
    ) => {
      const id =
        normalizeId(categoryId);

      if (!id) {
        return thunkAPI.rejectWithValue({
          categoryId: null,

          message:
            "Category ID is required.",

          code:
            "INVALID_CATEGORY_ID",
        });
      }

      try {
        const result =
          await deleteCategoryApi(id);

        return {
          categoryId: id,

          result,
        };
      } catch (error) {
        return thunkAPI.rejectWithValue({
          categoryId: id,

          ...getRejectedError(error),
        });
      }
    }
  );

/* =========================================================
   BACKWARD COMPATIBILITY
========================================================= */

export const createCategory =
  createCategoryThunk;

export const updateCategory =
  updateCategoryThunk;

export const deleteCategory =
  deleteCategoryThunk;

/* =========================================================
   ARRAY UPSERT
========================================================= */

function upsertIntoArray(
  array,
  category
) {
  if (!Array.isArray(array)) {
    return;
  }

  const id =
    getCategoryId(category);

  if (!id) {
    return;
  }

  const index =
    array.findIndex(
      (item) =>
        getCategoryId(item) === id
    );

  if (index >= 0) {
    array[index] = category;
  } else {
    array.push(category);
  }
}

/* =========================================================
   ARRAY REMOVE
========================================================= */

function removeFromArray(
  array,
  categoryId
) {
  if (!Array.isArray(array)) {
    return;
  }

  const id =
    normalizeId(categoryId);

  if (!id) {
    return;
  }

  for (
    let index = array.length - 1;
    index >= 0;
    index -= 1
  ) {
    if (
      getCategoryId(array[index]) ===
      id
    ) {
      array.splice(index, 1);
    }
  }
}

/* =========================================================
   CACHE CATEGORY
========================================================= */

function cacheCategory(
  state,
  category
) {
  const normalized =
    normalizeCategory(category);

  if (!normalized) {
    return null;
  }

  state.categoryById[
    normalized.id
  ] = normalized;

  return normalized;
}

/* =========================================================
   CACHE CATEGORY ARRAY
========================================================= */

function cacheCategoryArray(
  state,
  categories
) {
  const normalized =
    deduplicateCategories(
      categories
    );

  for (
    let index = 0;
    index < normalized.length;
    index += 1
  ) {
    cacheCategory(
      state,
      normalized[index]
    );
  }

  return normalized;
}

/* =========================================================
   MERGE CATEGORY EVERYWHERE
========================================================= */

function mergeCategoryEverywhere(
  state,
  category
) {
  const normalized =
    normalizeCategory(category);

  if (!normalized) {
    return null;
  }

  const id =
    normalized.id;

  const parentId =
    normalized.parentId;

  /*
    1. SINGLE CATEGORY CACHE
  */

  state.categoryById[id] =
    normalized;

  state.categoryLoading[id] =
    false;

  /*
    2. ALL CATEGORIES
  */

  upsertIntoArray(
    state.categories,
    normalized
  );

  /*
    3. ROOT CATEGORIES
  */

  if (!parentId) {
    upsertIntoArray(
      state.rootCategories,
      normalized
    );
  } else {
    removeFromArray(
      state.rootCategories,
      id
    );
  }

  /*
    4. REMOVE FROM ALL OLD PARENT
       CHILD LISTS
  */

  Object.keys(
    state.childrenMap
  ).forEach(
    (loadedParentId) => {
      removeFromArray(
        state.childrenMap[
          loadedParentId
        ],
        id
      );
    }
  );

  /*
    5. ADD TO NEW PARENT
  */

  if (parentId) {
    if (
      !Array.isArray(
        state.childrenMap[parentId]
      )
    ) {
      state.childrenMap[parentId] =
        [];
    }

    upsertIntoArray(
      state.childrenMap[parentId],
      normalized
    );
  }

  return normalized;
}

/* =========================================================
   INVALIDATE HIERARCHY + PATH
========================================================= */

function invalidateHierarchyAndPath(
  state
) {
  state.hierarchyById = {};

  state.hierarchyLastFetched = {};

  state.pathById = {};

  state.pathLastFetched = {};

  state.hierarchy = null;

  state.path = [];
}

/* =========================================================
   REMOVE CATEGORY EVERYWHERE
========================================================= */

function removeCategoryEverywhere(
  state,
  categoryId
) {
  const id =
    normalizeId(categoryId);

  if (!id) {
    return;
  }

  /*
    ALL
  */

  removeFromArray(
    state.categories,
    id
  );

  /*
    ROOT
  */

  removeFromArray(
    state.rootCategories,
    id
  );

  /*
    CHILDREN
  */

  Object.keys(
    state.childrenMap
  ).forEach(
    (parentId) => {
      removeFromArray(
        state.childrenMap[
          parentId
        ],
        id
      );
    }
  );

  /*
    SINGLE
  */

  delete state.categoryById[id];

  delete state.categoryLoading[id];

  /*
    OWN CHILDREN
  */

  delete state.childrenMap[id];

  delete state.childrenLoading[id];

  delete state.childrenLastFetched[id];

  delete state.childrenFullyLoaded[id];

  /*
    HIERARCHY
  */

  delete state.hierarchyById[id];

  delete state.hierarchyLoadingById[id];

  delete state.hierarchyLastFetched[id];

  /*
    PATH
  */

  delete state.pathById[id];

  delete state.pathLoadingById[id];

  delete state.pathLastFetched[id];

  /*
    EXPANDED
  */

  removeFromArray(
    state.expandedIds,
    id
  );

  /*
    CURRENT HIERARCHY
  */

  if (
    state.hierarchy &&
    normalizeId(
      state.hierarchy?.id
    ) === id
  ) {
    state.hierarchy = null;
  }

  /*
    CURRENT PATH
  */

  if (
    Array.isArray(state.path)
  ) {
    state.path =
      state.path.filter(
        (item) =>
          getCategoryId(item) !== id
      );
  }
}

/* =========================================================
   INVALIDATE ONE CATEGORY CACHE
========================================================= */

function invalidateCategoryRelatedCache(
  state,
  categoryId
) {
  const id =
    normalizeId(categoryId);

  if (!id) {
    return;
  }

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

  if (
    state.hierarchy &&
    normalizeId(
      state.hierarchy?.id
    ) === id
  ) {
    state.hierarchy = null;
  }

  if (
    Array.isArray(state.path)
  ) {
    state.path =
      state.path.filter(
        (item) =>
          getCategoryId(item) !== id
      );
  }
}

/* =========================================================
   SOCKET CATEGORY
========================================================= */

function getSocketCategory(
  payload
) {
  if (!payload) {
    return null;
  }

  if (
    isCategoryObject(payload)
  ) {
    return normalizeCategory(
      payload
    );
  }

  return getCategoryFromResponse(
    payload
  );
}

/* =========================================================
   SOCKET CATEGORY ID
========================================================= */

function getSocketCategoryId(
  payload
) {
  if (!payload) {
    return null;
  }

  const directId =
    normalizeId(
      payload.categoryId ??
        payload.categoryID ??
        payload.id ??
        payload._id
    );

  if (directId) {
    return directId;
  }

  const category =
    getSocketCategory(
      payload
    );

  return getCategoryId(
    category
  );
}

/* =========================================================
   SLICE
========================================================= */

const categorySlice =
  createSlice({
    name: "categories",

    initialState,

    reducers: {
      /* ===================================================
         ERROR
      =================================================== */

      clearCategoryError: (
        state
      ) => {
        state.error = null;
      },

      /* ===================================================
         MESSAGE
      =================================================== */

      clearCategoryMessage: (
        state
      ) => {
        state.message = null;
      },

      /* ===================================================
         PATH
      =================================================== */

      clearCategoryPath: (
        state
      ) => {
        state.path = [];
      },

      /* ===================================================
         HIERARCHY
      =================================================== */

      clearCategoryHierarchy: (
        state
      ) => {
        state.hierarchy = null;
      },

      /* ===================================================
         INVALIDATE ONE
      =================================================== */

      invalidateCategoryCache: (
        state,
        action
      ) => {
        invalidateCategoryRelatedCache(
          state,
          action.payload
        );
      },

      /* ===================================================
         INVALIDATE ALL
      =================================================== */

      invalidateAllCategoriesCache: (
        state
      ) => {
        Object.assign(
          state,
          initialState
        );
      },

      /* ===================================================
         TOGGLE EXPANDED
      =================================================== */

      toggleCategoryExpanded: (
        state,
        action
      ) => {
        const id =
          normalizeId(
            action.payload
          );

        if (!id) {
          return;
        }

        const index =
          state.expandedIds.indexOf(
            id
          );

        if (index >= 0) {
          state.expandedIds.splice(
            index,
            1
          );
        } else {
          state.expandedIds.push(id);
        }
      },

      /* ===================================================
         EXPAND
      =================================================== */

      expandCategory: (
        state,
        action
      ) => {
        const id =
          normalizeId(
            action.payload
          );

        if (
          id &&
          !state.expandedIds.includes(
            id
          )
        ) {
          state.expandedIds.push(id);
        }
      },

      /* ===================================================
         COLLAPSE
      =================================================== */

      collapseCategory: (
        state,
        action
      ) => {
        const id =
          normalizeId(
            action.payload
          );

        if (!id) {
          return;
        }

        removeFromArray(
          state.expandedIds,
          id
        );
      },

      /* ===================================================
         SOCKET CREATED
      =================================================== */

      socketCategoryCreated: (
        state,
        action
      ) => {
        const category =
          getSocketCategory(
            action.payload
          );

        if (!category) {
          return;
        }

        mergeCategoryEverywhere(
          state,
          category
        );

        invalidateHierarchyAndPath(
          state
        );

        state.error = null;
      },

      /* ===================================================
         SOCKET UPDATED
      =================================================== */

      socketCategoryUpdated: (
        state,
        action
      ) => {
        const category =
          getSocketCategory(
            action.payload
          );

        if (!category) {
          return;
        }

        mergeCategoryEverywhere(
          state,
          category
        );

        invalidateHierarchyAndPath(
          state
        );

        state.error = null;
      },

      /* ===================================================
         SOCKET DELETED
      =================================================== */

      socketCategoryDeleted: (
        state,
        action
      ) => {
        const categoryId =
          getSocketCategoryId(
            action.payload
          );

        if (!categoryId) {
          return;
        }

        removeCategoryEverywhere(
          state,
          categoryId
        );

        invalidateHierarchyAndPath(
          state
        );

        state.error = null;
      },

      /* ===================================================
         SOCKET CHILDREN INVALIDATED
      =================================================== */

      socketCategoryChildrenInvalidated: (
        state,
        action
      ) => {
        const parentId =
          normalizeId(
            action.payload?.parentId ??
              action.payload
          );

        if (!parentId) {
          return;
        }

        delete state.childrenMap[
          parentId
        ];

        delete state.childrenLoading[
          parentId
        ];

        delete state.childrenLastFetched[
          parentId
        ];

        delete state.childrenFullyLoaded[
          parentId
        ];
      },

      /* ===================================================
         RESET
      =================================================== */

      resetCategoryState: () => ({
        ...initialState,
      }),
    },

    /* =====================================================
       EXTRA REDUCERS
    ===================================================== */

    extraReducers: (
      builder
    ) => {
      /* ===================================================
         FETCH ALL
      =================================================== */

      builder

        .addCase(
          fetchCategories.pending,
          (state) => {
            state.loading = true;

            state.error = null;
          }
        )

        .addCase(
          fetchCategories.fulfilled,
          (
            state,
            action
          ) => {
            state.loading = false;

            const categories =
              getCategoriesFromResponse(
                action.payload
              );

            const normalized =
              cacheCategoryArray(
                state,
                categories
              );

            state.categories =
              normalized;

            state.categoriesLoaded =
              true;

            state.categoriesLastFetched =
              Date.now();

            /*
              Root categories are derived
              from the complete category list.
            */

            state.rootCategories =
              normalized.filter(
                (category) =>
                  !getParentId(category)
              );

            state.rootCategoriesLoaded =
              true;

            state.rootCategoriesLastFetched =
              Date.now();

            state.error = null;
          }
        )

        .addCase(
          fetchCategories.rejected,
          (
            state,
            action
          ) => {
            state.loading = false;

            if (
              action.meta?.condition
            ) {
              return;
            }

            state.error =
              action.payload?.message ||
              "Failed to load categories.";
          }
        );

      /* ===================================================
         FETCH ROOT
      =================================================== */

      builder

        .addCase(
          fetchRootCategories.pending,
          (state) => {
            state.rootLoading = true;

            state.error = null;
          }
        )

        .addCase(
          fetchRootCategories.fulfilled,
          (
            state,
            action
          ) => {
            state.rootLoading = false;

            const categories =
              getCategoriesFromResponse(
                action.payload
              );

            const normalized =
              cacheCategoryArray(
                state,
                categories
              );

            state.rootCategories =
              normalized;

            state.rootCategoriesLoaded =
              true;

            state.rootCategoriesLastFetched =
              Date.now();

            /*
              Add root categories into
              global category list.
            */

            normalized.forEach(
              (category) => {
                upsertIntoArray(
                  state.categories,
                  category
                );
              }
            );

            state.error = null;
          }
        )

        .addCase(
          fetchRootCategories.rejected,
          (
            state,
            action
          ) => {
            state.rootLoading = false;

            if (
              action.meta?.condition
            ) {
              return;
            }

            state.error =
              action.payload?.message ||
              "Failed to load root categories.";
          }
        );

      /* ===================================================
         FETCH SINGLE
      =================================================== */

      builder

        .addCase(
          fetchCategory.pending,
          (
            state,
            action
          ) => {
            const id =
              normalizeId(
                isObject(
                  action.meta.arg
                )
                  ? action.meta.arg
                      .categoryId
                  : action.meta.arg
              );

            if (!id) {
              return;
            }

            state.categoryLoading[id] =
              true;

            state.error = null;
          }
        )

        .addCase(
          fetchCategory.fulfilled,
          (
            state,
            action
          ) => {
            const id =
              normalizeId(
                action.payload
                  ?.categoryId
              );

            if (id) {
              state.categoryLoading[id] =
                false;
            }

            const category =
              getCategoryFromResponse(
                action.payload?.result
              );

            if (!category) {
              state.error =
                "Category response did not contain a valid category.";

              return;
            }

            mergeCategoryEverywhere(
              state,
              category
            );

            state.error = null;
          }
        )

        .addCase(
          fetchCategory.rejected,
          (
            state,
            action
          ) => {
            const id =
              normalizeId(
                action.payload
                  ?.categoryId
              );

            if (id) {
              state.categoryLoading[id] =
                false;
            }

            if (
              action.meta?.condition
            ) {
              return;
            }

            state.error =
              action.payload?.message ||
              "Failed to load category.";
          }
        );

      /* ===================================================
         FETCH CHILDREN
      =================================================== */

      builder

        .addCase(
          fetchCategoryChildren.pending,
          (
            state,
            action
          ) => {
            const id =
              normalizeId(
                action.meta.arg
              );

            if (!id) {
              return;
            }

            state.childrenLoading[id] =
              true;

            state.error = null;
          }
        )

        .addCase(
          fetchCategoryChildren.fulfilled,
          (
            state,
            action
          ) => {
            const id =
              normalizeId(
                action.payload
                  ?.categoryId
              );

            if (!id) {
              return;
            }

            const children =
              getCategoriesFromResponse(
                action.payload?.result
              );

            const normalized =
              cacheCategoryArray(
                state,
                children
              );

            /*
              Replace the parent's complete
              children list with backend truth.
            */

            state.childrenMap[id] =
              normalized;

            state.childrenLoading[id] =
              false;

            state.childrenLastFetched[id] =
              Date.now();

            state.childrenFullyLoaded[id] =
              true;

            /*
              Also ensure children exist
              in global category cache/list.
            */

            normalized.forEach(
              (child) => {
                state.categoryById[
                  child.id
                ] = child;

                upsertIntoArray(
                  state.categories,
                  child
                );
              }
            );

            state.error = null;
          }
        )

        .addCase(
          fetchCategoryChildren.rejected,
          (
            state,
            action
          ) => {
            const id =
              normalizeId(
                action.payload
                  ?.categoryId
              );

            if (id) {
              state.childrenLoading[id] =
                false;
            }

            if (
              action.meta?.condition
            ) {
              return;
            }

            state.error =
              action.payload?.message ||
              "Failed to load category children.";
          }
        );

      /* ===================================================
         FETCH HIERARCHY
      =================================================== */

      builder

        .addCase(
          fetchCategoryHierarchy.pending,
          (
            state,
            action
          ) => {
            const id =
              normalizeId(
                action.meta.arg
              );

            if (!id) {
              return;
            }

            state.hierarchyLoadingById[id] =
              true;

            state.hierarchyLoading =
              true;

            state.error = null;
          }
        )

        .addCase(
          fetchCategoryHierarchy.fulfilled,
          (
            state,
            action
          ) => {
            const id =
              normalizeId(
                action.payload
                  ?.categoryId
              );

            if (!id) {
              return;
            }

            const hierarchy =
              getHierarchyFromResponse(
                action.payload?.result
              );

            state.hierarchyById[id] =
              hierarchy;

            state.hierarchyLastFetched[id] =
              Date.now();

            state.hierarchyLoadingById[id] =
              false;

            state.hierarchy =
              hierarchy;

            state.hierarchyLoading =
              Object.values(
                state.hierarchyLoadingById
              ).some(Boolean);

            state.error = null;
          }
        )

        .addCase(
          fetchCategoryHierarchy.rejected,
          (
            state,
            action
          ) => {
            const id =
              normalizeId(
                action.payload
                  ?.categoryId
              );

            if (id) {
              state.hierarchyLoadingById[id] =
                false;
            }

            state.hierarchyLoading =
              Object.values(
                state.hierarchyLoadingById
              ).some(Boolean);

            if (
              action.meta?.condition
            ) {
              return;
            }

            state.error =
              action.payload?.message ||
              "Failed to load category hierarchy.";
          }
        );

      /* ===================================================
         FETCH PATH
      =================================================== */

      builder

        .addCase(
          fetchCategoryPath.pending,
          (
            state,
            action
          ) => {
            const id =
              normalizeId(
                action.meta.arg
              );

            if (!id) {
              return;
            }

            state.pathLoadingById[id] =
              true;

            state.pathLoading = true;

            state.error = null;
          }
        )

        .addCase(
          fetchCategoryPath.fulfilled,
          (
            state,
            action
          ) => {
            const id =
              normalizeId(
                action.payload
                  ?.categoryId
              );

            if (!id) {
              return;
            }

            const path =
              getPathFromResponse(
                action.payload?.result
              );

            state.pathById[id] =
              path;

            state.pathLastFetched[id] =
              Date.now();

            state.pathLoadingById[id] =
              false;

            state.path = path;

            state.pathLoading =
              Object.values(
                state.pathLoadingById
              ).some(Boolean);

            state.error = null;
          }
        )

        .addCase(
          fetchCategoryPath.rejected,
          (
            state,
            action
          ) => {
            const id =
              normalizeId(
                action.payload
                  ?.categoryId
              );

            if (id) {
              state.pathLoadingById[id] =
                false;
            }

            state.pathLoading =
              Object.values(
                state.pathLoadingById
              ).some(Boolean);

            if (
              action.meta?.condition
            ) {
              return;
            }

            state.error =
              action.payload?.message ||
              "Failed to load category path.";
          }
        );

      /* ===================================================
         CREATE
      =================================================== */

      builder

        .addCase(
          createCategoryThunk.pending,
          (state) => {
            state.createLoading = true;

            state.error = null;

            state.message = null;
          }
        )

        .addCase(
          createCategoryThunk.fulfilled,
          (
            state,
            action
          ) => {
            state.createLoading =
              false;

            const category =
              getCategoryFromResponse(
                action.payload
              );

            if (category) {
              mergeCategoryEverywhere(
                state,
                category
              );
            }

            invalidateHierarchyAndPath(
              state
            );

            state.message =
              getResponseMessage(
                action.payload,
                "Category created successfully."
              );

            state.error = null;
          }
        )

        .addCase(
          createCategoryThunk.rejected,
          (
            state,
            action
          ) => {
            state.createLoading =
              false;

            state.error =
              action.payload?.message ||
              "Failed to create category.";

            state.message = null;
          }
        );

      /* ===================================================
         UPDATE
      =================================================== */

      builder

        .addCase(
          updateCategoryThunk.pending,
          (state) => {
            state.updateLoading = true;

            state.error = null;

            state.message = null;
          }
        )

        .addCase(
          updateCategoryThunk.fulfilled,
          (
            state,
            action
          ) => {
            state.updateLoading =
              false;

            const category =
              getCategoryFromResponse(
                action.payload?.result
              );

            if (category) {
              mergeCategoryEverywhere(
                state,
                category
              );
            } else {
              const id =
                normalizeId(
                  action.payload
                    ?.categoryId
                );

              if (id) {
                invalidateCategoryRelatedCache(
                  state,
                  id
                );
              }
            }

            invalidateHierarchyAndPath(
              state
            );

            state.message =
              getResponseMessage(
                action.payload?.result,
                "Category updated successfully."
              );

            state.error = null;
          }
        )

        .addCase(
          updateCategoryThunk.rejected,
          (
            state,
            action
          ) => {
            state.updateLoading =
              false;

            state.error =
              action.payload?.message ||
              "Failed to update category.";

            state.message = null;
          }
        );

      /* ===================================================
         DELETE
      =================================================== */

      builder

        .addCase(
          deleteCategoryThunk.pending,
          (state) => {
            state.deleteLoading = true;

            state.error = null;

            state.message = null;
          }
        )

        .addCase(
          deleteCategoryThunk.fulfilled,
          (
            state,
            action
          ) => {
            state.deleteLoading =
              false;

            const id =
              normalizeId(
                action.payload
                  ?.categoryId
              );

            if (id) {
              removeCategoryEverywhere(
                state,
                id
              );
            }

            invalidateHierarchyAndPath(
              state
            );

            state.message =
              getResponseMessage(
                action.payload?.result,
                "Category deleted successfully."
              );

            state.error = null;
          }
        )

        .addCase(
          deleteCategoryThunk.rejected,
          (
            state,
            action
          ) => {
            state.deleteLoading =
              false;

            state.error =
              action.payload?.message ||
              "Failed to delete category.";

            state.message = null;
          }
        );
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

  socketCategoryChildrenInvalidated,

  resetCategoryState,
} = categorySlice.actions;

/* =========================================================
   SELECTORS
========================================================= */

export const selectCategories =
  (state) =>
    state?.categories?.categories || [];

export const selectRootCategories =
  (state) =>
    state?.categories?.rootCategories || [];

export const selectActiveCategories =
  (state) =>
    selectCategories(state).filter(
      getCategoryActiveState
    );

export const selectActiveRootCategories =
  (state) =>
    selectRootCategories(state).filter(
      getCategoryActiveState
    );

/* =========================================================
   LOADING
========================================================= */

export const selectCategoryLoading =
  (state) =>
    Boolean(
      state?.categories?.loading
    );

export const selectCategoriesLoading =
  selectCategoryLoading;

export const selectRootCategoryLoading =
  (state) =>
    Boolean(
      state?.categories?.rootLoading
    );

/* =========================================================
   LOADED
========================================================= */

export const selectCategoriesLoaded =
  (state) =>
    Boolean(
      state?.categories
        ?.categoriesLoaded
    );

export const selectRootCategoriesLoaded =
  (state) =>
    Boolean(
      state?.categories
        ?.rootCategoriesLoaded
    );

/* =========================================================
   CHILDREN
========================================================= */

export const selectChildrenMap =
  (state) =>
    state?.categories
      ?.childrenMap || {};

export const selectCategoryChildren = (
  state,
  categoryId
) => {
  const id =
    normalizeId(categoryId);

  if (!id) {
    return [];
  }

  return (
    state?.categories
      ?.childrenMap?.[id] || []
  );
};

export const selectChildrenLoading = (
  state,
  categoryId
) => {
  const id =
    normalizeId(categoryId);

  if (!id) {
    return false;
  }

  return Boolean(
    state?.categories
      ?.childrenLoading?.[id]
  );
};

export const selectChildrenLoadingMap =
  (state) =>
    state?.categories
      ?.childrenLoading || {};

export const selectHasCategoryChildren = (
  state,
  categoryId
) => {
  const id =
    normalizeId(categoryId);

  if (!id) {
    return false;
  }

  return hasOwn(
    state?.categories
      ?.childrenMap || {},
    id
  );
};

/* =========================================================
   SINGLE CATEGORY
========================================================= */

export const selectCategoryById = (
  state,
  categoryId
) => {
  const id =
    normalizeId(categoryId);

  if (!id) {
    return undefined;
  }

  return (
    state?.categories
      ?.categoryById?.[id]
  );
};

export const selectHasCategory = (
  state,
  categoryId
) => {
  const id =
    normalizeId(categoryId);

  if (!id) {
    return false;
  }

  return hasOwn(
    state?.categories
      ?.categoryById || {},
    id
  );
};

export const selectCategoryItemLoading = (
  state,
  categoryId
) => {
  const id =
    normalizeId(categoryId);

  if (!id) {
    return false;
  }

  return Boolean(
    state?.categories
      ?.categoryLoading?.[id]
  );
};

export const selectCategoryLoadingMap =
  (state) =>
    state?.categories
      ?.categoryLoading || {};

/* =========================================================
   EXPANDED
========================================================= */

export const selectExpandedIds =
  (state) =>
    state?.categories
      ?.expandedIds || [];

/* =========================================================
   HIERARCHY
========================================================= */

export const selectCategoryHierarchy =
  (state) =>
    state?.categories
      ?.hierarchy || null;

export const selectCategoryHierarchyById = (
  state,
  categoryId
) => {
  const id =
    normalizeId(categoryId);

  if (!id) {
    return null;
  }

  return (
    state?.categories
      ?.hierarchyById?.[id] ||
    null
  );
};

export const selectHasCategoryHierarchy = (
  state,
  categoryId
) => {
  const id =
    normalizeId(categoryId);

  if (!id) {
    return false;
  }

  return hasOwn(
    state?.categories
      ?.hierarchyById || {},
    id
  );
};

export const selectCategoryHierarchyLoading =
  (state) =>
    Boolean(
      state?.categories
        ?.hierarchyLoading
    );

export const selectCategoryHierarchyLoadingById = (
  state,
  categoryId
) => {
  const id =
    normalizeId(categoryId);

  if (!id) {
    return false;
  }

  return Boolean(
    state?.categories
      ?.hierarchyLoadingById?.[id]
  );
};

/* =========================================================
   PATH
========================================================= */

export const selectCategoryPath =
  (state) =>
    state?.categories?.path || [];

export const selectCategoryPathById = (
  state,
  categoryId
) => {
  const id =
    normalizeId(categoryId);

  if (!id) {
    return [];
  }

  return (
    state?.categories
      ?.pathById?.[id] || []
  );
};

export const selectHasCategoryPath = (
  state,
  categoryId
) => {
  const id =
    normalizeId(categoryId);

  if (!id) {
    return false;
  }

  return hasOwn(
    state?.categories
      ?.pathById || {},
    id
  );
};

export const selectCategoryPathLoading =
  (state) =>
    Boolean(
      state?.categories
        ?.pathLoading
    );

export const selectCategoryPathLoadingById = (
  state,
  categoryId
) => {
  const id =
    normalizeId(categoryId);

  if (!id) {
    return false;
  }

  return Boolean(
    state?.categories
      ?.pathLoadingById?.[id]
  );
};

/* =========================================================
   CRUD LOADING
========================================================= */

export const selectCreateLoading =
  (state) =>
    Boolean(
      state?.categories
        ?.createLoading
    );

export const selectUpdateLoading =
  (state) =>
    Boolean(
      state?.categories
        ?.updateLoading
    );

export const selectDeleteLoading =
  (state) =>
    Boolean(
      state?.categories
        ?.deleteLoading
    );

/* =========================================================
   ERROR / MESSAGE
========================================================= */

export const selectCategoryError =
  (state) =>
    state?.categories?.error ||
    null;

export const selectCategoryMessage =
  (state) =>
    state?.categories?.message ||
    null;

/* =========================================================
   CATEGORY DETAILS
========================================================= */

export const selectCategoryImage = (
  state,
  categoryId
) => {
  const category =
    selectCategoryById(
      state,
      categoryId
    );

  return (
    category?.image ||
    category?.imageUrl ||
    ""
  );
};

export const selectCategoryName = (
  state,
  categoryId
) => {
  const category =
    selectCategoryById(
      state,
      categoryId
    );

  return getCategoryName(
    category
  );
};

export const selectCategoryDescription = (
  state,
  categoryId
) => {
  const category =
    selectCategoryById(
      state,
      categoryId
    );

  return getCategoryDescription(
    category
  );
};

export const selectCategoryParentId = (
  state,
  categoryId
) => {
  const category =
    selectCategoryById(
      state,
      categoryId
    );

  return getParentId(
    category
  );
};

export const selectCategoryLevel = (
  state,
  categoryId
) => {
  const category =
    selectCategoryById(
      state,
      categoryId
    );

  return getCategoryLevel(
    category
  );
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

  getCategoryImage,

  getCategoriesFromResponse,

  getCategoryFromResponse,

  getHierarchyFromResponse,

  getPathFromResponse,
};

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default categorySlice.reducer;