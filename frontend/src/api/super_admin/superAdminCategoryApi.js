/**
 * ============================================================================
 * SJR CROWNIA — SUPER ADMIN CATEGORY API  (frontend client — axios)
 * File: src/api/super_admin/superAdminCategoryApi.js
 * ----------------------------------------------------------------------------
 * Mirrors: src/routes/super_admin/superAdminCategoryRoutes.js (round 12)
 * Validator: src/middleware/super_admin/validateSuperAdminCategoryInput.js (r8)
 * Controller: src/controllers/super_admin/superAdminCategoryController.js (r11)
 *
 * Requires axios to be installed:
 *   cd D:/SJR/frontend
 *   npm install axios
 *
 * Effective URL with the project's env:
 *   VITE_SUPER_ADMIN_API_BASE_URL = http://localhost:5000/api
 *   VITE_SUPER_ADMIN_MOUNT        = /super-admin  (default)
 *   →   http://localhost:5000/api/super-admin/categories
 *
 * Endpoints (all require Authorization: Bearer <super-admin-token>):
 *   GET    {base}/super-admin/categories                         list
 *   HEAD   {base}/super-admin/categories                         head
 *   POST   {base}/super-admin/categories                         create (JSON or multipart)
 *   POST   {base}/super-admin/categories/reorder                 reorder
 *   POST   {base}/super-admin/categories/bulk-restore            bulkRestore
 *   GET    {base}/super-admin/categories/stats                   stats
 *   GET    {base}/super-admin/categories/:id                     getById
 *   HEAD   {base}/super-admin/categories/:id                     headById
 *   PATCH  {base}/super-admin/categories/:id                     update (JSON or multipart)
 *   PUT    {base}/super-admin/categories/:id                     replace (alias of update)
 *   DELETE {base}/super-admin/categories/:id                     remove (soft)
 *   POST   {base}/super-admin/categories/:id/restore             restore
 *   POST   {base}/super-admin/categories/:id/lock                lock
 *   POST   {base}/super-admin/categories/:id/unlock              unlock
 *   POST   {base}/super-admin/categories/:id/activate            activate
 *   POST   {base}/super-admin/categories/:id/deactivate          deactivate
 *   POST   {base}/super-admin/categories/:id/hard-delete         hardDelete
 *
 * LIST QUERY PARAMETERS — accepted by validateListQuery
 * ----------------------------------------------------------------------------
 *   page           integer 1..100000                       (default 1)
 *   limit          integer 1..200                          (default 100)
 *   status         "active" | "inactive" | "locked" | "deleted"
 *   active         boolean — translated by the validator to status=active|inactive
 *   isActive       boolean — alias of active
 *   locked         boolean — filters on isLocked
 *   isLocked       boolean — alias of locked
 *   includeDeleted boolean — drops the paranoid filter
 *   parentId       UUID v4, or the literal "null" for root-only
 *   level          integer 0..2
 *   search         string  ≤ 180 chars
 *   sortBy         "order" | "createdAt" | "updatedAt" | "name" | "level"
 *   sortOrder      "asc" | "desc"                          (default "asc")
 *
 * Note: "active"/"isActive" + "status" in the same request returns 400
 * (ambiguous). Send one or the other.
 *
 * MULTIPART UPLOAD
 * ----------------------------------------------------------------------------
 * `create`, `update`, and `replace` accept either a plain object (JSON
 * request) or a `FormData` instance (multipart request). The file part
 * must be named "image" — that is the field the backend's multer pipeline
 * (`uploadCategoryImage.single("image")`) expects:
 *
 *     const fd = new FormData();
 *     fd.append("name", "Watches");
 *     fd.append("image", file);
 *     await superAdminCategoryApi.create(fd);
 *
 * The client NEVER sets `Content-Type` on multipart requests — axios adds
 * `multipart/form-data; boundary=…` automatically. Setting it manually
 * drops the boundary and the server 400s with "Request body must be a
 * JSON object.".
 *
 * RESPONSE SHAPES
 * ----------------------------------------------------------------------------
 *   list          → { success, code, data: { items, total, page, limit } }
 *   head          → empty body; X-Request-Id header when available
 *                   (backend does NOT set X-Total-Count — use the JSON
 *                   body from `list` for totals)
 *   getById       → { success, code, data: { category } }
 *   headById      → empty body
 *   create        → { success, code, message, data: { category } }
 *   update        → { success, code, message, data: { category } }
 *   replace       → alias of update
 *   remove        → { success, code, message, data: { deleted_id, deleted_by, deleted_at } }
 *   restore       → { success, code, message, data: { category } }
 *   lock          → { success, code, message, data: { category } }
 *   unlock        → { success, code, message, data: { category } }
 *   activate      → { success, code, message, data: { category } }
 *   deactivate    → { success, code, message, data: { category, affected, affected_count, cascade } }
 *   hardDelete    → { success, code, message, data: { deleted_id, deleted_by, reason, deleted_at } }
 *   reorder       → { success, code, message, data: { updated_count, updated_at } }
 *   bulkRestore   → { success, code, message, data: { restored, failed, total } }
 *   stats         → { success, code, data: { total, active, inactive, locked, deleted, at } }
 *
 * BACKEND PIPELINE CONTRACT (mirrored exactly)
 * ----------------------------------------------------------------------------
 *   POST / PATCH / PUT
 *     → multer runs first (accepts multipart), then requireJsonOrMultipart
 *       accepts both application/json and multipart/form-data.
 *   DELETE / hard-delete / reorder / bulk-restore
 *     → requireJsonBody runs → client MUST send Content-Type: application/json.
 *   restore / lock / unlock / activate / deactivate
 *     → requireJsonBody is NOT in the chain; no body required (this file
 *       sends exactly that).
 *   Rate-limiters keyed on super-admin identity (resolveAdminBucketKey),
 *     so Authorization: Bearer <token> is always required.
 *
 * FIXES IN THIS REVISION (round 2)
 * ----------------------------------------------------------------------------
 * • 🔴 FIX (multipart support): `create`, `update`, and `replace` no longer
 *   hardcode `Content-Type: application/json`. When the payload is a
 *   `FormData` instance they let axios add `multipart/form-data; boundary=…`
 *   automatically. Plain objects still get `application/json`.
 *   Without this fix, `superAdminCategoryApi.create(formData)` serialised
 *   the FormData to `{}` and the server 415'd.
 *
 * • 🆕 ADDED: `lock(id)` — wires `POST /categories/:id/lock` (routes rev 12
 *   added the endpoint, the API client never had it).
 *
 * • 🆕 ADDED: `stats()` — wires `GET /categories/stats` (controller rev 10
 *   `getStats`, routes rev 11 mount).
 *
 * • 🆕 ADDED: `bulkRestore({ ids })` — wires `POST /categories/bulk-restore`.
 *
 * • 🆕 ADDED: `unwrapStats(response)` — returns the counter object directly
 *   (`response.data`), because the backend nests counters in `data`, not
 *   `data.stats`.
 *
 * • 🔴 FIX (`sendEmptyJsonOnDelete: false`): the backend's DELETE route
 *   mounts `requireJsonBody`, so a body-less DELETE returns 415. The
 *   option has been removed — `remove` always sends `{}` with JSON
 *   content-type.
 *
 * • 🔴 FIX (`assertCategoryId`): pre-validates UUID v4 format locally.
 *   A malformed id surfaces as a clean `CategoryApiError` without a
 *   network round-trip.
 *
 * • 🔴 FIX (docstring): the "list" query reference is now current with
 *   the backend validator (sortBy / sortOrder supported, `active` /
 *   `isActive` translated, conflicting combos 400).
 *
 * FIXES PRESERVED FROM REVISION 1
 * ----------------------------------------------------------------------------
 * • VITE_SUPER_ADMIN_API_BASE_URL tried first, then VITE_API_BASE_URL,
 *   then "http://localhost:5000/api".
 * • VITE_SUPER_ADMIN_MOUNT defaults to "/super-admin".
 * • PATH always starts with "/" so axios.combineURLs produces exactly one
 *   slash.
 * • `normalizeError` reads `data.request_id` from the JSON body (where
 *   the backend actually places it) in addition to `X-Request-Id`.
 * • `listAll` clamps `pageSize` to the backend cap (200).
 * ============================================================================
 */

import axios from "axios";
import { notifyAuthInvalidated } from "./authInvalidationBridge";

/* ============================================================================
 * CONSTANTS
 * ==========================================================================*/

const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* ============================================================================
 * ERROR TYPE
 * ==========================================================================*/

export class CategoryApiError extends Error {
  constructor(message, opts = {}) {
    super(message);
    this.name = "CategoryApiError";
    this.status = opts.status ?? 0;
    this.code = opts.code ?? "CATEGORY_API_ERROR";
    this.details = opts.details ?? null;
    this.requestId = opts.requestId ?? null;
    if (opts.cause) this.cause = opts.cause;
  }
}

export function isCategoryApiError(err) {
  return err instanceof CategoryApiError;
}

/* ============================================================================
 * ENV + DEFAULTS
 * ==========================================================================*/

const ENV =
  (typeof import.meta !== "undefined" && import.meta.env) || {};

const DEFAULT_API_BASE_URL = String(
  (ENV.VITE_SUPER_ADMIN_API_BASE_URL &&
    String(ENV.VITE_SUPER_ADMIN_API_BASE_URL)) ||
    (ENV.VITE_API_BASE_URL && String(ENV.VITE_API_BASE_URL)) ||
    "http://localhost:5000/api"
).replace(/\/+$/, "");

const DEFAULT_SUPER_ADMIN_MOUNT = String(
  (ENV.VITE_SUPER_ADMIN_MOUNT &&
    String(ENV.VITE_SUPER_ADMIN_MOUNT)) ||
    "/super-admin"
).replace(/^\/+|\/+$/g, "");

const DEFAULT_TIMEOUT_MS = 20_000;

/** Backend cap — MUST match validateSuperAdminCategoryInput.LIMITS.list.limit.max */
const BACKEND_LIMIT_MAX = 200;

/* ============================================================================
 * HELPERS
 * ==========================================================================*/

/**
 * Build the mount path that always starts with "/":
 *   pathFromMount("/super-admin")  → "/super-admin/categories"
 *   pathFromMount("super-admin")   → "/super-admin/categories"
 *   pathFromMount("/super-admin/") → "/super-admin/categories"
 *   pathFromMount("")              → "/categories"
 */
function pathFromMount(mount) {
  const clean = String(mount || "").replace(/^\/+|\/+$/g, "");
  return "/" + [clean, "categories"].filter(Boolean).join("/");
}

/**
 * Validates + normalises the id parameter.
 *
 * Category ids are UUID v4 (the model + routes both enforce this on the
 * server). Pre-checking locally avoids a wasted network round-trip on
 * obviously-bad ids like `"abc"` or `"123"`.
 */
function assertCategoryId(id) {
  const v = typeof id === "string" ? id.trim() : id;
  if (v === undefined || v === null || v === "") {
    throw new CategoryApiError("Category id is required.", {
      code: "CATEGORY_ID_REQUIRED",
    });
  }
  if (typeof v !== "string" || !UUID_V4_PATTERN.test(v)) {
    throw new CategoryApiError(
      "Category id must be a valid UUID v4.",
      { code: "CATEGORY_INVALID_ID" }
    );
  }
  return v;
}

function pruneParams(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) {
      if (v.length === 0) continue;
      out[k] = v.join(",");
    } else {
      out[k] = v;
    }
  }
  return out;
}

function parseHeadHeaders(headers = {}) {
  const get = (k) =>
    headers[k] !== undefined ? headers[k] : headers[String(k).toLowerCase()];
  const totalRaw = get("x-total-count");
  const total =
    totalRaw !== undefined && totalRaw !== null && totalRaw !== ""
      ? Number(totalRaw)
      : null;
  return {
    total: Number.isFinite(total) ? total : null,
    requestId: get("x-request-id") || null,
    raw: headers,
  };
}

function defaultGetAuthToken() {
  try {
    if (typeof window === "undefined") return null;

    const ls = window.localStorage;
    const ss = window.sessionStorage;

    const fromStorage = (s) =>
      s
        ? s.getItem("sjr_crownia_super_admin_token") ||
          s.getItem("superAdminAccessToken") ||
          s.getItem("superAdminToken") ||
          s.getItem("accessToken") ||
          null
        : null;

    return fromStorage(ls) || fromStorage(ss) || null;
  } catch {
    return null;
  }
}

function normalizeError(err) {
  if (axios.isCancel && axios.isCancel(err)) {
    return new CategoryApiError("Request was cancelled.", {
      code: "REQUEST_CANCELLED",
      cause: err,
    });
  }
  if (err && err.code === "ERR_CANCELED") {
    return new CategoryApiError("Request was cancelled.", {
      code: "REQUEST_CANCELLED",
      cause: err,
    });
  }
  if (err instanceof CategoryApiError) return err;

  const response = err && err.response;
  const status = response ? response.status : 0;
  const data = response ? response.data : null;

  const code =
    (data && (data.code || (data.error && data.error.code))) ||
    (status ? `HTTP_${status}` : "NETWORK_ERROR");

  const message =
    (data && (data.message || (data.error && data.error.message))) ||
    (err && err.message) ||
    "Request failed.";

  const details =
    (data && (data.details || (data.error && data.error.details))) || null;

  /* request_id: backend puts it in the JSON body, not a header. */
  const requestId =
    (data && data.request_id) ||
    (response &&
      response.headers &&
      (response.headers["x-request-id"] ||
        response.headers["X-Request-Id"])) ||
    null;

  if (status === 401) {
    notifyAuthInvalidated(code);
  }

  return new CategoryApiError(message, {
    status,
    code,
    details,
    requestId,
    cause: err,
  });
}

/**
 * True when `payload` is a FormData instance. Guarded against non-browser
 * environments where `FormData` is undefined.
 */
function isFormData(payload) {
  return (
    typeof FormData !== "undefined" && payload instanceof FormData
  );
}

function pickArray(res) {
  if (Array.isArray(res)) return res;
  if (!res || typeof res !== "object") return [];
  if (Array.isArray(res.data)) return res.data;
  if (Array.isArray(res.items)) return res.items;
  if (Array.isArray(res.results)) return res.results;
  if (Array.isArray(res.rows)) return res.rows;
  if (res.data && typeof res.data === "object") {
    if (Array.isArray(res.data.items)) return res.data.items;
    if (Array.isArray(res.data.results)) return res.data.results;
    if (Array.isArray(res.data.rows)) return res.data.rows;
    if (Array.isArray(res.data.docs)) return res.data.docs;
  }
  return [];
}

function pickTotal(res) {
  if (!res || typeof res !== "object") return null;
  const candidates = [
    res.total,
    res.count,
    res.pagination && res.pagination.total,
    res.meta && res.meta.total,
    res.data && res.data.total,
    res.data && res.data.pagination && res.data.pagination.total,
    res.data && res.data.meta && res.data.meta.total,
  ];
  for (const c of candidates) {
    if (typeof c === "number" && Number.isFinite(c)) return c;
    if (
      typeof c === "string" &&
      c.trim() !== "" &&
      !Number.isNaN(Number(c))
    ) {
      return Number(c);
    }
  }
  return null;
}

/* ============================================================================
 * RESPONSE UNWRAPPERS
 * ==========================================================================*/

/** Extract the `category` object from a body shaped `{ data: { category } }`. */
export function unwrapCategory(response) {
  return response?.data?.category ?? null;
}

/** Extract the array of categories from a body shaped `{ data: { items } }`. */
export function unwrapList(response) {
  return pickArray(response);
}

/**
 * Extract the stats counter object from a body shaped
 * `{ data: { total, active, inactive, locked, deleted, at } }`.
 *
 * NOTE: the backend nests the counters directly in `data`, NOT in
 * `data.stats`. This helper returns the correct object.
 */
export function unwrapStats(response) {
  return response?.data ?? null;
}

/* ============================================================================
 * FACTORY
 * ==========================================================================*/

export function createSuperAdminCategoryApi(options = {}) {
  const {
    http = axios,
    baseURL,
    superAdminMount = DEFAULT_SUPER_ADMIN_MOUNT,
    getAuthToken = defaultGetAuthToken,
    withCredentials = true,
    timeout = DEFAULT_TIMEOUT_MS,
  } = options;

  const resolvedBaseURL = (
    baseURL !== undefined ? String(baseURL) : DEFAULT_API_BASE_URL
  ).replace(/\/+$/, "");

  /* PATH always starts with "/"; axios.combineURLs handles the join. */
  const PATH = pathFromMount(superAdminMount);

  const absoluteBase = resolvedBaseURL + PATH;

  /* ------------------------------------------------------------------ */
  /* Low-level request                                                   */
  /* ------------------------------------------------------------------ */

  async function request(config) {
    let token = null;
    try {
      token =
        typeof getAuthToken === "function"
          ? await getAuthToken()
          : getAuthToken;
    } catch {
      // Continue without a token and let the API return its auth error.
    }

    const finalConfig = {
      baseURL: resolvedBaseURL,
      timeout,
      withCredentials,
      ...config,
      headers: {
        Accept: "application/json",
        ...(config.headers || {}),
      },
    };

    if (token) {
      finalConfig.headers.Authorization = `Bearer ${token}`;
    }

    try {
      return await http.request(finalConfig);
    } catch (err) {
      throw normalizeError(err);
    }
  }

  /* ------------------------------------------------------------------ */
  /* List + HEAD                                                         */
  /* ------------------------------------------------------------------ */

  /**
   * @param {object} params — see header docstring for accepted keys.
   * @param {{ signal?: AbortSignal }} [opts]
   * @returns {Promise<{ success, code, data: { items, total, page, limit } }>}
   */
  async function list(params = {}, { signal } = {}) {
    const res = await request({
      method: "GET",
      url: PATH,
      params: pruneParams(params),
      signal,
    });
    return res.data;
  }

  /**
   * HEAD /categories — returns `{ total, requestId, raw }`. The backend
   * does NOT set `X-Total-Count`, so `total` will always be `null`.
   * Use `list()` for totals.
   */
  async function head(params = {}, { signal } = {}) {
    const res = await request({
      method: "HEAD",
      url: PATH,
      params: pruneParams(params),
      signal,
    });
    return parseHeadHeaders(res.headers);
  }

  /* ------------------------------------------------------------------ */
  /* Single item                                                         */
  /* ------------------------------------------------------------------ */

  /** @returns {Promise<{ success, code, data: { category } }>} */
  async function getById(id, { signal } = {}) {
    const safeId = assertCategoryId(id);
    const res = await request({
      method: "GET",
      url: `${PATH}/${encodeURIComponent(safeId)}`,
      signal,
    });
    return res.data;
  }

  async function headById(id, { signal } = {}) {
    const safeId = assertCategoryId(id);
    const res = await request({
      method: "HEAD",
      url: `${PATH}/${encodeURIComponent(safeId)}`,
      signal,
    });
    return parseHeadHeaders(res.headers);
  }

  /* ------------------------------------------------------------------ */
  /* Create / Update / Replace                                           */
  /* ------------------------------------------------------------------ */

  /**
   * Build the axios `data` + `headers` pair for a create/update call.
   *
   * • `FormData` → pass through unmodified, no Content-Type (axios adds
   *   `multipart/form-data; boundary=…` automatically).
   * • Plain object or nullish → fall back to `{}` with JSON content-type.
   */
  function buildBodyConfig(payload) {
    if (isFormData(payload)) {
      return {
        data: payload,
        headers: {},
      };
    }
    return {
      data: payload ?? {},
      headers: { "Content-Type": "application/json" },
    };
  }

  /**
   * POST /categories — accepts JSON or `FormData`.
   *
   * @param {object|FormData} payload
   * @returns {Promise<{ success, code, message, data: { category } }>}
   */
  async function create(payload, { signal } = {}) {
    const body = buildBodyConfig(payload);
    const res = await request({
      method: "POST",
      url: PATH,
      data: body.data,
      headers: body.headers,
      signal,
    });
    return res.data;
  }

  /**
   * PATCH /categories/:id — accepts JSON or `FormData`.
   *
   * @param {string} id
   * @param {object|FormData} payload
   * @returns {Promise<{ success, code, message, data: { category } }>}
   */
  async function update(id, payload, { signal } = {}) {
    const safeId = assertCategoryId(id);
    const body = buildBodyConfig(payload);
    const res = await request({
      method: "PATCH",
      url: `${PATH}/${encodeURIComponent(safeId)}`,
      data: body.data,
      headers: body.headers,
      signal,
    });
    return res.data;
  }

  /**
   * PUT /categories/:id — alias of `update`. Accepts JSON or `FormData`.
   *
   * @returns same shape as update
   */
  async function replace(id, payload, { signal } = {}) {
    const safeId = assertCategoryId(id);
    const body = buildBodyConfig(payload);
    const res = await request({
      method: "PUT",
      url: `${PATH}/${encodeURIComponent(safeId)}`,
      data: body.data,
      headers: body.headers,
      signal,
    });
    return res.data;
  }

  /* ------------------------------------------------------------------ */
  /* Delete (soft)                                                       */
  /* ------------------------------------------------------------------ */

  /**
   * DELETE /categories/:id — the backend route mounts `requireJsonBody`,
   * so the request must carry `Content-Type: application/json` (with an
   * empty `{}` body). A body-less DELETE returns 415.
   *
   * @returns {Promise<{ success, code, message, data: { deleted_id, deleted_by, deleted_at } }>}
   */
  async function remove(id, { signal } = {}) {
    const safeId = assertCategoryId(id);
    const res = await request({
      method: "DELETE",
      url: `${PATH}/${encodeURIComponent(safeId)}`,
      data: {},
      headers: { "Content-Type": "application/json" },
      signal,
    });
    return res.data;
  }

  /* ------------------------------------------------------------------ */
  /* Admin action subresources (no body, no Content-Type)                */
  /* ------------------------------------------------------------------ */

  async function performAction(id, actionName, { signal } = {}) {
    const safeId = assertCategoryId(id);
    const res = await request({
      method: "POST",
      url: `${PATH}/${encodeURIComponent(safeId)}/${actionName}`,
      signal,
    });
    return res.data;
  }

  const restore = (id, opts) => performAction(id, "restore", opts);
  const lock = (id, opts) => performAction(id, "lock", opts);
  const unlock = (id, opts) => performAction(id, "unlock", opts);
  const activate = (id, opts) => performAction(id, "activate", opts);
  const deactivate = (id, opts) => performAction(id, "deactivate", opts);

  /* ------------------------------------------------------------------ */
  /* Hard-delete + Reorder + BulkRestore + Stats                         */
  /* ------------------------------------------------------------------ */

  /**
   * POST /categories/:id/hard-delete — requires `{ reason: "..." }`.
   * @returns {Promise<{ success, code, message, data: { deleted_id, deleted_by, reason, deleted_at } }>}
   */
  async function hardDelete(id, payload, { signal } = {}) {
    const safeId = assertCategoryId(id);
    const res = await request({
      method: "POST",
      url: `${PATH}/${encodeURIComponent(safeId)}/hard-delete`,
      data: payload ?? {},
      headers: { "Content-Type": "application/json" },
      signal,
    });
    return res.data;
  }

  /**
   * POST /categories/reorder — requires `{ order: [{ id, order }, …] }`.
   * @returns {Promise<{ success, code, message, data: { updated_count, updated_at } }>}
   */
  async function reorder(payload, { signal } = {}) {
    const res = await request({
      method: "POST",
      url: `${PATH}/reorder`,
      data: payload ?? {},
      headers: { "Content-Type": "application/json" },
      signal,
    });
    return res.data;
  }

  /**
   * POST /categories/bulk-restore — requires `{ ids: [uuid, …] }`.
   * Mounted only when the controller exports `bulkRestore`; calling it
   * against a backend without the method returns 404.
   *
   * @returns {Promise<{ success, code, message, data: { restored, failed, total } }>}
   */
  async function bulkRestore(payload, { signal } = {}) {
    const res = await request({
      method: "POST",
      url: `${PATH}/bulk-restore`,
      data: payload ?? {},
      headers: { "Content-Type": "application/json" },
      signal,
    });
    return res.data;
  }

  /**
   * GET /categories/stats — dashboard counters. Mounted only when the
   * controller exports `getStats`; calling it against a backend without
   * the method returns 404.
   *
   * @returns {Promise<{ success, code, data: { total, active, inactive, locked, deleted, at } }>}
   */
  async function stats({ signal } = {}) {
    const res = await request({
      method: "GET",
      url: `${PATH}/stats`,
      signal,
    });
    return res.data;
  }

  /* ------------------------------------------------------------------ */
  /* Paginator                                                           */
  /* ------------------------------------------------------------------ */

  async function listAll(
    params = {},
    { pageSize = 100, maxPages = 100, signal, onPage } = {}
  ) {
    /* Clamp so callers cannot trigger a 400 from validateListQuery. */
    const safePageSize = Math.min(
      Math.max(1, Number(pageSize) || 100),
      BACKEND_LIMIT_MAX
    );

    const out = [];
    let page = 1;

    while (page <= maxPages) {
      // eslint-disable-next-line no-await-in-loop
      const res = await list(
        { ...params, page, limit: safePageSize },
        { signal }
      );
      const items = pickArray(res);
      const total = pickTotal(res);

      if (typeof onPage === "function") {
        onPage({ page, items, total, response: res });
      }

      out.push(...items);

      if (items.length === 0) break;
      if (items.length < safePageSize) break;
      if (total !== null && out.length >= total) break;

      page += 1;
    }

    return out;
  }

  return Object.freeze({
    list,
    head,
    getById,
    headById,
    create,
    update,
    replace,
    remove,
    restore,
    lock,
    unlock,
    activate,
    deactivate,
    hardDelete,
    reorder,
    bulkRestore,
    stats,
    listAll,
    paths: Object.freeze({
      base: PATH,
      absoluteBase,
      byId: (id) =>
        `${PATH}/${encodeURIComponent(assertCategoryId(id))}`,
      byIdAction: (id, action) =>
        `${PATH}/${encodeURIComponent(assertCategoryId(id))}/${action}`,
      stats: `${PATH}/stats`,
      bulkRestore: `${PATH}/bulk-restore`,
      reorder: `${PATH}/reorder`,
    }),
    config: Object.freeze({
      transport: "axios",
      baseURL: resolvedBaseURL,
      mount: superAdminMount,
      path: PATH,
      absoluteBase,
      timeout,
      withCredentials,
    }),
  });
}

/* ============================================================================
 * DEFAULT INSTANCE + NAMED EXPORTS
 * ==========================================================================*/

const superAdminCategoryApi = createSuperAdminCategoryApi();

export default superAdminCategoryApi;

export const listCategories = superAdminCategoryApi.list;
export const headCategories = superAdminCategoryApi.head;
export const getCategory = superAdminCategoryApi.getById;
export const headCategory = superAdminCategoryApi.headById;
export const createCategory = superAdminCategoryApi.create;
export const updateCategory = superAdminCategoryApi.update;
export const replaceCategory = superAdminCategoryApi.replace;
export const removeCategory = superAdminCategoryApi.remove;
export const restoreCategory = superAdminCategoryApi.restore;
export const lockCategory = superAdminCategoryApi.lock;
export const unlockCategory = superAdminCategoryApi.unlock;
export const activateCategory = superAdminCategoryApi.activate;
export const deactivateCategory = superAdminCategoryApi.deactivate;
export const hardDeleteCategory = superAdminCategoryApi.hardDelete;
export const reorderCategories = superAdminCategoryApi.reorder;
export const bulkRestoreCategories = superAdminCategoryApi.bulkRestore;
export const getCategoryStats = superAdminCategoryApi.stats;
export const listAllCategories = superAdminCategoryApi.listAll;

/* ============================================================================
 * ERROR CODE REFERENCE — matches what the backend can actually emit
 * ==========================================================================*/

export const CATEGORY_API_ERROR_CODES = Object.freeze([
  /* Client-side */
  "CATEGORY_ID_REQUIRED",
  "CATEGORY_INVALID_ID",
  "REQUEST_CANCELLED",
  "NETWORK_ERROR",

  /* Auth (from authenticateSuperAdminJWT / requireSuperAdminRole) */
  "SUPER_ADMIN_NOT_AUTHENTICATED",
  "SUPER_ADMIN_FORBIDDEN",
  "SUPER_ADMIN_TOKEN_INVALID",
  "SUPER_ADMIN_TOKEN_EXPIRED",

  /* Rate limiter */
  "SUPER_ADMIN_RATE_LIMITED",
  "SUPER_ADMIN_RATE_LIMITED_UNKNOWN_IP",

  /* Transport */
  "SUPER_ADMIN_UNSUPPORTED_MEDIA_TYPE",
  "PAYLOAD_TOO_LARGE",
  "INVALID_JSON",
  "METHOD_NOT_ALLOWED",

  /* Validation */
  "CATEGORY_INVALID_INPUT",
  "CATEGORY_INVALID_QUERY",
  "CATEGORY_INVALID_ACTION",
  "CATEGORY_INVALID_LEVEL",
  "CATEGORY_INVALID_PARENT",

  /* Image upload */
  "CATEGORY_IMAGE_TOO_LARGE",
  "CATEGORY_IMAGE_INVALID",
  "CATEGORY_IMAGE_TYPE_NOT_ALLOWED",
  "CATEGORY_IMAGE_FORMAT_INVALID",
  "CATEGORY_IMAGE_DATA_INVALID",
  "CATEGORY_IMAGE_DIMENSIONS_INVALID",
  "CATEGORY_IMAGE_DIMENSIONS_TOO_LARGE",
  "CATEGORY_IMAGE_OUTPUT_TOO_LARGE",
  "CATEGORY_IMAGE_PROCESSING_FAILED",
  "CATEGORY_IMAGE_SAVE_FAILED",

  /* Not found */
  "CATEGORY_NOT_FOUND",
  "CATEGORY_PARENT_NOT_FOUND",
  "CATEGORY_PARENT_MISSING",
  "CATEGORY_PARENT_DELETED",

  /* State conflicts */
  "CATEGORY_LOCKED",
  "CATEGORY_NOT_LOCKED",
  "CATEGORY_ALREADY_LOCKED",
  "CATEGORY_ALREADY_ACTIVE",
  "CATEGORY_ALREADY_INACTIVE",
  "CATEGORY_NOT_DELETED",
  "CATEGORY_DUPLICATE",
  "CATEGORY_HAS_CHILDREN",
  "CATEGORY_HAS_PRODUCTS",

  /* Hierarchy / cascade */
  "CATEGORY_CIRCULAR_HIERARCHY",
  "CATEGORY_MAX_DEPTH_EXCEEDED",
  "CATEGORY_CASCADE_TOO_LARGE",
  "CATEGORY_REORDER_MIXED_PARENTS",

  /* Order column */
  "CATEGORY_ORDER_COLUMN_MISSING",
  "CATEGORY_ORDER_EXHAUSTED",

  /* Service */
  "CATEGORY_SERVICE_UNAVAILABLE",
  "CATEGORY_DATABASE_ERROR",
  "CATEGORY_UNKNOWN_ERROR",
]);