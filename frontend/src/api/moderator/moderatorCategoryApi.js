// src/api/moderator/category/moderatorCategoryApi.js
"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR CATEGORY API CLIENT
   FILE: src/api/moderator/category/moderatorCategoryApi.js

   FIX IN THIS REVISION (axios migration)
   ---------------------------------------------------------
   • 🔴 MIGRATED FROM `fetch` TO `axios`: All network
     operations now route through `axios.request`. This
     removes the need for custom AbortController combining
     and manually parsing response streams.
   • ✅ PRESERVED: 
     - Auth resolution order (in-memory → getter → localStorage).
     - Multipart FormData building for image uploads.
     - Exact query string formatting via `URLSearchParams`.
     - Custom error normalization (`makeApiError`).
========================================================= */

import axios from "axios";

/* ========================= CONFIG ========================= */

const DEFAULT_CONFIG = Object.freeze({
  baseURL: "/api/moderator",
  withCredentials: true,
  timeout: 30000,
});

/* Keys tried in order until a non-empty string is found. */
const DEFAULT_TOKEN_STORAGE_KEYS = Object.freeze([
  "moderator_token",
  "moderatorToken",
  "moderator_access_token",
  "moderatorAccessToken",
  "moderator_auth_token",
  "moderatorAuthToken",
  "sjr_moderator_token",
  "access_token",
]);

let config = {
  ...DEFAULT_CONFIG,
  tokenStorageKeys: [...DEFAULT_TOKEN_STORAGE_KEYS],
};
let bearerToken = null;
let authTokenGetter = null;

export function configure(next = {}) {
  const { getAuthToken, tokenStorageKeys, ...rest } = next;
  config = {
    ...config,
    ...rest,
    tokenStorageKeys:
      Array.isArray(tokenStorageKeys) && tokenStorageKeys.length
        ? [...tokenStorageKeys]
        : config.tokenStorageKeys,
  };
  if (typeof getAuthToken === "function") authTokenGetter = getAuthToken;
}

export function resetConfig() {
  config = {
    ...DEFAULT_CONFIG,
    tokenStorageKeys: [...DEFAULT_TOKEN_STORAGE_KEYS],
  };
  bearerToken = null;
  authTokenGetter = null;
}

export function setAuthToken(token) {
  bearerToken = typeof token === "string" && token ? token : null;
}

export function setAuthTokenGetter(getter) {
  authTokenGetter = typeof getter === "function" ? getter : null;
}

export function clearAuthToken() {
  bearerToken = null;
  authTokenGetter = null;
}

/* ==================== AUTH FALLBACK ==================== */

function readTokenFromStorage() {
  if (typeof localStorage === "undefined") return null;
  const keys = Array.isArray(config.tokenStorageKeys)
    ? config.tokenStorageKeys
    : DEFAULT_TOKEN_STORAGE_KEYS;
  for (const key of keys) {
    try {
      const raw = localStorage.getItem(key);
      if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (trimmed) return trimmed;
      }
    } catch {
      /* ignore */
    }
  }
  return null;
}

async function resolveAuthHeader() {
  if (bearerToken) return `Bearer ${bearerToken}`;

  if (typeof authTokenGetter === "function") {
    try {
      const token = await authTokenGetter();
      if (typeof token === "string" && token) return `Bearer ${token}`;
    } catch {
      /* ignore */
    }
  }

  const stored = readTokenFromStorage();
  if (stored) return `Bearer ${stored}`;

  return null;
}

/* ==================== URL / QUERY ==================== */

function joinUrl(base, path) {
  const b = String(base || "").replace(/\/+$/, "");
  const p = String(path || "").replace(/^\/+/, "");
  return p ? `${b}/${p}` : b;
}

function buildQueryString(query) {
  if (!query) return "";
  const usp = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item === undefined || item === null || item === "") continue;
        usp.append(key, String(item));
      }
      continue;
    }
    if (typeof value === "object") {
      usp.append(key, JSON.stringify(value));
      continue;
    }
    usp.append(key, String(value));
  }
  return usp.toString();
}

function buildUrl(path, query) {
  const base = joinUrl(config.baseURL, path);
  const qs = buildQueryString(query);
  return qs ? `${base}?${qs}` : base;
}

/* ==================== FORM DATA ==================== */

function appendFormValue(fd, key, value) {
  if (value === undefined || value === null) return;
  if (Array.isArray(value)) {
    for (const item of value) appendFormValue(fd, key, item);
    return;
  }
  if (typeof Blob !== "undefined" && value instanceof Blob) {
    fd.append(key, value, (value && value.name) || "image");
    return;
  }
  if (typeof value === "object") {
    fd.append(key, JSON.stringify(value));
    return;
  }
  if (typeof value === "boolean") {
    fd.append(key, value ? "true" : "false");
    return;
  }
  fd.append(key, String(value));
}

function buildFormData(payload = {}) {
  const fd = new FormData();
  for (const [key, value] of Object.entries(payload || {})) {
    if (key === "image") {
      if (typeof Blob !== "undefined" && value instanceof Blob) {
        fd.append("image", value, value.name || "image");
      }
      continue;
    }
    if (key === "imageUrl") {
      if (typeof value === "string" && value) fd.append("imageUrl", value);
      continue;
    }
    if (key === "removeImage") {
      fd.append("removeImage", value ? "true" : "false");
      continue;
    }
    appendFormValue(fd, key, value);
  }
  return fd;
}

/* ==================== ERRORS ==================== */

function makeApiError({
  status = 0,
  code = "UNKNOWN_ERROR",
  message = "Request failed.",
  errors = [],
  body = null,
  cause = undefined,
} = {}) {
  const error = new Error(message);
  error.name = "ModeratorCategoryApiError";
  error.status = status;
  error.code = code;
  error.success = false;
  error.errors = errors;
  error.body = body;
  if (cause) error.cause = cause;
  return error;
}

/* ==================== REQUEST ==================== */

async function request({
  method,
  path,
  query,
  json,
  form,
  signal,
  headers: extraHeaders,
} = {}) {
  const url = buildUrl(path, query);
  const headers = { Accept: "application/json", ...(extraHeaders || {}) };

  const authHeader = await resolveAuthHeader();
  if (authHeader) headers.Authorization = authHeader;

  let data;
  if (form) {
    data = form;
    /* Note: axios automatically sets the correct multipart/form-data 
       Content-Type with boundary if data is FormData. */
  } else if (json !== undefined) {
    headers["Content-Type"] = "application/json";
    data = json;
  }

  try {
    const response = await axios.request({
      method,
      url,
      headers,
      data,
      signal,
      timeout: config.timeout,
      withCredentials: config.withCredentials,
    });

    // Axios returns "" for empty responses (204 / HEAD), normalize to null.
    if (method === "HEAD" || response.status === 204) return null;
    return response.data;
  } catch (err) {
    if (axios.isCancel(err) || err.code === "ERR_CANCELED") {
      throw makeApiError({
        code: "REQUEST_ABORTED",
        message: "Request aborted.",
        cause: err,
      });
    }

    if (err.code === "ECONNABORTED") {
      throw makeApiError({
        code: "REQUEST_TIMEOUT",
        message: "Request timed out.",
        cause: err,
      });
    }

    if (err.response) {
      const body = err.response.data;
      throw makeApiError({
        status: err.response.status,
        code: body?.code || `HTTP_${err.response.status}`,
        message:
          body?.message ||
          `Request failed with status ${err.response.status} ${err.response.statusText}`.trim(),
        errors: Array.isArray(body?.errors) ? body.errors : [],
        body,
        cause: err,
      });
    }

    throw makeApiError({
      code: "NETWORK_ERROR",
      message: err.message || "Network request failed.",
      cause: err,
    });
  }
}

function encodeId(id) {
  if (id === undefined || id === null || id === "") {
    throw makeApiError({
      code: "INVALID_CATEGORY_ID",
      message: "Category id is required.",
    });
  }
  return encodeURIComponent(String(id));
}

/* ==================== READS ==================== */

export async function getCategories(params = {}, options = {}) {
  return request({
    method: "GET",
    path: "/categories",
    query: params,
    signal: options.signal,
  });
}

export async function getRootCategories(params = {}, options = {}) {
  return request({
    method: "GET",
    path: "/categories/root",
    query: params,
    signal: options.signal,
  });
}

export async function getDeletedCategories(params = {}, options = {}) {
  return request({
    method: "GET",
    path: "/categories/deleted",
    query: params,
    signal: options.signal,
  });
}

export async function getCategory(id, options = {}) {
  return request({
    method: "GET",
    path: `/categories/${encodeId(id)}`,
    signal: options.signal,
  });
}

export async function getCategoryHierarchy(id, options = {}) {
  return request({
    method: "GET",
    path: `/categories/${encodeId(id)}/hierarchy`,
    signal: options.signal,
  });
}

export async function getCategoryPath(id, options = {}) {
  return request({
    method: "GET",
    path: `/categories/${encodeId(id)}/path`,
    signal: options.signal,
  });
}

export async function getAncestors(id, options = {}) {
  return request({
    method: "GET",
    path: `/categories/${encodeId(id)}/ancestors`,
    signal: options.signal,
  });
}

export async function getChildren(id, options = {}) {
  return request({
    method: "GET",
    path: `/categories/${encodeId(id)}/children`,
    signal: options.signal,
  });
}

export async function getCategoryWithPath(id, options = {}) {
  return request({
    method: "GET",
    path: `/categories/${encodeId(id)}/with-path`,
    signal: options.signal,
  });
}

/* ==================== WRITES ==================== */

export async function createCategory(payload = {}, options = {}) {
  return request({
    method: "POST",
    path: "/categories",
    form: buildFormData(payload),
    signal: options.signal,
  });
}

export async function updateCategory(id, payload = {}, options = {}) {
  return request({
    method: "PUT",
    path: `/categories/${encodeId(id)}`,
    form: buildFormData(payload),
    signal: options.signal,
  });
}

export async function patchCategory(id, payload = {}, options = {}) {
  return request({
    method: "PATCH",
    path: `/categories/${encodeId(id)}`,
    form: buildFormData(payload),
    signal: options.signal,
  });
}

export async function deleteCategory(id, options = {}) {
  return request({
    method: "DELETE",
    path: `/categories/${encodeId(id)}`,
    signal: options.signal,
  });
}

/* ==================== ADMIN ACTIONS ==================== */

export async function restoreCategory(id, options = {}) {
  return request({
    method: "POST",
    path: `/categories/${encodeId(id)}/restore`,
    signal: options.signal,
  });
}

export async function lockCategory(id, options = {}) {
  return request({
    method: "POST",
    path: `/categories/${encodeId(id)}/lock`,
    signal: options.signal,
  });
}

export async function unlockCategory(id, options = {}) {
  return request({
    method: "POST",
    path: `/categories/${encodeId(id)}/unlock`,
    signal: options.signal,
  });
}

export async function activateCategory(id, options = {}) {
  return request({
    method: "POST",
    path: `/categories/${encodeId(id)}/activate`,
    signal: options.signal,
  });
}

export async function deactivateCategory(id, opts = {}, options = {}) {
  return request({
    method: "POST",
    path: `/categories/${encodeId(id)}/deactivate`,
    query: opts && opts.cascade ? { cascade: "true" } : undefined,
    signal: options.signal,
  });
}

/* ==================== CONSTANTS ==================== */

export const MODERATOR_CATEGORY_ROUTES = Object.freeze({
  list: "GET /categories",
  root: "GET /categories/root",
  deleted: "GET /categories/deleted",
  byId: "GET /categories/:id",
  hierarchy: "GET /categories/:id/hierarchy",
  path: "GET /categories/:id/path",
  ancestors: "GET /categories/:id/ancestors",
  children: "GET /categories/:id/children",
  withPath: "GET /categories/:id/with-path",
  create: "POST /categories",
  update: "PUT /categories/:id",
  patch: "PATCH /categories/:id",
  remove: "DELETE /categories/:id",
  restore: "POST /categories/:id/restore",
  lock: "POST /categories/:id/lock",
  unlock: "POST /categories/:id/unlock",
  activate: "POST /categories/:id/activate",
  deactivate: "POST /categories/:id/deactivate",
});

export const ADMIN_ONLY_ACTIONS = Object.freeze(
  new Set(["restore", "getDeletedCategories"])
);

/* ==================== DEFAULT EXPORT ==================== */

const moderatorCategoryApi = {
  configure,
  resetConfig,
  setAuthToken,
  setAuthTokenGetter,
  clearAuthToken,

  getCategories,
  getRootCategories,
  getDeletedCategories,
  getCategory,
  getCategoryHierarchy,
  getCategoryPath,
  getAncestors,
  getChildren,
  getCategoryWithPath,

  createCategory,
  updateCategory,
  patchCategory,
  deleteCategory,

  restoreCategory,
  lockCategory,
  unlockCategory,
  activateCategory,
  deactivateCategory,

  ROUTES: MODERATOR_CATEGORY_ROUTES,
  ADMIN_ONLY_ACTIONS,
  ApiError: makeApiError,
};

export default moderatorCategoryApi;

/* ==================== TEST HOOKS ==================== */

export function _resetForTests() {
  resetConfig();
  return true;
}