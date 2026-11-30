"use strict";

import { axiosRequest } from "../../lib/axiosRequest.js";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN AUTH API (CLIENT)
   FILE: src/api/super_admin/superAdminAuthApi.js

   FIXES IN THIS REVISION (round 7)
   ---------------------------------------------------------
   • 🔴 CRITICAL FIX: `parseResponse` previously purged
     storage AND fired `notifyAuthInvalidated()` on EVERY
     401. That includes 401s from `forceNoAuth: true`
     requests — i.e. a wrong password on `/login`, a bad
     recovery key on `/recovery`, an expired refresh token
     on `/refresh`, or a bad TOTP on `/mfa/confirm`. Those
     are NOT session-invalidation events; firing the bridge
     forced a global logout / Redux wipe on every failed
     login attempt. The 401-invalidation side effect is now
     gated on `notifyOnUnauthorized` (default: only when the
     request carried auth). `forceNoAuth` requests skip it.

   • ✅ Re-export `notifyAuthInvalidated` from the bridge so
     the seller API and Redux slice share one fan-out path.

   • ✅ `enrollSuperAdminMfa` echoes `mfa_pending_token`.

   • ✅ All token storage getters/setters and the storage
     key constants come from `./sharedStorage` — single
     source of truth.
========================================================= */

import {
  getSuperAdminToken,
  getSuperAdminRefreshToken,
  getSuperAdminMfaToken,
  getStoredSuperAdmin,
  setStoredSuperAdminToken,
  setStoredSuperAdminRefreshToken,
  setStoredSuperAdminMfaToken,
  setStoredSuperAdmin,
  clearStoredSuperAdmin,
  purgeStoredAuth,
  isUsableToken,
  getStoredAuthStatus,
  PRIMARY_TOKEN_STORAGE_KEY,
  PRIMARY_REFRESH_TOKEN_STORAGE_KEY,
  PRIMARY_MFA_TOKEN_STORAGE_KEY,
  PRIMARY_SUPER_ADMIN_STORAGE_KEY,
  TOKEN_STORAGE_KEYS,
  REFRESH_TOKEN_STORAGE_KEYS,
  MFA_TOKEN_STORAGE_KEYS,
  AUTH_OBJECT_STORAGE_KEYS,
  SAFE_SUPER_ADMIN_OBJECT_KEYS,
} from "./sharedStorage";

import {
  setAuthInvalidationHandler,
  notifyAuthInvalidated,
} from "./authInvalidationBridge";

/* Backward-compat aliases — the auth API historically
   exported functions by these names. */
const clearStoredSuperAdminToken = purgeStoredAuth;
const getStoredSuperAdminToken = getSuperAdminToken;
const getStoredSuperAdminRefreshToken = getSuperAdminRefreshToken;
const getStoredSuperAdminMfaToken = getSuperAdminMfaToken;

/* =========================================================
   ENVIRONMENT DETECTION
========================================================= */

function readImportMetaEnv() {
  try {
    if (typeof import.meta !== "undefined" && import.meta && import.meta.env) {
      return import.meta.env;
    }
  } catch {
    /* unreachable in practice */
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
const SUPER_ADMIN_API_URL = `${API_BASE_URL}/api/super-admin`;
const SUPER_ADMIN_AUTH_API_URL = `${SUPER_ADMIN_API_URL}/auth`;

const REQUEST_TIMEOUT_MS = 30_000;

/* =========================================================
   ERROR CLASS
========================================================= */

class SuperAdminAuthApiError extends Error {
  constructor(message, options = {}) {
    super(message || "Super-admin authentication request failed.");
    this.name = "SuperAdminAuthApiError";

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
    if (options.recoveryKeyRequired === true) {
      this.recovery_key_required = true;
    }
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

const MFA_REQUIRED_CODES = Object.freeze([
  "SUPER_ADMIN_MFA_REQUIRED",
]);

const isMfaRequiredError = (error) => {
  if (!error) return false;
  const code = String(error.code || "").toUpperCase();
  return MFA_REQUIRED_CODES.includes(code);
};

const isRecoveryKeyRequiredError = (error) => {
  if (!error) return false;
  if (error.recovery_key_required === true) return true;
  if (error.response?.recovery_key_required === true) return true;
  if (error.code === "SUPER_ADMIN_RECOVERY_KEY_MISSING") return true;
  const msg =
    typeof error === "string"
      ? error
      : error.message || error.response?.message || "";
  return typeof msg === "string" && msg.includes("recovery_key is required");
};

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
   RECOVERY KEY NORMALIZATION
========================================================= */

const normalizeRecoveryKey = (raw) => {
  if (raw === null || raw === undefined) return "";
  return String(raw)
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
};

const regroupRecoveryKey = (raw) => {
  const flat = String(raw ?? "")
    .toUpperCase()
    .replace(/[^A-Z2-7]/g, "");
  if (!flat) return "";
  return flat.match(/.{1,4}/g).join("-");
};

const normalizeAndRegroupRecoveryKey = (raw) => {
  if (raw === null || raw === undefined) return "";
  return regroupRecoveryKey(raw);
};

/* =========================================================
   TOKEN NORMALIZATION
   ---------------------------------------------------------
   Kept local so unit tests for the auth API can import it
   without pulling `sharedStorage` (which touches `window`).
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

/* =========================================================
   AUTH HEADERS
========================================================= */

const getAuthHeaders = () => {
  const token = normalizeToken(getSuperAdminToken());
  if (!token) {
    throw new SuperAdminAuthApiError(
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
   URL HELPER
========================================================= */

const buildUrl = (path = "") => {
  const clean = String(path).replace(/^\/+/, "");
  return clean
    ? `${SUPER_ADMIN_AUTH_API_URL}/${clean}`
    : SUPER_ADMIN_AUTH_API_URL;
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
      try {
        controller.abort();
      } catch {
        /* ignore */
      }
    }
  }, REQUEST_TIMEOUT_MS);

  let externalHandler = null;

  if (externalSignal) {
    if (externalSignal.aborted) {
      try {
        controller.abort(externalSignal.reason);
      } catch {
        try {
          controller.abort();
        } catch {
          /* ignore */
        }
      }
    } else {
      externalHandler = () => {
        try {
          controller.abort(externalSignal.reason);
        } catch {
          try {
            controller.abort();
          } catch {
            /* ignore */
          }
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

/* 🔴 FIX: `options.notifyOnUnauthorized` controls whether a
   401 triggers the global invalidation side effect.
   Default: only when the request was an authenticated one
   (i.e. `auth === true && forceNoAuth !== true`). */
const parseResponse = async (response, options = {}) => {
  const { notifyOnUnauthorized = false } = options;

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

    const error = new SuperAdminAuthApiError(message, {
      status: response.status,
      code: result?.code || result?.errorCode || null,
      field: extractErrorField(result),
      details: result?.details || null,
      errors: result?.errors || null,
      response: result,
      lockedUntil:
        typeof result?.lockedUntil === "string" ? result.lockedUntil : undefined,
      remainingAttempts:
        typeof result?.remainingAttempts === "number"
          ? result.remainingAttempts
          : undefined,
      recoveryKeyRequired:
        result?.recovery_key_required === true ? true : undefined,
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

    if (isDev()) {
      // eslint-disable-next-line no-console
      console.error(
        `[superAdminAuthApi] ${response.status} response:`,
        result
      );
    }

    if (response.status === 401) {
      error.authError = true;
      /* 🔴 GATE: only purge + notify for authenticated
         requests. A 401 from `/login` (wrong password) or
         `/mfa/confirm` (bad TOTP) must NOT tear down the
         session / fire the invalidation bridge. */
      if (notifyOnUnauthorized) {
        try {
          purgeStoredAuth();
        } catch {
          /* ignore */
        }
        try {
          notifyAuthInvalidated();
        } catch {
          /* ignore */
        }
      }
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
    headers["X-Client"] = "SJRCrownia/SuperAdminAuthApi";
  }

  const isAuthenticatedRequest = auth && !forceNoAuth;

  if (isAuthenticatedRequest) {
    Object.assign(headers, getAuthHeaders());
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

  const requestUrl = buildUrl(path);

  if (isDev()) {
    // eslint-disable-next-line no-console
    console.debug(`[superAdminAuthApi] → ${method} ${requestUrl}`, {
      auth: isAuthenticatedRequest ? "Bearer (hidden)" : "anonymous",
      body: hasBody ? body : undefined,
    });
  }

  const { signal: composedSignal, cleanup } =
    combineSignalWithTimeout(signal);
  if (composedSignal) options.signal = composedSignal;

  const createTimeoutError = () =>
    new SuperAdminAuthApiError("Request timed out. Please try again.", {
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
    return await parseResponse(response, {
      notifyOnUnauthorized: isAuthenticatedRequest,
    });
  } catch (err) {
    if (err instanceof SuperAdminAuthApiError) throw err;
    if (isTimeoutAbort(err)) throw createTimeoutError();
    if (err?.name === "AbortError") throw err;

    throw new SuperAdminAuthApiError(
      "Unable to connect to the super-admin API.",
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
   INTERNAL — persist a successful login response
   ---------------------------------------------------------
   🔴 INVARIANT: this helper ALWAYS clears the MFA pending
   token. It must only be called on a FULL login (the final
   login step, or the successful confirmation of MFA
   enrollment).
========================================================= */

const persistLoginResponse = (response, options = {}) => {
  const token =
    response?.access_token ||
    response?.token ||
    response?.accessToken ||
    response?.data?.access_token ||
    response?.data?.token ||
    response?.data?.accessToken ||
    null;

  const refreshToken =
    response?.refresh_token ||
    response?.refreshToken ||
    response?.data?.refresh_token ||
    response?.data?.refreshToken ||
    null;

  const superAdmin =
    response?.super_admin ||
    response?.superAdmin ||
    response?.user ||
    response?.data?.super_admin ||
    response?.data?.superAdmin ||
    response?.data?.user ||
    null;

  if (token) {
    try {
      setStoredSuperAdminToken(token, options);
    } catch {
      /* ignore */
    }
  }
  if (refreshToken) {
    try {
      setStoredSuperAdminRefreshToken(refreshToken, options);
    } catch {
      /* ignore */
    }
  }
  if (superAdmin) {
    try {
      setStoredSuperAdmin(superAdmin, options);
    } catch {
      /* ignore */
    }
  }

  try {
    setStoredSuperAdminMfaToken(null);
  } catch {
    /* ignore */
  }
};

/* =========================================================
   AUTH ENDPOINTS
========================================================= */

const loginSuperAdmin = async (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) {
    throw new SuperAdminAuthApiError(
      "loginSuperAdmin requires a plain object payload.",
      { code: "INVALID_ARGUMENT" }
    );
  }

  const { email, password, totp_code } = payload;

  if (isMissing(email)) {
    throw new SuperAdminAuthApiError("email is required to login.", {
      code: "INVALID_ARGUMENT",
      field: "email",
    });
  }
  if (isMissing(password)) {
    throw new SuperAdminAuthApiError("password is required to login.", {
      code: "INVALID_ARGUMENT",
      field: "password",
    });
  }

  /* Purge stale storage first — `forceNoAuth` suppresses the
     Authorization header, but if the login fails the old
     token would otherwise remain on disk. */
  try {
    purgeStoredAuth();
  } catch {
    /* ignore */
  }

  const body = {
    email: String(email).trim().toLowerCase(),
    password: String(password),
  };
  if (!isMissing(totp_code)) {
    body.totp_code = String(totp_code).trim();
  }

  const response = await jsonRequest("/login", {
    method: "POST",
    body,
    signal: options.signal,
    forceNoAuth: true,
  });

  const pending =
    response?.mfa_pending_token ||
    response?.data?.mfa_pending_token ||
    null;
  if (pending) {
    try {
      setStoredSuperAdminMfaToken(pending);
    } catch {
      /* ignore */
    }
  }

  const fullLogin =
    !response?.mfa_required &&
    !response?.mfa_setup_required &&
    !response?.data?.mfa_required &&
    !response?.data?.mfa_setup_required;

  if (fullLogin) {
    persistLoginResponse(response, options);
  }

  return response;
};

const recoveryLoginSuperAdmin = async (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) {
    throw new SuperAdminAuthApiError(
      "recoveryLoginSuperAdmin requires a plain object payload.",
      { code: "INVALID_ARGUMENT" }
    );
  }

  const { email, recovery_key } = payload;

  if (isMissing(email)) {
    throw new SuperAdminAuthApiError(
      "email is required for recovery login.",
      { code: "INVALID_ARGUMENT", field: "email" }
    );
  }
  if (isMissing(recovery_key)) {
    throw new SuperAdminAuthApiError(
      "recovery_key is required.",
      { code: "INVALID_ARGUMENT", field: "recovery_key" }
    );
  }

  try {
    purgeStoredAuth();
  } catch {
    /* ignore */
  }

  const normalizedKey = normalizeRecoveryKey(recovery_key);

  const response = await jsonRequest("/recovery", {
    method: "POST",
    body: {
      email: String(email).trim().toLowerCase(),
      recovery_key: normalizedKey,
    },
    signal: options.signal,
    forceNoAuth: true,
  });

  const pending =
    response?.mfa_pending_token ||
    response?.data?.mfa_pending_token ||
    null;
  if (pending) {
    try {
      setStoredSuperAdminMfaToken(pending);
    } catch {
      /* ignore */
    }
  }

  const fullLogin =
    !response?.mfa_required &&
    !response?.mfa_setup_required &&
    !response?.data?.mfa_required &&
    !response?.data?.mfa_setup_required;

  if (fullLogin) {
    persistLoginResponse(response, options);
  }

  return response;
};

const refreshSuperAdminToken = async (payload = {}, options = {}) => {
  const refreshToken =
    (isPlainObject(payload) && payload.refresh_token) ||
    getSuperAdminRefreshToken();

  if (isMissing(refreshToken)) {
    throw new SuperAdminAuthApiError(
      "refresh_token is required to refresh the session.",
      { code: "INVALID_ARGUMENT", field: "refresh_token" }
    );
  }

  const response = await jsonRequest("/refresh", {
    method: "POST",
    body: { refresh_token: String(refreshToken) },
    signal: options.signal,
    forceNoAuth: true,
  });

  const newToken =
    response?.access_token ||
    response?.token ||
    response?.accessToken ||
    response?.data?.access_token ||
    null;
  const newRefreshToken =
    response?.refresh_token ||
    response?.refreshToken ||
    response?.data?.refresh_token ||
    null;

  if (newToken) {
    try {
      setStoredSuperAdminToken(newToken, options);
    } catch {
      /* ignore */
    }
  }
  if (newRefreshToken) {
    try {
      setStoredSuperAdminRefreshToken(newRefreshToken, options);
    } catch {
      /* ignore */
    }
  }

  return response;
};

const enrollSuperAdminMfa = async (payload = {}, options = {}) => {
  const mfaToken =
    (isPlainObject(payload) && payload.mfa_pending_token) ||
    getSuperAdminMfaToken();

  if (isMissing(mfaToken)) {
    throw new SuperAdminAuthApiError(
      "mfa_pending_token is required to enroll MFA.",
      { code: "INVALID_ARGUMENT", field: "mfa_pending_token" }
    );
  }

  if (isPlainObject(payload) && !isMissing(payload.mfa_pending_token)) {
    try {
      setStoredSuperAdminMfaToken(payload.mfa_pending_token);
    } catch {
      /* ignore */
    }
  }

  const body = { mfa_pending_token: String(mfaToken) };

  if (isPlainObject(payload) && !isMissing(payload.recovery_key)) {
    body.recovery_key = normalizeRecoveryKey(payload.recovery_key);
  }

  const response = await jsonRequest("/mfa/enroll", {
    method: "POST",
    body,
    signal: options.signal,
    forceNoAuth: true,
  });

  /* Echo the pending token back — the server response only
     contains `{ secret, otpauth_url }`, so the Redux slice's
     `extractMfaPendingToken` would otherwise return `null`
     and leave `state.mfaPendingToken` stale. */
  if (isPlainObject(response)) {
    return { ...response, mfa_pending_token: String(mfaToken) };
  }
  return response;
};

const confirmSuperAdminMfa = async (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) {
    throw new SuperAdminAuthApiError(
      "confirmSuperAdminMfa requires a plain object payload.",
      { code: "INVALID_ARGUMENT" }
    );
  }

  const mfaToken = payload.mfa_pending_token || getSuperAdminMfaToken();
  const totp_code = payload.totp_code;

  if (isMissing(mfaToken)) {
    throw new SuperAdminAuthApiError(
      "mfa_pending_token is required to confirm MFA.",
      { code: "INVALID_ARGUMENT", field: "mfa_pending_token" }
    );
  }
  if (isMissing(totp_code)) {
    throw new SuperAdminAuthApiError("totp_code is required.", {
      code: "INVALID_ARGUMENT",
      field: "totp_code",
    });
  }

  const response = await jsonRequest("/mfa/confirm", {
    method: "POST",
    body: {
      mfa_pending_token: String(mfaToken),
      totp_code: String(totp_code).trim(),
    },
    signal: options.signal,
    forceNoAuth: true,
  });

  persistLoginResponse(response, options);

  return response;
};

const logoutSuperAdmin = async (options = {}) => {
  try {
    return await jsonRequest("/logout", {
      method: "POST",
      body: {},
      signal: options.signal,
      auth: true,
    });
  } finally {
    try {
      purgeStoredAuth();
    } catch {
      /* ignore */
    }
  }
};

const getSuperAdminMe = async (options = {}) => {
  const response = await jsonRequest("/me", {
    method: "GET",
    signal: options.signal,
    auth: true,
  });

  const superAdmin =
    response?.super_admin ||
    response?.superAdmin ||
    response?.user ||
    response?.data?.super_admin ||
    null;
  if (superAdmin) {
    try {
      setStoredSuperAdmin(superAdmin, options);
    } catch {
      /* ignore */
    }
  }

  return response;
};

const rotateSuperAdminRecoveryKey = async (options = {}) => {
  return jsonRequest("/recovery/rotate", {
    method: "POST",
    body: {},
    signal: options.signal,
    auth: true,
  });
};

/* =========================================================
   RECOVERY KEY FLAG TRACKING
========================================================= */

let _lastEnrollRecoveryKeyRequired = false;

const getLastEnrollRecoveryKeyRequired = () =>
  _lastEnrollRecoveryKeyRequired;

const _resetRecoveryKeyRequiredFlag = () => {
  _lastEnrollRecoveryKeyRequired = false;
};

const _rawEnrollSuperAdminMfa = enrollSuperAdminMfa;
const enrollSuperAdminMfaTracked = async (payload = {}, options = {}) => {
  try {
    const result = await _rawEnrollSuperAdminMfa(payload, options);
    _lastEnrollRecoveryKeyRequired = false;
    return result;
  } catch (err) {
    _lastEnrollRecoveryKeyRequired = isRecoveryKeyRequiredError(err);
    throw err;
  }
};

/* =========================================================
   DEBUG
========================================================= */

const getSuperAdminAuthStatus = () => {
  const base = getStoredAuthStatus();
  return {
    ...base,
    apiBaseUrl: API_BASE_URL,
    superAdminAuthApiUrl: SUPER_ADMIN_AUTH_API_URL,
    timeoutMs: REQUEST_TIMEOUT_MS,
    isDevelopment: isDev(),
    xClientEnabled: isXClientEnabled(),
    lastEnrollRecoveryKeyRequired: _lastEnrollRecoveryKeyRequired,
  };
};

const resetSuperAdminAuthApi = () => {
  try {
    purgeStoredAuth();
  } catch {
    /* ignore */
  }
  _resetRecoveryKeyRequiredFlag();
};

/* =========================================================
   EXPORTS
========================================================= */

const superAdminAuthApi = {
  loginSuperAdmin,
  recoveryLoginSuperAdmin,
  refreshSuperAdminToken,
  enrollSuperAdminMfa: enrollSuperAdminMfaTracked,
  confirmSuperAdminMfa,
  logoutSuperAdmin,
  getSuperAdminMe,
  rotateSuperAdminRecoveryKey,

  getSuperAdminToken,
  getStoredSuperAdminToken,
  setStoredSuperAdminToken,
  clearStoredSuperAdminToken,
  getAuthHeaders,

  getSuperAdminRefreshToken,
  getStoredSuperAdminRefreshToken,
  setStoredSuperAdminRefreshToken,

  getSuperAdminMfaToken,
  getStoredSuperAdminMfaToken,
  setStoredSuperAdminMfaToken,

  getStoredSuperAdmin,
  setStoredSuperAdmin,
  clearStoredSuperAdmin,

  getSuperAdminAuthStatus,
  resetSuperAdminAuthApi,

  isAuthError,
  isRateLimitError,
  isFieldError,
  isMfaRequiredError,
  isRecoveryKeyRequiredError,
  getLastEnrollRecoveryKeyRequired,
  normalizeRecoveryKey,
  regroupRecoveryKey,
  normalizeAndRegroupRecoveryKey,
  normalizeToken,

  buildUrl,
  parseResponse,
  _resetRecoveryKeyRequiredFlag,

  setAuthInvalidationHandler,
  notifyAuthInvalidated,

  isUsableToken,

  SuperAdminAuthApiError,

  API_BASE_URL,
  SUPER_ADMIN_API_URL,
  SUPER_ADMIN_AUTH_API_URL,
  REQUEST_TIMEOUT_MS,

  IS_DEV,
  ENABLE_X_CLIENT,
  isDev,
  isXClientEnabled,
};

export {
  API_BASE_URL,
  SUPER_ADMIN_API_URL,
  SUPER_ADMIN_AUTH_API_URL,
  REQUEST_TIMEOUT_MS,

  PRIMARY_TOKEN_STORAGE_KEY,
  PRIMARY_REFRESH_TOKEN_STORAGE_KEY,
  PRIMARY_MFA_TOKEN_STORAGE_KEY,
  PRIMARY_SUPER_ADMIN_STORAGE_KEY,
  TOKEN_STORAGE_KEYS,
  REFRESH_TOKEN_STORAGE_KEYS,
  MFA_TOKEN_STORAGE_KEYS,
  AUTH_OBJECT_STORAGE_KEYS,
  SAFE_SUPER_ADMIN_OBJECT_KEYS,

  loginSuperAdmin,
  recoveryLoginSuperAdmin,
  refreshSuperAdminToken,
  enrollSuperAdminMfaTracked as enrollSuperAdminMfa,
  confirmSuperAdminMfa,
  logoutSuperAdmin,
  getSuperAdminMe,
  rotateSuperAdminRecoveryKey,

  getSuperAdminToken,
  getStoredSuperAdminToken,
  setStoredSuperAdminToken,
  clearStoredSuperAdminToken,
  getAuthHeaders,

  getSuperAdminRefreshToken,
  getStoredSuperAdminRefreshToken,
  setStoredSuperAdminRefreshToken,

  getSuperAdminMfaToken,
  getStoredSuperAdminMfaToken,
  setStoredSuperAdminMfaToken,

  buildUrl,
  parseResponse,
  normalizeToken,

  getStoredSuperAdmin,
  setStoredSuperAdmin,
  clearStoredSuperAdmin,

  getSuperAdminAuthStatus,
  resetSuperAdminAuthApi,

  SuperAdminAuthApiError,
  isAuthError,
  isRateLimitError,
  isFieldError,
  isMfaRequiredError,
  isRecoveryKeyRequiredError,
  getLastEnrollRecoveryKeyRequired,
  normalizeRecoveryKey,
  regroupRecoveryKey,
  normalizeAndRegroupRecoveryKey,

  _resetRecoveryKeyRequiredFlag,

  setAuthInvalidationHandler,
  notifyAuthInvalidated,

  isUsableToken,

  IS_DEV,
  ENABLE_X_CLIENT,
  isDev,
  isXClientEnabled,
};

export default superAdminAuthApi;