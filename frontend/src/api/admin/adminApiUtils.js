"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN API — SHARED UTILITIES (axios-backed)

   FILE:
   src/api/admin/adminApiUtils.js

   WHAT THIS FILE DOES
   ---------------------------------------------------------
   Pure helpers + optional axios plumbing that every admin
   facade can share.

   • Pure: cleanQuery, seg, buildReasonBody, unwrapEnvelope,
     normalizeList, normalizeOne, fetchAllPages, runBulk,
     IS_PROD  ← unchanged behaviour, backward-compatible.

   • Axios-backed (new in round 2):
       createAdminAxiosClient(options)
         → returns { instance, request, get, post, put,
                     patch, delete, head, config } with:
             – env-derived baseURL
             – bearer-token injection
             – X-Request-Id
             – response interceptor that unwraps
               `{ success, code, data }` → `data`
             – error interceptor that normalises to
               AdminApiError (code, status, request_id,
               details, cause)

       paginateAll(client, path, query, options)
         → walks every page of a list endpoint, returns
           `{ items: [...], meta }`. Handles BOTH return
           shapes a list method might emit: a raw array
           (legacy) or `{ items, meta }` (from
           normalizeList). **This is the function that
           prevents the blank-categories bug** — the old
           adminCategoryApi.listAll() spread `{ items, meta }`
           as if it were an array.

       runBulkAxios(client, ids, mutate, options)
         → bounded-concurrency batch executor with optional
           abort; returns [{ id, ok, data|error }].

   FIXES IN THIS REVISION (round 2)
   ---------------------------------------------------------
   • 🆕 createAdminAxiosClient() — shared client factory.
   • 🆕 AdminApiError + isAdminApiError — consistent error
     type across the admin API.
   • 🆕 paginateAll() — axios-aware paginator that
     correctly handles `{ items, meta }` returns.
   • 🆕 runBulkAxios() — concurrency-limited batch executor.
   • 🔴 FIX fetchAllPages() — now tolerates BOTH a raw
     array AND `{ items, meta }` from listFn (the
     previous version crashed with `.push(...undefined)`
     when given the wrapper).
   • 🟡 cleanQuery() — accepts Date / URLSearchParams
     values (Date → ISO string, URLSearchParams → string).
   • 🟡 seg() — throws a typed error on null/undefined
     (previously produced the literal string "undefined").
   • 🟡 IS_PROD — falls back to process.env.NODE_ENV when
     import.meta is unavailable (Jest / Node scripts).

   PRESERVED FROM ROUND 1
   ---------------------------------------------------------
   Every public export keeps its name and its previous
   behaviour. Existing callers need no changes.
========================================================= */

import axios from "axios";

/* =========================================================
   ENV
========================================================= */

const ENV =
    (typeof import.meta !== "undefined" && import.meta.env) || {};

const DEFAULT_BASE_URL = String(
    (ENV.VITE_ADMIN_API_BASE_URL && String(ENV.VITE_ADMIN_API_BASE_URL)) ||
        (ENV.VITE_API_BASE_URL && String(ENV.VITE_API_BASE_URL)) ||
        "http://localhost:5000/api"
).replace(/\/+$/, "");

export const IS_PROD = (() => {
    try {
        if (typeof import.meta !== "undefined" && import.meta?.env) {
            return import.meta.env.PROD === true;
        }
    } catch {
        /* ignore */
    }
    try {
        if (typeof process !== "undefined" && process?.env) {
            return process.env.NODE_ENV === "production";
        }
    } catch {
        /* ignore */
    }
    return false;
})();

/* =========================================================
   ERROR TYPE
========================================================= */

export class AdminApiError extends Error {
    constructor(message, opts = {}) {
        super(message);
        this.name = "AdminApiError";
        this.status = opts.status ?? 0;
        this.code = opts.code ?? "ADMIN_API_ERROR";
        this.details = opts.details ?? null;
        this.requestId = opts.requestId ?? null;
        if (opts.cause) this.cause = opts.cause;
    }
}

export function isAdminApiError(err) {
    return err instanceof AdminApiError;
}

/* =========================================================
   QUERY SANITIZER
========================================================= */

export function cleanQuery(query) {
    if (!query || typeof query !== "object") return undefined;
    const out = {};
    for (const [key, value] of Object.entries(query)) {
        if (value === undefined || value === null || value === "") continue;
        if (Array.isArray(value) && value.length === 0) continue;

        if (value instanceof Date) {
            if (!Number.isNaN(value.getTime())) out[key] = value.toISOString();
            continue;
        }
        if (
            typeof URLSearchParams !== "undefined" &&
            value instanceof URLSearchParams
        ) {
            out[key] = value.toString();
            continue;
        }
        out[key] = value;
    }
    return Object.keys(out).length ? out : undefined;
}

/* =========================================================
   ENVELOPE / LIST / ONE NORMALIZATION
========================================================= */

export function unwrapEnvelope(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return body;

    if ("items" in body || "results" in body || "rows" in body) return body;

    if (
        "data" in body &&
        body.data !== null &&
        typeof body.data === "object"
    ) {
        return body.data;
    }
    return body;
}

/**
 * Normalises ANY of these shapes:
 *
 *   • []                                                   (bare array)
 *   • { items: [...] }                                     (single level)
 *   • { items: [...], total, page, limit }                 (paginated)
 *   • { data: { items: [...], total, page, limit } }       (envelope)
 *   • { success, code, data: { items: [...] } }            (full envelope)
 *   • { items: [...], meta: { total, page, limit } }       (meta object)
 *
 * → { items: [...], meta: { total, page, limit, pages } }
 */
export function normalizeList(raw) {
    if (raw === null || raw === undefined) {
        return {
            items: [],
            meta: { total: 0, page: 1, limit: 20, pages: 1 },
        };
    }

    if (Array.isArray(raw)) {
        return {
            items: raw,
            meta: { total: raw.length, page: 1, limit: raw.length, pages: 1 },
        };
    }

    if (typeof raw !== "object") {
        return {
            items: [],
            meta: { total: 0, page: 1, limit: 20, pages: 1 },
        };
    }

    const data = unwrapEnvelope(raw);

    if (Array.isArray(data)) {
        return {
            items: data,
            meta: { total: data.length, page: 1, limit: data.length, pages: 1 },
        };
    }

    if (data && typeof data === "object") {
        const items = Array.isArray(data.items)
            ? data.items
            : Array.isArray(data.results)
            ? data.results
            : Array.isArray(data.rows)
            ? data.rows
            : [];

        const base =
            data.meta && typeof data.meta === "object"
                ? data.meta
                : {
                      total: data.total,
                      page: data.page,
                      limit: data.limit,
                      pages: data.pages,
                  };

        const total = Number.isFinite(Number(base.total))
            ? Number(base.total)
            : items.length;
        const limit = Number(base.limit) > 0 ? Number(base.limit) : 20;
        const page = Number(base.page) > 0 ? Number(base.page) : 1;
        const pages =
            Number(base.pages) > 0
                ? Number(base.pages)
                : Math.max(1, Math.ceil(total / limit));

        return { items, meta: { ...base, total, limit, page, pages } };
    }

    return {
        items: [],
        meta: { total: 0, page: 1, limit: 20, pages: 1 },
    };
}

export function normalizeOne(raw, key) {
    const data = unwrapEnvelope(raw);
    if (key && data && typeof data === "object" && data[key]) {
        return data[key];
    }
    return data ?? null;
}

/* =========================================================
   PATH SEGMENT ENCODER
========================================================= */

export function seg(value) {
    if (value === null || value === undefined) {
        throw new TypeError(
            `[adminApiUtils.seg] Cannot encode null/undefined path segment.`
        );
    }
    return encodeURIComponent(String(value));
}

/* =========================================================
   REASON BODY BUILDER (0..500 chars)
========================================================= */

export function buildReasonBody(reason) {
    if (typeof reason === "string") {
        const trimmed = reason.trim();
        if (trimmed.length > 0) return { reason: trimmed.slice(0, 500) };
    }
    return {};
}

/* =========================================================
   PAGING HELPER (transport-agnostic)
   ---------------------------------------------------------
   🔴 FIX: listFn may return EITHER a raw array OR
   `{ items, meta }`. Both are now accepted.
========================================================= */

export async function fetchAllPages(listFn, query, options = {}) {
    if (typeof listFn !== "function") {
        throw new TypeError(
            "[adminApiUtils.fetchAllPages] listFn must be a function."
        );
    }

    const { maxPages = 20, pageSize = 100, signal } = options || {};
    const baseQuery = cleanQuery(query) || {};

    const toShape = (raw) => {
        if (Array.isArray(raw)) {
            return {
                items: raw,
                meta: {
                    total: raw.length,
                    page: 1,
                    limit: raw.length,
                    pages: 1,
                },
            };
        }
        if (raw && typeof raw === "object" && Array.isArray(raw.items)) {
            const meta =
                raw.meta && typeof raw.meta === "object" ? { ...raw.meta } : {};
            if (meta.total === undefined) meta.total = raw.items.length;
            if (meta.page === undefined) meta.page = 1;
            if (meta.limit === undefined) meta.limit = raw.items.length || 1;
            if (meta.pages === undefined) {
                meta.pages = Math.max(
                    1,
                    Math.ceil(meta.total / Math.max(1, meta.limit))
                );
            }
            return { items: raw.items, meta };
        }
        // Full envelope or unknown shape → normalise it.
        return normalizeList(raw);
    };

    const first = toShape(
        await listFn(
            { ...baseQuery, page: 1, limit: pageSize },
            { signal }
        )
    );

    const items = [...first.items];
    const meta = { ...first.meta };

    const totalPages = Number.isFinite(Number(meta.pages))
        ? Number(meta.pages)
        : Number.isFinite(Number(meta.total)) && pageSize > 0
        ? Math.ceil(Number(meta.total) / pageSize)
        : 1;

    const lastPage = Math.min(totalPages, maxPages);

    for (let page = 2; page <= lastPage; page += 1) {
        if (signal && signal.aborted) break;
        // eslint-disable-next-line no-await-in-loop
        const next = toShape(
            await listFn(
                { ...baseQuery, page, limit: pageSize },
                { signal }
            )
        );
        if (!next.items.length) break;
        items.push(...next.items);
    }

    return { items, meta: { ...meta, fetchedPages: lastPage } };
}

/* =========================================================
   BULK HELPER (transport-agnostic)
========================================================= */

export async function runBulk(ids, mutate) {
    const list = Array.isArray(ids) ? ids : [];
    const settled = await Promise.allSettled(list.map((id) => mutate(id)));
    return settled.map((entry, index) => {
        const id = list[index];
        return entry.status === "fulfilled"
            ? { id, ok: true, data: entry.value }
            : { id, ok: false, error: entry.reason };
    });
}

/* =========================================================
   🆕 AXIOS CLIENT FACTORY
========================================================= */

const DEFAULT_TOKEN_KEYS = [
    "sjr_crownia_admin_token",
    "adminAccessToken",
    "adminToken",
    "accessToken",
    "access_token",
    "authToken",
    "jwt",
    "token",
];

function defaultGetAuthToken() {
    try {
        if (typeof window === "undefined") return null;
        const ls = window.localStorage;
        const ss = window.sessionStorage;
        for (const key of DEFAULT_TOKEN_KEYS) {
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
    } catch {
        /* no window */
    }
    return null;
}

function normalizeAxiosError(err) {
    if (axios.isCancel && axios.isCancel(err)) {
        return new AdminApiError("Request was cancelled.", {
            code: "REQUEST_CANCELLED",
            cause: err,
        });
    }
    if (err && err.code === "ERR_CANCELED") {
        return new AdminApiError("Request was cancelled.", {
            code: "REQUEST_CANCELLED",
            cause: err,
        });
    }
    if (err instanceof AdminApiError) return err;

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

    const requestId =
        (data && data.request_id) ||
        (response &&
            response.headers &&
            (response.headers["x-request-id"] ||
                response.headers["X-Request-Id"])) ||
        null;

    return new AdminApiError(message, {
        status,
        code,
        details,
        requestId,
        cause: err,
    });
}

/**
 * Create a configured axios client.
 *
 * @param {{
 *   baseURL?: string,
 *   timeout?: number,
 *   withCredentials?: boolean,
 *   getAuthToken?: () => string|null|Promise<string|null>,
 *   unwrapEnvelope?: boolean,
 *   onRequest?: (config) => void|Promise<void>,
 *   onResponse?: (response) => any,
 *   onError?: (error) => any,
 * }} [options]
 */
export function createAdminAxiosClient(options = {}) {
    const {
        baseURL,
        timeout = 20_000,
        withCredentials = true,
        getAuthToken = defaultGetAuthToken,
        unwrapEnvelope: unwrapOnSuccess = true,
        onRequest,
        onResponse,
        onError,
    } = options || {};

    const resolvedBaseURL = (
        baseURL !== undefined ? String(baseURL) : DEFAULT_BASE_URL
    ).replace(/\/+$/, "");

    const instance = axios.create({
        baseURL: resolvedBaseURL,
        timeout,
        withCredentials,
    });

    /* -------- Request interceptor -------- */
    instance.interceptors.request.use(
        async (config) => {
            let token = null;
            try {
                token =
                    typeof getAuthToken === "function"
                        ? await getAuthToken()
                        : getAuthToken;
            } catch {
                token = null;
            }

            config.headers = config.headers || {};
            config.headers.Accept =
                config.headers.Accept || "application/json";

            if (token) {
                config.headers.Authorization = `Bearer ${token}`;
            }
            if (!config.headers["X-Request-Id"]) {
                config.headers["X-Request-Id"] = `req_${Date.now()}_${Math.random()
                    .toString(36)
                    .slice(2, 8)}`;
            }

            if (typeof onRequest === "function") {
                await onRequest(config);
            }
            return config;
        },
        (err) => Promise.reject(normalizeAxiosError(err))
    );

    /* -------- Response interceptor -------- */
    instance.interceptors.response.use(
        (response) => {
            if (typeof onResponse === "function") {
                const replaced = onResponse(response);
                if (replaced && typeof replaced === "object") {
                    response = replaced;
                }
            }

            if (
                unwrapOnSuccess &&
                response.data &&
                typeof response.data === "object" &&
                !Array.isArray(response.data) &&
                "success" in response.data &&
                "data" in response.data
            ) {
                /* Unwrap the envelope but keep the request_id available. */
                const body = response.data;
                response.data =
                    body.data !== undefined ? body.data : body;
                if (body.request_id) {
                    response.requestId = body.request_id;
                }
            }

            return response;
        },
        async (error) => {
            if (typeof onError === "function") {
                try {
                    const handled = await onError(error);
                    if (handled) return handled;
                } catch {
                    /* fall through */
                }
            }
            throw normalizeAxiosError(error);
        }
    );

    return Object.freeze({
        instance,
        request: (config) => instance.request(config),
        get: (url, config) => instance.get(url, config),
        post: (url, data, config) => instance.post(url, data, config),
        put: (url, data, config) => instance.put(url, data, config),
        patch: (url, data, config) => instance.patch(url, data, config),
        delete: (url, config) => instance.delete(url, config),
        head: (url, config) => instance.head(url, config),
        config: Object.freeze({
            baseURL: resolvedBaseURL,
            timeout,
            withCredentials,
        }),
    });
}

/* =========================================================
   🆕 AXIOS-AWARE PAGINATOR
   ---------------------------------------------------------
   Walks every page of a list endpoint through an axios
   client. Handles the response envelope automatically
   (the client's interceptor unwraps `{ success, data }`).
========================================================= */

export async function paginateAll(client, path, query = {}, options = {}) {
    if (!client || typeof client.get !== "function") {
        throw new TypeError(
            "[adminApiUtils.paginateAll] client must expose `.get()`."
        );
    }

    const {
        pageSize = 100,
        maxPages = 100,
        signal,
        requestConfig = {},
        onPage,
    } = options || {};

    const safePageSize = Math.min(Math.max(1, Number(pageSize) || 100), 200);
    const out = [];
    let page = 1;
    let lastMeta = null;

    while (page <= maxPages) {
        if (signal && signal.aborted) break;

        // eslint-disable-next-line no-await-in-loop
        const res = await client.get(path, {
            ...requestConfig,
            params: { ...cleanQuery(query), page, limit: safePageSize },
            signal,
        });

        const normalized = normalizeList(res.data);

        if (typeof onPage === "function") {
            onPage({
                page,
                items: normalized.items,
                meta: normalized.meta,
                response: res,
            });
        }

        out.push(...normalized.items);
        lastMeta = normalized.meta;

        if (normalized.items.length === 0) break;
        if (normalized.items.length < safePageSize) break;

        const total = Number(lastMeta?.total);
        if (Number.isFinite(total) && out.length >= total) break;

        page += 1;
    }

    return {
        items: out,
        meta:
            lastMeta || {
                total: out.length,
                page: 1,
                limit: safePageSize,
                pages: 1,
            },
    };
}

/* =========================================================
   🆕 AXIOS-AWARE BULK EXECUTOR
   ---------------------------------------------------------
   Runs `mutate(client, id)` for every id, with bounded
   concurrency. A single failure never short-circuits.
========================================================= */

export async function runBulkAxios(client, ids, mutate, options = {}) {
    const { concurrency = 5, signal } = options || {};
    const list = Array.isArray(ids) ? ids : [];
    if (!list.length) return [];

    const max = Math.max(1, Math.min(Number(concurrency) || 1, list.length));
    const queue = list.slice();
    const results = [];

    const worker = async () => {
        while (queue.length) {
            if (signal && signal.aborted) break;
            const id = queue.shift();
            try {
                // eslint-disable-next-line no-await-in-loop
                const data = await mutate(client, id);
                results.push({ id, ok: true, data });
            } catch (error) {
                results.push({ id, ok: false, error });
            }
        }
    };

    await Promise.all(Array.from({ length: max }, worker));
    return results;
}