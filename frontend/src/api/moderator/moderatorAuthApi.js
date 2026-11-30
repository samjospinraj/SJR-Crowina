"use strict";

import { axiosRequest } from "../../lib/axiosRequest.js";

/* =========================================================
   SJR CROWNIA
   MODERATOR AUTH API (CLIENT)

   FILE:
   src/api/moderator/moderatorAuthApi.js

   ⚠️ FRONTEND (ESM) FILE.
   ---------------------------------------------------------
   Uses `import.meta`, `window.localStorage`, Axios, and
   `export`. Do NOT import this file from any backend `.js`.

   FIXES (this revision)
   ---------------------------------------------------------
   • loginModerator() and refreshModeratorToken() now read
     the backend's snake_case fields — `access_token` and
     `refresh_token` — in addition to the camelCase variants
     that existed before. The backend
     (moderatorAuthController) emits snake_case; prior
     revision never stored a token after login, so every
     /me call threw MODERATOR_TOKEN_MISSING even on
     success.
   • refreshModeratorToken() now sends `{ refresh_token }`
     (snake_case). The backend's validateRefreshBody rejects
     `{ refreshToken }` with 400
     MODERATOR_REFRESH_TOKEN_MISSING.
   • logoutModerator() no longer sends a body. The
     backend's validateLogoutBody allows only {} and would
     400 on any key. Revocation (when it lands server-side)
     must be driven by the Authorization header, not the body.
   • jsonRequest() now sends credentials: "same-origin"
     instead of "include". The API is Bearer-only; cookies
     are not used; "include" forced a preflight that
     strict CORS policies reject.
   • loginModerator() now persists `expires_in` when
     present so callers can schedule a proactive refresh
     instead of waiting for a 401.
========================================================= */

/* =========================================================
   ENVIRONMENT DETECTION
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
const MODERATOR_AUTH_API_URL = `${MODERATOR_API_URL}/auth`;

const REQUEST_TIMEOUT_MS = 30_000;

/* =========================================================
   STORAGE KEYS
========================================================= */

const PRIMARY_TOKEN_STORAGE_KEY = "sjr_crownia_moderator_token";
const PRIMARY_REFRESH_TOKEN_STORAGE_KEY = "sjr_crownia_moderator_refresh_token";
const PRIMARY_MODERATOR_STORAGE_KEY = "sjr_crownia_moderator";
const PRIMARY_EXPIRES_IN_STORAGE_KEY = "sjr_crownia_moderator_expires_in";

const LEGACY_TOKEN_STORAGE_KEYS = Object.freeze([
  "moderatorToken", "moderator_token",
  "moderatorAccessToken", "moderator_access_token",
  "moderatorJwt", "moderator_jwt",
  "sjr_crownia_moderator_access_token",
]);

const LEGACY_REFRESH_TOKEN_STORAGE_KEYS = Object.freeze([
  "moderatorRefreshToken", "moderator_refresh_token",
  "sjr_crownia_moderator_refresh",
]);

const LEGACY_MODERATOR_STORAGE_KEYS = Object.freeze([
  "moderatorAuth", "moderator_auth",
  "moderatorUser", "moderator_user",
  "currentModerator", "current_moderator",
  "sjr_crownia_moderator_auth",
]);

const TOKEN_STORAGE_KEYS = Object.freeze([
  PRIMARY_TOKEN_STORAGE_KEY,
  PRIMARY_EXPIRES_IN_STORAGE_KEY,
  ...LEGACY_TOKEN_STORAGE_KEYS,
]);

const REFRESH_TOKEN_STORAGE_KEYS = Object.freeze([
  PRIMARY_REFRESH_TOKEN_STORAGE_KEY,
  ...LEGACY_REFRESH_TOKEN_STORAGE_KEYS,
]);

const AUTH_OBJECT_STORAGE_KEYS = Object.freeze([
  PRIMARY_MODERATOR_STORAGE_KEY,
  ...LEGACY_MODERATOR_STORAGE_KEYS,
]);

const SAFE_MODERATOR_OBJECT_KEYS = Object.freeze([
  "id", "moderatorId", "moderator_id", "userId", "user_id", "uuid",
  "name", "fullName", "full_name",
  "email", "phone",
  "role",
  "isActive", "is_active",
  "permissions",
  "assignedCategoryIds", "assigned_category_ids",
  "lastLoginAt", "last_login_at",
  "createdAt", "created_at",
]);

/* =========================================================
   ERROR CLASS
========================================================= */

class ModeratorAuthApiError extends Error {
  constructor(message, options = {}) {
    super(message || "Moderator authentication request failed.");
    this.name = "ModeratorAuthApiError";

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
    if (typeof options.lockedUntil === "string") {
      this.lockedUntil = options.lockedUntil;
    }
    if (typeof options.remainingAttempts === "number") {
      this.remainingAttempts = options.remainingAttempts;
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
  if (error.code === "MODERATOR_TOKEN_MISSING") return true;
  return error.status === 401 || error.status === 403;
};

const isRateLimitError = (error) => Boolean(error && error.status === 429);

const isFieldError = (error) =>
  Boolean(error && typeof error.field === "string" && error.field.length > 0);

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
  } catch {
    /* ignore */
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
};

const getStorageValue = (storage, key) => {
  try {
    if (!storage) return null;
    const v = storage.getItem(key);
    if (v === null || v === undefined) return null;
    const s = String(v).trim();
    return s || null;
  } catch {
    return null;
  }
};

const safeLocalStorage = () => {
  try {
    if (hasWindow() && window.localStorage) return window.localStorage;
  } catch {
    /* ignore */
  }
  return null;
};

const safeSessionStorage = () => {
  try {
    if (hasWindow() && window.sessionStorage) return window.sessionStorage;
  } catch {
    /* ignore */
  }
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
    } catch {
      /* keep as-is */
    }
  }

  return token || null;
};

const extractTokenFromObject = (value, depth = 0) => {
  if (!value || depth > 4) return null;
  if (typeof value === "string") return normalizeToken(value);
  if (typeof value !== "object" || Array.isArray(value)) return null;

  const keys = [
    "token", "accessToken", "access_token",
    "moderatorToken", "moderator_token",
    "moderatorAccessToken", "moderator_access_token",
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
    value.moderator,
    value.user,
  ]) {
    const t = extractTokenFromObject(nested, depth + 1);
    if (t) return t;
  }

  return null;
};

/* =========================================================
   TOKEN GETTERS / SETTERS / CLEARERS
========================================================= */

const getModeratorToken = () => {
  if (!hasWindow()) return null;

  const local = safeLocalStorage();
  const session = safeSessionStorage();

  const primaryLocal = normalizeToken(getStorageValue(local, PRIMARY_TOKEN_STORAGE_KEY));
  if (primaryLocal) return primaryLocal;

  const primarySession = normalizeToken(getStorageValue(session, PRIMARY_TOKEN_STORAGE_KEY));
  if (primarySession) return primarySession;

  for (const key of LEGACY_TOKEN_STORAGE_KEYS) {
    const t = normalizeToken(getStorageValue(local, key));
    if (t) return t;
  }
  for (const key of LEGACY_TOKEN_STORAGE_KEYS) {
    const t = normalizeToken(getStorageValue(session, key));
    if (t) return t;
  }

  for (const key of AUTH_OBJECT_STORAGE_KEYS) {
    const raw = getStorageValue(local, key);
    if (!raw) continue;
    try {
      const t = extractTokenFromObject(JSON.parse(raw));
      if (t) return t;
    } catch { /* ignore */ }
  }
  for (const key of AUTH_OBJECT_STORAGE_KEYS) {
    const raw = getStorageValue(session, key);
    if (!raw) continue;
    try {
      const t = extractTokenFromObject(JSON.parse(raw));
      if (t) return t;
    } catch { /* ignore */ }
  }

  return null;
};

const getModeratorRefreshToken = () => {
  if (!hasWindow()) return null;

  const local = safeLocalStorage();
  const session = safeSessionStorage();

  const primaryLocal = normalizeToken(
    getStorageValue(local, PRIMARY_REFRESH_TOKEN_STORAGE_KEY)
  );
  if (primaryLocal) return primaryLocal;

  const primarySession = normalizeToken(
    getStorageValue(session, PRIMARY_REFRESH_TOKEN_STORAGE_KEY)
  );
  if (primarySession) return primarySession;

  for (const key of LEGACY_REFRESH_TOKEN_STORAGE_KEYS) {
    const t = normalizeToken(getStorageValue(local, key));
    if (t) return t;
  }
  for (const key of LEGACY_REFRESH_TOKEN_STORAGE_KEYS) {
    const t = normalizeToken(getStorageValue(session, key));
    if (t) return t;
  }

  return null;
};

const getStoredModeratorToken = getModeratorToken;
const getStoredModeratorRefreshToken = getModeratorRefreshToken;

const setStoredModeratorToken = (token, options = {}) => {
  if (!hasWindow()) return false;

  const normalized = normalizeToken(token);
  if (!normalized) {
    clearStoredModeratorToken();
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

const setStoredModeratorRefreshToken = (token, options = {}) => {
  if (!hasWindow()) return false;

  const normalized = normalizeToken(token);
  if (!normalized) {
    try {
      const storages = [safeLocalStorage(), safeSessionStorage()].filter(Boolean);
      for (const s of storages) {
        for (const key of REFRESH_TOKEN_STORAGE_KEYS) {
          try { s.removeItem(key); } catch { /* ignore */ }
        }
      }
    } catch { /* ignore */ }
    return false;
  }

  const useSession = options.persist === false || options.sessionOnly === true;
  const primaryStorage = useSession ? safeSessionStorage() : safeLocalStorage();
  const otherStorage = useSession ? safeLocalStorage() : safeSessionStorage();

  try {
    if (primaryStorage) {
      primaryStorage.setItem(PRIMARY_REFRESH_TOKEN_STORAGE_KEY, normalized);
    }
    if (otherStorage) {
      otherStorage.removeItem(PRIMARY_REFRESH_TOKEN_STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
  }
};

const setStoredModeratorExpiresIn = (seconds, options = {}) => {
  if (!hasWindow()) return false;
  const n = Number(seconds);
  if (!Number.isFinite(n) || n <= 0) return false;

  const useSession = options.persist === false || options.sessionOnly === true;
  const primaryStorage = useSession ? safeSessionStorage() : safeLocalStorage();
  const otherStorage = useSession ? safeLocalStorage() : safeSessionStorage();

  try {
    if (primaryStorage) {
      primaryStorage.setItem(PRIMARY_EXPIRES_IN_STORAGE_KEY, String(Math.trunc(n)));
    }
    if (otherStorage) {
      otherStorage.removeItem(PRIMARY_EXPIRES_IN_STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
  }
};

const getStoredModeratorExpiresIn = () => {
  if (!hasWindow()) return null;
  const storages = [safeLocalStorage(), safeSessionStorage()].filter(Boolean);
  for (const s of storages) {
    const raw = getStorageValue(s, PRIMARY_EXPIRES_IN_STORAGE_KEY);
    if (raw) {
      const n = Number(raw);
      if (Number.isFinite(n) && n > 0) return n;
    }
  }
  return null;
};

const clearStoredModeratorToken = () => {
  if (!hasWindow()) return;

  const storages = [safeLocalStorage(), safeSessionStorage()].filter(Boolean);
  for (const storage of storages) {
    for (const key of TOKEN_STORAGE_KEYS) {
      try { storage.removeItem(key); } catch { /* ignore */ }
    }
    for (const key of REFRESH_TOKEN_STORAGE_KEYS) {
      try { storage.removeItem(key); } catch { /* ignore */ }
    }
    for (const key of AUTH_OBJECT_STORAGE_KEYS) {
      try { storage.removeItem(key); } catch { /* ignore */ }
    }
  }
};

/* =========================================================
   AUTH HEADERS
========================================================= */

const getAuthHeaders = () => {
  const token = getModeratorToken();
  if (!token) {
    throw new ModeratorAuthApiError(
      "Moderator authentication token is missing. Please login again.",
      {
        code: "MODERATOR_TOKEN_MISSING",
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
  return clean ? `${MODERATOR_AUTH_API_URL}/${clean}` : MODERATOR_AUTH_API_URL;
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

const parseResponse = async (response) => {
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

    const error = new ModeratorAuthApiError(message, {
      status: response.status,
      code: result?.code || result?.errorCode || null,
      field: extractErrorField(result),
      details: result?.details || null,
      errors: result?.errors || null,
      response: result,
      lockedUntil:
        typeof result?.lockedUntil === "string"
          ? result.lockedUntil
          : typeof result?.locked_until === "string"
          ? result.locked_until
          : undefined,
      remainingAttempts:
        typeof result?.remainingAttempts === "number"
          ? result.remainingAttempts
          : undefined,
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
      console.error(`[moderatorAuthApi] ${response.status} response:`, result);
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
   JSON REQUEST
   ---------------------------------------------------------
   FIX: credentials defaults to "same-origin" (not "include").
   The API is Bearer-only and does not use cookies; forcing
   include triggered preflights that strict CORS policies
   reject.
========================================================= */

const jsonRequest = async (
  path,
  { method = "GET", body, signal, auth = false, forceNoAuth = false } = {}
) => {
  const headers = {
    Accept: "application/json",
    "X-Request-Id": generateRequestId(),
  };

  if (ENABLE_X_CLIENT) {
    headers["X-Client"] = "SJRCrownia/ModeratorAuthApi";
  }

  if (auth && !forceNoAuth) {
    Object.assign(headers, getAuthHeaders());
  }

  const options = {
    method,
    headers,
    credentials: "same-origin", // FIX: was "include"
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
    console.debug(`[moderatorAuthApi] → ${method} ${requestUrl}`, {
      auth: auth && !forceNoAuth ? "Bearer (hidden)" : "anonymous",
      body: hasBody ? body : undefined,
    });
  }

  const { signal: composedSignal, cleanup } =
    combineSignalWithTimeout(signal);
  if (composedSignal) options.signal = composedSignal;

  const createTimeoutError = () =>
    new ModeratorAuthApiError("Request timed out. Please try again.", {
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

    throw new ModeratorAuthApiError("Unable to connect to the moderator API.", {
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
   STORED MODERATOR
========================================================= */

const pickSafeModerator = (source) => {
  if (!isPlainObject(source)) return null;

  const safe = {};
  for (const k of SAFE_MODERATOR_OBJECT_KEYS) {
    if (Object.prototype.hasOwnProperty.call(source, k)) {
      safe[k] = source[k];
    }
  }

  if (isPlainObject(source.moderator)) {
    for (const k of SAFE_MODERATOR_OBJECT_KEYS) {
      if (
        Object.prototype.hasOwnProperty.call(source.moderator, k) &&
        !Object.prototype.hasOwnProperty.call(safe, k)
      ) {
        safe[k] = source.moderator[k];
      }
    }
  }

  return Object.keys(safe).length ? safe : null;
};

const getStoredModerator = () => {
  if (!hasWindow()) return null;

  const storages = [safeLocalStorage(), safeSessionStorage()].filter(Boolean);
  const keys = [PRIMARY_MODERATOR_STORAGE_KEY, ...LEGACY_MODERATOR_STORAGE_KEYS];

  for (const storage of storages) {
    for (const key of keys) {
      try {
        const raw = storage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const safe = pickSafeModerator(parsed);
        if (safe) return safe;
      } catch {
        /* continue */
      }
    }
  }

  return null;
};

const setStoredModerator = (moderator, options = {}) => {
  if (!hasWindow() || !isPlainObject(moderator)) return false;

  const safe = pickSafeModerator(moderator);
  if (!safe) return false;

  const useSession = options.persist === false || options.sessionOnly === true;
  const primaryStorage = useSession ? safeSessionStorage() : safeLocalStorage();
  const otherStorage = useSession ? safeLocalStorage() : safeSessionStorage();

  try {
    const serialized = JSON.stringify(safe);
    if (primaryStorage) {
      primaryStorage.setItem(PRIMARY_MODERATOR_STORAGE_KEY, serialized);
    }
    if (otherStorage) {
      otherStorage.removeItem(PRIMARY_MODERATOR_STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
  }
};

const clearStoredModerator = () => {
  if (!hasWindow()) return;

  const storages = [safeLocalStorage(), safeSessionStorage()].filter(Boolean);
  for (const storage of storages) {
    for (const key of AUTH_OBJECT_STORAGE_KEYS) {
      try { storage.removeItem(key); } catch { /* ignore */ }
    }
  }
};

/* =========================================================
   AUTH ENDPOINTS
========================================================= */

const loginModerator = async (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) {
    throw new ModeratorAuthApiError(
      "loginModerator requires a plain object payload.",
      { code: "INVALID_ARGUMENT" }
    );
  }

  const { email, password } = payload;

  if (isMissing(email)) {
    throw new ModeratorAuthApiError("email is required to login.", {
      code: "INVALID_ARGUMENT",
      field: "email",
    });
  }
  if (isMissing(password)) {
    throw new ModeratorAuthApiError("password is required to login.", {
      code: "INVALID_ARGUMENT",
      field: "password",
    });
  }

  const response = await jsonRequest("/login", {
    method: "POST",
    body: {
      email: String(email).trim().toLowerCase(),
      password: String(password),
    },
    signal: options.signal,
    forceNoAuth: true,
  });

  if (response?.mfaRequired === true) {
    return response;
  }

  /*
   * FIX: read BOTH snake_case (backend's actual shape) and
   * camelCase (defensive, in case a proxy transforms fields).
   * The backend's moderatorAuthController emits:
   *   { access_token, refresh_token, token_type,
   *     expires_in, refresh_expires_in, moderator }
   */
  const token =
    response?.access_token ||
    response?.accessToken ||
    response?.token ||
    response?.data?.access_token ||
    response?.data?.accessToken ||
    response?.data?.token ||
    null;

  const refreshToken =
    response?.refresh_token ||
    response?.refreshToken ||
    response?.data?.refresh_token ||
    response?.data?.refreshToken ||
    null;

  const expiresInRaw =
    response?.expires_in ??
    response?.expiresIn ??
    response?.data?.expires_in ??
    response?.data?.expiresIn ??
    null;

  const moderator =
    response?.moderator ||
    response?.user ||
    response?.data?.moderator ||
    response?.data?.user ||
    null;

  if (token) {
    try { setStoredModeratorToken(token, options); } catch { /* ignore */ }
  }
  if (refreshToken) {
    try { setStoredModeratorRefreshToken(refreshToken, options); } catch { /* ignore */ }
  }
  if (expiresInRaw != null) {
    try { setStoredModeratorExpiresIn(expiresInRaw, options); } catch { /* ignore */ }
  }
  if (moderator) {
    try { setStoredModerator(moderator, options); } catch { /* ignore */ }
  }

  return response;
};

const refreshModeratorToken = async (payload = {}, options = {}) => {
  const refreshToken =
    (isPlainObject(payload) && (payload.refresh_token || payload.refreshToken)) ||
    getModeratorRefreshToken();

  if (isMissing(refreshToken)) {
    throw new ModeratorAuthApiError(
      "refreshToken is required to refresh the session.",
      { code: "INVALID_ARGUMENT", field: "refreshToken" }
    );
  }

  // FIX: send snake_case — backend's validateRefreshBody requires
  // { refresh_token }, not { refreshToken }.
  const response = await jsonRequest("/refresh", {
    method: "POST",
    body: { refresh_token: String(refreshToken) },
    signal: options.signal,
    forceNoAuth: true,
  });

  const newToken =
    response?.access_token ||
    response?.accessToken ||
    response?.token ||
    response?.data?.access_token ||
    response?.data?.accessToken ||
    response?.data?.token ||
    null;

  const newRefreshToken =
    response?.refresh_token ||
    response?.refreshToken ||
    response?.data?.refresh_token ||
    response?.data?.refreshToken ||
    null;

  const newExpiresInRaw =
    response?.expires_in ??
    response?.expiresIn ??
    response?.data?.expires_in ??
    response?.data?.expiresIn ??
    null;

  if (newToken) {
    try { setStoredModeratorToken(newToken, options); } catch { /* ignore */ }
  }
  if (newRefreshToken) {
    try { setStoredModeratorRefreshToken(newRefreshToken, options); } catch { /* ignore */ }
  }
  if (newExpiresInRaw != null) {
    try { setStoredModeratorExpiresIn(newExpiresInRaw, options); } catch { /* ignore */ }
  }

  return response;
};

/*
 * FIX: no body. Backend's validateLogoutBody allows only {}
 * and returns 400 on any key. If/when the backend implements
 * a jti denylist, it will read the jti from the Authorization
 * header — which we still send.
 */
const logoutModerator = async (options = {}) => {
  const hasAccessToken = Boolean(getModeratorToken());

  try {
    return await jsonRequest("/logout", {
      method: "POST",
      body: {},
      signal: options.signal,
      auth: hasAccessToken,
    });
  } finally {
    clearStoredModeratorToken();
    clearStoredModerator();
  }
};

const getModeratorMe = async (options = {}) => {
  const response = await jsonRequest("/me", {
    method: "GET",
    signal: options.signal,
    auth: true,
  });

  const moderator =
    response?.moderator ||
    response?.user ||
    response?.data?.moderator ||
    null;

  if (moderator) {
    try { setStoredModerator(moderator, options); } catch { /* ignore */ }
  }

  return response;
};

/* =========================================================
   DEBUG
========================================================= */

const getModeratorAuthStatus = () => {
  const token = getModeratorToken();
  const refreshToken = getModeratorRefreshToken();
  return {
    authenticated: Boolean(token),
    hasRefreshToken: Boolean(refreshToken),
    tokenLength: token ? token.length : 0,
    refreshTokenLength: refreshToken ? refreshToken.length : 0,
    expiresInSeconds: getStoredModeratorExpiresIn(),
    primaryStorageKey: PRIMARY_TOKEN_STORAGE_KEY,
    primaryRefreshStorageKey: PRIMARY_REFRESH_TOKEN_STORAGE_KEY,
    primaryModeratorStorageKey: PRIMARY_MODERATOR_STORAGE_KEY,
    primaryExpiresInStorageKey: PRIMARY_EXPIRES_IN_STORAGE_KEY,
    apiBaseUrl: API_BASE_URL,
    moderatorAuthApiUrl: MODERATOR_AUTH_API_URL,
    timeoutMs: REQUEST_TIMEOUT_MS,
    isDevelopment: IS_DEV,
    xClientEnabled: ENABLE_X_CLIENT,
  };
};

const resetModeratorAuthApi = () => {
  clearStoredModeratorToken();
  clearStoredModerator();
};

/* =========================================================
   EXPORTS
========================================================= */

const moderatorAuthApi = {
  loginModerator,
  refreshModeratorToken,
  logoutModerator,
  getModeratorMe,

  getModeratorToken,
  getStoredModeratorToken,
  setStoredModeratorToken,
  clearStoredModeratorToken,
  getAuthHeaders,

  getModeratorRefreshToken,
  getStoredModeratorRefreshToken,
  setStoredModeratorRefreshToken,

  getStoredModeratorExpiresIn,
  setStoredModeratorExpiresIn,

  getStoredModerator,
  setStoredModerator,
  clearStoredModerator,

  getModeratorAuthStatus,
  resetModeratorAuthApi,

  isAuthError,
  isRateLimitError,
  isFieldError,

  ModeratorAuthApiError,
};

export {
  API_BASE_URL,
  MODERATOR_API_URL,
  MODERATOR_AUTH_API_URL,
  REQUEST_TIMEOUT_MS,

  PRIMARY_TOKEN_STORAGE_KEY,
  PRIMARY_REFRESH_TOKEN_STORAGE_KEY,
  PRIMARY_MODERATOR_STORAGE_KEY,
  PRIMARY_EXPIRES_IN_STORAGE_KEY,
  TOKEN_STORAGE_KEYS,
  REFRESH_TOKEN_STORAGE_KEYS,
  AUTH_OBJECT_STORAGE_KEYS,
  SAFE_MODERATOR_OBJECT_KEYS,

  loginModerator,
  refreshModeratorToken,
  logoutModerator,
  getModeratorMe,

  getModeratorToken,
  getStoredModeratorToken,
  setStoredModeratorToken,
  clearStoredModeratorToken,
  getAuthHeaders,

  getModeratorRefreshToken,
  getStoredModeratorRefreshToken,
  setStoredModeratorRefreshToken,

  getStoredModeratorExpiresIn,
  setStoredModeratorExpiresIn,

  buildUrl,
  parseResponse,

  getStoredModerator,
  setStoredModerator,
  clearStoredModerator,

  getModeratorAuthStatus,
  resetModeratorAuthApi,

  ModeratorAuthApiError,
  isAuthError,
  isRateLimitError,
  isFieldError,
};

export default moderatorAuthApi;