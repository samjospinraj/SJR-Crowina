"use strict";

import { axiosRequest } from "../../lib/axiosRequest.js";

/* =========================================================
   SJR CROWNIA
   SELLER PASSWORD RESET API (CLIENT)

   FILE:
   src/api/seller/sellerPasswordResetApi.js

   ⚠️ THIS IS A FRONTEND (ESM) FILE.
   ---------------------------------------------------------
   Uses `import.meta`, `window.localStorage`, Axios, and
   `export`. Belongs in the frontend repo (Vite / React /
   Next). Do NOT import this file from any backend `.js`.

   CONTRACT
   ---------------------------------------------------------
   Base URL   : ${API_BASE_URL}/api/seller/password-reset
   All routes : public (no JWT). The user either lost their
                password or never had one — there is no
                Authorization header to send.
   All bodies : Content-Type: application/json
   All errors : { success:false, code, message, ...meta }

   BACKEND ROUTES SERVED
   ---------------------------------------------------------
   POST /request        → requestPasswordReset
   POST /resend         → resendPasswordReset
   GET  /verify?token=  → verifyResetToken
   POST /verify-otp     → verifyResetOtp
   POST /reset          → resetPassword
   GET  /status/:id     → getResetStatus
   POST /cancel         → cancelPasswordReset
========================================================= */

/* =========================================================
   ENVIRONMENT DETECTION (same technique as sellerAuthApi)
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

const API_BASE_URL = String(RAW_API_BASE_URL).trim().replace(/\/+$/, "");
const SELLER_API_URL = `${API_BASE_URL}/api/seller`;
const PASSWORD_RESET_API_URL = `${SELLER_API_URL}/password-reset`;

const REQUEST_TIMEOUT_MS = 30_000;

/* =========================================================
   ERROR CLASS — matches AuthApiError shape so consumers
   can use a single isAuthError/isRateLimitError helper.
========================================================= */

class PasswordResetApiError extends Error {
  constructor(message, options = {}) {
    super(message || "Seller password reset request failed.");
    this.name = "PasswordResetApiError";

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
    if (typeof options.remainingSeconds === "number") {
      this.remainingSeconds = options.remainingSeconds;
    }
    if (typeof options.resendAllowedAt === "string") {
      this.resendAllowedAt = options.resendAllowedAt;
    }
    if (typeof options.lockedUntil === "string") {
      this.lockedUntil = options.lockedUntil;
    }
    if (typeof options.expiresAt === "string") {
      this.expiresAt = options.expiresAt;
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

const isRateLimitError = (error) => Boolean(error && error.status === 429);

const isCooldownError = (error) =>
  Boolean(error && (error.code === "RESEND_COOLDOWN" || error.remainingSeconds != null));

const isLockedError = (error) =>
  Boolean(error && (error.code === "RESET_LOCKED" || error.code === "OTP_LOCKED"));

const isExpiredError = (error) =>
  Boolean(error && (error.code === "RESET_EXPIRED" || error.code === "OTP_EXPIRED"));

const isFieldError = (error) =>
  Boolean(error && typeof error.field === "string" && error.field.length > 0);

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

const buildUrl = (path = "", query = null) => {
  const clean = String(path).replace(/^\/+/, "");
  const base = clean ? `${PASSWORD_RESET_API_URL}/${clean}` : PASSWORD_RESET_API_URL;
  if (!query || typeof query !== "object") return base;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === "") continue;
    params.append(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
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
  /* 204 / 205 have no body and are always `ok` per spec. */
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

    const error = new PasswordResetApiError(message, {
      status: response.status,
      code: result?.code || result?.errorCode || null,
      field: extractErrorField(result),
      details: result?.details || null,
      errors: result?.errors || null,
      response: result,
      /* meta fields the backend surfaces on rate-limit / lock responses */
      remainingSeconds:
        typeof result?.remainingSeconds === "number"
          ? result.remainingSeconds
          : undefined,
      remainingAttempts:
        typeof result?.remainingAttempts === "number"
          ? result.remainingAttempts
          : undefined,
      resendAllowedAt:
        typeof result?.resendAllowedAt === "string"
          ? result.resendAllowedAt
          : undefined,
      lockedUntil:
        typeof result?.lockedUntil === "string" ? result.lockedUntil : undefined,
      expiresAt:
        typeof result?.expiresAt === "string" ? result.expiresAt : undefined,
    });

    /* Retry-After: numeric seconds or HTTP-date. */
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
        `[sellerPasswordResetApi] ${response.status} response:`,
        result
      );
    }

    throw error;
  }

  return result;
};

/* =========================================================
   JSON REQUEST
   ---------------------------------------------------------
   Every password-reset endpoint is public. No Authorization
   header is ever attached — even if a stale token from a
   previous login is still in storage.

   `X-Request-Id` is always sent so server logs can be
   correlated with the frontend action.
========================================================= */

const jsonRequest = async (
  path,
  { method = "GET", body, signal, query = null } = {}
) => {
  const headers = {
    Accept: "application/json",
    "X-Request-Id": generateRequestId(),
  };

  if (ENABLE_X_CLIENT) {
    headers["X-Client"] = "SJRCrownia/SellerPasswordResetApi";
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

  if (IS_DEV) {
    // eslint-disable-next-line no-console
    console.debug(`[sellerPasswordResetApi] → ${method} ${requestUrl}`, {
      body: hasBody ? body : undefined,
    });
  }

  const { signal: composedSignal, cleanup } = combineSignalWithTimeout(signal);
  if (composedSignal) options.signal = composedSignal;

  const createTimeoutError = () =>
    new PasswordResetApiError("Request timed out. Please try again.", {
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
    if (err instanceof PasswordResetApiError) throw err;
    if (isTimeoutAbort(err)) throw createTimeoutError();
    if (err?.name === "AbortError") throw err;

    throw new PasswordResetApiError("Unable to connect to the seller API.", {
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
   VALIDATION HELPERS
========================================================= */

const isPositiveInt = (v) => {
  const s = String(v ?? "").trim();
  return /^[1-9][0-9]*$/.test(s);
};

const requirePositiveInt = (name, v) => {
  if (!isPositiveInt(v)) {
    throw new PasswordResetApiError(
      `${name} must be a positive integer.`,
      { code: "INVALID_ARGUMENT", field: name }
    );
  }
};

const ALLOWED_CHANNELS = ["email", "telegram"];

const requireChannel = (v) => {
  if (v === undefined || v === null || v === "") return "email";
  const c = String(v).trim().toLowerCase();
  if (!ALLOWED_CHANNELS.includes(c)) {
    throw new PasswordResetApiError(
      "channel must be email or telegram.",
      { code: "INVALID_ARGUMENT", field: "channel" }
    );
  }
  return c;
};

/* =========================================================
   PASSWORD RESET ENDPOINTS
========================================================= */

/**
 * POST /api/seller/password-reset/request
 * Body:
 *   • email    (required unless sellerId provided)
 *   • sellerId (optional — self-service)
 *   • channel  ("email" | "telegram", default "email")
 *
 * Response (always 200, even if email is not in the DB):
 *   { success:true, requested:true, resetId?, channel, expiresAt?, ... }
 */
const requestPasswordReset = async (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) {
    throw new PasswordResetApiError(
      "requestPasswordReset requires a plain object payload.",
      { code: "INVALID_ARGUMENT" }
    );
  }

  const body = {};

  if (!isMissing(payload.email)) {
    body.email = String(payload.email).trim().toLowerCase();
  }
  if (!isMissing(payload.sellerId)) {
    requirePositiveInt("sellerId", payload.sellerId);
    body.sellerId = Number(payload.sellerId);
  }
  if (!body.email && !body.sellerId) {
    throw new PasswordResetApiError(
      "email or sellerId is required to request a password reset.",
      { code: "INVALID_ARGUMENT", field: "email" }
    );
  }

  body.channel = requireChannel(payload.channel);

  return jsonRequest("/request", {
    method: "POST",
    body,
    signal: options.signal,
  });
};

/**
 * POST /api/seller/password-reset/resend
 * Body:
 *   • resetId  (preferred — carries channel + cooldown)
 *   • email    (fallback when resetId is lost)
 *   • channel  (optional override)
 *
 * Errors carry `remainingSeconds` / `resendAllowedAt`
 * on 429 RESEND_COOLDOWN, and `lockedUntil` on 429 RESET_LOCKED.
 */
const resendPasswordReset = async (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) {
    throw new PasswordResetApiError(
      "resendPasswordReset requires a plain object payload.",
      { code: "INVALID_ARGUMENT" }
    );
  }

  const body = {};

  if (!isMissing(payload.resetId)) {
    requirePositiveInt("resetId", payload.resetId);
    body.resetId = Number(payload.resetId);
  } else if (!isMissing(payload.email)) {
    body.email = String(payload.email).trim().toLowerCase();
  } else {
    throw new PasswordResetApiError(
      "resetId or email is required to resend a password reset.",
      { code: "INVALID_ARGUMENT", field: "resetId" }
    );
  }

  if (!isMissing(payload.channel)) {
    body.channel = requireChannel(payload.channel);
  }

  return jsonRequest("/resend", {
    method: "POST",
    body,
    signal: options.signal,
  });
};

/**
 * GET /api/seller/password-reset/verify?token=…
 * Validates the raw reset token from the email link.
 * Does NOT consume it — the user still has to POST /reset.
 *
 * Response:
 *   { success:true, resetId, sellerId, channel, status, verifiedAt, expiresAt }
 */
const verifyResetToken = async (token, options = {}) => {
  const raw = String(token ?? "").trim();
  if (!raw) {
    throw new PasswordResetApiError(
      "token is required to verify a password reset link.",
      { code: "INVALID_ARGUMENT", field: "token" }
    );
  }
  if (raw.length < 32 || raw.length > 128) {
    throw new PasswordResetApiError(
      "token must be between 32 and 128 characters.",
      { code: "INVALID_ARGUMENT", field: "token" }
    );
  }
  if (!/^[A-Za-z0-9_-]+$/.test(raw)) {
    throw new PasswordResetApiError(
      "token contains invalid characters.",
      { code: "INVALID_ARGUMENT", field: "token" }
    );
  }

  return jsonRequest("/verify", {
    method: "GET",
    query: { token: raw },
    signal: options.signal,
  });
};

/**
 * POST /api/seller/password-reset/verify-otp
 * Body:
 *   • resetId (positive integer)
 *   • otp     (6 digits, dynamic from server config)
 *
 * Response:
 *   { success:true, resetId, sellerId, channel:"telegram", status:"verified", verifiedAt }
 */
const verifyResetOtp = async (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) {
    throw new PasswordResetApiError(
      "verifyResetOtp requires a plain object payload.",
      { code: "INVALID_ARGUMENT" }
    );
  }

  requirePositiveInt("resetId", payload.resetId);

  const otp = String(payload.otp ?? "").trim();
  if (!/^\d{6}$/.test(otp)) {
    throw new PasswordResetApiError(
      "otp must contain exactly 6 digits.",
      { code: "INVALID_ARGUMENT", field: "otp" }
    );
  }

  return jsonRequest("/verify-otp", {
    method: "POST",
    body: { resetId: Number(payload.resetId), otp },
    signal: options.signal,
  });
};

/**
 * POST /api/seller/password-reset/reset
 * Two paths:
 *   A. Email link:   { token, newPassword, confirmPassword? }
 *   B. Telegram OTP: { resetId, otp, newPassword, confirmPassword? }
 *
 * Password rules (server-enforced, mirrored here for UX):
 *   • 8–128 chars
 *   • at least one uppercase, one lowercase, one digit, one symbol
 *   • must differ from the last 5 passwords
 *
 * Response:
 *   { success:true, sellerId, resetId, message }
 */
const resetPassword = async (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) {
    throw new PasswordResetApiError(
      "resetPassword requires a plain object payload.",
      { code: "INVALID_ARGUMENT" }
    );
  }

  const body = {};

  const hasToken = !isMissing(payload.token);
  const hasResetId = !isMissing(payload.resetId);

  if (hasToken) {
    const raw = String(payload.token).trim();
    if (raw.length < 32 || raw.length > 128) {
      throw new PasswordResetApiError(
        "token must be between 32 and 128 characters.",
        { code: "INVALID_ARGUMENT", field: "token" }
      );
    }
    if (!/^[A-Za-z0-9_-]+$/.test(raw)) {
      throw new PasswordResetApiError(
        "token contains invalid characters.",
        { code: "INVALID_ARGUMENT", field: "token" }
      );
    }
    body.token = raw;
  } else if (hasResetId) {
    requirePositiveInt("resetId", payload.resetId);
    body.resetId = Number(payload.resetId);

    const otp = String(payload.otp ?? "").trim();
    if (!/^\d{6}$/.test(otp)) {
      throw new PasswordResetApiError(
        "otp must contain exactly 6 digits.",
        { code: "INVALID_ARGUMENT", field: "otp" }
      );
    }
    body.otp = otp;
  } else {
    throw new PasswordResetApiError(
      "Provide either a token, or resetId + otp.",
      { code: "INVALID_ARGUMENT" }
    );
  }

  const newPassword = typeof payload.newPassword === "string" ? payload.newPassword : "";
  if (!newPassword) {
    throw new PasswordResetApiError("newPassword is required.", {
      code: "INVALID_ARGUMENT",
      field: "newPassword",
    });
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    throw new PasswordResetApiError(
      "newPassword must be between 8 and 128 characters.",
      { code: "INVALID_ARGUMENT", field: "newPassword" }
    );
  }
  if (!/[A-Z]/.test(newPassword)) {
    throw new PasswordResetApiError(
      "newPassword must contain at least one uppercase letter.",
      { code: "INVALID_ARGUMENT", field: "newPassword" }
    );
  }
  if (!/[a-z]/.test(newPassword)) {
    throw new PasswordResetApiError(
      "newPassword must contain at least one lowercase letter.",
      { code: "INVALID_ARGUMENT", field: "newPassword" }
    );
  }
  if (!/[0-9]/.test(newPassword)) {
    throw new PasswordResetApiError(
      "newPassword must contain at least one number.",
      { code: "INVALID_ARGUMENT", field: "newPassword" }
    );
  }
  if (!/[^A-Za-z0-9]/.test(newPassword)) {
    throw new PasswordResetApiError(
      "newPassword must contain at least one symbol.",
      { code: "INVALID_ARGUMENT", field: "newPassword" }
    );
  }
  body.newPassword = newPassword;

  if (!isMissing(payload.confirmPassword)) {
    if (String(payload.confirmPassword) !== newPassword) {
      throw new PasswordResetApiError("Passwords do not match.", {
        code: "INVALID_ARGUMENT",
        field: "confirmPassword",
      });
    }
    body.confirmPassword = String(payload.confirmPassword);
  }

  return jsonRequest("/reset", {
    method: "POST",
    body,
    signal: options.signal,
  });
};

/**
 * GET /api/seller/password-reset/status/:resetId
 * Safe status lookup — no token / OTP / hash is returned.
 *
 * Response:
 *   { success:true, reset:{ id, sellerId, channel, status,
 *     requestedAt, expiresAt, resendAllowedAt, attempts,
 *     maxAttempts, lockedUntil, verifiedAt, usedAt } }
 */
const getResetStatus = async (resetId, options = {}) => {
  requirePositiveInt("resetId", resetId);

  return jsonRequest(`/status/${Number(resetId)}`, {
    method: "GET",
    signal: options.signal,
  });
};

/**
 * POST /api/seller/password-reset/cancel
 * Body: { resetId, reason? }
 *
 * Idempotent — cancelling an already-cancelled reset returns
 * { success:true, resetId, alreadyCancelled:true }.
 */
const cancelPasswordReset = async (payload = {}, options = {}) => {
  if (!isPlainObject(payload)) {
    throw new PasswordResetApiError(
      "cancelPasswordReset requires a plain object payload.",
      { code: "INVALID_ARGUMENT" }
    );
  }

  requirePositiveInt("resetId", payload.resetId);

  const body = { resetId: Number(payload.resetId) };

  if (!isMissing(payload.reason)) {
    const reason = String(payload.reason).trim();
    if (reason.length > 500) {
      throw new PasswordResetApiError(
        "reason cannot exceed 500 characters.",
        { code: "INVALID_ARGUMENT", field: "reason" }
      );
    }
    body.reason = reason;
  }

  return jsonRequest("/cancel", {
    method: "POST",
    body,
    signal: options.signal,
  });
};

/* =========================================================
   DEBUG
========================================================= */

const getPasswordResetApiStatus = () => ({
  apiBaseUrl: API_BASE_URL,
  sellerApiUrl: SELLER_API_URL,
  passwordResetApiUrl: PASSWORD_RESET_API_URL,
  timeoutMs: REQUEST_TIMEOUT_MS,
  isDevelopment: IS_DEV,
  xClientEnabled: ENABLE_X_CLIENT,
});

/* =========================================================
   DEFAULT EXPORT + NAMED EXPORTS
========================================================= */

const sellerPasswordResetApi = {
  requestPasswordReset,
  resendPasswordReset,
  verifyResetToken,
  verifyResetOtp,
  resetPassword,
  getResetStatus,
  cancelPasswordReset,

  getPasswordResetApiStatus,

  isRateLimitError,
  isCooldownError,
  isLockedError,
  isExpiredError,
  isFieldError,

  PasswordResetApiError,
};

export {
  API_BASE_URL,
  SELLER_API_URL,
  PASSWORD_RESET_API_URL,
  REQUEST_TIMEOUT_MS,

  requestPasswordReset,
  resendPasswordReset,
  verifyResetToken,
  verifyResetOtp,
  resetPassword,
  getResetStatus,
  cancelPasswordReset,

  getPasswordResetApiStatus,

  buildUrl,
  parseResponse,

  PasswordResetApiError,
  isRateLimitError,
  isCooldownError,
  isLockedError,
  isExpiredError,
  isFieldError,
};

export default sellerPasswordResetApi;