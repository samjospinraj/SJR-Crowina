"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN CONTEXT
   FILE: src/contexts/super_admin/SuperAdminContext.jsx

   RESPONSIBILITY
   ---------------------------------------------------------
   A React Context facade over `superAdminAuthSlice`. It
   exists so components can consume super-admin auth state
   and actions without importing the slice, thunks, and
   selectors individually (and without the risk of calling
   `Boolean(state.token)` instead of the round-6 selector
   that filters through `isUsableToken`).

   The context is INTENTIONALLY THIN:
     - It does NOT duplicate slice logic.
     - It does NOT own token lifecycle. That lives in
       `sharedStorage.js` (single source of truth).
     - It does NOT dispatch on behalf of thunks — the
       component calls the returned action creators, which
       are the slice's own thunks bound to the store.
     - It does NOT re-implement the invalidation handler.
       Registration is delegated to
       `registerSuperAdminAuthInvalidationHandler` (called
       by `store.js` on boot). This provider re-registers
       only as a defensive fallback when a custom store is
       supplied (SSR, tests).

   HYDRATION
   ---------------------------------------------------------
   On first mount (per provider instance), if the slice is
   not yet hydrated, dispatch `hydrateSuperAdminAuth`.
   The dispatch is guarded by a ref so React 18 Strict Mode
   (which mounts effects twice in dev) does not fire two
   network-less hydrations — the thunk itself is idempotent,
   but the guard avoids the redundant work.

   ROUTE GUARDS
   ---------------------------------------------------------
   `RequireSuperAdmin` / `RedirectIfSuperAdmin` are exported
   here so callers can't accidentally use a raw token check.
   Both consume `selectIsSuperAdminReady`, which is the
   round-6 selector that combines `isUsableToken(token)` +
   `authenticated` + `authStatus === "authenticated"` +
   `!mfaRequired` + `!mfaSetupRequired`. Using the raw
   `Boolean(token)` selector would re-open the 401 loop.

   RULES FOR CONSUMERS
   ---------------------------------------------------------
   • Readiness: use `isReady` / `isFullyAuthenticated` from
     the context. Do NOT re-check `token` yourself.
   • Login: call `login({ email, password, totp_code })`.
     Returns the thunk result — check `result.meta.requestStatus`
     and `mfaSetupRequired` / `mfaRequired` before redirecting.
   • Logout: call `logout()`. The slice resets; the seller
     slice resets via its own listener; storage is purged by
     the API's `finally` block.
   • Invalidation: do not set it up here. `store.js` owns
     registration. The provider's `registerInvalidationHandler`
     is exposed only for non-standard boot order.

   SSR SAFETY
   ---------------------------------------------------------
   Every browser-only access (`window`, `localStorage`,
   `sessionStorage`, `crypto`) is guarded inside the
   underlying modules. This provider does not touch them
   directly. Rendering on the server yields
   `isHydrated: false` and all auth selectors return their
   safe defaults.
========================================================= */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { useDispatch, useSelector, shallowEqual } from "react-redux";

/* =========================================================
   SLICE IMPORTS — actions + thunks
========================================================= */

import {
  loginSuperAdmin,
  recoveryLoginSuperAdmin,
  refreshSuperAdminToken,
  enrollSuperAdminMfa,
  confirmSuperAdminMfa,
  logoutSuperAdmin,
  getSuperAdminMe,
  rotateSuperAdminRecoveryKey,
  hydrateSuperAdminAuth,
  registerSuperAdminAuthInvalidationHandler,

  /* Synchronous actions */
  setToken,
  setRefreshToken,
  setMfaPendingToken,
  setMfaRequired,
  setMfaSetupRequired,
  setMfaEnrollment,
  setMfaEnrollmentConfirmed,
  setMustRotateRecoveryKey,
  setNewRecoveryKey,
  clearNewRecoveryKey,
  setTokenExpiry,
  setLastLoginAt,
  setAuthStatus,
  setAuthError,
  setLastAuthError,
  clearAuthError,
  clearLastAuthError,
  clearAuthMessage,
  hydrateAuth,
  logout,
  resetAuth,
  clearAuth,
} from "../../redux/super_admin/slices/superAdminAuthSlice";

/* =========================================================
   SELECTORS
========================================================= */

import {
  selectSuperAdmin,
  selectSuperAdminId,
  selectSuperAdminUuid,
  selectSuperAdminUserId,
  selectSuperAdminEmail,
  selectSuperAdminDisplayName,
  selectSuperAdminToken,
  selectSuperAdminRefreshToken,

  selectIsSuperAdminAuthenticated,
  selectSuperAdminAuthStatus,
  selectIsSuperAdminAuthIdle,
  selectIsSuperAdminAuthPending,
  selectIsSuperAdminAuthUnauthenticated,
  selectIsFullyAuthenticatedSuperAdmin,
  selectIsSuperAdminReady,
  selectSuperAdminHydrated,
  selectCanManageSuperAdmins,
  selectSuperAdminMfaEnabled,
  selectSuperAdminIpAllowlist,

  selectMfaRequired,
  selectMfaSetupRequired,
  selectMfaPendingToken,
  selectMfaEnrollment,
  selectMfaEnrollmentConfirmed,
  selectMfaEnrollmentUrl,
  selectMfaEnrollmentSecret,

  selectMustRotateRecoveryKey,
  selectNewRecoveryKey,

  selectSuperAdminTokenExpiresAt,
  selectSuperAdminLastLoginAt,
  selectIsSuperAdminTokenExpired,

  selectSuperAdminAuthLoading,
  selectSuperAdminAuthError,
  selectSuperAdminAuthMessage,
  selectSuperAdminLastOperation,
  selectLastAuthError,
  selectLastAuthErrorCode,
  selectLastEnrollError,

  selectSuperAdminLoginLoading,
  selectSuperAdminRecoveryLoading,
  selectSuperAdminRefreshLoading,
  selectMfaEnrollLoading,
  selectMfaConfirmLoading,
  selectSuperAdminLogoutLoading,
  selectSuperAdminMeLoading,
  selectRotateRecoveryKeyLoading,

  selectSuperAdminAuthSnapshot,
} from "../../redux/super_admin/slices/superAdminAuthSlice";

/* =========================================================
   CONTEXT
========================================================= */

const SuperAdminContext = createContext(null);

export const SUPER_ADMIN_CONTEXT_DISPLAY_NAME = "SuperAdminContext";

/* =========================================================
   PROVIDER
========================================================= */

export function SuperAdminProvider({
  children,
  /**
   * Optional custom store dispatch for tests / SSR. When
   * omitted, the standard Redux `useDispatch()` is used.
   *
   * The provider does NOT instantiate a store — the app's
   * `store.js` already does. This prop is purely a test
   * seam.
   */
  customDispatch = null,
  /**
   * When `true`, the provider re-registers the invalidation
   * handler with its dispatch on mount. Default: `false`,
   * because `store.js` already does this on boot. Set to
   * `true` only in non-standard boot orders (e.g. an SSR
   * bootstrap that constructs the store after the provider
   * mounts).
   */
  registerInvalidationHandler = false,
  /**
   * Auto-hydrate on mount. Default: `true`. Set `false` in
   * tests that pre-seed state via `preloadedState` and do
   * not want an extra dispatch.
   */
  autoHydrate = true,
}) {
  const reduxDispatch = useDispatch();
  const dispatch = customDispatch || reduxDispatch;

  /* ---- Raw slice state values from selectors ---- */
  const superAdmin = useSelector(selectSuperAdmin);
  const superAdminId = useSelector(selectSuperAdminId);
  const uuid = useSelector(selectSuperAdminUuid);
  const userId = useSelector(selectSuperAdminUserId);
  const email = useSelector(selectSuperAdminEmail);
  const displayName = useSelector(selectSuperAdminDisplayName);

  const token = useSelector(selectSuperAdminToken);
  const refreshToken = useSelector(selectSuperAdminRefreshToken);

  const isAuthenticated = useSelector(selectIsSuperAdminAuthenticated);
  const authStatus = useSelector(selectSuperAdminAuthStatus);
  const isIdle = useSelector(selectIsSuperAdminAuthIdle);
  const isPending = useSelector(selectIsSuperAdminAuthPending);
  const isUnauthenticated = useSelector(
    selectIsSuperAdminAuthUnauthenticated
  );
  const isFullyAuthenticated = useSelector(
    selectIsFullyAuthenticatedSuperAdmin
  );
  const isReady = useSelector(selectIsSuperAdminReady);
  const isHydrated = useSelector(selectSuperAdminHydrated);

  const canManageSuperAdmins = useSelector(selectCanManageSuperAdmins);
  const mfaEnabled = useSelector(selectSuperAdminMfaEnabled);
  const ipAllowlist = useSelector(selectSuperAdminIpAllowlist);

  const mfaRequired = useSelector(selectMfaRequired);
  const mfaSetupRequired = useSelector(selectMfaSetupRequired);
  const mfaPendingToken = useSelector(selectMfaPendingToken);
  const mfaEnrollment = useSelector(selectMfaEnrollment);
  const mfaEnrollmentConfirmed = useSelector(
    selectMfaEnrollmentConfirmed
  );
  const mfaEnrollmentUrl = useSelector(selectMfaEnrollmentUrl);
  const mfaEnrollmentSecret = useSelector(selectMfaEnrollmentSecret);

  const mustRotateRecoveryKey = useSelector(selectMustRotateRecoveryKey);
  const newRecoveryKey = useSelector(selectNewRecoveryKey);

  const tokenExpiresAt = useSelector(selectSuperAdminTokenExpiresAt);
  const lastLoginAt = useSelector(selectSuperAdminLastLoginAt);
  const isTokenExpired = useSelector(selectIsSuperAdminTokenExpired);

  const loading = useSelector(selectSuperAdminAuthLoading);
  const error = useSelector(selectSuperAdminAuthError);
  const message = useSelector(selectSuperAdminAuthMessage);
  const lastOperation = useSelector(selectSuperAdminLastOperation);
  const lastAuthError = useSelector(selectLastAuthError);
  const lastAuthErrorCode = useSelector(selectLastAuthErrorCode);
  const lastEnrollError = useSelector(selectLastEnrollError);

  const loginLoading = useSelector(selectSuperAdminLoginLoading);
  const recoveryLoading = useSelector(selectSuperAdminRecoveryLoading);
  const refreshLoading = useSelector(selectSuperAdminRefreshLoading);
  const mfaEnrollLoading = useSelector(selectMfaEnrollLoading);
  const mfaConfirmLoading = useSelector(selectMfaConfirmLoading);
  const logoutLoading = useSelector(selectSuperAdminLogoutLoading);
  const meLoading = useSelector(selectSuperAdminMeLoading);
  const rotateLoading = useSelector(selectRotateRecoveryKeyLoading);

  // ------------------------------------------------------------------
  // FIX: selectSuperAdminAuthSnapshot returns a new object reference
  // each time it's called. Use shallowEqual so the component only
  // re-renders when the snapshot's top-level values actually change.
  // ------------------------------------------------------------------
  const snapshot = useSelector(selectSuperAdminAuthSnapshot, shallowEqual);

  /* ---- One-shot hydration guard (StrictMode-safe) ---- */
  const hydrationStartedRef = useRef(false);

  useEffect(() => {
    if (!autoHydrate) return;
    if (isHydrated) return;
    if (hydrationStartedRef.current) return;

    hydrationStartedRef.current = true;
    try {
      dispatch(hydrateSuperAdminAuth());
    } catch {
      /* ignore — hydration is best-effort */
    }
  }, [autoHydrate, dispatch, isHydrated]);

  /* ---- Optional invalidation re-registration ---- */
  const invalidationRegisteredRef = useRef(false);

  useEffect(() => {
    if (!registerInvalidationHandler) return;
    if (invalidationRegisteredRef.current) return;
    if (typeof dispatch !== "function") return;

    invalidationRegisteredRef.current = true;
    try {
      registerSuperAdminAuthInvalidationHandler(dispatch);
    } catch {
      /* ignore — store.js remains the primary registration path */
    }
  }, [dispatch, registerInvalidationHandler]);

  /* =========================================================
     BOUND ACTIONS
     ---------------------------------------------------------
     Every thunk is wrapped so it accepts the same args the
     slice's thunks accept. Do NOT add parameter-massaging
     here — the thunks and API already normalize.
  ========================================================= */

  const login = useCallback(
    (payload) => dispatch(loginSuperAdmin(payload)),
    [dispatch]
  );

  const recoveryLogin = useCallback(
    (payload) => dispatch(recoveryLoginSuperAdmin(payload)),
    [dispatch]
  );

  const refresh = useCallback(
    (options) => dispatch(refreshSuperAdminToken(options || {})),
    [dispatch]
  );

  const enrollMfa = useCallback(
    (payload) => dispatch(enrollSuperAdminMfa(payload || {})),
    [dispatch]
  );

  const confirmMfa = useCallback(
    (payload) => dispatch(confirmSuperAdminMfa(payload)),
    [dispatch]
  );

  const logoutNow = useCallback(
    (options) => dispatch(logoutSuperAdmin(options || {})),
    [dispatch]
  );

  const fetchMe = useCallback(
    (options) => dispatch(getSuperAdminMe(options || {})),
    [dispatch]
  );

  const rotateRecoveryKey = useCallback(
    (options) => dispatch(rotateSuperAdminRecoveryKey(options || {})),
    [dispatch]
  );

  /* ---- Synchronous dispatchers (for websocket flows) ---- */

  const setTokenNow = useCallback(
    (value) => dispatch(setToken(value)),
    [dispatch]
  );
  const setRefreshTokenNow = useCallback(
    (value) => dispatch(setRefreshToken(value)),
    [dispatch]
  );
  const setMfaPendingTokenNow = useCallback(
    (value) => dispatch(setMfaPendingToken(value)),
    [dispatch]
  );
  const setMfaRequiredNow = useCallback(
    (value) => dispatch(setMfaRequired(value)),
    [dispatch]
  );
  const setMfaSetupRequiredNow = useCallback(
    (value) => dispatch(setMfaSetupRequired(value)),
    [dispatch]
  );
  const setMfaEnrollmentNow = useCallback(
    (value) => dispatch(setMfaEnrollment(value)),
    [dispatch]
  );
  const setMfaEnrollmentConfirmedNow = useCallback(
    (value) => dispatch(setMfaEnrollmentConfirmed(value)),
    [dispatch]
  );
  const setMustRotateRecoveryKeyNow = useCallback(
    (value) => dispatch(setMustRotateRecoveryKey(value)),
    [dispatch]
  );
  const setNewRecoveryKeyNow = useCallback(
    (value) => dispatch(setNewRecoveryKey(value)),
    [dispatch]
  );
  const clearNewRecoveryKeyNow = useCallback(
    () => dispatch(clearNewRecoveryKey()),
    [dispatch]
  );
  const setTokenExpiryNow = useCallback(
    (value) => dispatch(setTokenExpiry(value)),
    [dispatch]
  );
  const setLastLoginAtNow = useCallback(
    (value) => dispatch(setLastLoginAt(value)),
    [dispatch]
  );
  const setAuthStatusNow = useCallback(
    (value) => dispatch(setAuthStatus(value)),
    [dispatch]
  );
  const setAuthErrorNow = useCallback(
    (value) => dispatch(setAuthError(value)),
    [dispatch]
  );
  const setLastAuthErrorNow = useCallback(
    (value) => dispatch(setLastAuthError(value)),
    [dispatch]
  );
  const clearAuthErrorNow = useCallback(
    () => dispatch(clearAuthError()),
    [dispatch]
  );
  const clearLastAuthErrorNow = useCallback(
    () => dispatch(clearLastAuthError()),
    [dispatch]
  );
  const clearAuthMessageNow = useCallback(
    () => dispatch(clearAuthMessage()),
    [dispatch]
  );
  const hydrateAuthNow = useCallback(
    (value) => dispatch(hydrateAuth(value)),
    [dispatch]
  );
  const logoutReducerNow = useCallback(
    () => dispatch(logout()),
    [dispatch]
  );
  const resetAuthNow = useCallback(
    () => dispatch(resetAuth()),
    [dispatch]
  );
  const clearAuthNow = useCallback(
    () => dispatch(clearAuth()),
    [dispatch]
  );

  /* =========================================================
     CONTEXT VALUE
  ========================================================= */

  const value = useMemo(
    () => ({
      /* ---- Profile ---- */
      superAdmin,
      superAdminId,
      uuid,
      userId,
      email,
      displayName,

      /* ---- Tokens ---- */
      token,
      refreshToken,
      tokenExpiresAt,
      isTokenExpired,
      lastLoginAt,

      /* ---- Auth status ---- */
      isAuthenticated,
      authStatus,
      isIdle,
      isPending,
      isUnauthenticated,
      isFullyAuthenticated,
      isReady,
      isHydrated,

      /* ---- Permissions ---- */
      canManageSuperAdmins,
      mfaEnabled,
      ipAllowlist,

      /* ---- MFA ---- */
      mfaRequired,
      mfaSetupRequired,
      mfaPendingToken,
      mfaEnrollment,
      mfaEnrollmentConfirmed,
      mfaEnrollmentUrl,
      mfaEnrollmentSecret,

      /* ---- Recovery key ---- */
      mustRotateRecoveryKey,
      newRecoveryKey,

      /* ---- Meta ---- */
      loading,
      error,
      message,
      lastOperation,
      lastAuthError,
      lastAuthErrorCode,
      lastEnrollError,
      snapshot,

      /* ---- Loading flags ---- */
      loginLoading,
      recoveryLoading,
      refreshLoading,
      mfaEnrollLoading,
      mfaConfirmLoading,
      logoutLoading,
      meLoading,
      rotateLoading,

      /* ---- Async actions ---- */
      login,
      recoveryLogin,
      refresh,
      enrollMfa,
      confirmMfa,
      logout: logoutNow,
      fetchMe,
      rotateRecoveryKey,

      /* ---- Sync actions ---- */
      setToken: setTokenNow,
      setRefreshToken: setRefreshTokenNow,
      setMfaPendingToken: setMfaPendingTokenNow,
      setMfaRequired: setMfaRequiredNow,
      setMfaSetupRequired: setMfaSetupRequiredNow,
      setMfaEnrollment: setMfaEnrollmentNow,
      setMfaEnrollmentConfirmed: setMfaEnrollmentConfirmedNow,
      setMustRotateRecoveryKey: setMustRotateRecoveryKeyNow,
      setNewRecoveryKey: setNewRecoveryKeyNow,
      clearNewRecoveryKey: clearNewRecoveryKeyNow,
      setTokenExpiry: setTokenExpiryNow,
      setLastLoginAt: setLastLoginAtNow,
      setAuthStatus: setAuthStatusNow,
      setAuthError: setAuthErrorNow,
      setLastAuthError: setLastAuthErrorNow,
      clearAuthError: clearAuthErrorNow,
      clearLastAuthError: clearLastAuthErrorNow,
      clearAuthMessage: clearAuthMessageNow,
      hydrateAuth: hydrateAuthNow,
      logoutReducer: logoutReducerNow,
      resetAuth: resetAuthNow,
      clearAuth: clearAuthNow,

      /* ---- Dispatch (escape hatch) ---- */
      dispatch,
    }),
    [
      superAdmin,
      superAdminId,
      uuid,
      userId,
      email,
      displayName,

      token,
      refreshToken,
      tokenExpiresAt,
      isTokenExpired,
      lastLoginAt,

      isAuthenticated,
      authStatus,
      isIdle,
      isPending,
      isUnauthenticated,
      isFullyAuthenticated,
      isReady,
      isHydrated,

      canManageSuperAdmins,
      mfaEnabled,
      ipAllowlist,

      mfaRequired,
      mfaSetupRequired,
      mfaPendingToken,
      mfaEnrollment,
      mfaEnrollmentConfirmed,
      mfaEnrollmentUrl,
      mfaEnrollmentSecret,

      mustRotateRecoveryKey,
      newRecoveryKey,

      loading,
      error,
      message,
      lastOperation,
      lastAuthError,
      lastAuthErrorCode,
      lastEnrollError,
      snapshot,

      loginLoading,
      recoveryLoading,
      refreshLoading,
      mfaEnrollLoading,
      mfaConfirmLoading,
      logoutLoading,
      meLoading,
      rotateLoading,

      login,
      recoveryLogin,
      refresh,
      enrollMfa,
      confirmMfa,
      logoutNow,
      fetchMe,
      rotateRecoveryKey,

      setTokenNow,
      setRefreshTokenNow,
      setMfaPendingTokenNow,
      setMfaRequiredNow,
      setMfaSetupRequiredNow,
      setMfaEnrollmentNow,
      setMfaEnrollmentConfirmedNow,
      setMustRotateRecoveryKeyNow,
      setNewRecoveryKeyNow,
      clearNewRecoveryKeyNow,
      setTokenExpiryNow,
      setLastLoginAtNow,
      setAuthStatusNow,
      setAuthErrorNow,
      setLastAuthErrorNow,
      clearAuthErrorNow,
      clearLastAuthErrorNow,
      clearAuthMessageNow,
      hydrateAuthNow,
      logoutReducerNow,
      resetAuthNow,
      clearAuthNow,

      dispatch,
    ]
  );

  return (
    <SuperAdminContext.Provider value={value}>
      {children}
    </SuperAdminContext.Provider>
  );
}

SuperAdminProvider.displayName = "SuperAdminProvider";

/* =========================================================
   HOOK
   ---------------------------------------------------------
   Throws a descriptive error if used outside the provider so
   a missing `<SuperAdminProvider>` fails loudly at mount
   instead of producing silent `undefined` accesses.
========================================================= */

export function useSuperAdminAuth() {
  const ctx = useContext(SuperAdminContext);
  if (!ctx) {
    throw new Error(
      "useSuperAdminAuth must be used inside a <SuperAdminProvider>. " +
        "Wrap your super-admin subtree in " +
        "<SuperAdminProvider>…</SuperAdminProvider>."
    );
  }
  return ctx;
}

/**
 * Convenience hook that returns only the readiness flags.
 * Components that gate on auth should prefer this over
 * destructuring the full context — it keeps the dependency
 * surface explicit and prevents accidental `token` access.
 */
export function useSuperAdminAuthStatus() {
  const {
    isAuthenticated,
    isFullyAuthenticated,
    isReady,
    isHydrated,
    authStatus,
    isIdle,
    isPending,
    isUnauthenticated,
    mfaRequired,
    mfaSetupRequired,
  } = useSuperAdminAuth();

  return useMemo(
    () => ({
      isAuthenticated,
      isFullyAuthenticated,
      isReady,
      isHydrated,
      authStatus,
      isIdle,
      isPending,
      isUnauthenticated,
      mfaRequired,
      mfaSetupRequired,
    }),
    [
      isAuthenticated,
      isFullyAuthenticated,
      isReady,
      isHydrated,
      authStatus,
      isIdle,
      isPending,
      isUnauthenticated,
      mfaRequired,
      mfaSetupRequired,
    ]
  );
}

/* =========================================================
   ROUTE GUARDS
   ---------------------------------------------------------
   Exposed here so callers cannot accidentally gate on a raw
   `Boolean(token)` check. Both guards use
   `selectIsSuperAdminReady`, which filters through
   `isUsableToken` (round-6 fix) — using the raw check would
   re-open the 401 loop.

   These are intentionally render-prop / children based (no
   router library import) so the context remains usable with
   react-router, next/navigation, or a custom router.
========================================================= */

export function RequireSuperAdmin({
  children,
  fallback = null,
  /** Called when the user is authenticated but NOT ready
   *  (e.g. MFA setup / verification still required, or the
   *  token has expired). Useful for redirecting to /mfa. */
  onNotReady = null,
  /** Called when the slice has not yet hydrated. */
  onNotHydrated = null,
}) {
  const {
    isHydrated,
    isReady,
    isAuthenticated,
    mfaRequired,
    mfaSetupRequired,
    isTokenExpired,
  } = useSuperAdminAuth();

  if (!isHydrated) {
    if (typeof onNotHydrated === "function") {
      try {
        onNotHydrated();
      } catch {
        /* ignore */
      }
    }
    return fallback;
  }

  if (isReady) return children;

  if (typeof onNotReady === "function") {
    try {
      onNotReady({
        isAuthenticated,
        mfaRequired,
        mfaSetupRequired,
        isTokenExpired,
      });
    } catch {
      /* ignore */
    }
  }

  return fallback;
}

/**
 * Inverse guard — renders children only when there is NO
 * ready super-admin session. Useful for the login route so
 * an already-authenticated user is bounced to the dashboard.
 *
 * IMPORTANT: waits for hydration before deciding, otherwise
 * an authenticated user would flash the login form on every
 * page load before hydration completes.
 */
export function RedirectIfSuperAdmin({ children, fallback = null }) {
  const { isHydrated, isReady } = useSuperAdminAuth();

  if (!isHydrated) return fallback;
  if (isReady) return fallback;
  return children;
}

/* =========================================================
   EXPORTS
========================================================= */

export { SuperAdminContext };
export default SuperAdminProvider;