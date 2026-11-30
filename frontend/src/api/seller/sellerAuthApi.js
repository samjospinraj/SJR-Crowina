"use strict";

import { axiosRequest } from "../../lib/axiosRequest.js";

/* =========================================================
   SJR CROWNIA
   SELLER AUTH API (CLIENT — ESM)

   FILE:
   src/api/seller/sellerAuthApi.js

   ⚠️ FRONTEND ONLY. Do NOT require this from backend code.
   It uses import.meta, window.localStorage, Axios, and export.
========================================================= */

/* =========================================================
   ENVIRONMENT DETECTION
========================================================= */

function readImportMetaEnv() {
  try {
    if (typeof import.meta !== "undefined" && import.meta && import.meta.env) {
      return import.meta.env;
    }
  } catch { /* ignore */ }
  return null;
}

const META_ENV = readImportMetaEnv();

function readProcessEnv() {
  try {
    if (typeof process !== "undefined" && process && process.env) {
      return process.env;
    }
  } catch { /* ignore */ }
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
  } catch { /* ignore */ }
  return true;
})();

/* ⚠️ Backend has no /refresh-token route yet.
   Toggle this to true ONLY after the backend implements it. */
const ENABLE_REFRESH_TOKEN = (() => {
  try {
    if (META_ENV) {
      return String(META_ENV.VITE_ENABLE_REFRESH_TOKEN || "").toLowerCase() === "true";
    }
  } catch { /* ignore */ }
  return false;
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

const API_BASE_URL = String(RAW_API_BASE_URL).trim().replace(/\/+$/, "");
const SELLER_API_URL = `${API_BASE_URL}/api/seller`;

const REQUEST_TIMEOUT_MS = 30_000;

/* =========================================================
   STORAGE KEYS
========================================================= */

const PRIMARY_TOKEN_STORAGE_KEY = "sjr_crownia_seller_token";
const PRIMARY_SELLER_STORAGE_KEY = "sjr_crownia_seller";

const LEGACY_TOKEN_STORAGE_KEYS = Object.freeze([
  "sellerToken", "seller_token",
  "sellerAccessToken", "seller_access_token",
  "sellerJwt", "seller_jwt",
  "accessToken", "access_token",
  "jwt", "token",
  "sjr_crownia_seller_access_token",
  "sjr_crownia_access_token",
]);

const LEGACY_SELLER_STORAGE_KEYS = Object.freeze([
  "sellerAuth", "seller_auth",
  "sellerUser", "seller_user",
  "currentSeller", "current_seller",
  "sjr_crownia_auth",
  "auth", "user",
]);

const TOKEN_STORAGE_KEYS = Object.freeze([
  PRIMARY_TOKEN_STORAGE_KEY,
  ...LEGACY_TOKEN_STORAGE_KEYS,
]);

const AUTH_OBJECT_STORAGE_KEYS = Object.freeze([
  PRIMARY_SELLER_STORAGE_KEY,
  ...LEGACY_SELLER_STORAGE_KEYS,
]);

const SAFE_SELLER_OBJECT_KEYS = Object.freeze([
  "id", "sellerId", "seller_id",
  "name", "sellerName", "seller_name",
  "businessName", "business_name",
  "storeName", "store_name",
  "email", "phone",
  "role",
  "isVerified", "is_verified",
  "isProfileComplete", "is_profile_complete",
  "profileComplete", "profile_complete",
  "profileImage", "profile_image",
  "avatar", "logo",
  "status",
  "createdAt", "created_at",
]);

/* =========================================================
   ERROR CLASS
========================================================= */

class AuthApiError extends Error {
  constructor(message, options = {}) {
    super(message || "Seller authentication request failed.");
    this.name = "AuthApiError";

    this.status = options.status ?? null;
    this.statusCode = options.status ?? null;
    this.code = options.code ?? null;
    this.field = options.field ?? null;
    this.details = options.details ?? null;
    this.errors = options.errors ?? null;
    this.response = options.response ?? null;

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
  if (error.code === "SELLER_TOKEN_MISSING") return true;
  return error.status === 401 || error.status === 403;
};

const isRateLimitError = (error) => {
  if (!error) return false;
  return error.status === 429;
};

const isFieldError = (error) => {
  if (!error) return false;
  return typeof error.field === "string" && error.field.length > 0;
};

const isOtpError = (error) => {
  if (!error) return false;
  if (error.field === "otp") return true;
  const code = String(error.code || "").toUpperCase();
  return code.includes("OTP");
};

/* =========================================================
   HELPERS
========================================================= */

const hasWindow = () => typeof window !== "undefined";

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
  } catch { /* ignore */ }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
};

const getStorageValue = (storage, key) => {
  try {
    if (!storage) return null;
    const value = storage.getItem(key);
    if (value === null || value === undefined) return null;
    const s = String(value).trim();
    return s || null;
  } catch {
    return null;
  }
};

const safeLocalStorage = () => {
  try {
    if (hasWindow() && window.localStorage) return window.localStorage;
  } catch { /* ignore */ }
  return null;
};

const safeSessionStorage = () => {
  try {
    if (hasWindow() && window.sessionStorage) return window.sessionStorage;
  } catch { /* ignore */ }
  return null;
};

/* =========================================================
   TOKEN NORMALIZATION
========================================================= */

const normalizeToken = (value) => {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return null;

  let token = value.trim();
  if (!token) return null;

  if (token.toLowerCase().startsWith("bearer ")) {
    token = token.slice(7).trim();
  }

  if (token.startsWith('"') && token.endsWith('"')) {
    try {
      const parsed = JSON.parse(token);
      if (typeof parsed === "string") token = parsed.trim();
    } catch { /* keep */ }
  }

  return token || null;
};

const extractTokenFromObject = (value, depth = 0) => {
  if (!value || depth > 4) return null;
  if (typeof value === "string") return normalizeToken(value);
  if (typeof value !== "object" || Array.isArray(value)) return null;

  const keys = [
    "token", "accessToken", "access_token",
    "sellerToken", "seller_token",
    "sellerAccessToken", "seller_access_token",
    "jwt", "idToken", "id_token",
  ];

  for (const key of keys) {
    const t = normalizeToken(value[key]);
    if (t) return t;
  }

  for (const nested of [
    value.data,
    value.auth,
    value.authentication,
    value.seller,
    value.user,
  ]) {
    const t = extractTokenFromObject(nested, depth + 1);
    if (t) return t;
  }

  return null;
};

/* =========================================================
   TOKEN GETTERS
========================================================= */

const getSellerToken = () => {
  if (!hasWindow()) return null;

  const local = safeLocalStorage();
  const session = safeSessionStorage();

  const primaryLocal = normalizeToken(getStorageValue(local, PRIMARY_TOKEN_STORAGE_KEY));
  if (primaryLocal) return primaryLocal;

  const primarySession = normalizeToken(getStorageValue(session, PRIMARY_TOKEN_STORAGE_KEY));
  if (primarySession) return primarySession;

  for (const key of LEGACY_TOKEN_STORAGE_KEYS) {
    const token = normalizeToken(getStorageValue(local, key));
    if (token) return token;
  }

  for (const key of LEGACY_TOKEN_STORAGE_KEYS) {
    const token = normalizeToken(getStorageValue(session, key));
    if (token) return token;
  }

  for (const key of AUTH_OBJECT_STORAGE_KEYS) {
    const raw = getStorageValue(local, key);
    if (!raw) continue;
    try {
      const token = extractTokenFromObject(JSON.parse(raw));
      if (token) return token;
    } catch { /* ignore */ }
  }

  for (const key of AUTH_OBJECT_STORAGE_KEYS) {
    const raw = getStorageValue(session, key);
    if (!raw) continue;
    try {
      const token = extractTokenFromObject(JSON.parse(raw));
      if (token) return token;
    } catch { /* ignore */ }
  }

  return null;
};

const getStoredSellerToken = getSellerToken;

/* =========================================================
   TOKEN SETTERS / CLEARERS
========================================================= */

const setStoredSellerToken = (token, options = {}) => {
  if (!hasWindow()) return false;

  const normalized = normalizeToken(token);
  if (!normalized) {
    clearStoredSellerToken();
    return false;
  }

  const useSession = options.persist === false || options.sessionOnly === true;
  const primaryStorage = useSession ? safeSessionStorage() : safeLocalStorage();
  const otherStorage = useSession ? safeLocalStorage() : safeSessionStorage();
  const storages = [safeLocalStorage(), safeSessionStorage()].filter(Boolean);

  try {
    for (const storage of storages) {
      for (const key of LEGACY_TOKEN_STORAGE_KEYS) {
        try { storage.removeItem(key); } catch { /* ignore */ }
      }
    }

    if (primaryStorage) {
      primaryStorage.setItem(PRIMARY_TOKEN_STORAGE_KEY, normalized);
    }

    if (otherStorage) {
      otherStorage.removeItem(PRIMARY_TOKEN_STORAGE_KEY);
    }

    return true;
  } catch {
    return false;
  }
};

const clearStoredSellerToken = () => {
  if (!hasWindow()) return;

  const storages = [safeLocalStorage(), safeSessionStorage()].filter(Boolean);

  for (const storage of storages) {
    for (const key of TOKEN_STORAGE_KEYS) {
      try { storage.removeItem(key); } catch { /* ignore */ }
    }
    for (const key of AUTH_OBJECT_STORAGE_KEYS) {
      try { storage.removeItem(key); } catch { /* ignore */ }
    }
  }
};

/* =========================================================
   STORED SELLER
========================================================= */

const pickSafeSeller = (source) => {
  if (!isPlainObject(source)) return null;

  const safe = {};
  for (const k of SAFE_SELLER_OBJECT_KEYS) {
    if (Object.prototype.hasOwnProperty.call(source, k)) {
      safe[k] = source[k];
    }
  }

  if (isPlainObject(source.seller)) {
    for (const k of SAFE_SELLER_OBJECT_KEYS) {
      if (
        Object.prototype.hasOwnProperty.call(source.seller, k) &&
        !Object.prototype.hasOwnProperty.call(safe, k)
      ) {
        safe[k] = source.seller[k];
      }
    }
  }

  return Object.keys(safe).length ? safe : null;
};

const getStoredSeller = () => {
  if (!hasWindow()) return null;

  const storages = [safeLocalStorage(), safeSessionStorage()].filter(Boolean);
  const keys = [PRIMARY_SELLER_STORAGE_KEY, ...LEGACY_SELLER_STORAGE_KEYS];

  for (const storage of storages) {
    for (const key of keys) {
      try {
        const raw = storage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const safe = pickSafeSeller(parsed);
        if (safe) return safe;
      } catch { /* continue */ }
    }
  }

  return null;
};

const setStoredSeller = (seller, options = {}) => {
  if (!hasWindow() || !isPlainObject(seller)) return false;

  const safe = pickSafeSeller(seller);
  if (!safe) return false;

  const useSession = options.persist === false || options.sessionOnly === true;
  const primaryStorage = useSession ? safeSessionStorage() : safeLocalStorage();
  const otherStorage = useSession ? safeLocalStorage() : safeSessionStorage();

  try {
    const serialized = JSON.stringify(safe);
    if (primaryStorage) {
      primaryStorage.setItem(PRIMARY_SELLER_STORAGE_KEY, serialized);
    }
    if (otherStorage) {
      otherStorage.removeItem(PRIMARY_SELLER_STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
  }
};

const clearStoredSeller = () => {
  if (!hasWindow()) return;

  const storages = [safeLocalStorage(), safeSessionStorage()].filter(Boolean);

  for (const storage of storages) {
    for (const key of AUTH_OBJECT_STORAGE_KEYS) {
      try { storage.removeItem(key); } catch { /* ignore */ }
    }
  }
};

/* =========================================================
   AUTH HEADERS
========================================================= */

const getAuthHeaders = () => {
  const token = getSellerToken();
  if (!token) {
    throw new AuthApiError(
      "Seller authentication token is missing. Please login again.",
      {
        code: "SELLER_TOKEN_MISSING",
        status: 401,
        authError: true,
      }
    );
  }
  return { Authorization: `Bearer ${token}` };
};

/* =========================================================
   URL HELPER
========================================================= */

const buildUrl = (path = "") => {
  const clean = String(path).replace(/^\/+/, "");
  return clean ? `${SELLER_API_URL}/${clean}` : SELLER_API_URL;
};

/* =========================================================
   ABORT + TIMEOUT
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
      try {
        controller.abort(externalSignal.reason);
      } catch {
        controller.abort();
      }
    } else {
      externalHandler = () => {
        try {
          controller.abort(externalSignal.reason);
        } catch {
          controller.abort();
        }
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

/**
 * Read a response body as text, then attempt JSON parse.
 * NOTE: Must be called only after verifying the stream has not
 * been consumed (i.e. `response.json()` was not called).
 */
const readResponseBodyAsText = async (response) => {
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

  if (typeof result.field === "string" && result.field) {
    return result.field;
  }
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
  // 204 / 205 have no body and are always ok.
  if (response.status === 204 || response.status === 205) {
    return null;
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
      // Stream was corrupted; we can't re-read. Fall back to status.
      result = null;
    }
  } else {
    const { data, rawText: text } = await readResponseBodyAsText(response);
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

    const error = new AuthApiError(message, {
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
            const secs = Math.max(0, Math.round((dateMs - Date.now()) / 1000));
            error.retryAfterSeconds = secs;
          }
        }
      }
    }

    if (IS_DEV) {
      // eslint-disable-next-line no-console
      console.error(`[sellerAuthApi] ${response.status} response:`, result);
    }

    if (response.status === 401) {
      error.authError = true;
      clearStoredSellerToken();
      clearStoredSeller();
    }
    if (response.status === 403) {
      error.authError = true;
    }

    throw error;
  }

  return result;
};

/* =========================================================
   JSON REQUEST
========================================================= */

const jsonRequest = async (
  path,
  {
    method = "GET",
    body,
    signal,
    auth = false,
    forceNoAuth = false,
    extraHeaders = null,
  } = {}
) => {
  const headers = {
    Accept: "application/json",
    "X-Request-Id": generateRequestId(),
  };

  if (ENABLE_X_CLIENT) {
    headers["X-Client"] = "SJRCrownia/SellerAuthApi";
  }

  if (extraHeaders && typeof extraHeaders === "object") {
    Object.assign(headers, extraHeaders);
  }

  if (auth && !forceNoAuth) {
    Object.assign(headers, getAuthHeaders());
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

  const requestUrl = buildUrl(path);

  if (IS_DEV) {
    // eslint-disable-next-line no-console
    console.debug(`[sellerAuthApi] → ${method} ${requestUrl}`, {
      auth: auth && !forceNoAuth ? "Bearer (hidden)" : "anonymous",
      body: hasBody ? body : undefined,
    });
  }

  const { signal: composedSignal, cleanup } =
    combineSignalWithTimeout(signal);

  if (composedSignal) options.signal = composedSignal;

  const createTimeoutError = () =>
    new AuthApiError("Request timed out. Please try again.", {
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
    if (err instanceof AuthApiError) {
      throw err;
    }

    if (isTimeoutAbort(err)) {
      throw createTimeoutError();
    }

    if (err?.name === "AbortError") {
      throw err;
    }

    throw new AuthApiError("Unable to connect to the seller API.", {
      code: "NETWORK_ERROR",
      originalError: err,
      url: requestUrl,
      path,
    });
  } finally {
    cleanup();
  }
};

/* =========================================================
   AUTH ENDPOINTS
========================================================= */

const registerSeller = async (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) {
    throw new AuthApiError("registerSeller requires a plain object payload.", {
      code: "INVALID_ARGUMENT",
    });
  }
  if (isMissing(payload.registrationId)) {
    throw new AuthApiError("registrationId is required to register a seller.", {
      code: "INVALID_ARGUMENT",
      field: "registrationId",
    });
  }

  return jsonRequest("/register", {
    method: "POST",
    body: { registrationId: payload.registrationId },
    signal: options.signal,
    forceNoAuth: true,
  });
};

const loginSeller = async (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) {
    throw new AuthApiError("loginSeller requires a plain object payload.", {
      code: "INVALID_ARGUMENT",
    });
  }

  const { email, password, verificationMethod = "email" } = payload;

  if (isMissing(email)) {
    throw new AuthApiError("email is required to login.", {
      code: "INVALID_ARGUMENT",
      field: "email",
    });
  }
  if (isMissing(password)) {
    throw new AuthApiError("password is required to login.", {
      code: "INVALID_ARGUMENT",
      field: "password",
    });
  }

  return jsonRequest("/login", {
    method: "POST",
    body: { email, password, verificationMethod },
    signal: options.signal,
    forceNoAuth: true,
  });
};

/**
 * Verify login OTP.
 * @param {object} payload
 * @param {number|string} payload.sellerId  - required
 * @param {"email"|"telegram"|"sms"} [payload.verificationMethod="email"]
 * @param {string} [payload.email]
 * @param {string} [payload.otp]            - required for email/telegram
 * @param {string} [payload.firebaseIdToken]- required for sms
 */
const verifyLoginOtp = async (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) {
    throw new AuthApiError("verifyLoginOtp requires a plain object payload.", {
      code: "INVALID_ARGUMENT",
    });
  }

  const {
    sellerId,
    email,
    verificationMethod = "email",
    otp,
    firebaseIdToken,
  } = payload;

  if (isMissing(sellerId)) {
    throw new AuthApiError("sellerId is required to verify login OTP.", {
      code: "INVALID_ARGUMENT",
      field: "sellerId",
    });
  }

  const body = { sellerId, verificationMethod };
  if (!isMissing(email)) body.email = email;

  if (verificationMethod === "sms") {
    if (isMissing(firebaseIdToken)) {
      throw new AuthApiError(
        "firebaseIdToken is required for SMS verification.",
        { code: "INVALID_ARGUMENT", field: "firebaseIdToken" }
      );
    }
    body.firebaseIdToken = firebaseIdToken;
  } else {
    if (isMissing(otp)) {
      throw new AuthApiError(
        "otp is required for email/telegram verification.",
        { code: "INVALID_ARGUMENT", field: "otp" }
      );
    }
    body.otp = otp;
  }

  return jsonRequest("/login/verify-otp", {
    method: "POST",
    body,
    signal: options.signal,
    forceNoAuth: true,
  });
};

/**
 * Resend login OTP.
 * ✅ FIX: `sellerId` is now required and sent in the body —
 *    the backend `sellerLoginResendValidator` requires it.
 *
 * @param {object} payload
 * @param {number|string} payload.sellerId   - required
 * @param {string} [payload.email]
 * @param {object} [options]
 */
const resendLoginOtp = async (payload = {}, options = {}) => {
  const body = isPlainObject(payload) ? { ...payload } : {};

  if (isMissing(body.sellerId)) {
    throw new AuthApiError(
      "sellerId is required to resend login OTP.",
      { code: "INVALID_ARGUMENT", field: "sellerId" }
    );
  }

  return jsonRequest("/login/resend-otp", {
    method: "POST",
    body,
    signal: options.signal,
    forceNoAuth: true,
  });
};

const logoutSeller = async (options = {}) => {
  try {
    return await jsonRequest("/logout", {
      method: "POST",
      body: {},
      signal: options.signal,
      auth: true,
    });
  } finally {
    clearStoredSellerToken();
    clearStoredSeller();
  }
};

/* =========================================================
   REGISTRATION OTP — all public
========================================================= */

const sendOtp = async (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) {
    throw new AuthApiError("sendOtp requires a plain object payload.", {
      code: "INVALID_ARGUMENT",
    });
  }

  const body = { ...payload };
  if (!body.verificationMethod) {
    body.verificationMethod = "email";
  }

  if (isMissing(body.email) && isMissing(body.phone)) {
    throw new AuthApiError("sendOtp requires either email or phone.", {
      code: "INVALID_ARGUMENT",
      field: "email",
    });
  }

  if (body.verificationMethod === "sms" && isMissing(body.phone)) {
    throw new AuthApiError("phone is required for SMS verification.", {
      code: "INVALID_ARGUMENT",
      field: "phone",
    });
  }

  /* ✅ FIX: symmetric check — if verificationMethod is email,
     an email must be provided. */
  if (body.verificationMethod === "email" && isMissing(body.email)) {
    throw new AuthApiError("email is required for email verification.", {
      code: "INVALID_ARGUMENT",
      field: "email",
    });
  }

  return jsonRequest("/send-otp", {
    method: "POST",
    body,
    signal: options.signal,
    forceNoAuth: true,
  });
};

const checkTelegramLinkStatus = async (options = {}) => {
  const query = options.registrationId
    ? `?registrationId=${encodeURIComponent(options.registrationId)}`
    : "";

  return jsonRequest(`/telegram-link-status${query}`, {
    method: "GET",
    signal: options.signal,
    forceNoAuth: true,
  });
};

const resendOtp = async (payload = {}, options = {}) => {
  const body = isPlainObject(payload) ? payload : {};
  return jsonRequest("/resend-otp", {
    method: "POST",
    body,
    signal: options.signal,
    forceNoAuth: true,
  });
};

const verifyOtp = async (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) {
    throw new AuthApiError("verifyOtp requires a plain object payload.", {
      code: "INVALID_ARGUMENT",
    });
  }
  if (isMissing(payload.otp)) {
    throw new AuthApiError("otp is required to verify.", {
      code: "INVALID_ARGUMENT",
      field: "otp",
    });
  }
  if (
    isMissing(payload.registrationId) &&
    isMissing(payload.email) &&
    isMissing(payload.phone)
  ) {
    throw new AuthApiError(
      "verifyOtp requires registrationId, email or phone.",
      { code: "INVALID_ARGUMENT" }
    );
  }

  return jsonRequest("/verify-otp", {
    method: "POST",
    body: payload,
    signal: options.signal,
    forceNoAuth: true,
  });
};

const verifyFirebasePhone = async (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) {
    throw new AuthApiError(
      "verifyFirebasePhone requires a plain object payload.",
      { code: "INVALID_ARGUMENT" }
    );
  }

  const { registrationId, firebaseIdToken } = payload;

  if (isMissing(registrationId)) {
    throw new AuthApiError("registrationId is required.", {
      code: "INVALID_ARGUMENT",
      field: "registrationId",
    });
  }
  if (isMissing(firebaseIdToken)) {
    throw new AuthApiError("firebaseIdToken is required.", {
      code: "INVALID_ARGUMENT",
      field: "firebaseIdToken",
    });
  }

  return jsonRequest("/verify-firebase-phone", {
    method: "POST",
    body: { registrationId, firebaseIdToken },
    signal: options.signal,
    forceNoAuth: true,
  });
};

/* =========================================================
   OPTIONAL — TOKEN REFRESH
   ---------------------------------------------------------
   ⚠️ The backend does NOT implement POST /refresh-token.
      Guarded behind `ENABLE_REFRESH_TOKEN` so callers get a
      clear error instead of a confusing 404.
========================================================= */

const refreshSellerToken = async (options = {}) => {
  if (!ENABLE_REFRESH_TOKEN) {
    throw new AuthApiError(
      "Seller token refresh is not enabled. " +
        "Set VITE_ENABLE_REFRESH_TOKEN=true once the backend route exists.",
      { code: "REFRESH_NOT_ENABLED" }
    );
  }

  const response = await jsonRequest("/refresh-token", {
    method: "POST",
    body: {},
    signal: options.signal,
    auth: true,
  });

  const token =
    response?.token ||
    response?.accessToken ||
    response?.data?.token ||
    null;

  if (token) {
    setStoredSellerToken(token, {
      persist: options.persist,
      sessionOnly: options.sessionOnly,
    });
  }

  return response;
};

/* =========================================================
   DEBUG
========================================================= */

const getAuthStatus = () => {
  const token = getSellerToken();
  return {
    authenticated: Boolean(token),
    tokenLength: token ? token.length : 0,
    primaryStorageKey: PRIMARY_TOKEN_STORAGE_KEY,
    primarySellerStorageKey: PRIMARY_SELLER_STORAGE_KEY,
    apiBaseUrl: API_BASE_URL,
    sellerApiUrl: SELLER_API_URL,
    timeoutMs: REQUEST_TIMEOUT_MS,
    isDevelopment: IS_DEV,
    xClientEnabled: ENABLE_X_CLIENT,
    refreshTokenEnabled: ENABLE_REFRESH_TOKEN,
  };
};

const resetSellerAuthApi = () => {
  clearStoredSellerToken();
  clearStoredSeller();
};

/* =========================================================
   DEFAULT EXPORT + NAMED EXPORTS
========================================================= */

const sellerAuthApi = {
  registerSeller,
  loginSeller,
  verifyLoginOtp,
  resendLoginOtp,
  logoutSeller,
  sendOtp,
  checkTelegramLinkStatus,
  resendOtp,
  verifyOtp,
  verifyFirebasePhone,
  refreshSellerToken,

  getSellerToken,
  getStoredSellerToken,
  setStoredSellerToken,
  clearStoredSellerToken,
  getAuthHeaders,

  getStoredSeller,
  setStoredSeller,
  clearStoredSeller,

  getAuthStatus,
  resetSellerAuthApi,

  isAuthError,
  isRateLimitError,
  isFieldError,
  isOtpError,

  AuthApiError,
};

export {
  API_BASE_URL,
  SELLER_API_URL,
  REQUEST_TIMEOUT_MS,
  PRIMARY_TOKEN_STORAGE_KEY,
  PRIMARY_SELLER_STORAGE_KEY,
  TOKEN_STORAGE_KEYS,
  AUTH_OBJECT_STORAGE_KEYS,
  SAFE_SELLER_OBJECT_KEYS,

  registerSeller,
  loginSeller,
  verifyLoginOtp,
  resendLoginOtp,
  logoutSeller,
  sendOtp,
  checkTelegramLinkStatus,
  resendOtp,
  verifyOtp,
  verifyFirebasePhone,
  refreshSellerToken,

  getSellerToken,
  getStoredSellerToken,
  setStoredSellerToken,
  clearStoredSellerToken,
  getAuthHeaders,

  buildUrl,
  parseResponse,

  getStoredSeller,
  setStoredSeller,
  clearStoredSeller,

  getAuthStatus,
  resetSellerAuthApi,

  AuthApiError,
  isAuthError,
  isRateLimitError,
  isFieldError,
  isOtpError,
};

export default sellerAuthApi;