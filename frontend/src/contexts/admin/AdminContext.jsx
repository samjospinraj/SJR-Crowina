"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN CONTEXT

   FILE:
   src/contexts/admin/AdminContext.jsx
========================================================= */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import adminApiClient from "../../redux/admin/store/adminApiClient";
import tokenStorage from "../../redux/admin/store/tokenStorage";

/* =========================================================
   ENVIRONMENT
========================================================= */

const IS_DEV = (() => {
  try {
    if (
      typeof import.meta !== "undefined" &&
      import.meta &&
      import.meta.env
    ) {
      if (typeof import.meta.env.DEV === "boolean") {
        return import.meta.env.DEV;
      }
      if (typeof import.meta.env.MODE === "string") {
        return import.meta.env.MODE !== "production";
      }
    }
  } catch {
    /* ignore */
  }
  try {
    if (
      typeof process !== "undefined" &&
      process &&
      process.env &&
      typeof process.env.NODE_ENV === "string"
    ) {
      return process.env.NODE_ENV !== "production";
    }
  } catch {
    /* ignore */
  }
  return false;
})();

/* =========================================================
   ERROR CLASS
========================================================= */

export class AdminContextError extends Error {
  constructor({ code, message, status, details, locked_until, retry_after } = {}) {
    super(message || "Admin request failed.");
    this.name = "AdminContextError";
    this.code = code || "ADMIN_CONTEXT_ERROR";
    this.status = Number.isInteger(status) ? status : 500;
    if (details !== undefined) this.details = details;
    if (locked_until) this.locked_until = locked_until;
    if (Number.isFinite(retry_after)) this.retry_after = retry_after;
  }
}

/* =========================================================
   ERROR NORMALIZER
========================================================= */

function normalizeApiError(err) {
  if (err instanceof AdminContextError) return err;

  if (!err) {
    return new AdminContextError({
      code: "ADMIN_UNKNOWN_ERROR",
      message: "An unknown error occurred.",
      status: 0,
    });
  }

  /* AdminApiError or any error-like object with a `code`. */
  if (typeof err === "object" && typeof err.code === "string") {
    return new AdminContextError({
      code: err.code,
      message: err.message || "Request failed.",
      status: Number.isInteger(err.status) ? err.status : 500,
      details: err.details,
      locked_until: err.locked_until,
      retry_after: Number.isFinite(err.retry_after)
        ? err.retry_after
        : undefined,
    });
  }

  /* Axios-style. */
  if (typeof err === "object" && err.response) {
    const body = err.response.data || {};
    return new AdminContextError({
      code: body.code || "HTTP_ERROR",
      message: body.message || err.message || "Request failed.",
      status: err.response.status || 500,
      details: body.details,
      locked_until: body.locked_until,
      retry_after: Number.isFinite(body.retry_after_seconds)
        ? body.retry_after_seconds
        : Number.isFinite(body.retry_after)
        ? body.retry_after
        : undefined,
    });
  }

  /* Raw envelope { success:false, ... }.
     NOTE: the backend's 401 body has no `.status` field, so
     when this arrives via a raw Axios request (not adminApiClient),
     status is unknown. We still detect it as an auth failure
     by its `code`. */
  if (typeof err === "object" && err.success === false) {
    const inferredStatus =
      Number.isInteger(err.status)
        ? err.status
        : err.code === "ADMIN_TOKEN_EXPIRED" ||
          err.code === "ADMIN_NOT_AUTHENTICATED" ||
          err.code === "ADMIN_INVALID_CREDENTIALS"
        ? 401
        : 500;

    return new AdminContextError({
      code: err.code || "ADMIN_API_ERROR",
      message: err.message || "Request failed.",
      status: inferredStatus,
      details: err.details,
      locked_until: err.locked_until,
      retry_after: Number.isFinite(err.retry_after)
        ? err.retry_after
        : undefined,
    });
  }

  /* Plain Error. */
  if (err instanceof Error) {
    const inferredStatus =
      Number.isInteger(err.status)
        ? err.status
        : err.code === "ADMIN_TOKEN_EXPIRED" ||
          err.code === "ADMIN_NOT_AUTHENTICATED" ||
          err.code === "ADMIN_INVALID_CREDENTIALS"
        ? 401
        : 500;

    return new AdminContextError({
      code: err.code || "ADMIN_API_ERROR",
      message: err.message || "Request failed.",
      status: inferredStatus,
    });
  }

  /* Last resort. */
  return new AdminContextError({
    code: "ADMIN_UNKNOWN_ERROR",
    message: String(err),
    status: 500,
  });
}

/* =========================================================
   STORAGE KEYS
========================================================= */

const STORAGE_KEYS = Object.freeze({
  TOKEN: "sjr_crownia_admin_token",
  ADMIN: "sjr_crownia_admin",
});

const LEGACY_TOKEN_KEYS = Object.freeze([
  "adminToken",
  "admin_token",
  "adminAccessToken",
  "admin_access_token",
  "adminJwt",
  "admin_jwt",
]);

const LEGACY_ADMIN_KEYS = Object.freeze([
  "adminUser",
  "admin_user",
  "currentAdmin",
  "current_admin",
  "sjr_crownia_admin_user",
]);

/* =========================================================
   CONSTANTS
========================================================= */

const SUPER_ADMIN_ROLES = Object.freeze([
  "super_admin",
  "super-admin",
  "superadmin",
  "owner",
  "root",
]);

const ADMIN_ROLES = Object.freeze([
  "admin",
  "administrator",
  ...SUPER_ADMIN_ROLES,
]);

/* =========================================================
   HELPERS
========================================================= */

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

const isMissing = (v) =>
  v === undefined ||
  v === null ||
  (typeof v === "string" && v.trim() === "");

/* ---------------------------------------------------------
   SAFE LOCALSTORAGE
--------------------------------------------------------- */

function getSafeLocalStorage() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    /* Safari private mode, sandboxed iframe, etc. */
  }
  return null;
}

function safeGetItem(key) {
  const ls = getSafeLocalStorage();
  if (!ls) return null;
  try {
    const value = ls.getItem(key);
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

function safeSetItem(key, value) {
  const ls = getSafeLocalStorage();
  if (!ls) return false;
  try {
    ls.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemoveItem(key) {
  const ls = getSafeLocalStorage();
  if (!ls) return false;
  try {
    ls.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/* ---------------------------------------------------------
   TOKEN NORMALIZATION
--------------------------------------------------------- */

function normalizeToken(value) {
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
      /* keep */
    }
  }

  return token || null;
}

function extractTokenFromObject(value, depth = 0) {
  if (!value || depth > 4) return null;
  if (typeof value === "string") return normalizeToken(value);
  if (typeof value !== "object" || Array.isArray(value)) return null;

  const keys = [
    "token",
    "accessToken",
    "access_token",
    "adminToken",
    "admin_token",
    "adminAccessToken",
    "jwt",
  ];

  for (const key of keys) {
    const t = normalizeToken(value[key]);
    if (t) return t;
  }

  for (const nested of [
    value.data,
    value.auth,
    value.authentication,
    value.admin,
    value.user,
  ]) {
    const t = extractTokenFromObject(nested, depth + 1);
    if (t) return t;
  }

  return null;
}

/* ---------------------------------------------------------
   STORED TOKEN
--------------------------------------------------------- */

function getStoredToken() {
  const primary = normalizeToken(safeGetItem(STORAGE_KEYS.TOKEN));
  if (primary) return primary;

  for (const key of LEGACY_TOKEN_KEYS) {
    const token = normalizeToken(safeGetItem(key));
    if (token) return token;
  }

  const rawAdmin = safeGetItem(STORAGE_KEYS.ADMIN);
  if (rawAdmin) {
    try {
      const token = extractTokenFromObject(JSON.parse(rawAdmin));
      if (token) return token;
    } catch {
      /* ignore */
    }
  }

  for (const key of LEGACY_ADMIN_KEYS) {
    const raw = safeGetItem(key);
    if (!raw) continue;
    try {
      const token = extractTokenFromObject(JSON.parse(raw));
      if (token) return token;
    } catch {
      /* ignore */
    }
  }

  return null;
}

function setStoredToken(token) {
  const normalized = normalizeToken(token);
  if (!normalized) {
    safeRemoveItem(STORAGE_KEYS.TOKEN);
    return false;
  }
  return safeSetItem(STORAGE_KEYS.TOKEN, normalized);
}

function clearStoredToken() {
  safeRemoveItem(STORAGE_KEYS.TOKEN);
  for (const key of LEGACY_TOKEN_KEYS) {
    safeRemoveItem(key);
  }
}

/* ---------------------------------------------------------
   STORED ADMIN OBJECT
--------------------------------------------------------- */

const SAFE_ADMIN_FIELDS = Object.freeze([
  "id",
  "adminId",
  "admin_id",
  "userId",
  "user_id",
  "name",
  "fullName",
  "full_name",
  "email",
  "phone",
  "role",
  "roles",
  "permissions",
  "avatar",
  "profileImage",
  "profile_image",
  "status",
  "isActive",
  "is_active",
  "lastLoginAt",
  "last_login_at",
  "createdAt",
  "created_at",
]);

function pickSafeAdmin(source) {
  if (!isPlainObject(source)) return null;

  const safe = {};
  for (const key of SAFE_ADMIN_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      safe[key] = source[key];
    }
  }

  if (isPlainObject(source.admin)) {
    for (const key of SAFE_ADMIN_FIELDS) {
      if (
        Object.prototype.hasOwnProperty.call(source.admin, key) &&
        !Object.prototype.hasOwnProperty.call(safe, key)
      ) {
        safe[key] = source.admin[key];
      }
    }
  }

  return Object.keys(safe).length ? safe : null;
}

function getStoredAdmin() {
  const raw = safeGetItem(STORAGE_KEYS.ADMIN);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      const safe = pickSafeAdmin(parsed);
      if (safe) return safe;
    } catch {
      /* ignore */
    }
  }

  for (const key of LEGACY_ADMIN_KEYS) {
    const legacy = safeGetItem(key);
    if (!legacy) continue;
    try {
      const parsed = JSON.parse(legacy);
      const safe = pickSafeAdmin(parsed);
      if (safe) return safe;
    } catch {
      /* ignore */
    }
  }

  return null;
}

function setStoredAdmin(admin) {
  const safe = pickSafeAdmin(admin);
  if (!safe) {
    safeRemoveItem(STORAGE_KEYS.ADMIN);
    return false;
  }
  return safeSetItem(STORAGE_KEYS.ADMIN, JSON.stringify(safe));
}

function clearStoredAdmin() {
  safeRemoveItem(STORAGE_KEYS.ADMIN);
  for (const key of LEGACY_ADMIN_KEYS) {
    safeRemoveItem(key);
  }
}

/* ---------------------------------------------------------
   ADMIN ID / ROLE / PERMISSIONS
--------------------------------------------------------- */

function pickAdminId(admin) {
  if (!isPlainObject(admin)) return null;
  const id =
    admin.id ??
    admin.adminId ??
    admin.admin_id ??
    admin.userId ??
    admin.user_id ??
    null;
  return id === undefined || id === null ? null : String(id);
}

function normalizeRole(admin) {
  if (!isPlainObject(admin)) return null;
  const raw = admin.role ?? null;
  if (typeof raw !== "string") return null;
  return raw.trim().toLowerCase() || null;
}

function normalizeRoles(admin) {
  if (!isPlainObject(admin)) return [];

  const candidates = [];

  if (typeof admin.role === "string") {
    candidates.push(admin.role);
  }
  if (Array.isArray(admin.roles)) {
    for (const r of admin.roles) {
      if (typeof r === "string") candidates.push(r);
    }
  }

  const seen = new Set();
  const out = [];
  for (const r of candidates) {
    const normalized = String(r).trim().toLowerCase();
    if (!normalized) continue;
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

function normalizePermissions(admin) {
  if (!isPlainObject(admin)) return [];
  if (!Array.isArray(admin.permissions)) return [];

  const seen = new Set();
  const out = [];
  for (const p of admin.permissions) {
    if (typeof p !== "string") continue;
    const normalized = p.trim();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

/* ---------------------------------------------------------
   RESPONSE UNWRAPPING
--------------------------------------------------------- */

function extractAccessToken(source) {
  if (!isPlainObject(source)) return null;
  return normalizeToken(
    source.access_token ??
      source.accessToken ??
      source.token ??
      null
  );
}

function extractRefreshToken(source) {
  if (!isPlainObject(source)) return null;
  return normalizeToken(
    source.refresh_token ?? source.refreshToken ?? null
  );
}

function extractAdminRecord(source) {
  if (!isPlainObject(source)) return null;
  if (isPlainObject(source.admin)) return source.admin;
  if (isPlainObject(source.data) && isPlainObject(source.data.admin)) {
    return source.data.admin;
  }
  return null;
}

function extractExpiresIn(source) {
  if (!isPlainObject(source)) return null;
  const v =
    source.expires_in ??
    source.expiresIn ??
    source.expires_in_seconds ??
    source.expiresInSeconds ??
    null;
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/* =========================================================
   CONTEXT
========================================================= */

const AdminContext = createContext(null);

if (IS_DEV) {
  AdminContext.displayName = "AdminContext";
}

/* =========================================================
   INITIAL STATE
========================================================= */

const INITIAL_STATE = {
  admin: null,
  adminId: null,
  token: null,
  authenticated: false,

  authStatus: "idle",

  role: null,
  roles: [],
  permissions: [],

  pendingLogin: null,

  tokenExpiresAt: null,
  lastLoginAt: null,

  socketConnected: false,
  socketError: null,

  loading: true, // true until hydrate resolves — anti-flicker
  error: null,
};

/* =========================================================
   PROVIDER
========================================================= */

export function AdminProvider({ children }) {
  const [state, setState] = useState(INITIAL_STATE);

  /* Guard against overlapping logins. */
  const loginInFlightRef = useRef(false);

  /* -------------------------------------------------------
     HYDRATE FROM STORAGE (once, on mount)
  ------------------------------------------------------- */

  useEffect(() => {
    let cancelled = false;

    try {
      const token = getStoredToken();
      const admin = getStoredAdmin();

      if (cancelled) return;

      setState((prev) => {
        const authenticated = Boolean(token);
        const authStatus = authenticated
          ? "authenticated"
          : "unauthenticated";

        return {
          ...prev,
          admin,
          adminId: pickAdminId(admin),
          token,
          authenticated,
          authStatus,
          role: normalizeRole(admin),
          roles: normalizeRoles(admin),
          permissions: normalizePermissions(admin),
          loading: false,
          error: null,
        };
      });
    } catch (error) {
      if (cancelled) return;
      if (IS_DEV) {
        // eslint-disable-next-line no-console
        console.warn(
          "[AdminContext] hydrate failed:",
          error?.message || error
        );
      }
      setState((prev) => ({
        ...prev,
        loading: false,
        authStatus: "unauthenticated",
        error: "Failed to restore admin session.",
      }));
    }

    return () => {
      cancelled = true;
    };
  }, []);

  /* -------------------------------------------------------
     CROSS-TAB SYNC
  ------------------------------------------------------- */

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const onStorage = (event) => {
      if (!event) return;

      const isRelevantKey =
        event.key === STORAGE_KEYS.TOKEN ||
        event.key === STORAGE_KEYS.ADMIN;

      if (!isRelevantKey) return;

      const token = getStoredToken();
      const admin = getStoredAdmin();

      setState((prev) => {
        const authenticated = Boolean(token);
        return {
          ...prev,
          admin,
          adminId: pickAdminId(admin),
          token,
          authenticated,
          authStatus: authenticated
            ? "authenticated"
            : "unauthenticated",
          role: normalizeRole(admin),
          roles: normalizeRoles(admin),
          permissions: normalizePermissions(admin),
        };
      });
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  /* -------------------------------------------------------
     AUTO LOGOUT ON TOKEN EXPIRY
  ------------------------------------------------------- */

  const expiryTimerRef = useRef(null);

  useEffect(() => {
    if (expiryTimerRef.current) {
      clearTimeout(expiryTimerRef.current);
      expiryTimerRef.current = null;
    }

    const expiry = state.tokenExpiresAt;
    if (!expiry || typeof expiry !== "number") return undefined;

    const now = Date.now();
    const delay = expiry - now - 5_000; // 5s early

    const clearSession = () => {
      setState((prev) => ({
        ...prev,
        admin: null,
        adminId: null,
        token: null,
        authenticated: false,
        authStatus: "unauthenticated",
        role: null,
        roles: [],
        permissions: [],
        tokenExpiresAt: null,
      }));
      clearStoredToken();
      clearStoredAdmin();
      try {
        tokenStorage.clear();
      } catch {
        /* ignore */
      }
    };

    if (delay <= 0) {
      clearSession();
      return undefined;
    }

    expiryTimerRef.current = setTimeout(clearSession, delay);

    return () => {
      if (expiryTimerRef.current) {
        clearTimeout(expiryTimerRef.current);
        expiryTimerRef.current = null;
      }
    };
  }, [state.tokenExpiresAt]);

  /* =======================================================
     ACTIONS
  ======================================================= */

  const setAdmin = useCallback((adminInput, options = {}) => {
    const admin = isPlainObject(adminInput) ? adminInput : null;

    setState((prev) => {
      const authenticated = Boolean(prev.token);

      return {
        ...prev,
        admin,
        adminId: pickAdminId(admin),
        role: normalizeRole(admin),
        roles: normalizeRoles(admin),
        permissions: normalizePermissions(admin),
        authenticated,
        authStatus: authenticated
          ? "authenticated"
          : admin
          ? "pending"
          : prev.authStatus === "idle"
          ? "idle"
          : "unauthenticated",
      };
    });

    if (admin && options.persist !== false) {
      setStoredAdmin(admin);
    }
  }, []);

  const setToken = useCallback((tokenInput) => {
    const token = normalizeToken(tokenInput);

    setState((prev) => {
      const authenticated = Boolean(token);
      return {
        ...prev,
        token,
        authenticated,
        authStatus: authenticated
          ? "authenticated"
          : prev.admin
          ? "pending"
          : "unauthenticated",
      };
    });

    if (token) {
      setStoredToken(token);
      try {
        tokenStorage.setAccessToken(token);
      } catch {
        /* ignore */
      }
    } else {
      clearStoredToken();
      try {
        tokenStorage.clear();
      } catch {
        /* ignore */
      }
    }

    return token;
  }, []);

  const setAdminSession = useCallback((payload = {}) => {
    const token = normalizeToken(payload.token);
    const admin = isPlainObject(payload.admin) ? payload.admin : null;

    const tokenExpiresAt =
      typeof payload.tokenExpiresAt === "number"
        ? payload.tokenExpiresAt
        : null;

    const lastLoginAt =
      typeof payload.lastLoginAt === "number"
        ? payload.lastLoginAt
        : Date.now();

    setState((prev) => ({
      ...prev,
      admin,
      adminId: pickAdminId(admin),
      token,
      authenticated: Boolean(token),
      authStatus: token ? "authenticated" : "unauthenticated",
      role: normalizeRole(admin),
      roles: normalizeRoles(admin),
      permissions: normalizePermissions(admin),
      tokenExpiresAt,
      lastLoginAt,
      pendingLogin: null,
      error: null,
    }));

    if (token) {
      setStoredToken(token);
      try {
        tokenStorage.setAccessToken(token);
      } catch {
        /* ignore */
      }
    } else {
      clearStoredToken();
      try {
        tokenStorage.clear();
      } catch {
        /* ignore */
      }
    }

    if (admin) setStoredAdmin(admin);
    else clearStoredAdmin();

    return { token, admin };
  }, []);

  const clearAdminSession = useCallback(() => {
    setState((prev) => ({
      ...prev,
      admin: null,
      adminId: null,
      token: null,
      authenticated: false,
      authStatus: "unauthenticated",
      role: null,
      roles: [],
      permissions: [],
      pendingLogin: null,
      tokenExpiresAt: null,
      lastLoginAt: null,
      socketConnected: false,
      socketError: null,
      error: null,
    }));

    clearStoredToken();
    clearStoredAdmin();
    try {
      tokenStorage.clear();
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const handleSessionExpired = (event) => {
      if (event?.detail?.status === 401) {
        clearAdminSession();
      }
    };

    window.addEventListener("sjr:admin-session-expired", handleSessionExpired);
    return () =>
      window.removeEventListener(
        "sjr:admin-session-expired",
        handleSessionExpired
      );
  }, [clearAdminSession]);

  /* -------------------------------------------------------
     PENDING LOGIN (MFA / OTP)
  ------------------------------------------------------- */

  const setPendingLogin = useCallback((payload) => {
    setState((prev) => ({
      ...prev,
      pendingLogin: isPlainObject(payload) ? payload : null,
      authStatus: isPlainObject(payload)
        ? "pending"
        : prev.authenticated
        ? "authenticated"
        : "unauthenticated",
    }));
  }, []);

  const clearPendingLogin = useCallback(() => {
    setState((prev) => ({
      ...prev,
      pendingLogin: null,
      authStatus: prev.authenticated
        ? "authenticated"
        : "unauthenticated",
    }));
  }, []);

  /* -------------------------------------------------------
     REQUEST STATE
  ------------------------------------------------------- */

  const setLoading = useCallback((value) => {
    setState((prev) => ({ ...prev, loading: Boolean(value) }));
  }, []);

  const setError = useCallback((message) => {
    setState((prev) => ({
      ...prev,
      error: isMissing(message) ? null : String(message),
    }));
  }, []);

  const clearError = useCallback(() => {
    setState((prev) => ({ ...prev, error: null }));
  }, []);

  /* -------------------------------------------------------
     SOCKET LIFECYCLE
  ------------------------------------------------------- */

  const setSocketConnected = useCallback((value) => {
    setState((prev) => ({
      ...prev,
      socketConnected: Boolean(value),
      socketError: value ? null : prev.socketError,
    }));
  }, []);

  const setSocketError = useCallback((message) => {
    setState((prev) => ({
      ...prev,
      socketError: isMissing(message) ? null : String(message),
    }));
  }, []);

  /* -------------------------------------------------------
     TOKEN EXPIRY
  ------------------------------------------------------- */

  const setTokenExpiresAt = useCallback((value) => {
    setState((prev) => ({
      ...prev,
      tokenExpiresAt:
        typeof value === "number"
          ? value
          : Number.isFinite(Date.parse(value))
          ? Date.parse(value)
          : null,
    }));
  }, []);

  /* =======================================================
     BACKEND-BACKED ACTIONS
  ======================================================= */

  const loginWithCredentials = useCallback(
    async ({ email, password } = {}) => {
      if (loginInFlightRef.current) {
        throw new AdminContextError({
          code: "ADMIN_LOGIN_IN_PROGRESS",
          message: "A sign-in is already in progress.",
          status: 0,
        });
      }

      loginInFlightRef.current = true;
      setLoading(true);
      setError(null);

      try {
        const raw = await adminApiClient.auth.login({ email, password });

        /* Defensive: some client builds resolve with the raw
           envelope { success:false, code, message } instead of
           throwing. Treat it as failure so the caller's catch
           block still fires. */
        if (raw && typeof raw === "object" && raw.success === false) {
          throw normalizeApiError(raw);
        }

        const accessToken = extractAccessToken(raw);
        const refreshToken = extractRefreshToken(raw);
        const adminRecord = extractAdminRecord(raw);
        const expiresIn = extractExpiresIn(raw);

        if (!accessToken) {
          throw new AdminContextError({
            code: "ADMIN_LOGIN_MISSING_TOKEN",
            message:
              "Sign-in succeeded but no session token was returned.",
            status: 500,
          });
        }

        try {
          tokenStorage.setAccessToken(accessToken);
          if (refreshToken) tokenStorage.setRefreshToken(refreshToken);
        } catch {
          /* ignore storage failures */
        }

        setAdminSession({
          token: accessToken,
          admin: adminRecord,
          tokenExpiresAt:
            typeof expiresIn === "number"
              ? Date.now() + expiresIn * 1000
              : null,
          lastLoginAt: Date.now(),
        });

        return {
          admin: adminRecord,
          access_token: accessToken,
          accessToken,
          refresh_token: refreshToken,
          refreshToken,
          expires_in: expiresIn,
          raw,
        };
      } catch (err) {
        const normalized = normalizeApiError(err);
        setError(normalized.message);

        if (IS_DEV) {
          // eslint-disable-next-line no-console
          console.warn(
            "[AdminContext] login failed:",
            normalized.code,
            normalized.status,
            normalized.message
          );
        }

        /* CRITICAL: re-throw so the caller's catch block fires. */
        throw normalized;
      } finally {
        loginInFlightRef.current = false;
        setLoading(false);
      }
    },
    [setAdminSession, setLoading, setError]
  );

  const refreshSession = useCallback(async () => {
    let refreshToken = null;
    try {
      refreshToken = tokenStorage.getRefreshToken();
    } catch {
      refreshToken = null;
    }

    if (!refreshToken) {
      clearAdminSession();
      throw new AdminContextError({
        code: "ADMIN_REFRESH_TOKEN_MISSING",
        message: "No refresh token available.",
        status: 401,
      });
    }

    try {
      const raw = await adminApiClient.auth.refresh({
        refresh_token: refreshToken,
        refreshToken,
      });

      if (raw && typeof raw === "object" && raw.success === false) {
        throw normalizeApiError(raw);
      }

      const accessToken = extractAccessToken(raw);
      const newRefreshToken = extractRefreshToken(raw);
      const adminRecord = extractAdminRecord(raw);
      const expiresIn = extractExpiresIn(raw);

      if (!accessToken) {
        throw new AdminContextError({
          code: "ADMIN_REFRESH_MISSING_TOKEN",
          message: "Refresh succeeded but no session token was returned.",
          status: 500,
        });
      }

      try {
        tokenStorage.setAccessToken(accessToken);
        if (newRefreshToken) tokenStorage.setRefreshToken(newRefreshToken);
      } catch {
        /* ignore storage failures */
      }

      setAdminSession({
        token: accessToken,
        admin: adminRecord ?? state.admin,
        tokenExpiresAt:
          typeof expiresIn === "number"
            ? Date.now() + expiresIn * 1000
            : null,
        lastLoginAt: Date.now(),
      });

      return {
        admin: adminRecord,
        access_token: accessToken,
        accessToken,
        refresh_token: newRefreshToken,
        refreshToken: newRefreshToken,
        expires_in: expiresIn,
        raw,
      };
    } catch (err) {
      clearAdminSession();
      throw normalizeApiError(err);
    }
  }, [setAdminSession, clearAdminSession, state.admin]);

  const logout = useCallback(async () => {
    try {
      await adminApiClient.auth.logout();
    } catch (err) {
      if (IS_DEV) {
        // eslint-disable-next-line no-console
        console.warn("[AdminContext] logout failed:", err?.message);
      }
    } finally {
      clearAdminSession();
    }
  }, [clearAdminSession]);

  const fetchMe = useCallback(async () => {
    try {
      const admin = await adminApiClient.auth.me();
      setAdmin(admin);
      return admin;
    } catch (err) {
      const normalized = normalizeApiError(err);
      if (normalized.status === 401) {
        clearAdminSession();
      }
      throw normalized;
    }
  }, [setAdmin, clearAdminSession]);

  /* =======================================================
     DERIVED VALUES
  ======================================================= */

  const isAdmin = useMemo(() => {
    if (!state.authenticated) return false;
    if (state.roles.length === 0) return false;
    return state.roles.some((r) => ADMIN_ROLES.includes(r));
  }, [state.authenticated, state.roles]);

  const isSuperAdmin = useMemo(() => {
    if (!state.authenticated) return false;
    return state.roles.some((r) => SUPER_ADMIN_ROLES.includes(r));
  }, [state.authenticated, state.roles]);

  const hasRole = useCallback(
    (role) => {
      if (!role) return false;
      const normalized = String(role).trim().toLowerCase();
      return state.roles.includes(normalized);
    },
    [state.roles]
  );

  const hasPermission = useCallback(
    (permission) => {
      if (!permission) return false;
      if (isSuperAdmin) return true;
      return state.permissions.includes(String(permission));
    },
    [state.permissions, isSuperAdmin]
  );

  const hasAnyPermission = useCallback(
    (list) => {
      if (!Array.isArray(list) || list.length === 0) return false;
      if (isSuperAdmin) return true;
      return list.some((p) => state.permissions.includes(String(p)));
    },
    [state.permissions, isSuperAdmin]
  );

  const hasAllPermissions = useCallback(
    (list) => {
      if (!Array.isArray(list) || list.length === 0) return false;
      if (isSuperAdmin) return true;
      return list.every((p) => state.permissions.includes(String(p)));
    },
    [state.permissions, isSuperAdmin]
  );

  const isTokenExpired = useMemo(() => {
    const expiry = state.tokenExpiresAt;
    if (!expiry || typeof expiry !== "number") return false;
    return Date.now() >= expiry;
  }, [state.tokenExpiresAt]);

  /* =======================================================
     CONTEXT VALUE
  ======================================================= */

  const value = useMemo(
    () => ({
      /* Core identity */
      admin: state.admin,
      adminId: state.adminId,
      token: state.token,
      authenticated: state.authenticated,
      authStatus: state.authStatus,
      loading: state.loading,
      error: state.error,

      /* Role + permissions */
      role: state.role,
      roles: state.roles,
      permissions: state.permissions,
      isAdmin,
      isSuperAdmin,
      hasRole,
      hasPermission,
      hasAnyPermission,
      hasAllPermissions,

      /* Session metadata */
      tokenExpiresAt: state.tokenExpiresAt,
      lastLoginAt: state.lastLoginAt,
      isTokenExpired,

      /* Pending login */
      pendingLogin: state.pendingLogin,

      /* Socket */
      socketConnected: state.socketConnected,
      socketError: state.socketError,

      /* Actions — identity */
      setAdmin,
      setToken,
      setAdminSession,
      clearAdminSession,

      /* Actions — backend-backed */
      loginWithCredentials,
      refreshSession,
      logout,
      fetchMe,

      /* Actions — pending login */
      setPendingLogin,
      clearPendingLogin,

      /* Actions — request state */
      setLoading,
      setError,
      clearError,

      /* Actions — socket */
      setSocketConnected,
      setSocketError,

      /* Actions — session */
      setTokenExpiresAt,
    }),
    [
      state,
      isAdmin,
      isSuperAdmin,
      hasRole,
      hasPermission,
      hasAnyPermission,
      hasAllPermissions,
      isTokenExpired,
      setAdmin,
      setToken,
      setAdminSession,
      clearAdminSession,
      loginWithCredentials,
      refreshSession,
      logout,
      fetchMe,
      setPendingLogin,
      clearPendingLogin,
      setLoading,
      setError,
      clearError,
      setSocketConnected,
      setSocketError,
      setTokenExpiresAt,
    ]
  );

  return (
    <AdminContext.Provider value={value}>
      {children}
    </AdminContext.Provider>
  );
}

AdminProvider.displayName = "AdminProvider";

/* =========================================================
   HOOKS
========================================================= */

export function useAdmin() {
  const ctx = useContext(AdminContext);

  if (!ctx) {
    throw new Error(
      "useAdmin must be used inside <AdminProvider>. " +
        "Wrap the admin route tree with <AdminProvider> in App.jsx."
    );
  }

  return ctx;
}

export function useAdminSafe() {
  return useContext(AdminContext);
}

export const useAdminContext = useAdmin;

/* =========================================================
   DEV-ONLY SHAPE VALIDATION
========================================================= */

if (IS_DEV) {
  // eslint-disable-next-line no-console
  console.info(
    "[AdminContext] loaded. Expected admin shape: " +
      "{ id, email, role, permissions[], ... }. " +
      "Storage keys: " +
      Object.values(STORAGE_KEYS).join(", ")
  );
}

export default AdminProvider;