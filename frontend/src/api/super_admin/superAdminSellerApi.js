"use strict";

import { axiosRequest } from "../../lib/axiosRequest.js";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN — SELLER API (CLIENT)

   FILE: src/api/super_admin/superAdminSellerApi.js

   FIXES IN THIS REVISION (round 6)
   ---------------------------------------------------------
   • 🔴 CRITICAL: `seedSeller` now forwards `password`. The
     controller and its validator require `name`, `email`,
     `phone`, AND `password`. Prior revisions sent only
     `{ name, email, phone }`, which caused the server to
     reject every request with `400 SELLER_INVALID_INPUT`
     and `field: "password"`.

   • 🔴 FIX: `seedSeller` validates the password length
     client-side (8–72 chars) before the network round-trip.
     This mirrors the server's `LIMITS.password` and
     prevents a wasted API call when the password is
     obviously invalid.

   • ✅ KEPT: round-5 fixes — `phone` validated and
     normalized to E.164; `name` and `email` required;
     `readResponseBody` destructure; pure `getAuthHeaders`;
     `getAuthHeaders()` inside the try; `extractMeta` query
     fallback; `notifyAuthInvalidated("401")`;
     `combineSignalWithTimeout` safe abort; no dead `auth`
     option; `seedSeller` X-Request-Id override.
========================================================= */

import {
  getSuperAdminToken as getSharedSuperAdminToken,
  isUsableToken,
  purgeStoredAuth,
  safeLocalStorage,
  safeSessionStorage,
  TOKEN_STORAGE_KEYS,
  PRIMARY_TOKEN_STORAGE_KEY,
  PRIMARY_REFRESH_TOKEN_STORAGE_KEY,
  PRIMARY_MFA_TOKEN_STORAGE_KEY,
  PRIMARY_SUPER_ADMIN_STORAGE_KEY,
} from "./sharedStorage";

import { notifyAuthInvalidated } from "./authInvalidationBridge";

/* =========================================================
   ENVIRONMENT DETECTION
========================================================= */

function readImportMetaEnv() {
  try {
    if (typeof import.meta !== "undefined" && import.meta && import.meta.env) {
      return import.meta.env;
    }
  } catch {
    /* unreachable in ESM */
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

function isDev() {
  if (META_ENV) {
    if (typeof META_ENV.DEV === "boolean") return META_ENV.DEV;
    if (typeof META_ENV.MODE === "string") return META_ENV.MODE !== "production";
  }
  if (PROC_ENV) return PROC_ENV.NODE_ENV !== "production";
  return false;
}

function isXClientEnabled() {
  try {
    if (META_ENV) {
      const raw = String(META_ENV.VITE_ENABLE_X_CLIENT || "")
        .trim()
        .toLowerCase();
      return raw !== "false";
    }
  } catch {
    /* ignore */
  }
  return true;
}

const IS_DEV = isDev();
const ENABLE_X_CLIENT = isXClientEnabled();

/* =========================================================
   BASE URLS
========================================================= */

const RAW_API_BASE_URL =
  (META_ENV && (META_ENV.VITE_API_BASE_URL || META_ENV.VITE_API_URL)) ||
  (PROC_ENV &&
    (PROC_ENV.REACT_APP_API_BASE_URL ||
      PROC_ENV.NEXT_PUBLIC_API_BASE_URL ||
      PROC_ENV.API_BASE_URL)) ||
  "http://localhost:5000";

const API_BASE_URL = String(RAW_API_BASE_URL).trim().replace(/\/+$/, "");
const SUPER_ADMIN_API_URL = `${API_BASE_URL}/api/super-admin`;
const SUPER_ADMIN_SELLERS_API_URL = `${SUPER_ADMIN_API_URL}/sellers`;

const REQUEST_TIMEOUT_MS = 30_000;

/* =========================================================
   SORT / STATUS / BULK ENUMS
========================================================= */

const ALLOWED_STATUSES = Object.freeze([
  "pending",
  "approved",
  "rejected",
  "suspended",
  "active",
  "inactive",
  "blocked",
]);

const ALLOWED_SORTS = Object.freeze([
  "newest",
  "oldest",
  "name_asc",
  "name_desc",
  "store_asc",
  "store_desc",
  "status_asc",
]);

const ALLOWED_BULK_ACTIONS = Object.freeze([
  "approve",
  "reject",
  "suspend",
  "reinstate",
  "activate",
  "deactivate",
]);

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const MAX_BULK_IDS = 100;
const MAX_REASON_LENGTH = 500;

/* =========================================================
   SEED LIMITS (mirror the controller/validator rules)
========================================================= */

const SEED_NAME_MIN = 2;
const SEED_NAME_MAX = 80;
const SEED_EMAIL_MAX = 254;
const SEED_EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SEED_PHONE_NATIONAL = /^[6-9]\d{9}$/;
const SEED_PHONE_DIGITS = 10;
const SEED_PHONE_COUNTRY_CODE = "+91";
const SEED_PASSWORD_MIN = 8;
const SEED_PASSWORD_MAX = 72;

/* =========================================================
   ERROR CLASS
========================================================= */

class SuperAdminSellerApiError extends Error {
  constructor(message, options = {}) {
    super(message || "Super-admin seller request failed.");
    this.name = "SuperAdminSellerApiError";

    this.status = options.status ?? null;
    this.statusCode = options.status ?? null;
    this.code = options.code ?? null;
    this.field = options.field ?? null;
    this.details = options.details ?? null;
    this.errors = options.errors ?? null;
    this.response = options.response ?? null;
    this.requestId = options.requestId ?? null;

    if (options.authError === true) this.authError = true;
    if (typeof options.retryAfterSeconds === "number") {
      this.retryAfterSeconds = options.retryAfterSeconds;
    }
    if (options.originalError !== undefined) {
      this.originalError = options.originalError;
    }
    if (typeof options.url === "string") this.url = options.url;
    if (typeof options.path === "string") this.path = options.path;
    if (options.isTimeout === true) this.isTimeout = true;
  }
}

/* =========================================================
   ERROR INSPECTION HELPERS
========================================================= */

const isAuthError = (error) => {
  if (!error) return false;
  if (error.authError === true) return true;
  if (error.code === "SUPER_ADMIN_TOKEN_MISSING") return true;
  return error.status === 401 || error.status === 403;
};

const isRateLimitError = (error) => Boolean(error && error.status === 429);

const isFieldError = (error) =>
  Boolean(error && typeof error.field === "string" && error.field.length > 0);

const isNotFoundError = (error) =>
  Boolean(error && (error.status === 404 || error.code === "SELLER_NOT_FOUND"));

const isInvalidStateError = (error) =>
  Boolean(error && error.code === "SELLER_INVALID_STATE");

const isConflictError = (error) =>
  Boolean(
    error &&
      (error.status === 409 ||
        error.code === "SELLER_CONFLICT" ||
        error.code === "SUPER_ADMIN_CONFLICT")
  );

/* =========================================================
   SMALL HELPERS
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
   TOKEN LOOKUP — delegated to sharedStorage
========================================================= */

const getSuperAdminToken = getSharedSuperAdminToken;

/* =========================================================
   AUTH HEADERS
   ---------------------------------------------------------
   Pure function: build the Authorization header from the
   stored token, or throw `SUPER_ADMIN_TOKEN_MISSING`. Side
   effects live in `jsonRequest`'s catch block.
========================================================= */

const getAuthHeaders = () => {
  const token = getSuperAdminToken();
  if (!token) {
    throw new SuperAdminSellerApiError(
      "Super-admin authentication token is missing. Please login again.",
      {
        code: "SUPER_ADMIN_TOKEN_MISSING",
        status: 401,
        authError: true,
      }
    );
  }
  return { Authorization: `Bearer ${token}` };
};

/* =========================================================
   URL HELPERS
========================================================= */

const buildUrl = (path = "", searchParams = null) => {
  const clean = String(path).replace(/^\/+/, "");
  const base = clean
    ? `${SUPER_ADMIN_SELLERS_API_URL}/${clean}`
    : SUPER_ADMIN_SELLERS_API_URL;

  if (!searchParams) return base;

  const qs = toQueryString(searchParams);
  return qs ? `${base}?${qs}` : base;
};

const toQueryString = (params) => {
  if (!isPlainObject(params)) return "";
  const usp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (typeof value === "string" && value.trim() === "") continue;
    usp.append(key, String(value));
  }
  return usp.toString();
};

/* =========================================================
   ABORT + TIMEOUT
========================================================= */

const safeAbort = (controller, reason) => {
  try {
    if (reason !== undefined) controller.abort(reason);
    else controller.abort();
  } catch {
    try {
      controller.abort();
    } catch {
      /* fully give up */
    }
  }
};

const combineSignalWithTimeout = (externalSignal) => {
  if (typeof AbortController === "undefined") {
    return { signal: undefined, cleanup: () => {} };
  }

  const controller = new AbortController();

  const timeoutId = setTimeout(() => {
    let reason;
    try {
      if (typeof DOMException === "function") {
        reason = new DOMException("Request timed out.", "TimeoutError");
      }
    } catch {
      /* ignore — safeAbort handles undefined reason */
    }
    safeAbort(controller, reason);
  }, REQUEST_TIMEOUT_MS);

  let externalHandler = null;

  if (externalSignal) {
    if (externalSignal.aborted) {
      safeAbort(controller, externalSignal.reason);
    } else {
      externalHandler = () => {
        safeAbort(controller, externalSignal.reason);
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
   RESPONSE PARSING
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

const parsePositiveInt = (v) => {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
};

const extractMeta = (response, result, query) => {
  const headerNum = (name) => {
    if (!response?.headers || typeof response.headers.get !== "function") {
      return null;
    }
    return parsePositiveInt(response.headers.get(name));
  };

  const bodyMeta = isPlainObject(result?.meta) ? result.meta : null;

  const total = headerNum("x-total-count") ?? parsePositiveInt(bodyMeta?.total);
  const page =
    headerNum("x-page") ??
    parsePositiveInt(bodyMeta?.page) ??
    parsePositiveInt(query?.page);
  const pageSize =
    headerNum("x-page-size") ??
    parsePositiveInt(bodyMeta?.pageSize) ??
    parsePositiveInt(query?.limit);

  if (total === null && page === null && pageSize === null) return null;

  return { total, page, pageSize };
};

const parseResponse = async (response, requestId, query) => {
  if (response.status === 204 || response.status === 205) {
    return { data: null, meta: null, requestId };
  }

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
    const { data, rawText: bodyText } = await readResponseBody(response);
    rawText = bodyText;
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

    const error = new SuperAdminSellerApiError(message, {
      status: response.status,
      code: result?.code || result?.errorCode || null,
      field: extractErrorField(result),
      details: result?.details || null,
      errors: result?.errors || null,
      response: result,
      requestId,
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
      console.error(
        `[superAdminSellerApi] ${response.status} response:`,
        result
      );
    }

    if (response.status === 401) {
      error.authError = true;
      try {
        purgeStoredAuth();
      } catch {
        /* ignore */
      }
      try {
        notifyAuthInvalidated("401");
      } catch {
        /* ignore */
      }
    }

    if (response.status === 403) {
      error.authError = true;
    }

    throw error;
  }

  const meta = extractMeta(response, result, query);

  return { data: result, meta, requestId };
};

/* =========================================================
   CORE REQUEST
========================================================= */

const jsonRequest = async (
  path,
  { method = "GET", body, query, signal, extraHeaders = null } = {}
) => {
  const requestId = generateRequestId();

  const headers = {
    Accept: "application/json",
    "X-Request-Id": requestId,
  };

  if (ENABLE_X_CLIENT) {
    headers["X-Client"] = "SJRCrownia/SuperAdminSellerApi";
  }

  if (extraHeaders && typeof extraHeaders === "object") {
    for (const [k, v] of Object.entries(extraHeaders)) {
      if (typeof k === "string" && k.trim()) {
        try {
          headers[k] = String(v);
        } catch {
          /* ignore (e.g. Symbol) */
        }
      }
    }
  }

  const options = {
    method,
    headers,
    credentials: "include",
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

  const requestUrl = buildUrl(path, query);

  const { signal: composedSignal, cleanup } =
    combineSignalWithTimeout(signal);
  if (composedSignal) options.signal = composedSignal;

  const createTimeoutError = () =>
    new SuperAdminSellerApiError("Request timed out. Please try again.", {
      code: "TIMEOUT",
      status: 408,
      isTimeout: true,
      url: requestUrl,
      path,
      requestId,
    });

  const isTimeoutAbort = (err) =>
    err?.name === "TimeoutError" ||
    (err?.name === "AbortError" && !(signal && signal.aborted === true));

  try {
    Object.assign(headers, getAuthHeaders());

    if (IS_DEV) {
      // eslint-disable-next-line no-console
      console.debug(`[superAdminSellerApi] → ${method} ${requestUrl}`, {
        body: hasBody ? body : undefined,
      });
    }

    const response = await axiosRequest(requestUrl, options);
    return await parseResponse(response, requestId, query);
  } catch (err) {
    if (err instanceof SuperAdminSellerApiError) {
      if (err.code === "SUPER_ADMIN_TOKEN_MISSING") {
        try {
          purgeStoredAuth();
        } catch {
          /* ignore */
        }
        try {
          notifyAuthInvalidated("token-missing");
        } catch {
          /* ignore */
        }
        if (!err.url) err.url = requestUrl;
        if (!err.path) err.path = path;
        if (!err.requestId) err.requestId = requestId;
      }
      throw err;
    }
    if (isTimeoutAbort(err)) throw createTimeoutError();
    if (err?.name === "AbortError") throw err;

    throw new SuperAdminSellerApiError(
      "Unable to connect to the super-admin seller API.",
      {
        code: "NETWORK_ERROR",
        originalError: err,
        url: requestUrl,
        path,
        requestId,
      }
    );
  } finally {
    cleanup();
  }
};

/* =========================================================
   ID / PAYLOAD VALIDATION
========================================================= */

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NUMERIC_ID = /^[1-9]\d{0,14}$/;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeSellerId = (raw) => {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;

  const lowered = s.toLowerCase();
  if (UUID_V4.test(lowered)) return lowered;

  const stripped = s.replace(/^0+/, "");
  if (!stripped || !NUMERIC_ID.test(stripped)) return null;

  const n = Number(stripped);
  if (!Number.isSafeInteger(n) || n <= 0) return null;

  return String(n);
};

const assertSellerId = (raw) => {
  const normalized = normalizeSellerId(raw);
  if (!normalized) {
    throw new SuperAdminSellerApiError(
      "sellerId must be a positive integer or a UUID v4.",
      { code: "INVALID_ARGUMENT", field: "id" }
    );
  }
  return normalized;
};

const assertReason = (reason, { required = false } = {}) => {
  if (reason === undefined || reason === null || reason === "") {
    if (required) {
      throw new SuperAdminSellerApiError(
        "reason is required for this action.",
        { code: "INVALID_ARGUMENT", field: "reason" }
      );
    }
    return null;
  }
  if (typeof reason !== "string") {
    throw new SuperAdminSellerApiError("reason must be a string.", {
      code: "INVALID_ARGUMENT",
      field: "reason",
    });
  }
  const clean = reason.trim();
  if (clean.length < 3) {
    throw new SuperAdminSellerApiError(
      "reason must be at least 3 characters.",
      { code: "INVALID_ARGUMENT", field: "reason" }
    );
  }
  if (clean.length > MAX_REASON_LENGTH) {
    throw new SuperAdminSellerApiError(
      `reason must be at most ${MAX_REASON_LENGTH} characters.`,
      { code: "INVALID_ARGUMENT", field: "reason" }
    );
  }
  return clean;
};

const assertNote = (note) => {
  if (note === undefined || note === null || note === "") return null;
  if (typeof note !== "string") {
    throw new SuperAdminSellerApiError("note must be a string.", {
      code: "INVALID_ARGUMENT",
      field: "note",
    });
  }
  const clean = note.trim();
  if (clean.length > MAX_REASON_LENGTH) {
    throw new SuperAdminSellerApiError(
      `note must be at most ${MAX_REASON_LENGTH} characters.`,
      { code: "INVALID_ARGUMENT", field: "note" }
    );
  }
  return clean.length === 0 ? null : clean;
};

/* =========================================================
   SEED FIELD NORMALIZERS — mirror the controller's rules
========================================================= */

/**
 * Normalize a name string:
 *   - Trim.
 *   - Reject empty.
 *   - 2–80 characters.
 *   - Reject control characters.
 */
const normalizeSeedName = (raw) => {
  if (typeof raw !== "string") {
    return { ok: false, reason: "Name is required." };
  }
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, reason: "Name is required." };
  if (trimmed.length < SEED_NAME_MIN) {
    return {
      ok: false,
      reason: `Name must be at least ${SEED_NAME_MIN} characters.`,
    };
  }
  if (trimmed.length > SEED_NAME_MAX) {
    return {
      ok: false,
      reason: `Name must be at most ${SEED_NAME_MAX} characters.`,
    };
  }
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) {
    return { ok: false, reason: "Name contains invalid characters." };
  }
  return { ok: true, value: trimmed };
};

/**
 * Normalize an email string:
 *   - Trim + lowercase.
 *   - Reject empty.
 *   - Basic shape (one @, a dot in the domain).
 *   - 254 characters max (RFC 5321).
 */
const normalizeSeedEmail = (raw) => {
  if (typeof raw !== "string") {
    return { ok: false, reason: "Email is required." };
  }
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return { ok: false, reason: "Email is required." };
  if (trimmed.length > SEED_EMAIL_MAX) {
    return {
      ok: false,
      reason: `Email must be at most ${SEED_EMAIL_MAX} characters.`,
    };
  }
  if (!SEED_EMAIL_SHAPE.test(trimmed)) {
    return { ok: false, reason: "Enter a valid email address." };
  }
  return { ok: true, value: trimmed };
};

/**
 * Accepts:
 *   "9876543210"        → 9876543210
 *   "+919876543210"     → 9876543210
 *   "91 98765 43210"    → 9876543210
 *   "98765-43210"       → 9876543210
 * Returns the 10-digit national number, or an error.
 */
const normalizeSeedPhone = (raw) => {
  if (typeof raw !== "string") {
    return { ok: false, reason: "Phone number is required." };
  }
  const digits = raw.replace(/\D/g, "");
  if (!digits) {
    return { ok: false, reason: "Phone number is required." };
  }
  const national =
    digits.startsWith("91") && digits.length > SEED_PHONE_DIGITS
      ? digits.slice(2)
      : digits;
  if (national.length !== SEED_PHONE_DIGITS) {
    return {
      ok: false,
      reason: "Enter a 10-digit Indian mobile number.",
    };
  }
  if (!SEED_PHONE_NATIONAL.test(national)) {
    return {
      ok: false,
      reason: "Indian mobile numbers start with 6, 7, 8, or 9.",
    };
  }
  return { ok: true, value: national };
};

/** Convert normalized national digits to E.164. */
const toSeedPhoneE164 = (national) =>
  national ? `${SEED_PHONE_COUNTRY_CODE}${national}` : "";

/**
 * Normalize a password string:
 *   - Reject empty.
 *   - 8–72 characters (bcrypt limit).
 */
const normalizeSeedPassword = (raw) => {
  if (typeof raw !== "string") {
    return { ok: false, reason: "Password is required." };
  }
  if (raw.length === 0) {
    return { ok: false, reason: "Password is required." };
  }
  if (raw.length < SEED_PASSWORD_MIN) {
    return {
      ok: false,
      reason: `Password must be at least ${SEED_PASSWORD_MIN} characters.`,
    };
  }
  if (raw.length > SEED_PASSWORD_MAX) {
    return {
      ok: false,
      reason: `Password must be at most ${SEED_PASSWORD_MAX} characters (bcrypt limit).`,
    };
  }
  return { ok: true, value: raw };
};

/* =========================================================
   LIST
========================================================= */

const listSellers = async (query = {}, options = {}) => {
  const normalized = {};

  if (!isMissing(query.page)) {
    const n = Number(query.page);
    if (!Number.isSafeInteger(n) || n < 1) {
      throw new SuperAdminSellerApiError(
        "page must be a positive integer.",
        { code: "INVALID_ARGUMENT", field: "page" }
      );
    }
    normalized.page = n;
  }

  if (!isMissing(query.limit)) {
    const n = Number(query.limit);
    if (!Number.isSafeInteger(n) || n < 1 || n > MAX_PAGE_SIZE) {
      throw new SuperAdminSellerApiError(
        `limit must be between 1 and ${MAX_PAGE_SIZE}.`,
        { code: "INVALID_ARGUMENT", field: "limit" }
      );
    }
    normalized.limit = n;
  } else {
    normalized.limit = DEFAULT_PAGE_SIZE;
  }

  if (!isMissing(query.status)) {
    const s = String(query.status).trim().toLowerCase();
    if (!ALLOWED_STATUSES.includes(s)) {
      throw new SuperAdminSellerApiError(
        `status must be one of: ${ALLOWED_STATUSES.join(", ")}.`,
        { code: "INVALID_ARGUMENT", field: "status" }
      );
    }
    normalized.status = s;
  }

  if (!isMissing(query.q)) {
    normalized.q = String(query.q).trim();
  }

  if (!isMissing(query.sort)) {
    const s = String(query.sort).trim().toLowerCase();
    if (!ALLOWED_SORTS.includes(s)) {
      throw new SuperAdminSellerApiError(
        `sort must be one of: ${ALLOWED_SORTS.join(", ")}.`,
        { code: "INVALID_ARGUMENT", field: "sort" }
      );
    }
    normalized.sort = s;
  }

  return jsonRequest("", {
    method: "GET",
    query: normalized,
    signal: options.signal,
  });
};

/* =========================================================
   GET ONE
========================================================= */

const getSeller = async (sellerId, options = {}) => {
  const id = assertSellerId(sellerId);
  return jsonRequest(encodeURIComponent(id), {
    method: "GET",
    signal: options.signal,
  });
};

/* =========================================================
   APPROVE
========================================================= */

const approveSeller = async (sellerId, payload = {}, options = {}) => {
  const id = assertSellerId(sellerId);
  const body = {};
  const note = assertNote(payload?.note);
  if (note) body.note = note;

  return jsonRequest(`${encodeURIComponent(id)}/approve`, {
    method: "POST",
    body,
    signal: options.signal,
  });
};

/* =========================================================
   REJECT
========================================================= */

const rejectSeller = async (sellerId, payload = {}, options = {}) => {
  const id = assertSellerId(sellerId);
  const reason = assertReason(payload?.reason, { required: true });

  return jsonRequest(`${encodeURIComponent(id)}/reject`, {
    method: "POST",
    body: { reason },
    signal: options.signal,
  });
};

/* =========================================================
   SUSPEND
========================================================= */

const suspendSeller = async (sellerId, payload = {}, options = {}) => {
  const id = assertSellerId(sellerId);
  const reason = assertReason(payload?.reason, { required: true });

  return jsonRequest(`${encodeURIComponent(id)}/suspend`, {
    method: "POST",
    body: { reason },
    signal: options.signal,
  });
};

/* =========================================================
   REINSTATE
========================================================= */

const reinstateSeller = async (sellerId, payload = {}, options = {}) => {
  const id = assertSellerId(sellerId);
  const body = {};
  const note = assertNote(payload?.note);
  if (note) body.note = note;

  return jsonRequest(`${encodeURIComponent(id)}/reinstate`, {
    method: "POST",
    body,
    signal: options.signal,
  });
};

/* =========================================================
   REACTIVATE
========================================================= */

const reactivateSeller = async (sellerId, options = {}) => {
  const id = assertSellerId(sellerId);
  return jsonRequest(`${encodeURIComponent(id)}/reactivate`, {
    method: "POST",
    body: {},
    signal: options.signal,
  });
};

/* =========================================================
   ACTIVATE
========================================================= */

const activateSeller = async (sellerId, options = {}) => {
  const id = assertSellerId(sellerId);
  return jsonRequest(`${encodeURIComponent(id)}/activate`, {
    method: "POST",
    body: {},
    signal: options.signal,
  });
};

/* =========================================================
   DEACTIVATE
========================================================= */

const deactivateSeller = async (sellerId, options = {}) => {
  const id = assertSellerId(sellerId);
  return jsonRequest(`${encodeURIComponent(id)}/deactivate`, {
    method: "POST",
    body: {},
    signal: options.signal,
  });
};

/* =========================================================
   BULK
========================================================= */

const bulkSellerAction = async (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) {
    throw new SuperAdminSellerApiError(
      "bulkSellerAction requires a plain object payload.",
      { code: "INVALID_ARGUMENT" }
    );
  }

  if (isMissing(payload.action)) {
    throw new SuperAdminSellerApiError("action is required.", {
      code: "INVALID_ARGUMENT",
      field: "action",
    });
  }

  const action = String(payload.action).trim().toLowerCase();
  if (!ALLOWED_BULK_ACTIONS.includes(action)) {
    throw new SuperAdminSellerApiError(
      `action must be one of: ${ALLOWED_BULK_ACTIONS.join(", ")}.`,
      { code: "INVALID_ARGUMENT", field: "action" }
    );
  }

  if (!Array.isArray(payload.ids) || payload.ids.length === 0) {
    throw new SuperAdminSellerApiError(
      "ids must be a non-empty array.",
      { code: "INVALID_ARGUMENT", field: "ids" }
    );
  }

  if (payload.ids.length > MAX_BULK_IDS) {
    throw new SuperAdminSellerApiError(
      `ids must contain at most ${MAX_BULK_IDS} entries.`,
      { code: "INVALID_ARGUMENT", field: "ids" }
    );
  }

  const seen = new Set();
  const ids = [];
  for (const rawId of payload.ids) {
    const normalized = normalizeSellerId(rawId);
    if (!normalized) {
      throw new SuperAdminSellerApiError(
        `Invalid seller id in ids: ${String(rawId)}.`,
        { code: "INVALID_ARGUMENT", field: "ids" }
      );
    }
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    ids.push(normalized);
  }

  const requiresReason = action === "reject" || action === "suspend";
  const reason = assertReason(payload.reason, { required: requiresReason });

  const body = { action, ids };
  if (reason) body.reason = reason;

  return jsonRequest("bulk", {
    method: "POST",
    body,
    signal: options.signal,
  });
};

/* =========================================================
   DEV-ONLY SEED
   ---------------------------------------------------------
   POST /sellers/_seed — guarded at the router level by
   IS_PRODUCTION.

   🔴 `name`, `email`, `phone`, and `password` are all
   required. The controller rejects any request missing one
   of them with `400 SELLER_INVALID_INPUT` + `field`. This
   client fails fast on the same rules so the New Seller
   page can highlight the correct input without waiting for
   a network round-trip.
========================================================= */

const seedSeller = async (payload = {}, options = {}) => {
  /* ---- Validate name ---- */
  const nameResult = normalizeSeedName(payload?.name);
  if (!nameResult.ok) {
    throw new SuperAdminSellerApiError(nameResult.reason, {
      code: "INVALID_ARGUMENT",
      field: "name",
    });
  }

  /* ---- Validate email ---- */
  const emailResult = normalizeSeedEmail(payload?.email);
  if (!emailResult.ok) {
    throw new SuperAdminSellerApiError(emailResult.reason, {
      code: "INVALID_ARGUMENT",
      field: "email",
    });
  }

  /* ---- Validate phone ---- */
  const phoneResult = normalizeSeedPhone(payload?.phone);
  if (!phoneResult.ok) {
    throw new SuperAdminSellerApiError(phoneResult.reason, {
      code: "INVALID_ARGUMENT",
      field: "phone",
    });
  }

  /* ---- Validate password ---- */
  const passwordResult = normalizeSeedPassword(payload?.password);
  if (!passwordResult.ok) {
    throw new SuperAdminSellerApiError(passwordResult.reason, {
      code: "INVALID_ARGUMENT",
      field: "password",
    });
  }

  const body = {
    name: nameResult.value,
    email: emailResult.value,
    phone: toSeedPhoneE164(phoneResult.value),
    password: passwordResult.value,
  };

  const extraHeaders = {};
  if (!isMissing(options.requestId)) {
    extraHeaders["X-Request-Id"] = String(options.requestId).trim();
  }

  return jsonRequest("_seed", {
    method: "POST",
    body,
    signal: options.signal,
    extraHeaders: Object.keys(extraHeaders).length ? extraHeaders : null,
  });
};

/* =========================================================
   CONVENIENCE — STATUS HELPERS
========================================================= */

const isSuspended = (seller) =>
  Boolean(seller && String(seller.status) === "suspended");

const isActive = (seller) =>
  Boolean(seller && String(seller.status) === "active");

const isInactive = (seller) =>
  Boolean(seller && String(seller.status) === "inactive");

/* =========================================================
   DEBUG
========================================================= */

const getSuperAdminSellerApiStatus = () => {
  const token = getSuperAdminToken();
  return {
    apiBaseUrl: API_BASE_URL,
    superAdminSellersApiUrl: SUPER_ADMIN_SELLERS_API_URL,
    timeoutMs: REQUEST_TIMEOUT_MS,
    hasToken: Boolean(token),
    tokenUsable: isUsableToken(token),
    primaryStorageKey: PRIMARY_TOKEN_STORAGE_KEY,
    primaryRefreshStorageKey: PRIMARY_REFRESH_TOKEN_STORAGE_KEY,
    primaryMfaStorageKey: PRIMARY_MFA_TOKEN_STORAGE_KEY,
    primarySuperAdminStorageKey: PRIMARY_SUPER_ADMIN_STORAGE_KEY,
    storageKeyCount: TOKEN_STORAGE_KEYS.length,
    hasLocalStorage: Boolean(safeLocalStorage()),
    hasSessionStorage: Boolean(safeSessionStorage()),
    isDevelopment: IS_DEV,
    xClientEnabled: ENABLE_X_CLIENT,
  };
};

/* =========================================================
   EXPORTS
========================================================= */

const superAdminSellerApi = {
  /* Reads */
  listSellers,
  getSeller,

  /* Single-seller mutations */
  approveSeller,
  rejectSeller,
  suspendSeller,
  reinstateSeller,
  reactivateSeller,
  activateSeller,
  deactivateSeller,

  /* Bulk */
  bulkSellerAction,

  /* Dev-only */
  seedSeller,

  /* Status helpers */
  isSuspended,
  isActive,
  isInactive,

  /* Diagnostics */
  getSuperAdminSellerApiStatus,

  /* Helpers — exported for reuse / testing */
  buildUrl,
  toQueryString,
  normalizeSellerId,
  normalizeSeedName,
  normalizeSeedEmail,
  normalizeSeedPhone,
  normalizeSeedPassword,
  toSeedPhoneE164,
  getAuthHeaders,

  /* Token helpers (re-exported from sharedStorage) */
  getSuperAdminToken,
  isUsableToken,

  /* Error inspection */
  isAuthError,
  isRateLimitError,
  isFieldError,
  isNotFoundError,
  isInvalidStateError,
  isConflictError,

  /* Constants */
  ALLOWED_STATUSES,
  ALLOWED_SORTS,
  ALLOWED_BULK_ACTIONS,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  MAX_BULK_IDS,
  MAX_REASON_LENGTH,

  SEED_NAME_MIN,
  SEED_NAME_MAX,
  SEED_EMAIL_MAX,
  SEED_PHONE_COUNTRY_CODE,
  SEED_PASSWORD_MIN,
  SEED_PASSWORD_MAX,

  API_BASE_URL,
  SUPER_ADMIN_API_URL,
  SUPER_ADMIN_SELLERS_API_URL,
  REQUEST_TIMEOUT_MS,

  /* Error class */
  SuperAdminSellerApiError,

  /* Env snapshots — do not use in decisions */
  IS_DEV,
  ENABLE_X_CLIENT,
  isDev,
  isXClientEnabled,
};

export {
  API_BASE_URL,
  SUPER_ADMIN_API_URL,
  SUPER_ADMIN_SELLERS_API_URL,
  REQUEST_TIMEOUT_MS,

  listSellers,
  getSeller,
  approveSeller,
  rejectSeller,
  suspendSeller,
  reinstateSeller,
  reactivateSeller,
  activateSeller,
  deactivateSeller,
  bulkSellerAction,
  seedSeller,

  isSuspended,
  isActive,
  isInactive,

  buildUrl,
  toQueryString,
  normalizeSellerId,
  normalizeSeedName,
  normalizeSeedEmail,
  normalizeSeedPhone,
  normalizeSeedPassword,
  toSeedPhoneE164,
  getAuthHeaders,
  getSuperAdminSellerApiStatus,

  getSuperAdminToken,
  isUsableToken,

  isAuthError,
  isRateLimitError,
  isFieldError,
  isNotFoundError,
  isInvalidStateError,
  isConflictError,

  ALLOWED_STATUSES,
  ALLOWED_SORTS,
  ALLOWED_BULK_ACTIONS,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  MAX_BULK_IDS,
  MAX_REASON_LENGTH,

  SEED_NAME_MIN,
  SEED_NAME_MAX,
  SEED_EMAIL_MAX,
  SEED_PHONE_COUNTRY_CODE,
  SEED_PASSWORD_MIN,
  SEED_PASSWORD_MAX,

  SuperAdminSellerApiError,

  IS_DEV,
  ENABLE_X_CLIENT,
  isDev,
  isXClientEnabled,
};

export default superAdminSellerApi;