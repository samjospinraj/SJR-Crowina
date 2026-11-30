"use strict";

import { axiosRequest } from "../../lib/axiosRequest.js";

/* =========================================================
   SJR CROWNIA
   SELLER PROFILE API
   FILE: src/api/seller/sellerProfileApi.js

   Backend:
       GET    /api/seller/profile
       POST   /api/seller/profile
       PATCH  /api/seller/profile
       PUT    /api/seller/profile

   ✅ FIXES IN THIS VERSION
   ---------------------------------------------------------
   • createSellerProfile / update / upsert strip BOTH
     forbidden AND unknown fields before sending.
   • validateClientPayload rejects dangerous URL schemes
     (javascript:, data:, vbscript:, file:, blob:).
   • clearStoredSellerToken also clears auth object keys
     (prevents token resurrection from sjr_crownia_seller).
   • getStoredSeller returns a FILTERED safe subset so
     tokens/passwords never leak to consumers.
   • Default request timeout (30s) applied when not supplied.
   • Distinct abort reasons: "timeout" vs "caller".
   • getStoredSeller checks sessionStorage too.

   NEW IN THIS REVISION
   ---------------------------------------------------------
   • NAME SYNC AWARENESS
     The backend now cascades `sellerName` / `businessName`
     changes up to the `Seller` row (firstName / lastName /
     storeName). When the new storeName is already owned by
     another seller, the backend returns HTTP 409 with
     code SELLER_STORE_NAME_TAKEN and field "businessName".

     This module:
       - exports SELLER_STORE_NAME_TAKEN (constant)
       - exports isStoreNameConflict(error)
       - exports isSellerStoreNameTaken(error)  ← alias
       - exports isNameSyncError(error)
       - preserves `field`, `code`, `details` on thrown errors

   • SAFE_SELLER_OBJECT_KEYS now includes every name field
     (sellerName, owner, firstName, lastName, fullName) so
     getStoredSeller never drops the person's name.

   • getStoredSeller now walks a wider key set and returns
     an object whose `sellerName` / `owner` / `storeName`
     fields are always present when derivable.

   • pickSellerFromProfileResponse(response) — extracts the
     `data.seller` object from any profile mutation response
     (create / update / upsert / get) so the profile form
     can immediately call `SellerContext.updateSeller(...)`
     without digging through the payload.

   • getSellerProfileSafe(options) — non-throwing variant
     used when the profile form needs to mount before the
     seller is fully loaded.

   • ALLOWED_BODY_FIELDS aligned with the route-level set.
   • Empty-string handling preserved (optional fields → null).
========================================================= */

/* =========================================================
   API BASE URL
========================================================= */

const RAW_API_BASE_URL =
  typeof import.meta !== "undefined" && import.meta.env
    ? import.meta.env.VITE_API_BASE_URL || "http://localhost:5000"
    : "http://localhost:5000";

const API_BASE_URL = String(RAW_API_BASE_URL).trim().replace(/\/+$/, "");
const SELLER_API_URL = `${API_BASE_URL}/api/seller`;

const DEFAULT_TIMEOUT_MS = 30_000;

/* =========================================================
   STORAGE KEYS
========================================================= */

const PRIMARY_TOKEN_STORAGE_KEY = "sjr_crownia_seller_token";
const PRIMARY_SELLER_STORAGE_KEY = "sjr_crownia_seller";

const TOKEN_STORAGE_KEYS = Object.freeze([
  PRIMARY_TOKEN_STORAGE_KEY,
  "sellerToken", "seller_token",
  "sellerAccessToken", "seller_access_token",
  "sellerJwt", "seller_jwt",
  "accessToken", "access_token",
  "jwt", "token",
  "sjr_crownia_seller_access_token",
  "sjr_crownia_access_token",
]);

const AUTH_OBJECT_STORAGE_KEYS = Object.freeze([
  PRIMARY_SELLER_STORAGE_KEY,
  "sellerAuth", "seller_auth",
  "sellerUser", "seller_user",
  "currentSeller", "current_seller",
  "sjr_crownia_auth", "auth", "user",
]);

/* ✅ Safe subset returned by getStoredSeller.
   Now includes every name-related field so the header /
   sidebar can always find a display name. */
const SAFE_SELLER_OBJECT_KEYS = Object.freeze([
  "id", "sellerId", "seller_id",
  "name", "sellerName", "seller_name",
  "owner", "fullName", "full_name",
  "firstName", "first_name",
  "lastName", "last_name",
  "businessName", "business_name",
  "storeName", "store_name",
  "email", "phone",
  "role",
  "isVerified", "is_verified",
  "isProfileComplete", "is_profile_complete",
  "profileImage", "profile_image",
  "avatar", "logo",
  "status",
  "createdAt", "created_at",
]);

/* =========================================================
   CONSTANTS
========================================================= */

const LOGIN_LOCKED_FIELDS = Object.freeze(["email", "phone"]);

/* Backend error code returned when the new store name is
   already owned by another seller. */
const SELLER_STORE_NAME_TAKEN = "SELLER_STORE_NAME_TAKEN";

/* Companion codes the sync helper may return. */
const SELLER_SYNC_ERROR_CODES = Object.freeze([
  SELLER_STORE_NAME_TAKEN,
  "SELLER_NOT_FOUND",
  "SELLER_SYNC_MISSING_SELLER_ID",
]);

/* Client-side auth code used when the JWT is missing. */
const SELLER_TOKEN_MISSING = "SELLER_TOKEN_MISSING";

const FORBIDDEN_BODY_FIELDS = Object.freeze([
  "id",
  "profileId",
  "profile_id",
  "sellerId",
  "seller_id",
  "emailSource", "email_source",
  "phoneSource", "phone_source",
  "isProfileComplete", "is_profile_complete",
  "isActive", "is_active",
  "createdAt", "created_at",
  "updatedAt", "updated_at",
  "deletedAt", "deleted_at",
  "password", "passwordHash", "password_hash",
  "role",
]);

const ALLOWED_BODY_FIELDS = Object.freeze([
  "sellerName",
  "businessName",
  "address",
  "city",
  "state",
  "pincode",
  "country",
  "landmark",
  "area",
  "latitude",
  "longitude",
  "googleMapUrl",
  "profileImage",
  "logo",
  "alternatePhone",
  "whatsappNumber",
  "businessDetails",
  "gstNumber",
  "panNumber",
]);

const URL_FIELDS = Object.freeze(["profileImage", "logo", "googleMapUrl"]);

const SAFE_URL_REGEX = /^(https?:\/\/[^\s]+|\/[^\s]+)$/i;
const DANGEROUS_URL_REGEX =
  /^(javascript|data|vbscript|file|blob):/i;

/* =========================================================
   ERROR CLASS
========================================================= */

class SellerProfileApiError extends Error {
  constructor(message, field = "body", code = "SELLER_PROFILE_API_ERROR") {
    super(message);
    this.name = "SellerProfileApiError";
    this.field = field;
    this.code = code;
    this.status = 400;
    this.statusCode = 400;
  }
}

const fail = (message, field, code) => {
  throw new SellerProfileApiError(message, field, code);
};

/* =========================================================
   ERROR INSPECTION HELPERS
   ---------------------------------------------------------
   UI code can import these to distinguish the store-name
   conflict from other 4xx errors without hardcoding strings.
========================================================= */

/**
 * True if the given error is the backend's "store name already
 * taken by another seller" conflict (HTTP 409).
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export const isStoreNameConflict = (error) => {
  if (!error) return false;

  /* Direct code match */
  if (error.code === SELLER_STORE_NAME_TAKEN) return true;

  /* 409 with a businessName field */
  if (error.status === 409 && error.field === "businessName") return true;

  /* 409 where the response body carries the code */
  const bodyCode = error?.response?.code;
  if (bodyCode === SELLER_STORE_NAME_TAKEN) return true;

  return false;
};

/**
 * ✅ Descriptive alias — same semantics as `isStoreNameConflict`.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export const isSellerStoreNameTaken = (error) =>
  isStoreNameConflict(error);

/**
 * True if the given error is any name-sync error thrown by
 * Seller.syncNamesFromProfile.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export const isNameSyncError = (error) => {
  if (!error) return false;
  if (typeof error.code === "string") {
    return SELLER_SYNC_ERROR_CODES.includes(error.code);
  }
  return false;
};

/* =========================================================
   HELPERS
========================================================= */

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

const isMissing = (v) =>
  v === undefined ||
  v === null ||
  (typeof v === "string" && v.trim() === "");

const hasWindow = () => typeof window !== "undefined";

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

const normalizeToken = (value) => {
  if (typeof value !== "string") return null;
  let token = value.trim();
  if (!token) return null;
  if (token.toLowerCase().startsWith("bearer ")) token = token.slice(7).trim();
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

/**
 * Reads the seller JWT from storage across every known key.
 *
 * @returns {string|null}
 */
const getSellerToken = () => {
  if (!hasWindow()) return null;

  const local = safeLocalStorage();
  const session = safeSessionStorage();

  const primary = normalizeToken(
    getStorageValue(local, PRIMARY_TOKEN_STORAGE_KEY)
  );
  if (primary) return primary;

  for (const key of TOKEN_STORAGE_KEYS) {
    if (key === PRIMARY_TOKEN_STORAGE_KEY) continue;
    const token = normalizeToken(getStorageValue(local, key));
    if (token) return token;
  }

  for (const key of TOKEN_STORAGE_KEYS) {
    if (key === PRIMARY_TOKEN_STORAGE_KEY) continue;
    const token = normalizeToken(getStorageValue(session, key));
    if (token) return token;
  }

  for (const key of AUTH_OBJECT_STORAGE_KEYS) {
    const raw = getStorageValue(local, key);
    if (!raw) continue;
    try {
      const token = extractTokenFromObject(JSON.parse(raw));
      if (token) return token;
    } catch {
      /* ignore */
    }
  }

  for (const key of AUTH_OBJECT_STORAGE_KEYS) {
    const raw = getStorageValue(session, key);
    if (!raw) continue;
    try {
      const token = extractTokenFromObject(JSON.parse(raw));
      if (token) return token;
    } catch {
      /* ignore */
    }
  }

  return null;
};

/**
 * Clears the token AND any auth object that could resurrect it
 * from storage.
 */
const clearStoredSellerToken = () => {
  if (!hasWindow()) return;

  const storages = [safeLocalStorage(), safeSessionStorage()].filter(Boolean);

  for (const storage of storages) {
    for (const key of TOKEN_STORAGE_KEYS) {
      try {
        storage.removeItem(key);
      } catch {
        /* ignore */
      }
    }
    for (const key of AUTH_OBJECT_STORAGE_KEYS) {
      try {
        storage.removeItem(key);
      } catch {
        /* ignore */
      }
    }
  }
};

const getAuthHeaders = () => {
  const token = getSellerToken();
  if (!token) {
    const error = new Error(
      "Seller authentication token is missing. Please login again."
    );
    error.code = SELLER_TOKEN_MISSING;
    error.status = 401;
    error.statusCode = 401;
    error.authError = true;
    throw error;
  }
  return { Authorization: `Bearer ${token}` };
};

/* =========================================================
   URL HELPERS
========================================================= */

const buildUrl = (path = "") => {
  const clean = String(path).replace(/^\/+/, "");
  return clean ? `${SELLER_API_URL}/${clean}` : SELLER_API_URL;
};

/* =========================================================
   CLIENT-SIDE PAYLOAD NORMALIZATION
========================================================= */

const stripForbiddenFields = (body = {}) => {
  if (!isPlainObject(body)) return {};

  const safe = { ...body };

  for (const field of FORBIDDEN_BODY_FIELDS) {
    delete safe[field];
  }

  return safe;
};

const stripLoginLockedFields = (body = {}) => {
  if (!isPlainObject(body)) return {};

  const safe = { ...body };

  for (const field of LOGIN_LOCKED_FIELDS) {
    delete safe[field];
  }

  return safe;
};

const stripUnknownFields = (body = {}) => {
  if (!isPlainObject(body)) return {};

  const safe = {};

  for (const field of ALLOWED_BODY_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      safe[field] = body[field];
    }
  }

  return safe;
};

/**
 * Runs on the RAW payload (before stripping) so forbidden
 * and login-locked field detection is not dead code.
 */
const validateClientPayload = (body, { isUpdate = false } = {}) => {
  if (!isPlainObject(body)) {
    fail("Profile payload must be a plain object.", "body", "INVALID_BODY");
  }

  /* Reject protected fields */
  const supplied = FORBIDDEN_BODY_FIELDS.filter((field) =>
    Object.prototype.hasOwnProperty.call(body, field)
  );

  if (supplied.length > 0) {
    fail(
      `Protected field(s) not allowed: ${supplied.join(", ")}.`,
      supplied[0],
      "FORBIDDEN_FIELDS"
    );
  }

  /* Reject email/phone on update */
  if (isUpdate) {
    const locked = LOGIN_LOCKED_FIELDS.filter((field) =>
      Object.prototype.hasOwnProperty.call(body, field)
    );

    if (locked.length > 0) {
      fail(
        "email and phone are captured at LOGIN and cannot be changed from the profile.",
        locked[0],
        "LOGIN_LOCKED_FIELDS"
      );
    }
  }

  /* Validate URL fields */
  for (const field of URL_FIELDS) {
    const value = body[field];
    if (isMissing(value)) continue;
    if (typeof value !== "string") {
      fail(`${field} must be a string.`, field, "INVALID_URL_TYPE");
    }
    const trimmed = value.trim();
    if (DANGEROUS_URL_REGEX.test(trimmed)) {
      fail(
        `${field} uses a forbidden URL scheme.`,
        field,
        "URL_FORBIDDEN_SCHEME"
      );
    }
    if (!SAFE_URL_REGEX.test(trimmed)) {
      fail(
        `${field} must be a valid HTTP/HTTPS URL or relative path.`,
        field,
        "INVALID_URL"
      );
    }
  }

  return true;
};

/* =========================================================
   RESPONSE PARSING
========================================================= */

const extractErrorMessage = (result, fallback) => {
  if (!result || typeof result !== "object") return fallback;

  if (typeof result.message === "string" && result.message) {
    return result.message;
  }
  if (typeof result.error === "string" && result.error) {
    return result.error;
  }
  if (Array.isArray(result.errors) && result.errors.length > 0) {
    const first = result.errors[0];
    if (first && typeof first.message === "string") return first.message;
  }
  if (result.data && typeof result.data === "object") {
    if (typeof result.data.message === "string" && result.data.message) {
      return result.data.message;
    }
  }

  return fallback;
};

/**
 * Pulls the field name from several possible shapes:
 *    result.field
 *    result.details.field
 *    result.errors[0].field / .path
 */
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
  let result = null;

  if (response.status === 204) {
    if (!response.ok) {
      const error = new Error(
        `Request failed with status ${response.status}.`
      );
      error.status = response.status;
      error.statusCode = response.status;
      throw error;
    }
    return null;
  }

  const contentType = response.headers.get("content-type") || "";

  if (contentType.toLowerCase().includes("application/json")) {
    try {
      result = await response.json();
    } catch {
      result = null;
    }
  } else {
    try {
      const text = await response.text();
      result = text ? { message: text } : null;
    } catch {
      result = null;
    }
  }

  if (!response.ok) {
    const message = extractErrorMessage(
      result,
      `Request failed with status ${response.status}.`
    );

    const error = new Error(message);
    error.status = response.status;
    error.statusCode = response.status;
    error.code = result?.code || null;
    error.field = extractErrorField(result);
    error.details = result?.details || null;
    error.errors = result?.errors || null;
    error.response = result;

    if (response.status === 401) {
      error.authError = true;
      clearStoredSellerToken();
    }
    if (response.status === 403) {
      error.authError = true;
    }

    throw error;
  }

  return result;
};

/* =========================================================
   MULTIPART DETECTION
========================================================= */

const isMultipartPayload = (body) => {
  if (!body) return false;

  if (typeof FormData !== "undefined" && body instanceof FormData) {
    return true;
  }

  if (!isPlainObject(body)) return false;

  const hasFile = (value) => {
    if (!value) return false;
    if (typeof File !== "undefined" && value instanceof File) return true;
    if (typeof Blob !== "undefined" && value instanceof Blob) return true;
    return false;
  };

  for (const value of Object.values(body)) {
    if (hasFile(value)) return true;
    if (Array.isArray(value) && value.some(hasFile)) return true;
  }

  return false;
};

const buildFormData = (body) => {
  const fd = new FormData();

  for (const [key, value] of Object.entries(body)) {
    if (value === undefined || value === null) continue;

    if (Array.isArray(value)) {
      for (const item of value) {
        if (item === undefined || item === null) continue;
        fd.append(key, item);
      }
      continue;
    }

    if (
      typeof value === "object" &&
      !(typeof File !== "undefined" && value instanceof File) &&
      !(typeof Blob !== "undefined" && value instanceof Blob)
    ) {
      fd.append(key, JSON.stringify(value));
      continue;
    }

    fd.append(key, value);
  }

  return fd;
};

/* =========================================================
   ABORT CONTROLLER
========================================================= */

const createAbortController = (signal, timeout) => {
  if (signal) {
    return { controller: null, cleanup: () => {}, reason: "caller" };
  }

  if (typeof AbortController === "undefined") {
    return { controller: null, cleanup: () => {}, reason: null };
  }

  const effectiveTimeout =
    Number.isFinite(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => {
    try {
      controller.abort();
    } catch {
      /* ignore */
    }
  }, effectiveTimeout);

  return {
    controller,
    cleanup: () => clearTimeout(timer),
    reason: "timeout",
  };
};

/* =========================================================
   REQUEST PERFORMER
========================================================= */

const performRequest = async (
  path,
  { method = "GET", body, signal, timeout } = {}
) => {
  const headers = { ...getAuthHeaders(), Accept: "application/json" };

  const abort = createAbortController(signal, timeout);
  const effectiveSignal =
    signal || (abort.controller && abort.controller.signal);

  let requestBody;

  if (
    body !== undefined &&
    body !== null &&
    method !== "GET" &&
    method !== "HEAD"
  ) {
    if (isMultipartPayload(body)) {
      requestBody =
        typeof FormData !== "undefined" && body instanceof FormData
          ? body
          : buildFormData(body);
      /* Content-Type is auto-set by the browser with boundary */
    } else {
      headers["Content-Type"] = "application/json";
      requestBody = JSON.stringify(body);
    }
  }

  let response;

  try {
    response = await axiosRequest(buildUrl(path), {
      method,
      headers,
      body: requestBody,
      signal: effectiveSignal,
    });
  } catch (error) {
    abort.cleanup();

    if (error?.name === "AbortError") {
      const abortError = new Error(
        abort.reason === "timeout"
          ? "Request timed out."
          : "Request was aborted."
      );
      abortError.code =
        abort.reason === "timeout" ? "REQUEST_TIMEOUT" : "REQUEST_ABORTED";
      abortError.reason = abort.reason;
      throw abortError;
    }

    const networkError = new Error(
      "Unable to connect to the seller profile API."
    );
    networkError.code = "NETWORK_ERROR";
    networkError.originalError = error;
    throw networkError;
  }

  try {
    return await parseResponse(response);
  } finally {
    abort.cleanup();
  }
};

/* =========================================================
   PAYLOAD SANITIZATION PIPELINE
========================================================= */

const sanitizePayload = (body, { keepLoginLocked = false } = {}) => {
  const withoutForbidden = stripForbiddenFields(body);
  const withoutLocked = keepLoginLocked
    ? withoutForbidden
    : stripLoginLockedFields(withoutForbidden);
  return stripUnknownFields(withoutLocked);
};

/* =========================================================
   ✅ NEW — EXTRACT FRESH SELLER FROM PROFILE RESPONSE
   ---------------------------------------------------------
   The backend now returns `data.seller` alongside
   `data.profile`. This helper pulls that out so the profile
   form can hand it directly to SellerContext.updateSeller()
   without knowing the response shape.

   Returns null when the response doesn't include a seller.
========================================================= */

/**
 * Extracts the fresh Seller object from any profile mutation
 * response (create / update / upsert / get).
 *
 * @param {unknown} response
 * @returns {object|null}
 */
export const pickSellerFromProfileResponse = (response) => {
  if (!response || typeof response !== "object") return null;

  /* Standard shape: { data: { seller: {...} } } */
  const seller =
    response?.data?.seller ||
    response?.seller ||
    null;

  if (!seller || typeof seller !== "object") return null;

  /* Only return fields we trust */
  const safe = {};
  for (const k of SAFE_SELLER_OBJECT_KEYS) {
    if (Object.prototype.hasOwnProperty.call(seller, k)) {
      safe[k] = seller[k];
    }
  }

  /* Ensure the name fields are always present when derivable */
  if (!safe.sellerName) {
    const first = typeof safe.firstName === "string" ? safe.firstName.trim() : "";
    const last = typeof safe.lastName === "string" ? safe.lastName.trim() : "";
    const combined = [first, last].filter(Boolean).join(" ").trim();
    if (combined) safe.sellerName = combined;
  }
  if (!safe.owner && safe.sellerName) safe.owner = safe.sellerName;
  if (!safe.storeName && safe.businessName) {
    safe.storeName = safe.businessName;
  }

  return Object.keys(safe).length ? safe : null;
};

/**
 * Extracts the profile object from any profile response.
 *
 * @param {unknown} response
 * @returns {object|null}
 */
export const pickProfileFromResponse = (response) => {
  if (!response || typeof response !== "object") return null;
  return (
    response?.data?.profile ||
    response?.profile ||
    null
  );
};

/* =========================================================
   ENDPOINTS
========================================================= */

/**
 * GET /api/seller/profile
 *
 * Response shape (2025+):
 *   { success, code, message, data: { exists, profile, seller } }
 */
export const getSellerProfile = (options = {}) =>
  performRequest("/profile", {
    method: "GET",
    signal: options.signal,
    timeout: options.timeout,
  });

/**
 * ✅ Non-throwing variant of getSellerProfile.
 *
 * Returns { ok: true, data, seller } on success, or
 * { ok: false, error } on any failure (including 401,
 * network errors, timeouts). Useful when the profile form
 * mounts before the seller is fully loaded.
 *
 * @param {object} [options]
 * @returns {Promise<{ok: boolean, data?: any, seller?: object|null, error?: Error}>}
 */
export const getSellerProfileSafe = async (options = {}) => {
  try {
    const data = await getSellerProfile(options);
    const seller = pickSellerFromProfileResponse(data);
    return { ok: true, data, seller };
  } catch (error) {
    return { ok: false, error };
  }
};

/**
 * POST /api/seller/profile
 *
 * Accepts plain object (JSON) or FormData.
 * email / phone + unknown fields are stripped.
 *
 * Response includes `data.seller` with the fresh Seller row
 * so the client can propagate the new name into context.
 */
export const createSellerProfile = (profileData = {}, options = {}) => {
  const isFormData =
    typeof FormData !== "undefined" && profileData instanceof FormData;

  if (!isPlainObject(profileData) && !isFormData) {
    fail(
      "Profile payload must be a plain object or FormData.",
      "body",
      "INVALID_BODY"
    );
  }

  if (isFormData) {
    return performRequest("/profile", {
      method: "POST",
      body: profileData,
      signal: options.signal,
      timeout: options.timeout,
    });
  }

  validateClientPayload(profileData, { isUpdate: false });

  const safe = sanitizePayload(profileData, {
    keepLoginLocked: Boolean(options.keepLoginLocked),
  });

  return performRequest("/profile", {
    method: "POST",
    body: safe,
    signal: options.signal,
    timeout: options.timeout,
  });
};

/**
 * PATCH /api/seller/profile
 *
 * Partial update. email / phone are LOGIN-locked.
 *
 * Response includes `data.seller` with the fresh Seller row
 * so the caller can update SellerContext without a reload.
 *
 * UI handling pattern:
 *   try {
 *     const response = await updateSellerProfile({ businessName });
 *     const fresh = pickSellerFromProfileResponse(response);
 *     if (fresh) updateSeller({ ...currentSeller, ...fresh });
 *   } catch (err) {
 *     if (isStoreNameConflict(err)) {
 *       setFieldError("businessName", "This store name is already taken.");
 *     } else throw err;
 *   }
 */
export const updateSellerProfile = (profileData = {}, options = {}) => {
  const isFormData =
    typeof FormData !== "undefined" && profileData instanceof FormData;

  if (!isPlainObject(profileData) && !isFormData) {
    fail(
      "Profile payload must be a plain object or FormData.",
      "body",
      "INVALID_BODY"
    );
  }

  if (isFormData) {
    return performRequest("/profile", {
      method: "PATCH",
      body: profileData,
      signal: options.signal,
      timeout: options.timeout,
    });
  }

  validateClientPayload(profileData, { isUpdate: true });

  const safe = sanitizePayload(profileData, {
    keepLoginLocked: Boolean(options.keepLoginLocked),
  });

  return performRequest("/profile", {
    method: "PATCH",
    body: safe,
    signal: options.signal,
    timeout: options.timeout,
  });
};

/**
 * PUT /api/seller/profile
 *
 * Full upsert (create or replace). email / phone stripped.
 * Same name-sync + 409 behavior as PATCH.
 */
export const upsertSellerProfile = (profileData = {}, options = {}) => {
  const isFormData =
    typeof FormData !== "undefined" && profileData instanceof FormData;

  if (!isPlainObject(profileData) && !isFormData) {
    fail(
      "Profile payload must be a plain object or FormData.",
      "body",
      "INVALID_BODY"
    );
  }

  if (isFormData) {
    return performRequest("/profile", {
      method: "PUT",
      body: profileData,
      signal: options.signal,
      timeout: options.timeout,
    });
  }

  validateClientPayload(profileData, { isUpdate: false });

  const safe = sanitizePayload(profileData, {
    keepLoginLocked: Boolean(options.keepLoginLocked),
  });

  return performRequest("/profile", {
    method: "PUT",
    body: safe,
    signal: options.signal,
    timeout: options.timeout,
  });
};

/* =========================================================
   DEBUG HELPERS
========================================================= */

export const getAuthStatus = () => {
  const token = getSellerToken();
  return {
    authenticated: Boolean(token),
    tokenLength: token ? token.length : 0,
    primaryStorageKey: PRIMARY_TOKEN_STORAGE_KEY,
    primarySellerStorageKey: PRIMARY_SELLER_STORAGE_KEY,
    apiBaseUrl: API_BASE_URL,
    sellerApiUrl: SELLER_API_URL,
    timeoutMs: DEFAULT_TIMEOUT_MS,
  };
};

/**
 * Reads the stored seller object across every legacy key.
 * Returns a FILTERED subset so tokens/passwords never leak.
 *
 * ✅ Now includes every name field (sellerName, owner,
 * firstName, lastName, fullName) so callers never miss the
 * person's name.
 */
export const getStoredSeller = () => {
  if (!hasWindow()) return null;

  const keys = [
    PRIMARY_SELLER_STORAGE_KEY,
    "sellerUser", "seller_user",
    "currentSeller", "current_seller",
    "sellerAuth", "seller_auth",
  ];

  const storages = [safeLocalStorage(), safeSessionStorage()].filter(Boolean);

  for (const storage of storages) {
    for (const key of keys) {
      try {
        const raw = storage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          const safe = {};
          for (const k of SAFE_SELLER_OBJECT_KEYS) {
            if (Object.prototype.hasOwnProperty.call(parsed, k)) {
              safe[k] = parsed[k];
            }
          }
          /* Nested .seller or .user object support */
          if (
            parsed.seller &&
            typeof parsed.seller === "object" &&
            !Array.isArray(parsed.seller)
          ) {
            for (const k of SAFE_SELLER_OBJECT_KEYS) {
              if (
                Object.prototype.hasOwnProperty.call(parsed.seller, k) &&
                !Object.prototype.hasOwnProperty.call(safe, k)
              ) {
                safe[k] = parsed.seller[k];
              }
            }
          }

          /* Ensure name aliases are present when derivable */
          if (!safe.sellerName) {
            const f =
              typeof safe.firstName === "string" ? safe.firstName.trim() : "";
            const l =
              typeof safe.lastName === "string" ? safe.lastName.trim() : "";
            const combined = [f, l].filter(Boolean).join(" ").trim();
            if (combined) safe.sellerName = combined;
          }
          if (!safe.owner && safe.sellerName) safe.owner = safe.sellerName;
          if (!safe.storeName && safe.businessName) {
            safe.storeName = safe.businessName;
          }

          return safe;
        }
      } catch {
        /* continue */
      }
    }
  }

  return null;
};

/* =========================================================
   DEFAULT EXPORT
========================================================= */

const sellerProfileApi = {
  getSellerProfile,
  getSellerProfileSafe,
  createSellerProfile,
  updateSellerProfile,
  upsertSellerProfile,

  getAuthStatus,
  getStoredSeller,

  /* Response parsers */
  pickSellerFromProfileResponse,
  pickProfileFromResponse,

  /* Error helpers */
  isStoreNameConflict,
  isSellerStoreNameTaken,
  isNameSyncError,
};

export {
  API_BASE_URL,
  SELLER_API_URL,
  DEFAULT_TIMEOUT_MS,
  buildUrl,
  getSellerToken,
  getAuthHeaders,
  parseResponse,
  clearStoredSellerToken,
  SellerProfileApiError,
  LOGIN_LOCKED_FIELDS,
  FORBIDDEN_BODY_FIELDS,
  ALLOWED_BODY_FIELDS,
  SAFE_SELLER_OBJECT_KEYS,

  SELLER_STORE_NAME_TAKEN,
  SELLER_SYNC_ERROR_CODES,
  SELLER_TOKEN_MISSING,
};

export default sellerProfileApi;