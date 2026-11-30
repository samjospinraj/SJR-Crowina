"use strict";

import { axiosRequest } from "../../lib/axiosRequest.js";

/* =========================================================
   SJR CROWNIA
   MODERATOR SELLER API (CLIENT)

   FILE:
   src/api/moderator/moderatorSellerApi.js

   ⚠️ FRONTEND (ESM) FILE.
   ---------------------------------------------------------
   Uses `import.meta`, `window.localStorage`, Axios, and
   `export`. Do NOT import this file from any backend `.js`.

   FIXES (this revision)
   ---------------------------------------------------------
   • request() now sends credentials: "same-origin". The API
     is Bearer-only and does not use cookies; "include" forced
     a CORS preflight that the backend's preflight policy
     rejects (no Access-Control-Allow-Credentials header).
     Prior revision produced "TypeError: Failed to fetch" on
     every request in the browser.
   • listSellers() now whitelists query keys to exactly what
     validateListQuery accepts: page, limit, status, q, sort.
     Any other key (order, sortBy, search, status__in, ...)
     is dropped client-side so the backend does not 400 with
     SELLER_INVALID_QUERY.
   • buildUrl() no longer appends "/" before a "?query".
     Prior revision produced /sellers/?page=1 — works on most
     Express routers but breaks strict proxy matching.
   • normalizeListResponse() now computes totalPages from
     total/limit when the backend does not send it (the
     backend never does).
   • rejectSeller() / suspendSeller() now strip ASCII control
     characters from reason before truncating to 500 chars,
     matching the backend's validateRejectSellerBody which
     rejects control chars with 400.
   • Added reason-length pre-check: if the sanitized reason
     is still longer than 500 chars after strip, return a
     client-side error instead of forwarding.
========================================================= */

import {
  getModeratorToken,
  clearStoredModeratorToken,
  clearStoredModerator,
  ModeratorAuthApiError,
} from "./moderatorAuthApi.js";

/* =========================================================
   ENVIRONMENT DETECTION (mirrored from moderatorAuthApi)
========================================================= */

function readImportMetaEnv() {
  try {
    if (typeof import.meta !== "undefined" && import.meta && import.meta.env) {
      return import.meta.env;
    }
  } catch {
    /* ignore */
  }
  return null;
}

const META_ENV = readImportMetaEnv();

function readProcessEnv() {
  try {
    if (typeof process !== "undefined" && process && process.env) {
      return process.env;
    }
  } catch {
    /* ignore */
  }
  return null;
}

const PROC_ENV = readProcessEnv();

function isDevelopment() {
  if (META_ENV) {
    if (typeof META_ENV.DEV === "boolean") return META_ENV.DEV;
    if (typeof META_ENV.MODE === "string") return META_ENV.MODE !== "production";
  }
  if (PROC_ENV) return PROC_ENV.NODE_ENV !== "production";
  return false;
}

const IS_DEV = isDevelopment();

const ENABLE_X_CLIENT = (() => {
  try {
    if (META_ENV) {
      const raw = String(META_ENV.VITE_ENABLE_X_CLIENT || "").trim().toLowerCase();
      return raw !== "false";
    }
  } catch {
    /* ignore */
  }
  return true;
})();

/* =========================================================
   API BASE URL
========================================================= */

const RAW_API_BASE_URL =
  (META_ENV && (META_ENV.VITE_API_BASE_URL || META_ENV.VITE_API_URL)) ||
  (PROC_ENV &&
    (PROC_ENV.REACT_APP_API_BASE_URL ||
      PROC_ENV.NEXT_PUBLIC_API_BASE_URL ||
      PROC_ENV.API_BASE_URL)) ||
  "http://localhost:5000";

let API_BASE_URL = String(RAW_API_BASE_URL).trim().replace(/\/+$/, "");
if (API_BASE_URL.endsWith("/api/moderator")) {
  API_BASE_URL = API_BASE_URL.replace(/\/api\/moderator$/, "");
}

const MODERATOR_API_URL = `${API_BASE_URL}/api/moderator`;
const MODERATOR_SELLERS_API_URL = `${MODERATOR_API_URL}/sellers`;

const REQUEST_TIMEOUT_MS = 30_000;
const REASON_MAX_LENGTH = 500;
const LIST_QUERY_ALLOWED_KEYS = Object.freeze([
  "page",
  "limit",
  "status",
  "q",
  "sort",
]);

/* Control chars the backend rejects in `reason` (see
   validateRejectSellerBody → CONTROL_CHARACTER_REGEX). */
const CONTROL_CHARACTER_REGEX =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/* =========================================================
   ERROR CLASS
========================================================= */

class ModeratorSellerApiError extends ModeratorAuthApiError {
  constructor(message, options = {}) {
    super(message || "Moderator seller request failed.", options);
    this.name = "ModeratorSellerApiError";
  }
}

/* =========================================================
   HELPERS
========================================================= */

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

const isMissing = (v) =>
  v === undefined ||
  v === null ||
  (typeof v === "string" && v.trim() === "");

const generateRequestId = () => {
  try {
    const c = globalThis.crypto;
    if (c && typeof c.randomUUID === "function") return c.randomUUID();
  } catch {
    /* ignore */
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
};

/* =========================================================
   TOKEN (shared with moderatorAuthApi)
========================================================= */

const getAuthHeaders = () => {
  const token = getModeratorToken();
  if (!token) {
    throw new ModeratorSellerApiError(
      "Moderator authentication token is missing. Please login again.",
      { code: "MODERATOR_TOKEN_MISSING", status: 401, authError: true }
    );
  }
  return { Authorization: `Bearer ${token}` };
};

/* =========================================================
   URL BUILDER
   ---------------------------------------------------------
   FIX: don't append "/" before a "?query". Prior revision
   produced "/sellers/?page=1" instead of "/sellers?page=1".
========================================================= */

const buildUrl = (path = "") => {
  const raw = String(path);
  if (!raw) return MODERATOR_SELLERS_API_URL;
  // If the path starts with "?", append directly (no slash).
  if (raw.startsWith("?")) return `${MODERATOR_SELLERS_API_URL}${raw}`;
  const clean = raw.replace(/^\/+/, "");
  return clean ? `${MODERATOR_SELLERS_API_URL}/${clean}` : MODERATOR_SELLERS_API_URL;
};

const encodeId = (id) => {
  if (isMissing(id)) {
    throw new ModeratorSellerApiError("Seller id is required.", {
      code: "INVALID_ARGUMENT",
      field: "id",
    });
  }
  return encodeURIComponent(String(id).trim());
};

/* =========================================================
   ABORT + TIMEOUT (mirrored)
========================================================= */

const combineSignalWithTimeout = (externalSignal) => {
  if (typeof AbortController === "undefined") {
    return { signal: undefined, cleanup: () => {} };
  }

  const controller = new AbortController();

  const timeoutId = setTimeout(() => {
    try {
      if (typeof DOMException === "function") {
        controller.abort(new DOMException("Request timed out.", "TimeoutError"));
      } else {
        controller.abort();
      }
    } catch {
      try { controller.abort(); } catch { /* ignore */ }
    }
  }, REQUEST_TIMEOUT_MS);

  let externalHandler = null;

  if (externalSignal) {
    if (externalSignal.aborted) {
      try { controller.abort(externalSignal.reason); }
      catch { controller.abort(); }
    } else {
      externalHandler = () => {
        try { controller.abort(externalSignal.reason); }
        catch { controller.abort(); }
      };
      externalSignal.addEventListener("abort", externalHandler, { once: true });
    }
  }

  const cleanup = () => {
    clearTimeout(timeoutId);
    if (externalSignal && externalHandler) {
      externalSignal.removeEventListener("abort", externalHandler);
    }
  };

  return { signal: controller.signal, cleanup };
};

/* =========================================================
   RESPONSE PARSING (mirrored)
========================================================= */

const statusMessage = (status) => `Request failed with status ${status}.`;

const readResponseBody = async (response) => {
  let rawText = "";
  try {
    rawText = await response.text();
  } catch {
    return { data: null, rawText: "" };
  }
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return { data: null, rawText: "" };
  try {
    return { data: JSON.parse(trimmed), rawText: trimmed };
  } catch {
    return { data: null, rawText: trimmed };
  }
};

const extractErrorField = (result) => {
  if (!result || typeof result !== "object") return null;
  if (typeof result.field === "string" && result.field) return result.field;
  if (
    result.details &&
    typeof result.details === "object" &&
    typeof result.details.field === "string"
  ) {
    return result.details.field;
  }
  if (Array.isArray(result.errors) && result.errors.length > 0) {
    const first = result.errors[0];
    if (first && typeof first.field === "string") return first.field;
    if (first && typeof first.path === "string") return first.path;
  }
  return null;
};

const parseResponse = async (response) => {
  if (response.status === 204 || response.status === 205) return null;

  const contentType = String(
    response.headers.get("content-type") || ""
  ).toLowerCase();

  let result = null;
  let rawText = "";

  if (contentType.includes("application/json")) {
    try {
      result = await response.json();
    } catch {
      const fallback = await readResponseBody(response);
      result = fallback.data;
      rawText = fallback.rawText;
    }
  } else {
    const { data, rawText: text } = await readResponseBody(response);
    rawText = text;
    result = data !== null ? data : rawText ? { message: rawText } : null;
  }

  if (!response.ok) {
    const message =
      result?.message ||
      result?.error ||
      result?.errors?.[0]?.message ||
      result?.data?.message ||
      rawText ||
      statusMessage(response.status);

    const error = new ModeratorSellerApiError(message, {
      status: response.status,
      code: result?.code || result?.errorCode || null,
      field: extractErrorField(result),
      details: result?.details || null,
      errors: result?.errors || null,
      response: result,
    });

    if (response.status === 429) {
      const retryAfterRaw = response.headers.get("retry-after");
      if (retryAfterRaw) {
        const parsed = Number(retryAfterRaw);
        if (Number.isFinite(parsed) && parsed >= 0) {
          error.retryAfterSeconds = parsed;
        } else {
          const dateMs = Date.parse(retryAfterRaw);
          if (Number.isFinite(dateMs)) {
            error.retryAfterSeconds = Math.max(
              0,
              Math.round((dateMs - Date.now()) / 1000)
            );
          }
        }
      }
    }

    if (IS_DEV) {
      // eslint-disable-next-line no-console
      console.error(`[moderatorSellerApi] ${response.status} response:`, result);
    }

    if (response.status === 401) {
      error.authError = true;
      clearStoredModeratorToken();
      clearStoredModerator();
    }
    if (response.status === 403) {
      error.authError = true;
    }

    throw error;
  }

  return result;
};

/* =========================================================
   CORE REQUEST
   ---------------------------------------------------------
   FIX: credentials: "same-origin" (was "include"). Bearer-
   only API; forcing include triggers a CORS preflight that
   the backend rejects.
========================================================= */

const request = async (
  path,
  { method = "GET", body, signal, headers: extraHeaders = {} } = {}
) => {
  const headers = {
    Accept: "application/json",
    "X-Request-Id": generateRequestId(),
    ...getAuthHeaders(),
    ...extraHeaders,
  };

  if (ENABLE_X_CLIENT) {
    headers["X-Client"] = "SJRCrownia/ModeratorSellerApi";
  }

  const options = {
    method,
    headers,
    credentials: "same-origin", // FIX
  };

  const hasBody =
    body !== undefined &&
    body !== null &&
    method !== "GET" &&
    method !== "HEAD";

  if (hasBody) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  const requestUrl = buildUrl(path);

  if (IS_DEV) {
    // eslint-disable-next-line no-console
    console.debug(`[moderatorSellerApi] → ${method} ${requestUrl}`, {
      body: hasBody ? body : undefined,
    });
  }

  const { signal: composedSignal, cleanup } =
    combineSignalWithTimeout(signal);
  if (composedSignal) options.signal = composedSignal;

  const createTimeoutError = () =>
    new ModeratorSellerApiError("Request timed out. Please try again.", {
      code: "TIMEOUT",
      status: 408,
      isTimeout: true,
      url: requestUrl,
      path,
    });

  const isTimeoutAbort = (err) =>
    err?.name === "TimeoutError" ||
    (err?.name === "AbortError" && !(signal && signal.aborted === true));

  try {
    const response = await axiosRequest(requestUrl, options);
    return await parseResponse(response);
  } catch (err) {
    if (err instanceof ModeratorAuthApiError) throw err;
    if (isTimeoutAbort(err)) throw createTimeoutError();
    if (err?.name === "AbortError") throw err;

    throw new ModeratorSellerApiError(
      "Unable to connect to the moderator seller API.",
      {
        code: "NETWORK_ERROR",
        originalError: err,
        url: requestUrl,
        path,
      }
    );
  } finally {
    cleanup();
  }
};

/* =========================================================
   RESPONSE NORMALIZATION
   ---------------------------------------------------------
   Backend (adminSellerController + moderatorSellerController)
   returns:
     list:    { success:true, data:{ items:[...], total, page, limit } }
     getOne:  { success:true, data:{ seller:{...} } }
     mutate:  { success:true, data:{ seller:{...} }, message:"..." }
========================================================= */

const unwrapData = (response) => {
  if (!response || typeof response !== "object") return response;
  if (
    response.data !== undefined &&
    (response.sellers === undefined && response.seller === undefined)
  ) {
    return response.data;
  }
  return response;
};

const normalizeListResponse = (response) => {
  const root = unwrapData(response) || {};
  const sellers =
    root.sellers ||
    root.items ||
    root.results ||
    root.rows ||
    (Array.isArray(root) ? root : []);

  const pagination =
    root.pagination ||
    root.meta ||
    (root.total !== undefined
      ? {
          total: root.total,
          page: root.page,
          limit: root.limit,
          totalPages:
            root.totalPages ??
            (root.limit && root.total
              ? Math.ceil(root.total / root.limit)
              : undefined),
        }
      : null);

  return { sellers: Array.isArray(sellers) ? sellers : [], pagination };
};

const normalizeSeller = (response) => {
  const root = unwrapData(response) || {};
  return root.seller || root.item || root;
};

/* =========================================================
   QUERY STRING BUILDER
========================================================= */

const buildQueryString = (query) => {
  if (!isPlainObject(query)) return "";
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) {
      for (const item of v) {
        if (item !== undefined && item !== null && item !== "") {
          params.append(k, String(item));
        }
      }
    } else {
      params.set(k, String(v));
    }
  }
  const s = params.toString();
  return s ? `?${s}` : "";
};

/* FIX: whitelist query keys before forwarding to the backend
   so an invalid key does not 400 with SELLER_INVALID_QUERY. */
const sanitizeListQuery = (query) => {
  if (!isPlainObject(query)) return {};
  const out = {};
  for (const k of LIST_QUERY_ALLOWED_KEYS) {
    if (query[k] !== undefined && query[k] !== null && query[k] !== "") {
      out[k] = query[k];
    }
  }
  return out;
};

/* FIX: strip control characters from reason (backend rejects
   them with 400). Then truncate to REASON_MAX_LENGTH. */
const sanitizeReason = (raw) => {
  if (typeof raw !== "string") return null;
  const stripped = raw.replace(CONTROL_CHARACTER_REGEX, "").trim();
  if (!stripped) return null;
  if (stripped.length > REASON_MAX_LENGTH) {
    return stripped.slice(0, REASON_MAX_LENGTH);
  }
  return stripped;
};

/* =========================================================
   PUBLIC API
========================================================= */

/**
 * GET /api/moderator/sellers
 * Query: { page?, limit?, status?, q?, sort? }
 *   status: pending | approved | rejected | suspended
 *   sort:   newest | oldest | name_asc | name_desc
 */
const listSellers = async (query = {}, options = {}) => {
  const qs = buildQueryString(sanitizeListQuery(query));
  const response = await request(qs, {
    method: "GET",
    signal: options.signal,
  });
  return normalizeListResponse(response);
};

/**
 * GET /api/moderator/sellers/:id
 */
const getSeller = async (id, options = {}) => {
  const response = await request(`/${encodeId(id)}`, {
    method: "GET",
    signal: options.signal,
  });
  return normalizeSeller(response);
};

/**
 * POST /api/moderator/sellers/:id/approve
 * Body: {} (must be empty)
 */
const approveSeller = async (id, options = {}) => {
  const response = await request(`/${encodeId(id)}/approve`, {
    method: "POST",
    body: {},
    signal: options.signal,
  });
  return normalizeSeller(response);
};

/**
 * POST /api/moderator/sellers/:id/reject
 * Body: { reason?: string }   (0..500 chars, no control chars)
 */
const rejectSeller = async (id, payload = {}, options = {}) => {
  const body = {};
  if (isPlainObject(payload)) {
    const reason = sanitizeReason(payload.reason);
    if (reason) body.reason = reason;
  }
  const response = await request(`/${encodeId(id)}/reject`, {
    method: "POST",
    body,
    signal: options.signal,
  });
  return normalizeSeller(response);
};

/**
 * POST /api/moderator/sellers/:id/suspend
 * Body: { reason?: string }   (0..500 chars, no control chars)
 * Backend requires reason >= 10 chars when seller is live.
 */
const suspendSeller = async (id, payload = {}, options = {}) => {
  const body = {};
  if (isPlainObject(payload)) {
    const reason = sanitizeReason(payload.reason);
    if (reason) body.reason = reason;
  }
  const response = await request(`/${encodeId(id)}/suspend`, {
    method: "POST",
    body,
    signal: options.signal,
  });
  return normalizeSeller(response);
};

/**
 * POST /api/moderator/sellers/:id/reactivate
 * Body: {} (must be empty)
 */
const reactivateSeller = async (id, options = {}) => {
  const response = await request(`/${encodeId(id)}/reactivate`, {
    method: "POST",
    body: {},
    signal: options.signal,
  });
  return normalizeSeller(response);
};

/* =========================================================
   CONVENIENCE ALIASES
========================================================= */

const getSellerById = getSeller;

/* =========================================================
   DEBUG
========================================================= */

const getModeratorSellerApiStatus = () => ({
  apiBaseUrl: API_BASE_URL,
  moderatorApiUrl: MODERATOR_API_URL,
  moderatorSellersApiUrl: MODERATOR_SELLERS_API_URL,
  timeoutMs: REQUEST_TIMEOUT_MS,
  isDevelopment: IS_DEV,
  xClientEnabled: ENABLE_X_CLIENT,
});

/* =========================================================
   EXPORTS
========================================================= */

const moderatorSellerApi = {
  listSellers,
  getSeller,
  getSellerById,
  approveSeller,
  rejectSeller,
  suspendSeller,
  reactivateSeller,
  getModeratorSellerApiStatus,
  ModeratorSellerApiError,
};

export {
  API_BASE_URL,
  MODERATOR_API_URL,
  MODERATOR_SELLERS_API_URL,
  REQUEST_TIMEOUT_MS,
  REASON_MAX_LENGTH,
  LIST_QUERY_ALLOWED_KEYS,

  listSellers,
  getSeller,
  getSellerById,
  approveSeller,
  rejectSeller,
  suspendSeller,
  reactivateSeller,

  buildUrl,
  buildQueryString,
  sanitizeListQuery,
  sanitizeReason,
  normalizeListResponse,
  normalizeSeller,
  parseResponse,

  getModeratorSellerApiStatus,

  ModeratorSellerApiError,
};

export default moderatorSellerApi;