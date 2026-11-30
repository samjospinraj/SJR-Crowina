"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN CATEGORY API — FRONTEND FACADE (axios)

   FILE:
   src/api/admin/adminCategoryApi.js

   MIRRORS BACKEND (adminCategoryRoutes.js round 4 +
   adminCategoryController.js round 6):

   GET     {base}/admin/categories                list
   HEAD    {base}/admin/categories                head
   POST    {base}/admin/categories                create (JSON or multipart)
   POST    {base}/admin/categories/reorder        reorder  (JSON body)
   POST    {base}/admin/categories/bulk-restore   bulkRestore (JSON body)
   GET     {base}/admin/categories/deleted        getDeletedCategories
   HEAD    {base}/admin/categories/deleted        headDeletedCategories
   GET     {base}/admin/categories/stats          stats
   HEAD    {base}/admin/categories/stats          headStats
   GET     {base}/admin/categories/:id            getOne
   HEAD    {base}/admin/categories/:id            headById
   PATCH   {base}/admin/categories/:id            update   (JSON or multipart)
   PUT     {base}/admin/categories/:id            replace  (JSON or multipart)
   DELETE  {base}/admin/categories/:id            remove   (no body)
   POST    {base}/admin/categories/:id/restore    restore  (no body)
   POST    {base}/admin/categories/:id/lock       lock     (no body)
   POST    {base}/admin/categories/:id/unlock     unlock   (no body)
   POST    {base}/admin/categories/:id/activate   activate (no body)
   POST    {base}/admin/categories/:id/deactivate deactivate (no body)
   DELETE  {base}/admin/categories/:id/hard       hardDelete (JSON body optional)

   FIXES IN THIS REVISION (round 3)
   ---------------------------------------------------------
   • 🔴 FIX (Spread syntax error): `listAll` and `listAllDeleted`
     now correctly destructure the `{ items, meta }` object
     returned by `list()` and `getDeletedCategories()` instead of
     trying to spread an object into an array.
========================================================= */

import axios from "axios";
import {
    cleanQuery,
    normalizeList,
    seg,
    fetchAllPages,
} from "./adminApiUtils.js";

/* ============================================================================
   CONSTANTS
   ==========================================================================*/

const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DEFAULT_TIMEOUT_MS = 20_000;
const ADMIN_SESSION_EXPIRED_EVENT = "sjr:admin-session-expired";

/** MUST match validateAdminCategoryInput.LIMITS.list.limit.max */
const BACKEND_LIMIT_MAX = 200;

/* ============================================================================
   ERROR TYPE
   ==========================================================================*/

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
   ENV + DEFAULTS
   ==========================================================================*/

const ENV =
    (typeof import.meta !== "undefined" && import.meta.env) || {};

const DEFAULT_API_BASE_URL = String(
    (ENV.VITE_ADMIN_API_BASE_URL &&
        String(ENV.VITE_ADMIN_API_BASE_URL)) ||
        (ENV.VITE_API_BASE_URL && String(ENV.VITE_API_BASE_URL)) ||
        "http://localhost:5000/api"
).replace(/\/+$/, "");

const DEFAULT_ADMIN_MOUNT = String(
    (ENV.VITE_ADMIN_MOUNT && String(ENV.VITE_ADMIN_MOUNT)) ||
        "/admin"
).replace(/^\/+|\/+$/g, "");

/* ============================================================================
   HELPERS
   ==========================================================================*/

function pathFromMount(mount) {
    const clean = String(mount || "").replace(/^\/+|\/+$/g, "");
    return "/" + [clean, "categories"].filter(Boolean).join("/");
}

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
        headers[k] !== undefined
            ? headers[k]
            : headers[String(k).toLowerCase()];
    const totalRaw = get("x-total-count");
    const total =
        totalRaw !== undefined &&
        totalRaw !== null &&
        totalRaw !== ""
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

        const keys = [
            "sjr_crownia_admin_token",
            "adminAccessToken",
            "adminToken",
            "accessToken",
            "access_token",
            "authToken",
            "jwt",
            "token",
        ];

        for (const key of keys) {
            try {
                const v = ls && ls.getItem(key);
                if (v) return v;
            } catch {
                /* private mode */
            }
            try {
                const v = ss && ss.getItem(key);
                if (v) return v;
            } catch {
                /* private mode */
            }
        }
        return null;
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
        (data && (data.details || (data.error && data.error.details))) ||
        null;

    /* backend puts request_id in the JSON body */
    const requestId =
        (data && data.request_id) ||
        (response &&
            response.headers &&
            (response.headers["x-request-id"] ||
                response.headers["X-Request-Id"])) ||
        null;

    return new CategoryApiError(message, {
        status,
        code,
        details,
        requestId,
        cause: err,
    });
}

function dispatchSessionExpired(endpoint, error) {
    if (
        typeof window === "undefined" ||
        typeof window.dispatchEvent !== "function"
    ) {
        return;
    }

    try {
        window.dispatchEvent(
            new CustomEvent(ADMIN_SESSION_EXPIRED_EVENT, {
                detail: {
                    endpoint,
                    code: error.code || "ADMIN_TOKEN_EXPIRED",
                    status: 401,
                    ts: Date.now(),
                },
            })
        );
    } catch {
        /* Browser event dispatch is best-effort. */
    }
}

function isFormData(payload) {
    return (
        typeof FormData !== "undefined" &&
        payload instanceof FormData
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

/* ============================================================================
   RESPONSE UNWRAPPERS
   ==========================================================================*/

/** Extract `category` from `{ data: { category } }`. */
export function unwrapCategory(response) {
    return response?.data?.category ?? null;
}

/** Extract the items array from `{ data: { items } }`. */
export function unwrapList(response) {
    return pickArray(response);
}

/** Extract the stats counter object. */
export function unwrapStats(response) {
    return response?.data ?? null;
}

/* ============================================================================
   FACTORY
   ==========================================================================*/

export function createAdminCategoryApi(options = {}) {
    const {
        http = axios,
        baseURL,
        adminMount = DEFAULT_ADMIN_MOUNT,
        getAuthToken = defaultGetAuthToken,
        withCredentials = true,
        timeout = DEFAULT_TIMEOUT_MS,
    } = options;

    const resolvedBaseURL = (
        baseURL !== undefined ? String(baseURL) : DEFAULT_API_BASE_URL
    ).replace(/\/+$/, "");

    const PATH = pathFromMount(adminMount);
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
            token = null;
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
            const normalized = normalizeError(err);
            if (normalized.status === 401 && token) {
                dispatchSessionExpired(config.url || PATH, normalized);
            }
            throw normalized;
        }
    }

    /* ------------------------------------------------------------------ */
    /* List + HEAD                                                         */
    /* ------------------------------------------------------------------ */

    async function list(query, options = {}) {
        const q = cleanQuery(query);
        const { signal } = options || {};

        const res = await request({
            method: "GET",
            url: PATH,
            params: pruneParams(q),
            signal,
        });

        return normalizeList(res.data);
    }

    async function head(query, options = {}) {
        const q = cleanQuery(query);
        const { signal } = options || {};

        const res = await request({
            method: "HEAD",
            url: PATH,
            params: pruneParams(q),
            signal,
        });

        return parseHeadHeaders(res.headers);
    }

    /* ------------------------------------------------------------------ */
    /* Deleted listing                                                     */
    /* ------------------------------------------------------------------ */

    async function getDeletedCategories(query, options = {}) {
        const q = cleanQuery(query);
        const { signal } = options || {};

        const res = await request({
            method: "GET",
            url: `${PATH}/deleted`,
            params: pruneParams(q),
            signal,
        });

        return normalizeList(res.data);
    }

    async function headDeletedCategories(query, options = {}) {
        const q = cleanQuery(query);
        const { signal } = options || {};

        const res = await request({
            method: "HEAD",
            url: `${PATH}/deleted`,
            params: pruneParams(q),
            signal,
        });

        return parseHeadHeaders(res.headers);
    }

    /* ------------------------------------------------------------------ */
    /* Stats                                                               */
    /* ------------------------------------------------------------------ */

    async function stats({ signal } = {}) {
        const res = await request({
            method: "GET",
            url: `${PATH}/stats`,
            signal,
        });
        return res.data;
    }

    async function headStats({ signal } = {}) {
        const res = await request({
            method: "HEAD",
            url: `${PATH}/stats`,
            signal,
        });
        return parseHeadHeaders(res.headers);
    }

    /* ------------------------------------------------------------------ */
    /* Single item                                                         */
    /* ------------------------------------------------------------------ */

    async function getOne(id, { signal } = {}) {
        const safeId = assertCategoryId(id);
        const res = await request({
            method: "GET",
            url: `${PATH}/${seg(safeId)}`,
            signal,
        });
        return res.data;
    }

    async function headById(id, { signal } = {}) {
        const safeId = assertCategoryId(id);
        const res = await request({
            method: "HEAD",
            url: `${PATH}/${seg(safeId)}`,
            signal,
        });
        return parseHeadHeaders(res.headers);
    }

    /* ------------------------------------------------------------------ */
    /* Create / Update / Replace                                           */
    /* ------------------------------------------------------------------ */

    function buildBodyConfig(payload) {
        if (isFormData(payload)) {
            return { data: payload, headers: {} };
        }
        return {
            data: payload ?? {},
            headers: { "Content-Type": "application/json" },
        };
    }

    async function create(payload, { signal } = {}) {
        const body = buildBodyConfig(payload);
        const res = await request({
            method: "POST",
            url: PATH,
            ...body,
            signal,
        });
        return res.data;
    }

    async function update(id, payload, { signal } = {}) {
        const safeId = assertCategoryId(id);
        const body = buildBodyConfig(payload);
        const res = await request({
            method: "PATCH",
            url: `${PATH}/${seg(safeId)}`,
            ...body,
            signal,
        });
        return res.data;
    }

    async function replace(id, payload, { signal } = {}) {
        const safeId = assertCategoryId(id);
        const body = buildBodyConfig(payload);
        const res = await request({
            method: "PUT",
            url: `${PATH}/${seg(safeId)}`,
            ...body,
            signal,
        });
        return res.data;
    }

    /* ------------------------------------------------------------------ */
    /* Delete (soft)                                                       */
    /* ------------------------------------------------------------------ */

    async function remove(id, { signal } = {}) {
        const safeId = assertCategoryId(id);
        const res = await request({
            method: "DELETE",
            url: `${PATH}/${seg(safeId)}`,
            signal,
        });
        return res.data;
    }

    /* ------------------------------------------------------------------ */
    /* No-body action subresources                                         */
    /* ------------------------------------------------------------------ */

    async function performAction(id, actionName, { signal } = {}) {
        const safeId = assertCategoryId(id);
        const res = await request({
            method: "POST",
            url: `${PATH}/${seg(safeId)}/${actionName}`,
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
    /* Hard-delete + Reorder + BulkRestore                                 */
    /* ------------------------------------------------------------------ */

    async function hardDelete(id, payload = {}, { signal } = {}) {
        const safeId = assertCategoryId(id);
        const res = await request({
            method: "DELETE",
            url: `${PATH}/${seg(safeId)}/hard`,
            data: payload ?? {},
            headers: { "Content-Type": "application/json" },
            signal,
        });
        return res.data;
    }

    async function reorder(payload = {}, { signal } = {}) {
        const res = await request({
            method: "POST",
            url: `${PATH}/reorder`,
            data: payload ?? {},
            headers: { "Content-Type": "application/json" },
            signal,
        });
        return res.data;
    }

    async function bulkRestore(payload = {}, { signal } = {}) {
        const res = await request({
            method: "POST",
            url: `${PATH}/bulk-restore`,
            data: payload ?? {},
            headers: { "Content-Type": "application/json" },
            signal,
        });
        return res.data;
    }

    /* ------------------------------------------------------------------ */
    /* Paginators                                                          */
    /* ------------------------------------------------------------------ */

    async function listAll(
        query = {},
        { pageSize = 100, maxPages = 100, signal, onPage } = {}
    ) {
        const safePageSize = Math.min(
            Math.max(1, Number(pageSize) || 100),
            BACKEND_LIMIT_MAX
        );

        const out = [];
        let page = 1;

        while (page <= maxPages) {
            if (signal && signal.aborted) break;

            // eslint-disable-next-line no-await-in-loop
            const result = await list(
                { ...query, page, limit: safePageSize },
                { signal }
            );

            /* 🔴 FIX: `list` returns { items, meta }, not an array. */
            const items = Array.isArray(result)
                ? result
                : result && Array.isArray(result.items)
                ? result.items
                : [];
            const meta =
                result && typeof result === "object" && result.meta
                    ? result.meta
                    : {};

            if (typeof onPage === "function") {
                onPage({ page, items, meta });
            }

            out.push(...items);

            if (items.length === 0) break;
            if (items.length < safePageSize) break;

            const total = Number(meta?.total);
            if (Number.isFinite(total) && out.length >= total) break;

            page += 1;
        }

        return out;
    }

    async function listAllDeleted(
        query = {},
        { pageSize = 100, maxPages = 100, signal, onPage } = {}
    ) {
        const safePageSize = Math.min(
            Math.max(1, Number(pageSize) || 100),
            BACKEND_LIMIT_MAX
        );

        const out = [];
        let page = 1;

        while (page <= maxPages) {
            if (signal && signal.aborted) break;

            // eslint-disable-next-line no-await-in-loop
            const result = await getDeletedCategories(
                { ...query, page, limit: safePageSize },
                { signal }
            );

            /* 🔴 FIX: `getDeletedCategories` returns { items, meta }. */
            const items = Array.isArray(result)
                ? result
                : result && Array.isArray(result.items)
                ? result.items
                : [];
            const meta =
                result && typeof result === "object" && result.meta
                    ? result.meta
                    : {};

            if (typeof onPage === "function") {
                onPage({ page, items, meta });
            }

            out.push(...items);

            if (items.length === 0) break;
            if (items.length < safePageSize) break;

            const total = Number(meta?.total);
            if (Number.isFinite(total) && out.length >= total) break;

            page += 1;
        }

        return out;
    }

    /* ------------------------------------------------------------------ */
    /* Tree builder                                                        */
    /* ------------------------------------------------------------------ */

    function buildTree(items) {
        const list = Array.isArray(items) ? items : [];
        const byId = new Map();
        const roots = [];

        const parentOf = (item) =>
            item.parentId ?? item.parent_id ?? null;

        for (const item of list) {
            byId.set(String(item.id), { ...item, children: [] });
        }

        for (const item of list) {
            const node = byId.get(String(item.id));
            const parent = parentOf(item);

            if (
                parent !== null &&
                parent !== undefined &&
                byId.has(String(parent))
            ) {
                byId.get(String(parent)).children.push(node);
            } else {
                roots.push(node);
            }
        }

        return roots;
    }

    /* ------------------------------------------------------------------ */
    /* Return                                                              */
    /* ------------------------------------------------------------------ */

    const methods = Object.freeze({
        list,
        head,
        getOne,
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
        headStats,

        getDeletedCategories,
        headDeletedCategories,

        listAll,
        listAllDeleted,
        buildTree,
    });

    return Object.freeze({
        ...methods,
        categories: methods,

        paths: Object.freeze({
            base: PATH,
            absoluteBase,
            byId: (id) => `${PATH}/${seg(assertCategoryId(id))}`,
            byIdAction: (id, action) =>
                `${PATH}/${seg(assertCategoryId(id))}/${action}`,
            hardDelete: (id) =>
                `${PATH}/${seg(assertCategoryId(id))}/hard`,
            stats: `${PATH}/stats`,
            deleted: `${PATH}/deleted`,
            bulkRestore: `${PATH}/bulk-restore`,
            reorder: `${PATH}/reorder`,
        }),

        config: Object.freeze({
            transport: "axios",
            baseURL: resolvedBaseURL,
            mount: adminMount,
            path: PATH,
            absoluteBase,
            timeout,
            withCredentials,
        }),
    });
}

/* ============================================================================
   DEFAULT INSTANCE + NAMED EXPORTS
   ==========================================================================*/

const adminCategoryApi = createAdminCategoryApi();

export default adminCategoryApi;

/** Backwards-compatible alias for `adminCategoryApi`. */
export const categoryApi = adminCategoryApi;

/* Re-export utilities so existing `import { cleanQuery, normalizeList }`
   call sites keep working. */
export { cleanQuery, normalizeList };

/* ---- Named method exports ---------------------------------------------- */

export const listCategories = adminCategoryApi.list;
export const headCategories = adminCategoryApi.head;
export const getCategory = adminCategoryApi.getOne;
export const headCategory = adminCategoryApi.headById;
export const createCategory = adminCategoryApi.create;
export const updateCategory = adminCategoryApi.update;
export const replaceCategory = adminCategoryApi.replace;
export const removeCategory = adminCategoryApi.remove;
export const restoreCategory = adminCategoryApi.restore;
export const lockCategory = adminCategoryApi.lock;
export const unlockCategory = adminCategoryApi.unlock;
export const activateCategory = adminCategoryApi.activate;
export const deactivateCategory = adminCategoryApi.deactivate;
export const hardDeleteCategory = adminCategoryApi.hardDelete;
export const reorderCategories = adminCategoryApi.reorder;
export const bulkRestoreCategories = adminCategoryApi.bulkRestore;
export const getCategoryStats = adminCategoryApi.stats;
export const headCategoryStats = adminCategoryApi.headStats;
export const listDeletedCategories = adminCategoryApi.getDeletedCategories;
export const headDeletedCategories = adminCategoryApi.headDeletedCategories;
export const listAllCategories = adminCategoryApi.listAll;
export const listAllDeletedCategories = adminCategoryApi.listAllDeleted;
export const buildCategoryTree = adminCategoryApi.buildTree;