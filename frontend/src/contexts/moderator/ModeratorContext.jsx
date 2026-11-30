"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR CONTEXT + GATE

   FILE:
   src/context/ModeratorContext.jsx

   PROVIDES
   ---------------------------------------------------------
   • <ModeratorProvider>            — Redux-backed provider
   • useModerator()                 — consumer hook
   • <ModeratorGate>                — declarative guard
   • useModeratorGate(options)      — programmatic guard
   • <ModeratorProviderGate>        — one-tag wrapper for
                                      pages that need both

   GATE OPTIONS (all optional)
   ---------------------------------------------------------
   permission       string      requires hasPermission(permission)
   anyOf            string[]    requires at least one permission
   allOf            string[]    requires every permission
   categoryId       number|string
                                requires canAccessCategory(id)
   role             string      requires moderator.role === role
   fallback         ReactNode   rendered when not authenticated
   deniedFallback   ReactNode   rendered when authenticated but
                                missing a required permission / scope
   loadingFallback  ReactNode   rendered while authStatus === "pending"
                                or !hydrated

   SEMANTICS
   ---------------------------------------------------------
   • "Not authenticated"          → fallback
   • "Authenticated, denied"      → deniedFallback (falls back to
                                    `fallback` if not provided)
   • "Loading / not hydrated"     → loadingFallback (or null)
   • "Authenticated and allowed"  → children

   All checks are combined with AND. Inside a check group:
   • `permission` is ANDed
   • `anyOf` is ORed
   • `allOf` is ANDed
   • `categoryId` is ANDed
   • `role` is ANDed
========================================================= */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { useDispatch, useSelector } from "react-redux";

import {
  loginModerator as loginModeratorThunk,
  refreshModeratorToken as refreshModeratorTokenThunk,
  logoutModerator as logoutModeratorThunk,
  getModeratorMe as getModeratorMeThunk,
  hydrateModeratorAuth as hydrateModeratorAuthThunk,
} from "../../redux/moderator/slices/moderatorAuthSlice";

import {
  selectModerator,
  selectModeratorId,
  selectModeratorUserId,
  selectModeratorToken,
  selectModeratorRefreshToken,
  selectIsModeratorAuthenticated,
  selectModeratorAuthStatus,
  selectIsModeratorAuthIdle,
  selectIsModeratorAuthPending,
  selectIsModeratorAuthUnauthenticated,
  selectIsFullyAuthenticatedModerator,
  selectModeratorHydrated,
  selectModeratorPermissions,
  selectModeratorAssignedCategoryIds,
  selectModeratorEmail,
  selectModeratorPhone,
  selectModeratorDisplayName,
  selectModeratorTokenExpiresAt,
  selectModeratorLastLoginAt,
  selectIsModeratorTokenExpired,
  selectModeratorAuthLoading,
  selectModeratorAuthError,
  selectModeratorAuthMessage,
  selectModeratorLoginLoading,
  selectModeratorRefreshLoading,
  selectModeratorLogoutLoading,
  selectModeratorMeLoading,
} from "../../redux/moderator/slices/moderatorAuthSlice";

/* =========================================================
   CONTEXT
========================================================= */

const ModeratorContext = createContext(null);

/* =========================================================
   PROVIDER
========================================================= */

export function ModeratorProvider({
  children,
  autoRefreshIntervalMs = null,
  refreshWhenExpiringMs = 60_000,
  onAuthLost = null,
}) {
  const dispatch = useDispatch();

  /* ---- slice reads (each selector subscribes separately) ---- */
  const moderator = useSelector(selectModerator);
  const moderatorId = useSelector(selectModeratorId);
  const userId = useSelector(selectModeratorUserId);
  const token = useSelector(selectModeratorToken);
  const refreshToken = useSelector(selectModeratorRefreshToken);
  const authenticated = useSelector(selectIsModeratorAuthenticated);
  const authStatus = useSelector(selectModeratorAuthStatus);
  const isIdle = useSelector(selectIsModeratorAuthIdle);
  const isPending = useSelector(selectIsModeratorAuthPending);
  const isUnauthenticated = useSelector(selectIsModeratorAuthUnauthenticated);
  const isFullyAuthenticated = useSelector(selectIsFullyAuthenticatedModerator);
  const hydrated = useSelector(selectModeratorHydrated);

  const permissions = useSelector(selectModeratorPermissions);
  const assignedCategoryIds = useSelector(selectModeratorAssignedCategoryIds);

  const email = useSelector(selectModeratorEmail);
  const phone = useSelector(selectModeratorPhone);
  const displayName = useSelector(selectModeratorDisplayName);

  const tokenExpiresAt = useSelector(selectModeratorTokenExpiresAt);
  const lastLoginAt = useSelector(selectModeratorLastLoginAt);
  const isTokenExpired = useSelector(selectIsModeratorTokenExpired);

  const loading = useSelector(selectModeratorAuthLoading);
  const error = useSelector(selectModeratorAuthError);
  const message = useSelector(selectModeratorAuthMessage);
  const loginLoading = useSelector(selectModeratorLoginLoading);
  const refreshLoading = useSelector(selectModeratorRefreshLoading);
  const logoutLoading = useSelector(selectModeratorLogoutLoading);
  const meLoading = useSelector(selectModeratorMeLoading);

  /* ---- onAuthLost: fire exactly once per auth-loss transition ---- */
  const lastAuthenticatedRef = useRef(false);
  const authLostFiredRef = useRef(false);

  useEffect(() => {
    const wasAuth = lastAuthenticatedRef.current;
    const isAuth = Boolean(token && authenticated);

    if (wasAuth && !isAuth && !authLostFiredRef.current) {
      authLostFiredRef.current = true;
      if (typeof onAuthLost === "function") {
        try {
          onAuthLost();
        } catch {
          /* consumer error — ignore */
        }
      }
    }
    if (isAuth) {
      authLostFiredRef.current = false;
    }
    lastAuthenticatedRef.current = isAuth;
  }, [token, authenticated, onAuthLost]);

  /* ---- optional background refresh loop ---- */
  useEffect(() => {
    if (!autoRefreshIntervalMs || !Number.isFinite(autoRefreshIntervalMs)) {
      return undefined;
    }
    if (!token || !refreshToken) return undefined;

    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      dispatch(refreshModeratorTokenThunk()).catch(() => {});
    };
    const id = setInterval(tick, autoRefreshIntervalMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [autoRefreshIntervalMs, token, refreshToken, dispatch]);

  /* ---- optional "refresh before expiry" ---- */
  useEffect(() => {
    if (!Number.isFinite(refreshWhenExpiringMs) || refreshWhenExpiringMs <= 0) {
      return undefined;
    }
    if (!token || !tokenExpiresAt) return undefined;

    const msUntilExpiry = tokenExpiresAt - Date.now();
    if (!Number.isFinite(msUntilExpiry) || msUntilExpiry <= 0) return undefined;

    if (msUntilExpiry > refreshWhenExpiringMs) {
      const delay = Math.max(1000, msUntilExpiry - refreshWhenExpiringMs);
      const id = setTimeout(() => {
        if (!refreshToken) return;
        dispatch(refreshModeratorTokenThunk()).catch(() => {});
      }, delay);
      return () => clearTimeout(id);
    }

    if (refreshToken) {
      dispatch(refreshModeratorTokenThunk()).catch(() => {});
    }
    return undefined;
  }, [token, refreshToken, tokenExpiresAt, refreshWhenExpiringMs, dispatch]);

  /* ---- actions ---- */

  const login = useCallback(
    (payload = {}) => {
      if (!payload || typeof payload !== "object") {
        return Promise.reject(new Error("login requires an object payload."));
      }
      return dispatch(loginModeratorThunk(payload));
    },
    [dispatch]
  );

  const refresh = useCallback(
    (payload = {}) => dispatch(refreshModeratorTokenThunk(payload)),
    [dispatch]
  );

  const logout = useCallback(
    (payload = {}) => dispatch(logoutModeratorThunk(payload)),
    [dispatch]
  );

  const fetchMe = useCallback(
    (payload = {}) => dispatch(getModeratorMeThunk(payload)),
    [dispatch]
  );

  const hydrate = useCallback(
    () => dispatch(hydrateModeratorAuthThunk()),
    [dispatch]
  );

  const clearError = useCallback(
    () => dispatch({ type: "moderatorAuth/clearAuthError" }),
    [dispatch]
  );

  const clearMessage = useCallback(
    () => dispatch({ type: "moderatorAuth/clearAuthMessage" }),
    [dispatch]
  );

  /* ---- authorization helpers ---- */

  const hasPermission = useCallback(
    (permission) => {
      if (typeof permission !== "string" || !permission) return false;
      return (
        Array.isArray(permissions) && permissions.includes(permission)
      );
    },
    [permissions]
  );

  const canAny = useCallback(
    (list) => {
      if (!Array.isArray(list) || list.length === 0) return false;
      if (!Array.isArray(permissions)) return false;
      for (const p of list) {
        if (typeof p === "string" && permissions.includes(p)) return true;
      }
      return false;
    },
    [permissions]
  );

  const canAll = useCallback(
    (list) => {
      if (!Array.isArray(list) || list.length === 0) return true;
      if (!Array.isArray(permissions)) return false;
      for (const p of list) {
        if (typeof p !== "string" || !permissions.includes(p)) return false;
      }
      return true;
    },
    [permissions]
  );

  const canAccessCategory = useCallback(
    (categoryId) => {
      if (assignedCategoryIds === null) return true;
      if (!Array.isArray(assignedCategoryIds)) return false;
      const id = Number(categoryId);
      if (!Number.isInteger(id)) return false;
      return assignedCategoryIds.includes(id);
    },
    [assignedCategoryIds]
  );

  /* ---- composite ---- */

  const isReady = Boolean(
    token && authenticated && authStatus === "authenticated"
  );

  /* ---- context value ---- */

  const value = useMemo(
    () => ({
      /* identity */
      moderator,
      moderatorId,
      userId,
      email,
      phone,
      displayName,

      /* tokens / status */
      token,
      refreshToken,
      authenticated,
      authStatus,
      isIdle,
      isPending,
      isUnauthenticated,
      isFullyAuthenticated,
      isReady,
      hydrated,

      /* authorization */
      permissions,
      assignedCategoryIds,
      hasPermission,
      canAccessCategory,
      canAny,
      canAll,

      /* timestamps */
      tokenExpiresAt,
      lastLoginAt,
      isTokenExpired,

      /* meta */
      loading,
      error,
      message,
      loginLoading,
      refreshLoading,
      logoutLoading,
      meLoading,

      /* actions */
      login,
      refresh,
      logout,
      fetchMe,
      hydrate,
      clearError,
      clearMessage,
    }),
    [
      moderator,
      moderatorId,
      userId,
      email,
      phone,
      displayName,
      token,
      refreshToken,
      authenticated,
      authStatus,
      isIdle,
      isPending,
      isUnauthenticated,
      isFullyAuthenticated,
      isReady,
      hydrated,
      permissions,
      assignedCategoryIds,
      hasPermission,
      canAccessCategory,
      canAny,
      canAll,
      tokenExpiresAt,
      lastLoginAt,
      isTokenExpired,
      loading,
      error,
      message,
      loginLoading,
      refreshLoading,
      logoutLoading,
      meLoading,
      login,
      refresh,
      logout,
      fetchMe,
      hydrate,
      clearError,
      clearMessage,
    ]
  );

  return (
    <ModeratorContext.Provider value={value}>
      {children}
    </ModeratorContext.Provider>
  );
}

/* =========================================================
   HOOK — consumer
========================================================= */

export function useModerator() {
  const ctx = useContext(ModeratorContext);
  if (!ctx) {
    throw new Error(
      "useModerator must be used inside <ModeratorProvider>. " +
        "Wrap your component tree in <ModeratorProvider> from src/context/ModeratorContext.jsx."
    );
  }
  return ctx;
}

/* =========================================================
   GATE LOGIC — shared by <ModeratorGate> and useModeratorGate
   ---------------------------------------------------------
   Pure-ish function: takes the moderator context + gate
   options, returns { allowed, reason, loading }.

   Reasons:
     "loading"        → not hydrated yet / auth pending
     "unauthenticated"→ no token / authStatus !== authenticated
     "denied"         → authenticated but missing a rule
     null             → allowed
========================================================= */

function evaluateModeratorGate(ctx, options = {}) {
  const {
    permission = null,
    anyOf = null,
    allOf = null,
    categoryId = null,
    role = null,
  } = options;

  if (!ctx.hydrated || ctx.isPending) {
    return { allowed: false, reason: "loading" };
  }

  if (!ctx.isReady) {
    return { allowed: false, reason: "unauthenticated" };
  }

  if (permission && !ctx.hasPermission(permission)) {
    return { allowed: false, reason: "denied" };
  }

  if (anyOf && Array.isArray(anyOf) && anyOf.length > 0) {
    if (!ctx.canAny(anyOf)) {
      return { allowed: false, reason: "denied" };
    }
  }

  if (allOf && Array.isArray(allOf) && allOf.length > 0) {
    if (!ctx.canAll(allOf)) {
      return { allowed: false, reason: "denied" };
    }
  }

  if (categoryId !== null && categoryId !== undefined) {
    if (!ctx.canAccessCategory(categoryId)) {
      return { allowed: false, reason: "denied" };
    }
  }

  if (role) {
    const modRole =
      ctx.moderator && typeof ctx.moderator.role === "string"
        ? ctx.moderator.role
        : null;
    if (modRole !== role) {
      return { allowed: false, reason: "denied" };
    }
  }

  return { allowed: true, reason: null };
}

/* =========================================================
   HOOK — programmatic gate (no rendering)
   ---------------------------------------------------------
   const { allowed, reason, loading } = useModeratorGate({
     permission: "seller.approve",
   });
========================================================= */

export function useModeratorGate(options = {}) {
  const ctx = useModerator();

  return useMemo(() => {
    const { allowed, reason } = evaluateModeratorGate(ctx, options);
    return {
      allowed,
      reason,
      loading: reason === "loading",
      isAuthenticated: reason !== "unauthenticated" && reason !== "loading",
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    ctx.isReady,
    ctx.hydrated,
    ctx.isPending,
    ctx.permissions,
    ctx.assignedCategoryIds,
    ctx.moderator,
    options.permission,
    options.anyOf,
    options.allOf,
    options.categoryId,
    options.role,
  ]);
}

/* =========================================================
   COMPONENT — <ModeratorGate>
   ---------------------------------------------------------
   <ModeratorGate permission="seller.approve">
     <ApproveButton />
   </ModeratorGate>

   <ModeratorGate
     anyOf={["seller.approve", "seller.reject"]}
     fallback={<LoginPrompt />}
     deniedFallback={<NoAccess />}
   >
     <ReviewPanel />
   </ModeratorGate>

   <ModeratorGate
     categoryId={42}
     permission="product.approve"
     fallback={null}
   >
     <ProductEditor />
   </ModeratorGate>
========================================================= */

export function ModeratorGate({
  children,
  fallback = null,
  deniedFallback = null,
  loadingFallback = null,
  permission = null,
  anyOf = null,
  allOf = null,
  categoryId = null,
  role = null,
}) {
  const { allowed, reason } = useModeratorGate({
    permission,
    anyOf,
    allOf,
    categoryId,
    role,
  });

  if (reason === "loading") return loadingFallback;
  if (reason === "unauthenticated") return fallback;
  if (reason === "denied") {
    return deniedFallback !== null ? deniedFallback : fallback;
  }
  if (!allowed) return fallback;
  return children;
}

/* =========================================================
   COMPONENT — <ModeratorProviderGate>
   ---------------------------------------------------------
   Convenience wrapper: wraps children in <ModeratorProvider>
   AND applies a <ModeratorGate> in one tag. Use when a page
   needs both and you don't want to nest two components.

   Do NOT use this if you already have a <ModeratorProvider>
   higher in the tree — you'd double-wrap. Use <ModeratorGate>
   alone in that case.
========================================================= */

export function ModeratorProviderGate({
  children,
  fallback = null,
  deniedFallback = null,
  loadingFallback = null,
  permission = null,
  anyOf = null,
  allOf = null,
  categoryId = null,
  role = null,
  autoRefreshIntervalMs = null,
  refreshWhenExpiringMs = 60_000,
  onAuthLost = null,
}) {
  return (
    <ModeratorProvider
      autoRefreshIntervalMs={autoRefreshIntervalMs}
      refreshWhenExpiringMs={refreshWhenExpiringMs}
      onAuthLost={onAuthLost}
    >
      <ModeratorGate
        fallback={fallback}
        deniedFallback={deniedFallback}
        loadingFallback={loadingFallback}
        permission={permission}
        anyOf={anyOf}
        allOf={allOf}
        categoryId={categoryId}
        role={role}
      >
        {children}
      </ModeratorGate>
    </ModeratorProvider>
  );
}

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default ModeratorContext;