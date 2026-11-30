"use strict";

import { axiosRequest } from "../../../lib/axiosRequest.js";

/* =========================================================
   SJR CROWNIA
   ADMIN API CLIENT

   FILE:
   Keep this file wherever it lives today and make sure the
   slice imports it with the matching relative path:

     • src/redux/admin/store/adminApiClient.js
         → slice import:  "../store/adminApiClient"
     • src/redux/store/admin/adminApiClient.js
         → slice import:  "../../store/admin/adminApiClient"

   MODULE SYSTEM
   ---------------------------------------------------------
   ESM ONLY (Vite).

   RESPONSIBILITY
   ---------------------------------------------------------
   • Thin Axios wrapper around /api/admin/*
   • Injects Authorization: Bearer <access_token>
   • Unwraps the server envelope:
       { success: true, data: ... }  →  data
       { success: false, code, message } →  throws
   • Normalizes errors to { code, message, status, ... }
   • Attaches X-Request-Id for tracing
   • Dispatches `sjr:admin-session-expired` on 401 ONLY for
     authenticated requests, never for /auth/login,
     /auth/refresh, /auth/logout, or any `auth: false` call.
   • Supports AbortSignal passthrough and a per-request
     `timeoutMs` override.

   CHANGES IN THIS REVISION
   ---------------------------------------------------------
   • Hardened `tokenStorage` import — if it fails or is missing,
     falls back to a no-op getter instead of crashing the app.
   • `buildUrl` now handles a `BASE_URL` that already has a query.
   • `Content-Type: application/json` is set whenever a body is
     provided (including empty string "").
   • Abort detection checks both `err.name` and
     `controller.signal.aborted` for cross-browser reliability.
   • `auth.me()` uses a shorter default timeout (5s) since it's
     called on cold boot and shouldn't block the UI.
   • Signal propagation consistent across all route helpers.
   • Added `__adminApiSelfCheck()` for debugging.
========================================================= */

/* =========================================================
   TOKEN STORAGE (DEFENSIVE IMPORT)
   ---------------------------------------------------------
   The admin API client MUST NOT crash at import time if the
   token storage module is missing, renamed, or throws. We
   import it dynamically-ish via a try/catch and fall back to
   a no-op getter that returns null.
========================================================= */

let tokenStorage = null;

try {
    // Static import — but wrapped so bundlers that inline it
    // still let us catch runtime errors from the module body.
    // eslint-disable-next-line global-require, import/no-unresolved
    const mod = await import("./tokenStorage");
    tokenStorage = mod?.default ?? mod ?? null;
} catch {
    tokenStorage = null;
}

const safeTokenStorage = tokenStorage || {
    getAccessToken: () => null,
    getRefreshToken: () => null,
};

/* =========================================================
   CONFIG
========================================================= */

const BASE_URL = (() => {
    try {
        if (
            typeof import.meta !== "undefined" &&
            import.meta &&
            import.meta.env
        ) {
            const raw =
                import.meta.env.VITE_ADMIN_API_BASE_URL ||
                import.meta.env.VITE_API_BASE_URL ||
                import.meta.env.VITE_API_URL;
            if (typeof raw === "string" && raw.trim()) {
                return raw.trim().replace(/\/+$/, "") + "/admin";
            }
        }
    } catch {
        /* ignore */
    }
    return "/api/admin";
})();

const DEFAULT_TIMEOUT_MS = 15000;
const AUTH_ME_TIMEOUT_MS = 5000;

/* Credentials mode — "same-origin" is correct when the API
   lives on the same host. Override to "include" if your
   admin API is on a sibling subdomain that sets cookies. */
const CREDENTIALS_MODE = (() => {
    try {
        if (
            typeof import.meta !== "undefined" &&
            import.meta &&
            import.meta.env
        ) {
            const raw = import.meta.env.VITE_ADMIN_API_CREDENTIALS;
            if (raw === "include" || raw === "same-origin" || raw === "omit") {
                return raw;
            }
        }
    } catch {
        /* ignore */
    }
    return "same-origin";
})();

const IS_PROD = (() => {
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

/* Endpoints that should NEVER trigger session-expiry,
   regardless of auth flag. Keep in sync with adminAuthRoutes. */
const AUTH_BOOTSTRAP_PATHS = Object.freeze([
    "/auth/login",
    "/auth/refresh",
    "/auth/logout",
]);

const AUTH_BOOTSTRAP_PATH_SET = Object.freeze(
    new Set(AUTH_BOOTSTRAP_PATHS)
);

const SESSION_EXPIRED_EVENT = "sjr:admin-session-expired";

/* =========================================================
   OPTIONAL TOKEN GETTER OVERRIDE
========================================================= */

const defaultTokenGetter = () => {
    try {
        return safeTokenStorage.getAccessToken();
    } catch {
        return null;
    }
};

let tokenGetter = defaultTokenGetter;

/**
 * Replace the default token resolver. Pass `null` to restore
 * the default (reads from `tokenStorage`).
 *
 * @param {(() => string | null) | null} fn
 */
export function setAdminTokenGetter(fn) {
    if (fn === null) {
        tokenGetter = defaultTokenGetter;
        return;
    }
    if (typeof fn === "function") tokenGetter = fn;
}

/* =========================================================
   PATH NORMALIZATION
========================================================= */

function normalizePath(rawPath) {
    let p = String(rawPath || "");
    if (!p.startsWith("/")) p = `/${p}`;

    const hashIdx = p.indexOf("#");
    if (hashIdx !== -1) p = p.slice(0, hashIdx);

    const qIdx = p.indexOf("?");
    if (qIdx !== -1) p = p.slice(0, qIdx);

    if (p.length > 1) {
        p = p.replace(/\/+$/, "");
        if (p === "") p = "/";
    }

    return p;
}

function isAuthBootstrapPath(path) {
    if (!path) return false;
    return AUTH_BOOTSTRAP_PATH_SET.has(normalizePath(path));
}

/* =========================================================
   ERROR CLASS
========================================================= */

export class AdminApiError extends Error {
    constructor({
        code,
        message,
        status,
        locked_until,
        retry_after,
        details,
        cause,
    } = {}) {
        super(message || "Admin API request failed.");
        this.code = code || "ADMIN_API_ERROR";

        /* Cancelled requests identify as AbortError so callers
           (the Redux thunks) can distinguish "cancelled" from
           "failed". Everything else keeps the AdminApiError name. */
        this.name =
            this.code === "ADMIN_REQUEST_ABORTED"
                ? "AbortError"
                : "AdminApiError";

        this.status = Number.isInteger(status) ? status : 500;
        if (locked_until) this.locked_until = locked_until;
        if (Number.isFinite(retry_after)) this.retry_after = retry_after;
        if (details !== undefined) this.details = details;
        if (cause !== undefined) this.cause = cause;
    }
}

/* =========================================================
   HELPERS
========================================================= */

function makeRequestId() {
    try {
        if (
            typeof crypto !== "undefined" &&
            typeof crypto.randomUUID === "function"
        ) {
            return crypto.randomUUID();
        }
    } catch {
        /* ignore */
    }
    return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function buildUrl(path, query) {
    const rel = path.startsWith("/") ? path : `/${path}`;
    let url = `${BASE_URL}${rel}`;

    if (query && typeof query === "object") {
        const usp = new URLSearchParams();
        for (const [k, v] of Object.entries(query)) {
            if (v === undefined || v === null || v === "") continue;
            if (Array.isArray(v)) {
                for (const item of v) {
                    if (item === undefined || item === null || item === "")
                        continue;
                    usp.append(k, String(item));
                }
            } else {
                usp.append(k, String(v));
            }
        }
        const qs = usp.toString();
        if (qs) url += (url.includes("?") ? "&" : "?") + qs;
    }
    return url;
}

/**
 * Safely parse a JSON response body. Returns:
 *   • null for empty bodies
 *   • parsed object for valid JSON
 *   • { _raw: text } for non-JSON payloads
 * Never throws.
 */
async function parseJsonSafe(response) {
    let text = "";
    try {
        text = await response.text();
    } catch {
        return null;
    }
    if (!text) return null;
    try {
        return JSON.parse(text);
    } catch {
        return { _raw: text };
    }
}

/**
 * Extract a normalized error payload from an arbitrary body.
 * Handles:
 *   { code, message, status, ... }
 *   { success: false, code, message }
 *   { error: { code, message } }
 *   { error: "..." }
 */
function extractErrorPayload(body, fallbackMessage) {
    if (body && typeof body === "object") {
        const nested =
            body.error && typeof body.error === "object" ? body.error : null;

        const code =
            body.code || (nested && nested.code) || "ADMIN_API_ERROR";

        const message =
            body.message ||
            (typeof body.error === "string" ? body.error : null) ||
            (nested && nested.message) ||
            fallbackMessage ||
            "Request failed.";

        const status = Number.isInteger(body.status)
            ? body.status
            : nested && Number.isInteger(nested.status)
            ? nested.status
            : undefined;

        const locked_until =
            body.locked_until || (nested && nested.locked_until);

        const retry_after = Number.isFinite(body.retry_after_seconds)
            ? body.retry_after_seconds
            : Number.isFinite(body.retry_after)
            ? body.retry_after
            : nested && Number.isFinite(nested.retry_after)
            ? nested.retry_after
            : undefined;

        const details =
            body.details !== undefined
                ? body.details
                : nested && nested.details !== undefined
                ? nested.details
                : undefined;

        return { code, message, status, locked_until, retry_after, details };
    }

    return {
        code: "ADMIN_API_ERROR",
        message: fallbackMessage || "Request failed.",
    };
}

function dispatchSessionExpired(detail) {
    try {
        if (
            typeof window !== "undefined" &&
            typeof window.dispatchEvent === "function"
        ) {
            window.dispatchEvent(
                new CustomEvent(SESSION_EXPIRED_EVENT, {
                    detail: { ...detail, ts: Date.now() },
                })
            );
        }
    } catch {
        /* ignore */
    }
}

function linkSignal(externalSignal, controller) {
    if (!externalSignal || !controller) return () => {};

    if (externalSignal.aborted) {
        controller.abort();
        return () => {};
    }

    const onAbort = () => controller.abort();
    externalSignal.addEventListener("abort", onAbort, { once: true });
    return () => externalSignal.removeEventListener("abort", onAbort);
}

/* =========================================================
   CORE REQUEST
========================================================= */

/**
 * @param {"GET"|"POST"|"PUT"|"PATCH"|"DELETE"} method
 * @param {string} path
 * @param {object} [opts]
 * @param {any} [opts.body]
 * @param {object} [opts.query]
 * @param {boolean} [opts.auth=true]
 * @param {AbortSignal} [opts.signal]
 * @param {object} [opts.headers]
 * @param {number} [opts.timeoutMs]   per-request timeout override
 * @returns {Promise<any>}
 */
export async function request(
    method,
    path,
    {
        body,
        query,
        auth = true,
        signal: externalSignal,
        headers: extraHeaders,
        timeoutMs,
    } = {}
) {
    const headers = {
        Accept: "application/json",
        "X-Request-Id": makeRequestId(),
        ...(extraHeaders || {}),
    };

    /* Only set Content-Type when a body is actually provided.
       `body === ""` is a valid body (empty string). */
    const hasBody = body !== undefined && body !== null;
    if (hasBody) {
        headers["Content-Type"] = "application/json";
    }

    /* Read the token ONCE to avoid a `Bearer null` header. */
    const token = auth ? tokenGetter() : null;
    const hasAuthHeader = Boolean(token);

    if (hasAuthHeader) {
        headers.Authorization = `Bearer ${token}`;
    }

    const controller =
        typeof AbortController !== "undefined" ? new AbortController() : null;

    const unlinkExternal = controller
        ? linkSignal(externalSignal, controller)
        : () => {};

    const effectiveTimeout =
        Number.isFinite(timeoutMs) && timeoutMs > 0
            ? timeoutMs
            : DEFAULT_TIMEOUT_MS;

    let timedOut = false;
    const timer = controller
        ? setTimeout(() => {
              timedOut = true;
              controller.abort();
          }, effectiveTimeout)
        : null;

    let response;
    try {
        response = await axiosRequest(buildUrl(path, query), {
            method,
            headers,
            body: hasBody ? JSON.stringify(body) : undefined,
            signal: controller ? controller.signal : undefined,
            credentials: CREDENTIALS_MODE,
        });
    } catch (err) {
        /* Cross-browser abort detection: modern browsers set
           err.name === "AbortError". Older ones fire the DOMException
           on controller.signal.aborted. Check both. */
        const aborted =
            (err && err.name === "AbortError") ||
            (controller && controller.signal && controller.signal.aborted);

        if (aborted) {
            /* Timeout wins over "cancelled" so a slow server is
               reported as a timeout, not a user cancel. */
            if (timedOut) {
                throw new AdminApiError({
                    code: "ADMIN_REQUEST_TIMEOUT",
                    message: "Request timed out.",
                    status: 408,
                    cause: err,
                });
            }
            throw new AdminApiError({
                code: "ADMIN_REQUEST_ABORTED",
                message: "Request was cancelled.",
                status: 0,
                cause: err,
            });
        }

        throw new AdminApiError({
            code: "ADMIN_NETWORK_ERROR",
            message: (err && err.message) || "Network error.",
            status: 0,
            cause: err,
        });
    } finally {
        if (timer) clearTimeout(timer);
        unlinkExternal();
    }

    const parsed = await parseJsonSafe(response);

    /* SUCCESS — unwrap { success: true, data: ... } */
    if (response.ok) {
        if (parsed && typeof parsed === "object") {
            if (parsed.success === false) {
                throw new AdminApiError(
                    extractErrorPayload(parsed, "Request failed.")
                );
            }
            if (Object.prototype.hasOwnProperty.call(parsed, "data")) {
                return parsed.data;
            }
        }
        return parsed;
    }

    /* ERROR — normalize; emit session-expired only for
       authenticated, non-bootstrap 401s. */
    const payload = extractErrorPayload(parsed, `HTTP ${response.status}`);
    const status = payload.status || response.status;

    const shouldEmitSessionExpired =
        status === 401 &&
        hasAuthHeader === true &&
        !isAuthBootstrapPath(path);

    if (shouldEmitSessionExpired) {
        dispatchSessionExpired({
            endpoint: path,
            code: payload.code || "ADMIN_TOKEN_EXPIRED",
            status: 401,
        });
    }

    throw new AdminApiError({ ...payload, status });
}

/* =========================================================
   ROUTE GROUPS
========================================================= */

export const auth = {
    login: (payload, options = {}) =>
        request("POST", "/auth/login", {
            body: payload,
            auth: false,
            signal: options.signal,
        }),

    /**
     * @param {object} [payload]  optional `{ refreshToken }`
     * @param {object} [options]  { signal? }
     */
    refresh: (payload, options = {}) => {
        const body =
            payload && typeof payload === "object"
                ? payload
                : payload === undefined || payload === null
                ? (() => {
                      try {
                          const rt = safeTokenStorage.getRefreshToken();
                          return rt ? { refreshToken: rt } : {};
                      } catch {
                          return {};
                      }
                  })()
                : {};

        return request("POST", "/auth/refresh", {
            body,
            auth: false,
            signal: options.signal,
        });
    },

    logout: (options = {}) =>
        request("POST", "/auth/logout", {
            body: {},
            auth: false,
            signal: options.signal,
        }),

    me: (options = {}) =>
        request("GET", "/auth/me", {
            signal: options.signal,
            timeoutMs: AUTH_ME_TIMEOUT_MS,
        }),
};

export const sellers = {
    list: (query, options = {}) =>
        request("GET", "/sellers", {
            query,
            signal: options.signal,
        }),

    getOne: (id, options = {}) =>
        request("GET", `/sellers/${encodeURIComponent(id)}`, {
            signal: options.signal,
        }),

    approve: (id, options = {}) =>
        request("POST", `/sellers/${encodeURIComponent(id)}/approve`, {
            body: {},
            signal: options.signal,
        }),

    reject: (id, payload = {}, options = {}) =>
        request("POST", `/sellers/${encodeURIComponent(id)}/reject`, {
            body: payload,
            signal: options.signal,
        }),

    suspend: (id, payload = {}, options = {}) =>
        request("POST", `/sellers/${encodeURIComponent(id)}/suspend`, {
            body: payload,
            signal: options.signal,
        }),

    reactivate: (id, options = {}) =>
        request("POST", `/sellers/${encodeURIComponent(id)}/reactivate`, {
            body: {},
            signal: options.signal,
        }),

    seed: (payload, options = {}) =>
        request("POST", "/sellers/_seed", {
            body: payload,
            signal: options.signal,
        }),
};

export const products = {
    list: (query, options = {}) =>
        request("GET", "/products", {
            query,
            signal: options.signal,
        }),

    getOne: (id, options = {}) =>
        request("GET", `/products/${encodeURIComponent(id)}`, {
            signal: options.signal,
        }),

    approve: (id, options = {}) =>
        request("POST", `/products/${encodeURIComponent(id)}/approve`, {
            body: {},
            signal: options.signal,
        }),

    reject: (id, payload = {}, options = {}) =>
        request("POST", `/products/${encodeURIComponent(id)}/reject`, {
            body: payload,
            signal: options.signal,
        }),

    feature: (id, options = {}) =>
        request("POST", `/products/${encodeURIComponent(id)}/feature`, {
            body: {},
            signal: options.signal,
        }),

    unfeature: (id, options = {}) =>
        request("POST", `/products/${encodeURIComponent(id)}/unfeature`, {
            body: {},
            signal: options.signal,
        }),

    remove: (id, { force = false, signal } = {}) =>
        request("DELETE", `/products/${encodeURIComponent(id)}`, {
            query: force ? { force: "true" } : undefined,
            signal,
        }),

    seed: (payload, options = {}) =>
        request("POST", "/products/_seed", {
            body: payload,
            signal: options.signal,
        }),
};

export const categories = {
    list: (query, options = {}) =>
        request("GET", "/categories", {
            query,
            signal: options.signal,
        }),

    getOne: (id, options = {}) =>
        request("GET", `/categories/${encodeURIComponent(id)}`, {
            signal: options.signal,
        }),

    create: (payload, options = {}) =>
        request("POST", "/categories", {
            body: payload,
            signal: options.signal,
        }),

    update: (id, patch, options = {}) =>
        request("PATCH", `/categories/${encodeURIComponent(id)}`, {
            body: patch,
            signal: options.signal,
        }),

    replace: (id, patch, options = {}) =>
        request("PUT", `/categories/${encodeURIComponent(id)}`, {
            body: patch,
            signal: options.signal,
        }),

    remove: (id, options = {}) =>
        request("DELETE", `/categories/${encodeURIComponent(id)}`, {
            signal: options.signal,
        }),

    restore: (id, options = {}) =>
        request("POST", `/categories/${encodeURIComponent(id)}/restore`, {
            body: {},
            signal: options.signal,
        }),

    reorder: (payload, options = {}) =>
        request("POST", "/categories/reorder", {
            body: payload,
            signal: options.signal,
        }),
};

export const dashboard = {
    summary: (query, options = {}) =>
        request("GET", "/dashboard/summary", {
            query,
            signal: options.signal,
        }),

    auditLogs: (query, options = {}) =>
        request("GET", "/audit-logs", {
            query,
            signal: options.signal,
        }),
};

/* =========================================================
   DEV-ONLY SEED ENDPOINTS
========================================================= */

export const devOnly = IS_PROD
    ? Object.freeze({})
    : Object.freeze({
          seedProduct: (payload, options = {}) =>
              products.seed(payload, options),
          seedSeller: (payload, options = {}) =>
              sellers.seed(payload, options),
      });

/* =========================================================
   SELF-CHECK (DEBUG HELPER)
   ---------------------------------------------------------
   Call from the browser console:
     import("/src/redux/admin/store/adminApiClient.js")
       .then(m => m.__adminApiSelfCheck())

   Logs a summary of the client's runtime state so you can
   confirm the token storage hookup, the base URL, and the
   current token.
========================================================= */

export function __adminApiSelfCheck() {
    let tokenPreview = null;
    try {
        const t = tokenGetter();
        tokenPreview = t ? `${t.slice(0, 12)}…` : null;
    } catch (err) {
        tokenPreview = `ERROR: ${err?.message || err}`;
    }

    const summary = {
        BASE_URL,
        CREDENTIALS_MODE,
        IS_PROD,
        DEFAULT_TIMEOUT_MS,
        AUTH_ME_TIMEOUT_MS,
        AUTH_BOOTSTRAP_PATHS,
        SESSION_EXPIRED_EVENT,
        tokenStorageWired: Boolean(tokenStorage),
        tokenPreview,
        hasCustomTokenGetter: tokenGetter !== defaultTokenGetter,
    };

    // eslint-disable-next-line no-console
    console.table(summary);
    return summary;
}

/* =========================================================
   DEFAULT EXPORT
========================================================= */

const adminApiClient = {
    request,
    auth,
    sellers,
    products,
    categories,
    dashboard,
    devOnly,
    BASE_URL,
    AdminApiError,
    SESSION_EXPIRED_EVENT,
    setAdminTokenGetter,
    __adminApiSelfCheck,
};

export {
    BASE_URL,
    IS_PROD,
    CREDENTIALS_MODE,
    DEFAULT_TIMEOUT_MS,
    AUTH_ME_TIMEOUT_MS,
    AUTH_BOOTSTRAP_PATHS,
    AUTH_BOOTSTRAP_PATH_SET,
    SESSION_EXPIRED_EVENT,
    isAuthBootstrapPath,
    normalizePath,
};

export default adminApiClient;