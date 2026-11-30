"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER CATEGORY API (AXIOS)
   =========================================================

   Install:  npm i axios

   BASE:  /api/seller/categories

   ENDPOINTS
   ---------------------------------------------------------
   createCategory            POST    /
   getCategories             GET     /
   getAllCategories          GET     /  (auto-paginates)
   getRootCategories         GET     /root
   getDeletedCategories      GET     /deleted        (admin)
   getCategory / ById        GET     /:id
   getCategoryChildren       GET     /:id/children
   getCategoryHierarchy      GET     /:id/hierarchy
   getCategoryPath           GET     /:id/path
   getAncestors              GET     /:id/ancestors
   getCategoryWithPath       GET     /:id/with-path  (+ fallback)
   updateCategory            PUT     /:id
   patchCategory             PATCH   /:id
   deleteCategory            DELETE  /:id
   restoreCategory           POST    /:id/restore    (admin)
   unlockCategory            POST    /:id/unlock     (admin)
   activateCategory          POST    /:id/activate   (admin)
   deactivateCategory        POST    /:id/deactivate (admin)

   ABORT / TIMEOUT
   ---------------------------------------------------------
   Every function accepts `{ signal }` (AbortSignal).
   Aborted calls throw an error with name "AbortError"
   (use `isAbortError(err)`). A 30 s axios timeout throws
   code "REQUEST_TIMEOUT".

   UPLOAD PROGRESS
   ---------------------------------------------------------
   createCategory / updateCategory / patchCategory accept
   `onUploadProgress` (axios progress event handler).

   NOTES
   ---------------------------------------------------------
   • No custom Cache-Control request header is sent: the
     backend CORS preflight only allows Content-Type,
     Authorization and X-Request-Id, so extra headers
     would break preflight. The backend already replies
     with no-store.
   • Clearing description / image is not supported (the
     backend treats empty multipart text fields as
     "keep existing").
   • Category data is NOT stored in localStorage; only the
     auth token is read from storage.
   ========================================================= */

import axios from "axios";

/* =========================================================
   CONFIG
========================================================= */

const API_BASE_URL = String(
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000"
)
  .trim()
  .replace(/\/+$/, "");

const CATEGORY_URL = `${API_BASE_URL}/api/seller/categories`;

const TOKEN_KEYS = [
  "sjr_crownia_seller_token",
  "sellerToken",
  "seller_token",
  "authToken",
  "auth_token",
  "token",
];

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const JSON_ACCEPT = "application/json";
const DEFAULT_SUCCESS_MESSAGE = "Request completed successfully.";
const NETWORK_ERROR_MESSAGE =
  "Unable to connect to the server. Please check whether the SJR CROWNIA backend is running.";
const REQUEST_TIMEOUT_MS = 30_000;

/* =========================================================
   TOKEN HELPERS
========================================================= */

function getStorageValue(storage, key) {
  try {
    if (!storage) return null;
    const value = storage.getItem(key);
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed || null;
  } catch {
    return null;
  }
}

function getToken() {
  const stores = [
    typeof localStorage !== "undefined" ? localStorage : null,
    typeof sessionStorage !== "undefined" ? sessionStorage : null,
  ];
  for (const store of stores) {
    if (!store) continue;
    for (const key of TOKEN_KEYS) {
      const token = getStorageValue(store, key);
      if (token) return token;
    }
  }
  return null;
}

function getAuthHeaders() {
  const headers = { Accept: JSON_ACCEPT };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

/* =========================================================
   ERRORS
========================================================= */

function createApiError({
  message,
  status = null,
  code = null,
  errors = [],
  data = null,
} = {}) {
  const error = new Error(message || "Something went wrong.");
  error.name = "CategoryApiError";
  error.status = status;
  error.code = code;
  error.errors = Array.isArray(errors) ? errors : [];
  error.data = data;
  return error;
}

function isAbortError(error) {
  return error?.name === "AbortError";
}

function extractErrorMessage(result, status) {
  const errors = Array.isArray(result?.errors) ? result.errors : [];
  const first = errors[0];

  let firstMessage = null;
  if (typeof first === "string") firstMessage = first;
  else if (first && typeof first === "object") {
    firstMessage = first.message || null;
  }

  return (
    result?.message ||
    result?.error ||
    firstMessage ||
    `Request failed with status ${status}.`
  );
}

function normalizeAxiosError(error) {
  if (error?.name === "CategoryApiError") return error;

  /* Cancelled by caller's AbortSignal */
  if (axios.isCancel(error) || error?.code === "ERR_CANCELED") {
    const abort = new Error("Request aborted.");
    abort.name = "AbortError";
    abort.code = "ERR_CANCELED";
    return abort;
  }

  /* Server responded with non-2xx */
  if (error?.response) {
    let result = error.response.data;
    if (typeof result === "string") {
      result = result ? { message: result.slice(0, 300) } : null;
    }
    return createApiError({
      message: extractErrorMessage(result, error.response.status),
      status: error.response.status,
      code: result?.code || null,
      errors: result?.errors,
      data: result,
    });
  }

  /* Timeout */
  if (
    error?.code === "ECONNABORTED" ||
    error?.code === "ETIMEDOUT"
  ) {
    return createApiError({
      message: "The request took too long. Please try again.",
      code: "REQUEST_TIMEOUT",
      data: error,
    });
  }

  /* No response (network down, CORS, DNS ...) */
  return createApiError({
    message: NETWORK_ERROR_MESSAGE,
    code: "NETWORK_ERROR",
    data: error,
  });
}

/* =========================================================
   AXIOS INSTANCE
========================================================= */

const http = axios.create({
  baseURL: CATEGORY_URL,
  timeout: REQUEST_TIMEOUT_MS,
  withCredentials: true,
  headers: { Accept: JSON_ACCEPT },
});

http.interceptors.request.use((config) => {
  /* Fresh token on every request */
  const auth = getAuthHeaders();
  if (auth.Authorization) {
    config.headers.set("Authorization", auth.Authorization);
  }

  /* Let the browser set multipart boundary for FormData */
  if (
    typeof FormData !== "undefined" &&
    config.data instanceof FormData
  ) {
    config.headers.delete("Content-Type");
  }

  return config;
});

/* =========================================================
   CENTRAL REQUEST
========================================================= */

async function request({
  method = "GET",
  url = "",
  params,
  data,
  signal,
  onUploadProgress,
} = {}) {
  try {
    const response = await http.request({
      method,
      url,
      params,
      data,
      signal,
      onUploadProgress,
    });

    if (
      response.status === 204 ||
      response.data === "" ||
      response.data === null ||
      response.data === undefined
    ) {
      return { success: true, message: DEFAULT_SUCCESS_MESSAGE };
    }

    return response.data;
  } catch (error) {
    throw normalizeAxiosError(error);
  }
}

/* =========================================================
   VALIDATORS / NORMALIZERS
========================================================= */

function requireCategoryId(categoryId) {
  if (
    categoryId === undefined ||
    categoryId === null ||
    String(categoryId).trim() === ""
  ) {
    throw createApiError({
      message: "Category ID is required.",
      code: "CATEGORY_ID_REQUIRED",
    });
  }
  return String(categoryId).trim();
}

function requireCategoryName(name) {
  if (typeof name !== "string" || name.trim() === "") {
    throw createApiError({
      message: "Category name is required.",
      code: "CATEGORY_NAME_REQUIRED",
    });
  }
  return name.trim();
}

function normalizeOptionalString(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function normalizeParentId(parentId) {
  if (parentId === undefined || parentId === null) return null;
  const value = String(parentId).trim();
  return value || null;
}

function normalizeBooleanFilter(value, { allowAll = false } = {}) {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  if (value === true || value === "true" || value === 1 || value === "1") {
    return true;
  }
  if (value === false || value === "false" || value === 0 || value === "0") {
    return false;
  }
  if (
    allowAll &&
    typeof value === "string" &&
    value.trim().toLowerCase() === "all"
  ) {
    return "all";
  }
  return undefined;
}

function validateImageFile(imageFile) {
  if (!imageFile) return null;

  if (typeof File !== "undefined" && !(imageFile instanceof File)) {
    throw createApiError({
      message: "Invalid image file.",
      code: "INVALID_IMAGE_FILE",
    });
  }

  const fileType =
    typeof imageFile.type === "string"
      ? imageFile.type.toLowerCase().trim()
      : "";

  if (fileType && !ALLOWED_IMAGE_TYPES.has(fileType)) {
    throw createApiError({
      message: "Only JPG, JPEG, PNG, WEBP and GIF images are allowed.",
      code: "INVALID_IMAGE_TYPE",
    });
  }

  if (typeof imageFile.size === "number" && imageFile.size > MAX_IMAGE_SIZE) {
    throw createApiError({
      message: "Image size must be less than or equal to 5 MB.",
      code: "IMAGE_TOO_LARGE",
    });
  }

  return imageFile;
}

/* =========================================================
   FORM DATA BUILDERS
========================================================= */

function buildCreateFormData({
  name,
  description = "",
  parentId = null,
  imageFile = null,
  isActive,
} = {}) {
  const formData = new FormData();

  formData.append("name", requireCategoryName(name));

  const desc = normalizeOptionalString(description);
  if (desc) formData.append("description", desc);

  const pid = normalizeParentId(parentId);
  if (pid) formData.append("parentId", pid);

  const image = validateImageFile(imageFile);
  if (image) formData.append("image", image);

  /* Admin-only; ignored by backend for non-admins */
  if (isActive === true || isActive === false) {
    formData.append("isActive", String(isActive));
  }

  return formData;
}

function buildUpdateFormData({ name, description, imageFile = null } = {}) {
  const formData = new FormData();
  let hasField = false;

  if (name !== undefined && name !== null) {
    formData.append("name", requireCategoryName(name));
    hasField = true;
  }

  if (description !== undefined && description !== null) {
    formData.append("description", normalizeOptionalString(description));
    hasField = true;
  }

  const image = validateImageFile(imageFile);
  if (image) {
    formData.append("image", image);
    hasField = true;
  }

  if (!hasField) {
    throw createApiError({
      message: "At least one category field is required for update.",
      code: "NO_UPDATE_FIELDS",
    });
  }

  return formData;
}

/* =========================================================
   QUERY BUILDERS
========================================================= */

function buildCategoryParams({
  parentId,
  level,
  search,
  isActive,
  isLocked,
  includeDeleted,
  page,
  limit,
} = {}) {
  const params = {};

  const pid = normalizeParentId(parentId);
  if (pid) params.parentId = pid;

  if (level !== undefined && level !== null && String(level).trim() !== "") {
    params.level = String(level).trim();
  }

  if (typeof search === "string" && search.trim()) {
    params.search = search.trim();
  }

  const active = normalizeBooleanFilter(isActive, { allowAll: true });
  if (active !== undefined) params.isActive = String(active);

  const locked = normalizeBooleanFilter(isLocked);
  if (locked !== undefined) params.isLocked = String(locked);

  if (normalizeBooleanFilter(includeDeleted) === true) {
    params.includeDeleted = "true";
  }

  if (page !== undefined && page !== null && String(page).trim() !== "") {
    const n = Number(page);
    if (Number.isInteger(n) && n >= 1) params.page = String(n);
  }

  if (limit !== undefined && limit !== null && String(limit).trim() !== "") {
    const n = Number(limit);
    if (Number.isInteger(n) && n >= 1 && n <= 100) {
      params.limit = String(n);
    }
  }

  return params;
}

/* String form, kept for backwards compatibility */
function buildCategoryQuery(options = {}) {
  return new URLSearchParams(buildCategoryParams(options)).toString();
}

const idPath = (categoryId, suffix = "") =>
  `/${encodeURIComponent(requireCategoryId(categoryId))}${suffix}`;

/* =========================================================
   PUBLIC: CREATE
========================================================= */

export async function createCategory({
  name,
  description = "",
  parentId = null,
  imageFile = null,
  isActive,
  signal,
  onUploadProgress,
} = {}) {
  const data = buildCreateFormData({
    name,
    description,
    parentId,
    imageFile,
    isActive,
  });

  return request({ method: "POST", url: "", data, signal, onUploadProgress });
}

/* =========================================================
   PUBLIC: READ
========================================================= */

export async function getCategories({
  parentId,
  level,
  search,
  isActive,
  isLocked,
  includeDeleted,
  page,
  limit,
  signal,
} = {}) {
  const params = buildCategoryParams({
    parentId,
    level,
    search,
    isActive,
    isLocked,
    includeDeleted,
    page,
    limit,
  });

  return request({ method: "GET", url: "", params, signal });
}

/* Fetches every page (limit 100) and merges the arrays.
   Response shape is read defensively: data.categories,
   data.items, or data itself when it is an array. */
export async function getAllCategories({
  signal,
  maxPages = 50,
  ...filters
} = {}) {
  const limit = 100;
  const all = [];
  let lastResponse = null;

  for (let page = 1; page <= maxPages; page += 1) {
    const response = await getCategories({ ...filters, page, limit, signal });
    lastResponse = response;

    const payload = response?.data;
    const items = Array.isArray(payload?.categories)
      ? payload.categories
      : Array.isArray(payload?.items)
      ? payload.items
      : Array.isArray(payload)
      ? payload
      : [];

    all.push(...items);
    if (items.length < limit) break;
  }

  return {
    success: true,
    message: lastResponse?.message || DEFAULT_SUCCESS_MESSAGE,
    data: { categories: all, total: all.length },
  };
}

export async function getDeletedCategories({
  parentId,
  level,
  search,
  signal,
} = {}) {
  const params = buildCategoryParams({ parentId, level, search });
  return request({ method: "GET", url: "/deleted", params, signal });
}

export async function getCategory(categoryId, { signal } = {}) {
  return request({ method: "GET", url: idPath(categoryId), signal });
}

export async function getCategoryById(categoryId, { signal } = {}) {
  return getCategory(categoryId, { signal });
}

export async function getRootCategories({ signal } = {}) {
  return request({ method: "GET", url: "/root", signal });
}

export async function getCategoryChildren(categoryId, { signal } = {}) {
  return request({
    method: "GET",
    url: idPath(categoryId, "/children"),
    signal,
  });
}

export async function getCategoryHierarchy(categoryId, { signal } = {}) {
  return request({
    method: "GET",
    url: idPath(categoryId, "/hierarchy"),
    signal,
  });
}

export async function getCategoryPath(categoryId, { signal } = {}) {
  return request({
    method: "GET",
    url: idPath(categoryId, "/path"),
    signal,
  });
}

export async function getAncestors(categoryId, { signal } = {}) {
  return request({
    method: "GET",
    url: idPath(categoryId, "/ancestors"),
    signal,
  });
}

/* Seller backend has no /with-path route; falls back to
   getCategory + getCategoryPath when it returns
   ROUTE_NOT_FOUND. */
export async function getCategoryWithPath(categoryId, { signal } = {}) {
  const id = requireCategoryId(categoryId);

  try {
    return await request({
      method: "GET",
      url: idPath(id, "/with-path"),
      signal,
    });
  } catch (error) {
    const isMissingRoute =
      error?.code === "ROUTE_NOT_FOUND" ||
      (error?.status === 404 &&
        typeof error?.message === "string" &&
        /route not found/i.test(error.message));

    if (!isMissingRoute) throw error;

    const [categoryResponse, pathResponse] = await Promise.all([
      getCategory(id, { signal }),
      getCategoryPath(id, { signal }),
    ]);

    return {
      success: true,
      message: "Category with path fetched successfully.",
      data: {
        category: categoryResponse?.data?.category ?? null,
        path: pathResponse?.data?.path ?? [],
      },
    };
  }
}

/* =========================================================
   PUBLIC: UPDATE
========================================================= */

async function sendUpdate(
  method,
  categoryId,
  { name, description, imageFile = null, signal, onUploadProgress } = {}
) {
  const url = idPath(categoryId);
  const data = buildUpdateFormData({ name, description, imageFile });
  return request({ method, url, data, signal, onUploadProgress });
}

export async function updateCategory(categoryId, options = {}) {
  return sendUpdate("PUT", categoryId, options);
}

export async function patchCategory(categoryId, options = {}) {
  return sendUpdate("PATCH", categoryId, options);
}

/* =========================================================
   PUBLIC: DELETE
========================================================= */

export async function deleteCategory(categoryId, { signal } = {}) {
  return request({ method: "DELETE", url: idPath(categoryId), signal });
}

/* =========================================================
   PUBLIC: ADMIN ACTIONS
========================================================= */

export async function restoreCategory(categoryId, { signal } = {}) {
  return request({
    method: "POST",
    url: idPath(categoryId, "/restore"),
    signal,
  });
}

export async function unlockCategory(categoryId, { signal } = {}) {
  return request({
    method: "POST",
    url: idPath(categoryId, "/unlock"),
    signal,
  });
}

export async function activateCategory(categoryId, { signal } = {}) {
  return request({
    method: "POST",
    url: idPath(categoryId, "/activate"),
    signal,
  });
}

export async function deactivateCategory(
  categoryId,
  { cascade = false, signal } = {}
) {
  return request({
    method: "POST",
    url: idPath(categoryId, "/deactivate"),
    params: cascade === true ? { cascade: "true" } : undefined,
    signal,
  });
}

/* =========================================================
   TREE HELPERS
========================================================= */

export function buildCategoryTree(
  categories = [],
  { sortByOrder = true } = {}
) {
  if (!Array.isArray(categories)) return [];

  const map = new Map();
  const roots = [];

  categories.forEach((category) => {
    if (!category || category.id == null) return;
    map.set(String(category.id), { ...category, children: [] });
  });

  categories.forEach((category) => {
    if (!category || category.id == null) return;

    const node = map.get(String(category.id));
    const parentId =
      category.parentId != null ? String(category.parentId) : null;

    if (parentId && map.has(parentId)) {
      map.get(parentId).children.push(node);
    } else {
      roots.push(node);
    }
  });

  if (sortByOrder) {
    const compare = (a, b) => {
      const oa = typeof a.order === "number" ? a.order : 0;
      const ob = typeof b.order === "number" ? b.order : 0;
      if (oa !== ob) return oa - ob;
      const na = String(a.name || "");
      const nb = String(b.name || "");
      if (na !== nb) return na.localeCompare(nb);
      return String(a.id).localeCompare(String(b.id));
    };
    const sortRecursive = (nodes) => {
      nodes.sort(compare);
      nodes.forEach((n) => {
        if (n.children.length > 0) sortRecursive(n.children);
      });
    };
    sortRecursive(roots);
  }

  return roots;
}

export function flattenCategoryTree(tree = []) {
  const out = [];
  const walk = (nodes, depth) => {
    if (!Array.isArray(nodes)) return;
    nodes.forEach((node) => {
      const { children, ...rest } = node;
      out.push({ ...rest, depth });
      walk(children, depth + 1);
    });
  };
  walk(tree, 0);
  return out;
}

export function findCategoryInTree(tree = [], categoryId) {
  const target = String(categoryId);
  const stack = Array.isArray(tree) ? [...tree] : [];
  while (stack.length) {
    const node = stack.shift();
    if (String(node.id) === target) return node;
    if (Array.isArray(node.children)) stack.push(...node.children);
  }
  return null;
}

/* Convenience: fetch everything and return a ready tree */
export async function getCategoryTree({ signal, ...filters } = {}) {
  const response = await getAllCategories({ ...filters, signal });
  return {
    ...response,
    data: {
      ...response.data,
      tree: buildCategoryTree(response.data.categories),
    },
  };
}

/* =========================================================
   NAMED EXPORTS (helpers / constants)
========================================================= */

export {
  http,
  getToken,
  getAuthHeaders,
  createApiError,
  isAbortError,
  normalizeOptionalString,
  normalizeParentId,
  normalizeBooleanFilter,
  requireCategoryId,
  requireCategoryName,
  validateImageFile,
  buildCreateFormData,
  buildUpdateFormData,
  buildCategoryParams,
  buildCategoryQuery,
  CATEGORY_URL,
  API_BASE_URL,
  MAX_IMAGE_SIZE,
  ALLOWED_IMAGE_TYPES,
};

/* =========================================================
   DEFAULT EXPORT
========================================================= */

const categoryApi = {
  /* CRUD */
  createCategory,
  getCategories,
  getAllCategories,
  getCategory,
  getCategoryById,
  getRootCategories,
  getCategoryChildren,
  getCategoryHierarchy,
  getCategoryPath,
  getAncestors,
  getCategoryWithPath,
  updateCategory,
  patchCategory,
  deleteCategory,

  /* Admin */
  getDeletedCategories,
  restoreCategory,
  unlockCategory,
  activateCategory,
  deactivateCategory,

  /* Helpers */
  buildCategoryTree,
  flattenCategoryTree,
  findCategoryInTree,
  getCategoryTree,
  isAbortError,
};

export default categoryApi;