"use strict";

import { axiosRequest } from "../../lib/axiosRequest.js";

/* =========================================================
   SJR CROWNIA
   SELLER DASHBOARD API (CLIENT)

   FILE:
   src/api/seller/sellerDashboardApi.js

   PAIRS WITH:
   src/routes/seller/dashboard/sellerDashboardRoutes.js

   MOUNTED AT:
   /api/seller/dashboard

   ENDPOINTS EXPOSED
   ---------------------------------------------------------
   getDashboardSummary(params, opts)     GET /
   getRecentOrders(params, opts)         GET /recent-orders
   getRecentProducts(params, opts)       GET /recent-products
   getLowStock(params, opts)             GET /low-stock
   getAnalytics(params, opts)            GET /analytics
   getTopProducts(params, opts)          GET /top-products
   getOrderStatus(params, opts)          GET /order-status
   getNotifications(params, opts)        GET /notifications
   getPayouts(params, opts)              GET /payouts

   URL RESOLUTION RULE
   ---------------------------------------------------------
   The client accepts ANY of these base URLs and produces
   the correct endpoint path:

     http://localhost:5000
       → http://localhost:5000/api/seller/dashboard

     http://localhost:5000/api
       → http://localhost:5000/api/seller/dashboard

     http://localhost:5000/api/seller/dashboard
       → http://localhost:5000/api/seller/dashboard

     /api/seller/dashboard
       → /api/seller/dashboard           (same-origin)

   ✅ FIXES IN THIS REVISION
   ---------------------------------------------------------
   • CRITICAL: the root dashboard call no longer appends a
     trailing slash. `getDashboardSummary()` now sends the
     request to `<baseUrl>` (no "/") — matching the primary
     route registration in sellerDashboardRoutes.js.

     Previously: request("/") → `<baseUrl>/` → 
     `/api/seller/dashboard/`. The router handles both
     forms, but avoiding the trailing slash is simpler and
     more portable across proxies/CDNs.

   • `request()` now preserves `""` (empty path) instead
     of coercing it to `"/"`.

   • `retryBaseDelayMs` is clamped to a maximum to prevent
     a misconfigured caller from inducing multi-minute
     delays between retries.

   • Added `credentials` config option (defaults to
     "omit"). Set to "include" when using cookie auth.

   • Added `getConfig()` alias for
     `getSellerDashboardApiConfig()`.

   • Added JSDoc to public functions.

   • Documented: `X-Client` is only sent when
     VITE_ENABLE_X_CLIENT !== "false" AND the backend
     CORS policy allows it.

   • Documented: `timeoutMs: 0` disables the timeout.
========================================================= */

/* =========================================================
   CONSTANTS
========================================================= */

const SELLER_DASHBOARD_PATH = "/api/seller/dashboard";

const DEFAULT_RETRY_BASE_DELAY_MS = 300;
const MAX_RETRY_BASE_DELAY_MS = 5000;

const DEFAULT_TIMEOUT_MS = 20000;
const MAX_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes

const DEFAULT_RETRIES = 2;
const MAX_RETRIES = 10;

/* =========================================================
   ENVIRONMENT DETECTION
========================================================= */

const IS_PRODUCTION = (() => {
  try {
    if (
      typeof import.meta !== "undefined" &&
      import.meta &&
      import.meta.env
    ) {
      return import.meta.env.PROD === true;
    }
  } catch {
    /* ignore */
  }
  return false;
})();

/* ---------------------------------------------------------
   X-Client toggle
   ---------------------------------------------------------
   Default: ON. Set VITE_ENABLE_X_CLIENT=false to suppress
   the X-Client header in environments where the backend
   has not yet added it to `allowedHeaders`.
--------------------------------------------------------- */

const ENABLE_X_CLIENT = (() => {
  try {
    if (
      typeof import.meta !== "undefined" &&
      import.meta &&
      import.meta.env
    ) {
      const raw = String(import.meta.env.VITE_ENABLE_X_CLIENT || "")
        .trim()
        .toLowerCase();

      /* Explicit "false" disables. Anything else (including
         empty) keeps it enabled. */
      return raw !== "false";
    }
  } catch {
    /* ignore */
  }
  return true;
})();

/* =========================================================
   URL NORMALIZATION
   ---------------------------------------------------------
   Given a raw base URL (or an empty string), produce the
   final base URL that ends with `/api/seller/dashboard`
   (NO trailing slash).

   Handles:
     • empty / whitespace       → same-origin relative path
     • http://host              → http://host/api/seller/dashboard
     • http://host/             → trailing slash stripped
     • http://host/api          → http://host/api/seller/dashboard
     • http://host/api/         → trailing slash stripped
     • http://host/api/seller/dashboard       → unchanged
     • http://host/api/seller/dashboard/      → trailing slash stripped
     • /api/seller/dashboard    → unchanged (relative)
========================================================= */

function normalizeBaseUrl(raw) {
  const value = String(raw || "").trim();

  /* Empty → same-origin relative path. */
  if (!value) return SELLER_DASHBOARD_PATH;

  /* Strip trailing slashes. */
  const trimmed = value.replace(/\/+$/, "");

  /* Already the full dashboard path? Keep it. */
  if (trimmed.endsWith(SELLER_DASHBOARD_PATH)) {
    return trimmed;
  }

  /* Ends with /api → append the seller/dashboard suffix. */
  if (trimmed.endsWith("/api")) {
    return `${trimmed}/seller/dashboard`;
  }

  /* Absolute origin (http://, https://, //) or a bare host /
     relative path → append the full dashboard path. */
  return `${trimmed}${SELLER_DASHBOARD_PATH}`;
}

/* ---------------------------------------------------------
   Resolve the default base URL from bundler env vars.
--------------------------------------------------------- */

function resolveDefaultBaseUrl() {
  let raw = "";

  try {
    if (typeof import.meta !== "undefined" && import.meta.env) {
      raw =
        import.meta.env.VITE_API_BASE_URL ||
        import.meta.env.VITE_API_URL ||
        "";
    }
  } catch {
    /* import.meta not available — ignore */
  }

  if (!raw && typeof process !== "undefined" && process.env) {
    raw =
      process.env.REACT_APP_API_BASE_URL ||
      process.env.NEXT_PUBLIC_API_BASE_URL ||
      process.env.API_BASE_URL ||
      "";
  }

  return normalizeBaseUrl(raw);
}

/* =========================================================
   INTERNAL CONFIG
========================================================= */

const config = {
  baseUrl: resolveDefaultBaseUrl(),
  getToken: null,
  onUnauthorized: null,
  timeoutMs: DEFAULT_TIMEOUT_MS,
  retries: DEFAULT_RETRIES,
  retryBaseDelayMs: DEFAULT_RETRY_BASE_DELAY_MS,
  userAgent: "SJRCrownia/SellerDashboardApi",
  /* "omit" by default (Bearer auth). Use "include" for
     cookie/session auth. */
  credentials: "omit",
};

/**
 * Configure the seller dashboard API client.
 *
 * `baseUrl` accepts any of:
 *   • "http://localhost:5000"
 *   • "http://localhost:5000/api"
 *   • "http://localhost:5000/api/seller/dashboard"
 *   • "/api/seller/dashboard"
 *   • ""
 *
 * The value is normalized so `/payouts` always becomes
 * `/api/seller/dashboard/payouts`.
 *
 * @param {object} [opts]
 * @param {string} [opts.baseUrl]
 * @param {() => (string|null|Promise<string|null>)} [opts.getToken]
 * @param {(info: {status:number,code:string,endpoint:string,requestId:string}) => void} [opts.onUnauthorized]
 * @param {number} [opts.timeoutMs]        0 disables the timeout
 * @param {number} [opts.retries]          0–10
 * @param {number} [opts.retryBaseDelayMs] 0–5000
 * @param {string} [opts.userAgent]
 * @param {"omit"|"same-origin"|"include"} [opts.credentials]
 */
export function configureSellerDashboardApi(opts = {}) {
  if (!opts || typeof opts !== "object") return { ...config };

  if (typeof opts.baseUrl === "string") {
    config.baseUrl = normalizeBaseUrl(opts.baseUrl);
  }
  if (typeof opts.getToken === "function") {
    config.getToken = opts.getToken;
  }
  if (typeof opts.onUnauthorized === "function") {
    config.onUnauthorized = opts.onUnauthorized;
  }
  if (Number.isFinite(opts.timeoutMs) && opts.timeoutMs >= 0) {
    config.timeoutMs = Math.min(
      Math.floor(opts.timeoutMs),
      MAX_TIMEOUT_MS
    );
  }
  if (Number.isFinite(opts.retries) && opts.retries >= 0) {
    config.retries = Math.min(Math.floor(opts.retries), MAX_RETRIES);
  }
  if (
    Number.isFinite(opts.retryBaseDelayMs) &&
    opts.retryBaseDelayMs >= 0
  ) {
    config.retryBaseDelayMs = Math.min(
      Math.floor(opts.retryBaseDelayMs),
      MAX_RETRY_BASE_DELAY_MS
    );
  }
  if (typeof opts.userAgent === "string" && opts.userAgent.trim()) {
    config.userAgent = opts.userAgent.trim();
  }
  if (
    opts.credentials === "omit" ||
    opts.credentials === "same-origin" ||
    opts.credentials === "include"
  ) {
    config.credentials = opts.credentials;
  }

  if (!IS_PRODUCTION) {
    // eslint-disable-next-line no-console
    console.info(
      "[sellerDashboardApi] configured. baseUrl=",
      config.baseUrl
    );
  }

  return { ...config };
}

export function getSellerDashboardApiConfig() {
  return { ...config };
}

/* Alias — some callers expect getConfig(). */
export const getConfig = getSellerDashboardApiConfig;

/* =========================================================
   ERROR FACTORY
========================================================= */

function createApiError({
  code = "SELLER_DASHBOARD_API_ERROR",
  message = "Seller dashboard request failed.",
  status = null,
  errors = undefined,
  requestId = "n/a",
  endpoint = "",
  cause = undefined,
} = {}) {
  const error = new Error(message);

  error.name = "SellerDashboardApiError";
  error.code = code;
  error.status = status;
  error.requestId = requestId;
  error.endpoint = endpoint;
  error.method = "GET";

  if (errors !== undefined) error.errors = errors;
  if (cause !== undefined) error.cause = cause;

  return error;
}

/* =========================================================
   REQUEST ID
========================================================= */

function generateRequestId() {
  const cryptoObj =
    typeof globalThis !== "undefined" ? globalThis.crypto : undefined;

  if (cryptoObj && typeof cryptoObj.randomUUID === "function") {
    try {
      return cryptoObj.randomUUID();
    } catch {
      /* fall through */
    }
  }

  const rnd = () => Math.floor(Math.random() * 0xffffffff).toString(16);
  return `${rnd()}-${rnd()}-${rnd()}-${rnd()}`;
}

/* =========================================================
   SELLER ID GUARD
========================================================= */

const FORBIDDEN_SELLER_ID_KEYS = Object.freeze([
  "sellerId",
  "seller_id",
]);

function assertNoClientSellerId(params, endpoint) {
  if (!params || typeof params !== "object") return;

  for (const key of FORBIDDEN_SELLER_ID_KEYS) {
    if (Object.prototype.hasOwnProperty.call(params, key)) {
      throw createApiError({
        code: "CLIENT_SELLER_ID_NOT_ALLOWED",
        message:
          "sellerId must not be sent by the client. Seller identity is derived from the authenticated JWT.",
        status: 400,
        endpoint,
      });
    }
  }
}

/* =========================================================
   QUERY NORMALIZATION
========================================================= */

function normalizeQueryValue(value) {
  if (value === undefined || value === null || value === "") return undefined;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return undefined;
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    const items = value
      .filter((v) => v !== undefined && v !== null && v !== "")
      .map((v) => normalizeQueryValue(v))
      .filter((v) => v !== undefined);

    return items.length ? items.join(",") : undefined;
  }

  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : undefined;
  }
  if (typeof value === "string") return value;
  if (typeof value === "bigint") return value.toString();

  try {
    return JSON.stringify(value);
  } catch {
    return undefined;
  }
}

function buildQueryString(params) {
  if (!params || typeof params !== "object") return "";

  const search = new URLSearchParams();

  for (const [key, raw] of Object.entries(params)) {
    const normalized = normalizeQueryValue(raw);
    if (normalized === undefined) continue;
    search.append(key, normalized);
  }

  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

/* =========================================================
   PATH NORMALIZATION
   ---------------------------------------------------------
   Rule:
     • "" or "/"       → "" (root of the mounted router)
     • "recent-orders" → "/recent-orders"
     • "/payouts"      → "/payouts"

   The empty string is intentional for the root dashboard
   call so the final URL has no trailing slash.
========================================================= */

function normalizeRequestPath(path) {
  if (typeof path !== "string") return "";

  const trimmed = path.trim();

  if (!trimmed || trimmed === "/") return "";

  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

/* =========================================================
   TOKEN RESOLUTION
========================================================= */

async function resolveToken() {
  if (typeof config.getToken !== "function") return null;

  try {
    const token = await config.getToken();
    if (typeof token === "string" && token.trim()) return token.trim();
    return null;
  } catch {
    return null;
  }
}

/* =========================================================
   HTTP CLIENT
========================================================= */

/* =========================================================
   RETRY POLICY
========================================================= */

const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

function isRetryableStatus(status) {
  return typeof status === "number" && RETRYABLE_STATUS.has(status);
}

function isRetryableError(error) {
  if (!error) return false;
  if (error.name === "AbortError") return false;

  if (typeof error.status === "number") {
    return isRetryableStatus(error.status);
  }

  return true;
}

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const e = new Error("Aborted");
      e.name = "AbortError";
      return reject(e);
    }

    const id = setTimeout(() => {
      cleanup();
      resolve();
    }, ms);

    const onAbort = () => {
      cleanup();
      const e = new Error("Aborted");
      e.name = "AbortError";
      reject(e);
    };

    function cleanup() {
      clearTimeout(id);
      if (signal) signal.removeEventListener?.("abort", onAbort);
    }

    if (signal) signal.addEventListener?.("abort", onAbort, { once: true });
  });
}

/* =========================================================
   LOW-LEVEL REQUEST
========================================================= */

/**
 * Low-level GET request helper.
 *
 * @param {string} path          Route path relative to baseUrl.
 *                               "" or "/" targets the baseUrl root.
 * @param {object} [params]      Query parameters.
 * @param {object} [opts]
 * @param {AbortSignal} [opts.signal]
 * @param {number} [opts.timeoutMs]
 * @param {number} [opts.retries]
 * @param {string} [opts.requestId]
 * @param {Record<string,string>} [opts.headers]
 * @param {boolean} [opts.suppressUnauthorizedCallback]
 * @returns {Promise<any>}
 */
export async function request(path, params = {}, opts = {}) {
  const cleanPath = normalizeRequestPath(path);

  const endpoint = `${config.baseUrl}${cleanPath}`;
  const requestId = opts.requestId || generateRequestId();

  assertNoClientSellerId(params, endpoint);

  const token = await resolveToken();

  const timeoutMs = Number.isFinite(opts.timeoutMs)
    ? opts.timeoutMs
    : config.timeoutMs;

  const maxRetries = Number.isFinite(opts.retries)
    ? opts.retries
    : config.retries;

  const qs = buildQueryString(params);
  const url = `${endpoint}${qs}`;

  const headers = {
    Accept: "application/json",
    "X-Request-Id": requestId,
  };

  /* X-Client only when enabled. See ENABLE_X_CLIENT. */
  if (ENABLE_X_CLIENT && config.userAgent) {
    headers["X-Client"] = config.userAgent;
  }

  if (token) headers.Authorization = `Bearer ${token}`;

  if (opts.headers && typeof opts.headers === "object") {
    Object.assign(headers, opts.headers);
  }

  let attempt = 0;
  let lastError = null;

  while (attempt <= maxRetries) {
    attempt += 1;

    const controller =
      typeof AbortController !== "undefined" ? new AbortController() : null;

    let timeoutId = null;

    if (controller && timeoutMs > 0) {
      timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    }

    let bridgeAbort = null;
    if (controller && opts.signal) {
      if (opts.signal.aborted) {
        controller.abort();
      } else {
        bridgeAbort = () => controller.abort();
        opts.signal.addEventListener?.("abort", bridgeAbort, { once: true });
      }
    }

    try {
      const response = await axiosRequest(url, {
        method: "GET",
        headers,
        credentials: config.credentials,
        signal: controller ? controller.signal : opts.signal,
      });

      if (timeoutId) clearTimeout(timeoutId);
      if (bridgeAbort && opts.signal) {
        opts.signal.removeEventListener?.("abort", bridgeAbort);
      }

      const body = await safeParseJson(response);

      if (response.ok) return body;

      const apiError = createApiError({
        code:
          (body && body.code) ||
          mapStatusToCode(response.status) ||
          "SELLER_DASHBOARD_API_ERROR",
        message:
          (body && body.message) ||
          `Request failed with status ${response.status}.`,
        status: response.status,
        errors: body && body.errors,
        requestId,
        endpoint,
      });

      if (response.status === 401 && !opts.suppressUnauthorizedCallback) {
        try {
          config.onUnauthorized?.({
            status: 401,
            code: apiError.code,
            endpoint,
            requestId,
          });
        } catch {
          /* ignore */
        }
      }

      if (isRetryableStatus(response.status) && attempt <= maxRetries) {
        lastError = apiError;
        const backoff =
          config.retryBaseDelayMs * Math.pow(2, attempt - 1) +
          Math.floor(Math.random() * 100);
        await delay(backoff, opts.signal);
        continue;
      }

      throw apiError;
    } catch (error) {
      if (timeoutId) clearTimeout(timeoutId);
      if (bridgeAbort && opts.signal) {
        opts.signal.removeEventListener?.("abort", bridgeAbort);
      }

      if (error?.name === "AbortError") {
        if (opts.signal?.aborted) {
          throw createApiError({
            code: "REQUEST_ABORTED",
            message: "Request aborted by caller.",
            status: null,
            requestId,
            endpoint,
            cause: error,
          });
        }

        const timeoutError = createApiError({
          code: "REQUEST_TIMEOUT",
          message: `Request timed out after ${timeoutMs}ms.`,
          status: null,
          requestId,
          endpoint,
          cause: error,
        });

        if (attempt <= maxRetries) {
          lastError = timeoutError;
          const backoff =
            config.retryBaseDelayMs * Math.pow(2, attempt - 1) +
            Math.floor(Math.random() * 100);
          await delay(backoff, opts.signal);
          continue;
        }
        throw timeoutError;
      }

      if (error?.name === "SellerDashboardApiError") {
        throw error;
      }

      const networkError = createApiError({
        code: "NETWORK_ERROR",
        message: error?.message || "Network request failed.",
        status: null,
        requestId,
        endpoint,
        cause: error,
      });

      if (isRetryableError(networkError) && attempt <= maxRetries) {
        lastError = networkError;
        const backoff =
          config.retryBaseDelayMs * Math.pow(2, attempt - 1) +
          Math.floor(Math.random() * 100);
        await delay(backoff, opts.signal);
        continue;
      }

      throw networkError;
    }
  }

  throw (
    lastError ||
    createApiError({
      code: "SELLER_DASHBOARD_API_ERROR",
      message: "Request failed after retries.",
      status: null,
      requestId,
      endpoint,
    })
  );
}

/* =========================================================
   JSON PARSING
========================================================= */

async function safeParseJson(response) {
  if (!response) return null;

  if (
    response.status === 204 ||
    response.status === 205 ||
    response.status === 304
  ) {
    return null;
  }

  const contentType = String(
    response.headers?.get?.("content-type") || ""
  ).toLowerCase();

  try {
    if (contentType.includes("application/json")) {
      return await response.json();
    }

    const text = await response.text();
    if (!text) return null;

    try {
      return JSON.parse(text);
    } catch {
      return { success: false, message: text.slice(0, 500) };
    }
  } catch {
    return null;
  }
}

/* =========================================================
   STATUS → CODE MAP
========================================================= */

function mapStatusToCode(status) {
  switch (status) {
    case 400: return "BAD_REQUEST";
    case 401: return "UNAUTHORIZED";
    case 403: return "FORBIDDEN";
    case 404: return "NOT_FOUND";
    case 408: return "REQUEST_TIMEOUT";
    case 409: return "CONFLICT";
    case 422: return "UNPROCESSABLE_ENTITY";
    case 429: return "RATE_LIMITED";
    case 500: return "INTERNAL_SERVER_ERROR";
    case 502: return "BAD_GATEWAY";
    case 503: return "SERVICE_UNAVAILABLE";
    case 504: return "GATEWAY_TIMEOUT";
    default: return "SELLER_DASHBOARD_API_ERROR";
  }
}

/* =========================================================
   PUBLIC ENDPOINTS
========================================================= */

/**
 * GET /api/seller/dashboard
 * @param {object} [params] { dateRange?, startDate?, endDate?, groupBy? }
 * @param {object} [opts]
 */
export function getDashboardSummary(params = {}, opts = {}) {
  /* ✅ FIX — send to the base URL root (no trailing slash). */
  return request("", params, opts);
}

/**
 * GET /api/seller/dashboard/recent-orders
 */
export function getRecentOrders(params = {}, opts = {}) {
  return request("/recent-orders", params, opts);
}

/**
 * GET /api/seller/dashboard/recent-products
 */
export function getRecentProducts(params = {}, opts = {}) {
  return request("/recent-products", params, opts);
}

/**
 * GET /api/seller/dashboard/low-stock
 */
export function getLowStock(params = {}, opts = {}) {
  return request("/low-stock", params, opts);
}

/**
 * GET /api/seller/dashboard/analytics
 */
export function getAnalytics(params = {}, opts = {}) {
  return request("/analytics", params, opts);
}

/**
 * GET /api/seller/dashboard/top-products
 */
export function getTopProducts(params = {}, opts = {}) {
  return request("/top-products", params, opts);
}

/**
 * GET /api/seller/dashboard/order-status
 */
export function getOrderStatus(params = {}, opts = {}) {
  return request("/order-status", params, opts);
}

/**
 * GET /api/seller/dashboard/notifications
 */
export function getNotifications(params = {}, opts = {}) {
  return request("/notifications", params, opts);
}

/**
 * GET /api/seller/dashboard/payouts
 */
export function getPayouts(params = {}, opts = {}) {
  return request("/payouts", params, opts);
}

/* =========================================================
   CONVENIENCE — FETCH EVERYTHING
========================================================= */

/**
 * Fire every dashboard endpoint in parallel.
 * Each entry in the returned bundle is either
 * `{ ok: true, data }` or `{ ok: false, error }`.
 */
export async function getEverything(params = {}, opts = {}) {
  const tasks = {
    summary: getDashboardSummary(params, opts),
    recentOrders: getRecentOrders(params, opts),
    recentProducts: getRecentProducts(params, opts),
    lowStock: getLowStock(params, opts),
    analytics: getAnalytics(params, opts),
    topProducts: getTopProducts(params, opts),
    orderStatus: getOrderStatus(params, opts),
    notifications: getNotifications(params, opts),
    payouts: getPayouts(params, opts),
  };

  const entries = Object.entries(tasks);
  const settled = await Promise.allSettled(entries.map(([, p]) => p));

  const bundle = {};
  entries.forEach(([key], index) => {
    const result = settled[index];
    if (result.status === "fulfilled") {
      bundle[key] = { ok: true, data: result.value };
    } else {
      bundle[key] = { ok: false, error: result.reason };
    }
  });

  return bundle;
}

/* =========================================================
   DEFAULT EXPORT
========================================================= */

const sellerDashboardApi = {
  configureSellerDashboardApi,
  getSellerDashboardApiConfig,
  getConfig,
  getDashboardSummary,
  getRecentOrders,
  getRecentProducts,
  getLowStock,
  getAnalytics,
  getTopProducts,
  getOrderStatus,
  getNotifications,
  getPayouts,
  getEverything,
  request,
};

export default sellerDashboardApi;

/* =========================================================
   TEST / INTROSPECTION
========================================================= */

export const __internal = {
  normalizeBaseUrl,
  normalizeRequestPath,
  buildQueryString,
  normalizeQueryValue,
  assertNoClientSellerId,
  createApiError,
  mapStatusToCode,
  generateRequestId,
  safeParseJson,
  isRetryableStatus,
  isRetryableError,
  FORBIDDEN_SELLER_ID_KEYS,
  RETRYABLE_STATUS,
  SELLER_DASHBOARD_PATH,
  DEFAULT_RETRY_BASE_DELAY_MS,
  MAX_RETRY_BASE_DELAY_MS,
  DEFAULT_TIMEOUT_MS,
  MAX_TIMEOUT_MS,
  DEFAULT_RETRIES,
  MAX_RETRIES,
  ENABLE_X_CLIENT,
};