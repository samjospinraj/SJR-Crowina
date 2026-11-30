"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN CONTEXT

   FILE:
   src/contexts/admin/AdminContext.jsx

   RESPONSIBILITY
   ---------------------------------------------------------
   • Own the admin session lifecycle for the /admin/* tree.
   • Expose:
       authenticated      — boolean
       admin              — the cached admin record | null
       loading            — boolean, context-wide
       error              — last normalized error | null
       loginWithCredentials({ email, password })
       logout()
       refresh()          — optional manual refresh
       clearError()

   CONTRACT WITH AdminLogin
   ---------------------------------------------------------
   `loginWithCredentials` MUST:
     • resolve with the admin record on success
     • REJECT with the normalized error on failure
   The login page depends on `catch (err)` firing so the
   error modal can open. Resolving with an error shape is
   the bug that hid the ADMIN_INVALID_CREDENTIALS message.

   ERROR SHAPE (normalized)
   ---------------------------------------------------------
   {
     code:       "ADMIN_INVALID_CREDENTIALS" | "ADMIN_RATE_LIMITED" | ...,
     message:    "Invalid email or password.",
     status:     401 | 423 | 429 | 0 | 408 | 5xx,
     details?:   any,
     locked_until?: ISO string,
     retry_after?:  number (seconds),
   }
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

import adminApiClient, {
  AdminApiError,
} from "../../redux/stores/admin/adminApiClient";

import tokenStorage from "../../redux/stores/admin/tokenStorage";

/* =========================================================
   NORMALIZE ERROR
   ---------------------------------------------------------
   Accepts:
     • AdminApiError (thrown by adminApiClient)
     • plain Error
     • raw response envelope { success:false, code, message }
   Always returns the same flat shape.
========================================================= */

function normalizeApiError(input) {
  if (!input) {
    return {
      code: "ADMIN_UNKNOWN_ERROR",
      message: "Something went wrong. Please try again.",
      status: 0,
    };
  }

  /* Already an AdminApiError. */
  if (input instanceof AdminApiError) {
    return {
      code: input.code || "ADMIN_API_ERROR",
      message: input.message || "Request failed.",
      status: Number.isInteger(input.status) ? input.status : 500,
      details: input.details,
      locked_until: input.locked_until,
      retry_after: input.retry_after,
    };
  }

  /* Plain Error. */
  if (input instanceof Error) {
    return {
      code: input.code || "ADMIN_API_ERROR",
      message: input.message || "Request failed.",
      status: Number.isInteger(input.status) ? input.status : 500,
    };
  }

  /* Raw envelope (object literal). */
  if (typeof input === "object") {
    return {
      code: input.code || "ADMIN_API_ERROR",
      message: input.message || input.error || "Request failed.",
      status: Number.isInteger(input.status) ? input.status : 500,
      details: input.details,
      locked_until: input.locked_until,
      retry_after: Number.isFinite(input.retry_after_seconds)
        ? input.retry_after_seconds
        : Number.isFinite(input.retry_after)
        ? input.retry_after
        : undefined,
    };
  }

  /* Fallback string. */
  return {
    code: "ADMIN_API_ERROR",
    message: String(input),
    status: 500,
  };
}

/* =========================================================
   CONTEXT
========================================================= */

const AdminContext = createContext(null);

/* =========================================================
   PROVIDER
========================================================= */

export function AdminProvider({ children }) {
  const [admin, setAdmin] = useState(() => tokenStorage.getAdmin());
  const [authenticated, setAuthenticated] = useState(() =>
    Boolean(tokenStorage.getAccessToken())
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  /* Guard against overlapping logins. */
  const loginInFlightRef = useRef(false);

  /* ---------------------------------------------------
     KEEP STATE IN SYNC WITH tokenStorage
     ---------------------------------------------------
     tokenStorage dispatches "sjr:admin-tokens-changed"
     on every mutation (login, refresh, logout, clear).
     We mirror it so context state never drifts.
  --------------------------------------------------- */
  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const handler = () => {
      setAdmin(tokenStorage.getAdmin());
      setAuthenticated(Boolean(tokenStorage.getAccessToken()));
    };

    window.addEventListener("sjr:admin-tokens-changed", handler);

    /* Also react to the session-expired event that the API
       client dispatches on real 401s. */
    const expiredHandler = () => {
      setAdmin(null);
      setAuthenticated(false);
    };
    window.addEventListener("sjr:admin-session-expired", expiredHandler);

    return () => {
      window.removeEventListener("sjr:admin-tokens-changed", handler);
      window.removeEventListener(
        "sjr:admin-session-expired",
        expiredHandler
      );
    };
  }, []);

  /* ---------------------------------------------------
     LOGIN
  --------------------------------------------------- */
  const loginWithCredentials = useCallback(async (credentials) => {
    if (loginInFlightRef.current) {
      /* Reject so callers always hit their catch block. */
      throw normalizeApiError({
        code: "ADMIN_LOGIN_IN_PROGRESS",
        message: "A sign-in is already in progress.",
        status: 0,
      });
    }

    loginInFlightRef.current = true;
    setLoading(true);
    setError(null);

    try {
      const data = await adminApiClient.auth.login(credentials);

      /* ---------------------------------------------------
         Unwrap the login response.
         Backend returns: { accessToken, refreshToken, admin }
         Some builds return { token, refreshToken, admin }.
      --------------------------------------------------- */
      const accessToken =
        data && (data.accessToken || data.token) ? data.accessToken || data.token : null;
      const refreshToken = data && data.refreshToken ? data.refreshToken : null;
      const adminRecord = data && data.admin ? data.admin : null;

      if (!accessToken) {
        /* Missing token — treat as failure. */
        const err = normalizeApiError({
          code: "ADMIN_LOGIN_MISSING_TOKEN",
          message: "Sign-in succeeded but no session token was returned.",
          status: 500,
        });
        setError(err);
        throw err;
      }

      /* Persist tokens. tokenStorage emits "sjr:admin-tokens-changed",
         which will also update our state via the listener above. */
      tokenStorage.setAccessToken(accessToken);
      if (refreshToken) tokenStorage.setRefreshToken(refreshToken);
      if (adminRecord) tokenStorage.setAdmin(adminRecord);

      /* Belt-and-braces: set state directly too. */
      setAdmin(adminRecord);
      setAuthenticated(true);
      setError(null);

      return adminRecord || data;
    } catch (raw) {
      /* ---------------------------------------------------
         CRITICAL:
         Normalize the error, store it, and RE-THROW so
         the caller's `catch (err)` block fires.
         Do NOT `return` the error — that is the bug that
         made the login modal never appear.
      --------------------------------------------------- */
      const err = normalizeApiError(raw);
      setError(err);
      throw err;
    } finally {
      loginInFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  /* ---------------------------------------------------
     LOGOUT
  --------------------------------------------------- */
  const logout = useCallback(async () => {
    setLoading(true);
    try {
      await adminApiClient.auth.logout();
    } catch {
      /* Logout is best-effort — always clear local state. */
    } finally {
      tokenStorage.clear();
      setAdmin(null);
      setAuthenticated(false);
      setError(null);
      setLoading(false);
    }
  }, []);

  /* ---------------------------------------------------
     MANUAL REFRESH
  --------------------------------------------------- */
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const refreshToken = tokenStorage.getRefreshToken();
      if (!refreshToken) {
        throw normalizeApiError({
          code: "ADMIN_NO_REFRESH_TOKEN",
          message: "No refresh token available.",
          status: 401,
        });
      }
      const data = await adminApiClient.auth.refresh({ refreshToken });
      const accessToken =
        data && (data.accessToken || data.token) ? data.accessToken || data.token : null;
      const newRefresh = data && data.refreshToken ? data.refreshToken : null;

      if (accessToken) tokenStorage.setAccessToken(accessToken);
      if (newRefresh) tokenStorage.setRefreshToken(newRefresh);

      setAuthenticated(Boolean(tokenStorage.getAccessToken()));
      setError(null);
      return data;
    } catch (raw) {
      const err = normalizeApiError(raw);
      setError(err);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  /* ---------------------------------------------------
     CLEAR ERROR
  --------------------------------------------------- */
  const clearError = useCallback(() => {
    setError(null);
  }, []);

  /* ---------------------------------------------------
     CONTEXT VALUE
  --------------------------------------------------- */
  const value = useMemo(
    () => ({
      /* State */
      admin,
      authenticated,
      loading,
      error,

      /* Actions */
      loginWithCredentials,
      logout,
      refresh,
      clearError,

      /* Utilities */
      normalizeApiError,
    }),
    [
      admin,
      authenticated,
      loading,
      error,
      loginWithCredentials,
      logout,
      refresh,
      clearError,
    ]
  );

  return (
    <AdminContext.Provider value={value}>{children}</AdminContext.Provider>
  );
}

/* =========================================================
   HOOK
========================================================= */

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) {
    throw new Error(
      "useAdmin() must be used inside <AdminProvider> (usually via AdminProviderGate)."
    );
  }
  return ctx;
}

export default AdminContext;