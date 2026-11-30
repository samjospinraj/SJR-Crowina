"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN AUTH SLICE
   FILE: src/redux/slices/superAdminAuthSlice.js

   FIXES IN THIS REVISION (round 6)
   ---------------------------------------------------------
   • 🔴 FIX: `registerSuperAdminAuthInvalidationHandler` is
     now idempotent w.r.t. dispatch. Re-registering with the
     SAME dispatch reference is a no-op — previously every
     call reinstalled the bridge handler, which (after the
     round-2 bridge fix) emits a dev warning on each
     replacement. The module-load shim plus an explicit
     `store.js` call were producing two warnings per boot.

   • 🔴 FIX: the bridge handler installed by
     `registerSuperAdminAuthInvalidationHandler` now purges
     storage before dispatching `logout()`. The 401 path in
     both APIs already purges first, so this is redundant in
     the normal flow — but it removes a contract dependency:
     if any future caller fires the bridge without purging,
     storage is no longer left with a dead token that
     rehydrates on the next page load. Purge is idempotent.

   • 🔴 FIX: `enrollSuperAdminMfa.rejected` no longer treats
     a bare `403` as "MFA not configured". A 403 can mean a
     role check, IP allowlist, or step-up auth failed — none
     of which imply MFA setup. Only the exact
     `SUPER_ADMIN_MFA_NOT_CONFIGURED` code flips
     `mfaSetupRequired = true`.

   • 🔴 FIX: `setAuthStatus("authenticated")` no longer
     forces `authenticated = true` when `state.token` is
     unusable. That previously produced a state where
     `selectIsSuperAdminAuthenticated` returned `true` but
     `selectIsFullyAuthenticatedSuperAdmin` returned
     `false` — a split-brain session.

   • 🔴 FIX: `hydrateSuperAdminAuth.fulfilled` and the
     `hydrateAuth` reducer now CLEAR the profile fields
     (`superAdmin`, `superAdminId`, `uuid`, `userId`,
     `canManageSuperAdmins`, `mfaEnabled`, `ipAllowlist`)
     when the hydrated token is unusable. A stale profile
     blob with a dead token previously left a non-null
     `superAdmin` visible to `selectSuperAdmin` even though
     the session was unauthenticated.

   • 🔴 FIX: `getResponseData` only unwraps
     `response.data.data` when it is a non-null object.
     A partial-login response whose discriminator keys are
     `undefined` could previously return `undefined`.

   • ✅ FIX: `selectSuperAdminTokenExpiresAt` and
     `selectSuperAdminLastLoginAt` now use `??` rather than
     `||`, so an epoch `0` sentinel survives instead of
     collapsing to `null`.

   • ✅ FIX: `logoutSuperAdmin.rejected` sets
     `lastOperation = "LOGOUT_FAILED"` before wiping state
     (it was unreachable for diagnostics before).

   • ✅ DOC: corrected the module-load auto-register comment
     to describe it honestly as a compatibility shim around
     `window.__SJR_STORE__` — explicit registration in
     `store.js` remains the primary path. The bridge's own
     header states it exists to avoid a `window.__store`
     hack; this slice's shim exists only so apps that
     forgot to register still get protection.

   • ✅ DOC: `selectLastEnrollError` is an alias of
     `selectLastAuthError` and therefore reflects the most
     recent rejected thunk of ANY kind, not just enroll.
     Documented; behavior unchanged for backward compat.
========================================================= */

import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import superAdminAuthApi from "../../../api/super_admin/superAdminAuthApi";
import {
  isUsableToken,
  purgeStoredAuth,
} from "../../../api/super_admin/sharedStorage";
import { setAuthInvalidationHandler } from "../../../api/super_admin/authInvalidationBridge";

/* =========================================================
   INITIAL STATE
========================================================= */

const initialState = {
  superAdmin: null,
  superAdminId: null,
  uuid: null,
  userId: null,

  token: null,
  refreshToken: null,
  authenticated: false,
  authStatus: "idle", // idle | pending | authenticated | unauthenticated

  canManageSuperAdmins: false,
  mfaEnabled: false,
  ipAllowlist: null,

  /* --- MFA enrollment / verification state --- */
  mfaRequired: false,
  mfaSetupRequired: false,
  mfaPendingToken: null,
  mfaEnrollment: null,
  mfaEnrollmentConfirmed: false,

  /* --- Recovery-key rotation --- */
  mustRotateRecoveryKey: false,
  newRecoveryKey: null,

  /* --- Session timestamps --- */
  tokenExpiresAt: null,
  lastLoginAt: null,
  lastPrivilegeEscalationAt: null,

  /* --- Meta --- */
  loading: false,
  error: null,
  message: null,
  lastOperation: null,
  lastAuthError: null,

  /* --- Per-operation loading flags --- */
  loginLoading: false,
  recoveryLoading: false,
  refreshLoading: false,
  mfaEnrollLoading: false,
  mfaConfirmLoading: false,
  logoutLoading: false,
  meLoading: false,
  rotateLoading: false,

  hydrated: false,
};

/* =========================================================
   HELPERS
========================================================= */

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

const pickSuperAdminId = (sa) => {
  if (!isPlainObject(sa)) return null;
  const id = sa.id ?? sa.uuid ?? sa.superAdminId ?? sa.super_admin_id ?? null;
  return id === undefined || id === null ? null : String(id);
};

const pickUuid = (sa) => {
  if (!isPlainObject(sa)) return null;
  const u = sa.uuid ?? sa.id ?? null;
  return u === undefined || u === null ? null : String(u);
};

const pickUserId = (sa) => {
  if (!isPlainObject(sa)) return null;
  const u = sa.userId ?? sa.user_id ?? null;
  return u === undefined || u === null ? null : String(u);
};

const pickIpAllowlist = (sa) => {
  if (!isPlainObject(sa)) return null;
  const raw = sa.ipAllowlist ?? sa.ip_allowlist ?? null;
  if (!Array.isArray(raw)) return null;
  return raw.filter((v) => typeof v === "string");
};

const firstNonEmpty = (...candidates) => {
  for (const c of candidates) {
    if (typeof c === "string") {
      const t = c.trim();
      if (t) return t;
    }
  }
  return "";
};

const deriveDisplayName = (sa) => {
  if (!isPlainObject(sa)) return "";
  return firstNonEmpty(sa.name, sa.fullName, sa.full_name, sa.displayName);
};

const withDerivedFields = (sa) => {
  if (!isPlainObject(sa)) return null;
  const name = deriveDisplayName(sa);
  return {
    ...sa,
    ...(name ? { displayName: name } : {}),
  };
};

const getResponseData = (response) => {
  if (!response || typeof response !== "object") return null;
  if (response.data !== undefined) {
    /* 🔴 FIX: only unwrap `response.data.data` when it is a
       non-null object. A partial-login response whose
       discriminator keys are all `undefined` used to make
       this return `undefined`. */
    const inner = response.data;
    if (
      isPlainObject(inner) &&
      inner.data !== undefined &&
      isPlainObject(inner.data) &&
      inner.token === undefined &&
      inner.access_token === undefined &&
      inner.superAdmin === undefined &&
      inner.super_admin === undefined &&
      inner.mfa_pending_token === undefined
    ) {
      return inner.data;
    }
    return inner;
  }
  return response;
};

const extractToken = (response) => {
  const data = getResponseData(response);
  if (!data) return null;
  return data.access_token || data.token || data.accessToken || null;
};

const extractRefreshToken = (response) => {
  const data = getResponseData(response);
  if (!data) return null;
  return data.refresh_token || data.refreshToken || null;
};

const extractSuperAdmin = (response) => {
  const data = getResponseData(response);
  if (!data) return null;
  return (
    data.super_admin ||
    data.superAdmin ||
    data.user ||
    data.superAdminInfo ||
    null
  );
};

const extractTokenExpiry = (response) => {
  const data = getResponseData(response);
  if (!data) return null;
  const raw =
    data.tokenExpiresAt ??
    data.token_expires_at ??
    data.expiresAt ??
    data.expires_at ??
    data.exp ??
    null;
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw < 1e12 ? raw * 1000 : raw;
  }
  if (typeof raw === "string") {
    const ms = Date.parse(raw);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
};

const extractMfaPendingToken = (response) => {
  const data = getResponseData(response);
  if (!data) return null;
  return (
    data.mfa_pending_token ||
    data.mfaPendingToken ||
    data.pendingToken ||
    null
  );
};

const extractMfaSetupRequired = (response) => {
  const data = getResponseData(response);
  if (!data) return false;
  return Boolean(data.mfa_setup_required || data.mfaSetupRequired);
};

const extractMfaRequired = (response) => {
  const data = getResponseData(response);
  if (!data) return false;
  return Boolean(data.mfa_required || data.mfaRequired);
};

const extractEnrollment = (response) => {
  const data = getResponseData(response);
  if (!data) return null;
  if (isPlainObject(data.enrollment)) return data.enrollment;
  if (typeof data.otpauth_url === "string" || typeof data.secret === "string") {
    return {
      otpauth_url: data.otpauth_url || null,
      secret: data.secret || null,
      recoveryCodes: Array.isArray(data.recoveryCodes)
        ? data.recoveryCodes.slice()
        : null,
    };
  }
  return null;
};

const extractRecoveryKey = (response) => {
  const data = getResponseData(response);
  if (!data) return null;
  return data.recovery_key || data.recoveryKey || null;
};

const extractMustRotate = (response) => {
  const data = getResponseData(response);
  if (!data) return false;
  return Boolean(data.must_rotate_recovery_key || data.mustRotateRecoveryKey);
};

const toRejectedPayload = (error, fallback = "Something went wrong.") => {
  if (error?.name === "AbortError" || error?.code === "REQUEST_ABORTED") {
    return { message: "REQUEST_ABORTED", code: "REQUEST_ABORTED" };
  }
  if (error?.name === "SuperAdminAuthApiError" || error?.status) {
    return {
      message:
        error.response?.message ||
        error.response?.error ||
        error.response?.errors?.[0]?.message ||
        error.message ||
        fallback,
      code: error.code || error.response?.code || null,
      status: error.status || null,
      field: error.field || null,
      details: error.details || null,
      errors: error.errors || error.response?.errors || null,
      response: error.response || null,
      recovery_key_required:
        error.recovery_key_required === true ||
        error.response?.recovery_key_required === true ||
        error.code === "SUPER_ADMIN_RECOVERY_KEY_MISSING"
          ? true
          : undefined,
    };
  }
  if (isPlainObject(error)) {
    return {
      message:
        error.message || error.error || error.response?.message || fallback,
      code: error.code || error.response?.code || null,
      status: error.status || null,
      field: error.field || null,
      details: error.details || null,
      errors: error.errors || error.response?.errors || null,
      response: error.response || null,
      recovery_key_required:
        error.recovery_key_required === true ||
        error.response?.recovery_key_required === true ||
        error.code === "SUPER_ADMIN_RECOVERY_KEY_MISSING"
          ? true
          : undefined,
    };
  }
  return {
    message: String(error || fallback),
    code: null,
    status: null,
    field: null,
    details: null,
    errors: null,
    response: null,
    recovery_key_required: undefined,
  };
};

const getResponseMessage = (response, fallback) => {
  const data = getResponseData(response);
  return (
    response?.message || (isPlainObject(data) && data.message) || fallback
  );
};

const stripSignal = (arg) => {
  if (!isPlainObject(arg)) return {};
  const { signal, ...rest } = arg;
  return rest;
};

/* 🔴 FIX: only 401 and `SUPER_ADMIN_TOKEN_MISSING` clear the
   auth state. A 403 means "authenticated but not authorized"
   — logging the user out on a permission error is wrong. */
const isAuthClearingError = (payload) => {
  if (!isPlainObject(payload)) return false;
  if (payload.code === "SUPER_ADMIN_TOKEN_MISSING") return true;
  if (payload.status === 401) return true;
  return false;
};

/* When the token is unusable, every profile field MUST be
   cleared too — a profile without a token is a zombie
   session that a UI could display as if logged in. */
const clearProfileFields = (state) => {
  state.superAdmin = null;
  state.superAdminId = null;
  state.uuid = null;
  state.userId = null;
  state.canManageSuperAdmins = false;
  state.mfaEnabled = false;
  state.ipAllowlist = null;
};

const applyProfileFields = (state, sa) => {
  state.superAdmin = sa;
  state.superAdminId = pickSuperAdminId(sa);
  state.uuid = pickUuid(sa);
  state.userId = pickUserId(sa);
  state.canManageSuperAdmins = Boolean(
    sa?.canManageSuperAdmins ?? sa?.can_manage_super_admins
  );
  state.mfaEnabled = Boolean(sa?.mfaEnabled ?? sa?.mfa_enabled);
  state.ipAllowlist = pickIpAllowlist(sa);
};

/* =========================================================
   THUNKS
========================================================= */

export const loginSuperAdmin = createAsyncThunk(
  "superAdminAuth/loginSuperAdmin",
  async (arg, { rejectWithValue }) => {
    try {
      if (!isPlainObject(arg)) {
        return rejectWithValue(
          toRejectedPayload(
            { message: "loginSuperAdmin requires a payload object." },
            "Failed to login."
          )
        );
      }
      const response = await superAdminAuthApi.loginSuperAdmin(
        stripSignal(arg),
        {
          signal: arg.signal,
          persist: arg.persist,
          sessionOnly: arg.sessionOnly,
        }
      );
      return response;
    } catch (error) {
      return rejectWithValue(toRejectedPayload(error, "Failed to login."));
    }
  }
);

export const recoveryLoginSuperAdmin = createAsyncThunk(
  "superAdminAuth/recoveryLoginSuperAdmin",
  async (arg, { rejectWithValue }) => {
    try {
      if (!isPlainObject(arg)) {
        return rejectWithValue(
          toRejectedPayload(
            {
              message:
                "recoveryLoginSuperAdmin requires a payload object.",
            },
            "Failed recovery login."
          )
        );
      }
      const response = await superAdminAuthApi.recoveryLoginSuperAdmin(
        stripSignal(arg),
        {
          signal: arg.signal,
          persist: arg.persist,
          sessionOnly: arg.sessionOnly,
        }
      );
      return response;
    } catch (error) {
      return rejectWithValue(
        toRejectedPayload(error, "Failed recovery login.")
      );
    }
  }
);

export const refreshSuperAdminToken = createAsyncThunk(
  "superAdminAuth/refreshSuperAdminToken",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const response = await superAdminAuthApi.refreshSuperAdminToken(
        stripSignal(arg),
        {
          signal: arg?.signal,
          persist: arg?.persist,
          sessionOnly: arg?.sessionOnly,
        }
      );
      return response;
    } catch (error) {
      return rejectWithValue(
        toRejectedPayload(
          error,
          "Failed to refresh super-admin token."
        )
      );
    }
  }
);

export const enrollSuperAdminMfa = createAsyncThunk(
  "superAdminAuth/enrollSuperAdminMfa",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const payload = stripSignal(arg);
      const response = await superAdminAuthApi.enrollSuperAdminMfa(
        payload,
        { signal: arg?.signal }
      );
      return response;
    } catch (error) {
      return rejectWithValue(
        toRejectedPayload(error, "Failed to start MFA enrollment.")
      );
    }
  }
);

export const confirmSuperAdminMfa = createAsyncThunk(
  "superAdminAuth/confirmSuperAdminMfa",
  async (arg, { rejectWithValue }) => {
    try {
      if (!isPlainObject(arg)) {
        return rejectWithValue(
          toRejectedPayload(
            {
              message:
                "confirmSuperAdminMfa requires a payload object.",
            },
            "Failed to confirm MFA enrollment."
          )
        );
      }
      const response = await superAdminAuthApi.confirmSuperAdminMfa(
        stripSignal(arg),
        {
          signal: arg.signal,
          persist: arg.persist,
          sessionOnly: arg.sessionOnly,
        }
      );
      return response;
    } catch (error) {
      return rejectWithValue(
        toRejectedPayload(error, "Failed to confirm MFA enrollment.")
      );
    }
  }
);

export const logoutSuperAdmin = createAsyncThunk(
  "superAdminAuth/logoutSuperAdmin",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const response = await superAdminAuthApi.logoutSuperAdmin(
        stripSignal(arg),
        { signal: arg?.signal }
      );
      return response;
    } catch (error) {
      return rejectWithValue(
        toRejectedPayload(error, "Failed to logout.")
      );
    }
  }
);

export const getSuperAdminMe = createAsyncThunk(
  "superAdminAuth/getSuperAdminMe",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const response = await superAdminAuthApi.getSuperAdminMe(
        stripSignal(arg),
        { signal: arg?.signal }
      );
      return response;
    } catch (error) {
      return rejectWithValue(
        toRejectedPayload(error, "Failed to load super-admin profile.")
      );
    }
  }
);

export const rotateSuperAdminRecoveryKey = createAsyncThunk(
  "superAdminAuth/rotateSuperAdminRecoveryKey",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const response =
        await superAdminAuthApi.rotateSuperAdminRecoveryKey(
          stripSignal(arg),
          { signal: arg?.signal }
        );
      return response;
    } catch (error) {
      return rejectWithValue(
        toRejectedPayload(error, "Failed to rotate recovery key.")
      );
    }
  }
);

export const hydrateSuperAdminAuth = createAsyncThunk(
  "superAdminAuth/hydrateSuperAdminAuth",
  async (_, { rejectWithValue }) => {
    try {
      const token = superAdminAuthApi.getSuperAdminToken();
      const refreshToken = superAdminAuthApi.getSuperAdminRefreshToken();
      const mfaPendingToken = superAdminAuthApi.getSuperAdminMfaToken();
      const superAdmin = superAdminAuthApi.getStoredSuperAdmin();
      return { token, refreshToken, mfaPendingToken, superAdmin };
    } catch (error) {
      return rejectWithValue(
        toRejectedPayload(error, "Failed to hydrate super-admin auth.")
      );
    }
  }
);

/* =========================================================
   SLICE
========================================================= */

const superAdminAuthSlice = createSlice({
  name: "superAdminAuth",
  initialState,

  reducers: {
    setSuperAdmin: (state, action) => {
      const raw = isPlainObject(action.payload) ? action.payload : null;
      const sa = raw ? withDerivedFields(raw) : null;

      applyProfileFields(state, sa);

      if (sa) {
        if (isUsableToken(state.token)) {
          state.authenticated = true;
          state.authStatus = "authenticated";
        } else {
          state.authenticated = false;
          state.authStatus = "unauthenticated";
        }
        try {
          superAdminAuthApi.setStoredSuperAdmin(sa);
        } catch {
          /* ignore */
        }
      } else {
        clearProfileFields(state);
        if (state.authStatus !== "idle") {
          state.authStatus = "unauthenticated";
        }
      }
    },

    updateSuperAdmin: (state, action) => {
      if (!isPlainObject(action.payload)) return;

      const merged = withDerivedFields({
        ...(state.superAdmin || {}),
        ...action.payload,
      });

      applyProfileFields(state, merged);

      try {
        superAdminAuthApi.setStoredSuperAdmin(merged);
      } catch {
        /* ignore */
      }
    },

    setToken: (state, action) => {
      const token =
        typeof action.payload === "string" && action.payload.trim()
          ? action.payload.trim()
          : null;

      state.token = token;

      if (isUsableToken(token)) {
        state.authenticated = true;
        state.authStatus = "authenticated";
        try {
          superAdminAuthApi.setStoredSuperAdminToken(token);
        } catch {
          /* ignore */
        }
      } else {
        state.authenticated = false;
        state.authStatus = "unauthenticated";
        try {
          superAdminAuthApi.setStoredSuperAdminToken(null);
        } catch {
          /* ignore */
        }
      }
    },

    setRefreshToken: (state, action) => {
      const token =
        typeof action.payload === "string" && action.payload.trim()
          ? action.payload.trim()
          : null;

      state.refreshToken = token;
      try {
        superAdminAuthApi.setStoredSuperAdminRefreshToken(token);
      } catch {
        /* ignore */
      }
    },

    setMfaPendingToken: (state, action) => {
      const token =
        typeof action.payload === "string" && action.payload.trim()
          ? action.payload.trim()
          : null;

      state.mfaPendingToken = token;
      try {
        superAdminAuthApi.setStoredSuperAdminMfaToken(token);
      } catch {
        /* ignore */
      }
    },

    setMfaRequired: (state, action) => {
      state.mfaRequired = Boolean(action.payload);
    },

    setMfaSetupRequired: (state, action) => {
      state.mfaSetupRequired = Boolean(action.payload);
    },

    setMfaEnrollment: (state, action) => {
      state.mfaEnrollment = isPlainObject(action.payload)
        ? action.payload
        : null;
    },

    setMfaEnrollmentConfirmed: (state, action) => {
      state.mfaEnrollmentConfirmed = Boolean(action.payload);
    },

    setMustRotateRecoveryKey: (state, action) => {
      state.mustRotateRecoveryKey = Boolean(action.payload);
    },

    setNewRecoveryKey: (state, action) => {
      state.newRecoveryKey =
        typeof action.payload === "string" && action.payload.trim()
          ? action.payload.trim()
          : null;
    },

    clearNewRecoveryKey: (state) => {
      state.newRecoveryKey = null;
    },

    setTokenExpiry: (state, action) => {
      const v = action.payload;
      if (v === undefined || v === null) {
        state.tokenExpiresAt = null;
        return;
      }
      state.tokenExpiresAt =
        typeof v === "number"
          ? v
          : Number.isFinite(Date.parse(v))
          ? Date.parse(v)
          : null;
    },

    setLastLoginAt: (state, action) => {
      const v = action.payload;
      if (v === undefined || v === null) {
        state.lastLoginAt = null;
        return;
      }
      state.lastLoginAt =
        typeof v === "number"
          ? v
          : Number.isFinite(Date.parse(v))
          ? Date.parse(v)
          : null;
    },

    setAuthStatus: (state, action) => {
      const next = action.payload;
      const allowed = ["idle", "pending", "authenticated", "unauthenticated"];
      if (!allowed.includes(next)) return;
      state.authStatus = next;
      /* 🔴 FIX: only claim "authenticated" when the token is
         actually usable. Otherwise leave `authenticated` in a
         consistent state with the token. */
      if (next === "authenticated") {
        state.authenticated = isUsableToken(state.token);
      } else if (next === "unauthenticated" || next === "idle") {
        state.authenticated = false;
      }
    },

    setAuthError: (state, action) => {
      state.error =
        typeof action.payload === "string" && action.payload.trim()
          ? action.payload.trim()
          : null;
    },

    setLastAuthError: (state, action) => {
      state.lastAuthError = isPlainObject(action.payload)
        ? action.payload
        : null;
      if (state.lastAuthError?.message) {
        state.error = String(state.lastAuthError.message);
      }
    },

    clearAuthError: (state) => {
      state.error = null;
    },

    clearLastAuthError: (state) => {
      state.lastAuthError = null;
    },

    clearAuthMessage: (state) => {
      state.message = null;
      state.lastOperation = null;
    },

    hydrateAuth: (state, action) => {
      const p = isPlainObject(action.payload) ? action.payload : {};
      const raw = isPlainObject(p.superAdmin) ? p.superAdmin : null;
      const rawToken =
        typeof p.token === "string" && p.token.trim() ? p.token.trim() : null;
      const token = isUsableToken(rawToken) ? rawToken : null;
      const refreshToken =
        typeof p.refreshToken === "string" && p.refreshToken.trim()
          ? p.refreshToken.trim()
          : null;
      const mfaPendingToken =
        typeof p.mfaPendingToken === "string" && p.mfaPendingToken.trim()
          ? p.mfaPendingToken.trim()
          : null;

      /* 🔴 FIX: only keep the profile when the token is
         usable. A stale profile blob with a dead token was
         previously left visible to `selectSuperAdmin`. */
      const sa = token && raw ? withDerivedFields(raw) : null;

      if (sa) applyProfileFields(state, sa);
      else clearProfileFields(state);

      state.token = token;
      state.refreshToken = refreshToken;
      state.mfaPendingToken = mfaPendingToken;
      state.authenticated = Boolean(token);

      state.tokenExpiresAt =
        typeof p.tokenExpiresAt === "number" ? p.tokenExpiresAt : null;
      state.lastLoginAt =
        typeof p.lastLoginAt === "number" ? p.lastLoginAt : null;

      if (token) state.authStatus = "authenticated";
      else if (raw) state.authStatus = "unauthenticated";
      else state.authStatus = "idle";

      state.loading = false;
      state.error = null;
      state.lastAuthError = null;
      state.hydrated = true;
    },

    logout: (state) => {
      Object.assign(state, initialState);
      state.authStatus = "unauthenticated";
      state.hydrated = true;
    },

    resetAuth: () => ({ ...initialState }),
    clearAuth: () => ({ ...initialState }),
  },

  extraReducers: (builder) => {
    /* ─────────────────────────────────────────────────────
       LOGIN
       ───────────────────────────────────────────────────── */
    builder
      .addCase(loginSuperAdmin.pending, (state) => {
        state.loginLoading = true;
        state.loading = true;
        state.error = null;
        state.lastAuthError = null;
        state.message = null;
      })
      .addCase(loginSuperAdmin.fulfilled, (state, action) => {
        state.loginLoading = false;
        state.loading = false;

        const rawToken = extractToken(action.payload);
        const token = isUsableToken(rawToken) ? rawToken : null;
        const refreshToken = extractRefreshToken(action.payload);
        const raw = extractSuperAdmin(action.payload);
        const tokenExpiresAt = extractTokenExpiry(action.payload);
        const mfaPending = extractMfaPendingToken(action.payload);
        const mfaSetup = extractMfaSetupRequired(action.payload);
        const mfaReq = extractMfaRequired(action.payload);

        if (mfaPending) {
          state.mfaPendingToken = String(mfaPending);
        }
        state.mfaSetupRequired = mfaSetup;
        state.mfaRequired = mfaReq && !mfaSetup;

        state.refreshToken = refreshToken ? String(refreshToken) : null;

        if (token) {
          state.token = token;
          state.authenticated = true;
          state.authStatus = "authenticated";
        } else {
          state.authenticated = false;
          state.authStatus = "unauthenticated";
        }

        if (raw) {
          applyProfileFields(state, withDerivedFields(raw));
        }

        if (tokenExpiresAt) state.tokenExpiresAt = tokenExpiresAt;

        if (token) {
          state.lastLoginAt = Date.now();
          state.message = getResponseMessage(
            action.payload,
            "Logged in successfully."
          );
          state.lastOperation = "LOGIN";
          state.mfaPendingToken = null;
          state.mfaSetupRequired = false;
          state.mfaRequired = false;
        } else if (mfaSetup) {
          state.message = getResponseMessage(
            action.payload,
            "MFA enrollment required."
          );
          state.lastOperation = "LOGIN_MFA_SETUP";
        } else if (mfaReq) {
          state.message = getResponseMessage(
            action.payload,
            "Enter your MFA code."
          );
          state.lastOperation = "LOGIN_MFA_REQUIRED";
        } else {
          state.message = getResponseMessage(
            action.payload,
            "Login response received."
          );
          state.lastOperation = "LOGIN_PARTIAL";
        }
      })
      .addCase(loginSuperAdmin.rejected, (state, action) => {
        state.loginLoading = false;
        state.loading = false;
        const p = action.payload;
        if (isPlainObject(p)) {
          state.lastAuthError = p;
          state.error = p.message || "Failed to login.";
        } else {
          state.lastAuthError = null;
          state.error = String(p || "Failed to login.");
        }
      });

    /* ─────────────────────────────────────────────────────
       RECOVERY LOGIN
       ───────────────────────────────────────────────────── */
    builder
      .addCase(recoveryLoginSuperAdmin.pending, (state) => {
        state.recoveryLoading = true;
        state.loading = true;
        state.error = null;
        state.lastAuthError = null;
        state.message = null;
      })
      .addCase(recoveryLoginSuperAdmin.fulfilled, (state, action) => {
        state.recoveryLoading = false;
        state.loading = false;

        const rawToken = extractToken(action.payload);
        const token = isUsableToken(rawToken) ? rawToken : null;
        const refreshToken = extractRefreshToken(action.payload);
        const raw = extractSuperAdmin(action.payload);
        const mustRotate = extractMustRotate(action.payload);
        const mfaPending = extractMfaPendingToken(action.payload);
        const mfaSetup = extractMfaSetupRequired(action.payload);

        if (mfaPending) state.mfaPendingToken = String(mfaPending);
        state.mfaSetupRequired = mfaSetup;

        state.refreshToken = refreshToken ? String(refreshToken) : null;

        if (token) {
          state.token = token;
          state.authenticated = true;
          state.authStatus = "authenticated";
        } else {
          state.authenticated = false;
          state.authStatus = "unauthenticated";
        }
        if (raw) {
          applyProfileFields(state, withDerivedFields(raw));
        }

        state.mustRotateRecoveryKey = mustRotate;
        state.lastLoginAt = Date.now();
        state.message = getResponseMessage(
          action.payload,
          mustRotate
            ? "Recovery login succeeded. Rotate your recovery key now."
            : "Recovery login succeeded."
        );
        state.lastOperation = "RECOVERY_LOGIN";
      })
      .addCase(recoveryLoginSuperAdmin.rejected, (state, action) => {
        state.recoveryLoading = false;
        state.loading = false;
        const p = action.payload;
        if (isPlainObject(p)) {
          state.lastAuthError = p;
          state.error = p.message || "Failed recovery login.";
        } else {
          state.lastAuthError = null;
          state.error = String(p || "Failed recovery login.");
        }
      });

    /* ─────────────────────────────────────────────────────
       REFRESH
       ───────────────────────────────────────────────────── */
    builder
      .addCase(refreshSuperAdminToken.pending, (state) => {
        state.refreshLoading = true;
        state.loading = true;
        state.error = null;
        state.lastAuthError = null;
      })
      .addCase(refreshSuperAdminToken.fulfilled, (state, action) => {
        state.refreshLoading = false;
        state.loading = false;

        const rawToken = extractToken(action.payload);
        const token = isUsableToken(rawToken) ? rawToken : null;
        const refreshToken = extractRefreshToken(action.payload);
        const tokenExpiresAt = extractTokenExpiry(action.payload);

        if (token) {
          state.token = token;
          state.authenticated = true;
          state.authStatus = "authenticated";
        }
        if (refreshToken) state.refreshToken = refreshToken;
        if (tokenExpiresAt) state.tokenExpiresAt = tokenExpiresAt;

        state.message = getResponseMessage(
          action.payload,
          "Session refreshed."
        );
        state.lastOperation = "REFRESH";
      })
      .addCase(refreshSuperAdminToken.rejected, (state, action) => {
        state.refreshLoading = false;
        state.loading = false;

        const p = action.payload;
        if (isPlainObject(p)) {
          state.lastAuthError = p;
          state.error = p.message || "Failed to refresh super-admin token.";
        } else {
          state.lastAuthError = null;
          state.error = String(
            p || "Failed to refresh super-admin token."
          );
        }

        if (isAuthClearingError(p)) {
          clearProfileFields(state);
          state.token = null;
          state.refreshToken = null;
          state.authenticated = false;
          state.authStatus = "unauthenticated";
          state.tokenExpiresAt = null;
        }
      });

    /* ─────────────────────────────────────────────────────
       MFA ENROLL
       ───────────────────────────────────────────────────── */
    builder
      .addCase(enrollSuperAdminMfa.pending, (state) => {
        state.mfaEnrollLoading = true;
        state.loading = true;
        state.error = null;
        state.lastAuthError = null;
        state.message = null;
      })
      .addCase(enrollSuperAdminMfa.fulfilled, (state, action) => {
        state.mfaEnrollLoading = false;
        state.loading = false;

        const enrollment = extractEnrollment(action.payload);
        if (enrollment) {
          state.mfaEnrollment = enrollment;
        }

        const newPending = extractMfaPendingToken(action.payload);
        if (newPending) {
          state.mfaPendingToken = String(newPending);
        }

        state.message = getResponseMessage(
          action.payload,
          "Scan the QR code with your authenticator app."
        );
        state.lastOperation = "MFA_ENROLL";
      })
      .addCase(enrollSuperAdminMfa.rejected, (state, action) => {
        state.mfaEnrollLoading = false;
        state.loading = false;

        const p = action.payload;
        if (isPlainObject(p)) {
          state.lastAuthError = p;
          state.error = p.message || "Failed to start MFA enrollment.";
        } else {
          state.lastAuthError = null;
          state.error = String(
            p || "Failed to start MFA enrollment."
          );
        }

        /* 🔴 FIX: only the exact `SUPER_ADMIN_MFA_NOT_CONFIGURED`
           code implies "MFA setup required". A bare 403 could
           be a role check, IP allowlist, or step-up auth
           failure — none of which mean MFA isn't configured. */
        if (isPlainObject(p) && p.code === "SUPER_ADMIN_MFA_NOT_CONFIGURED") {
          state.mfaSetupRequired = true;
          state.mfaRequired = false;
        }
      });

    /* ─────────────────────────────────────────────────────
       MFA CONFIRM
       ───────────────────────────────────────────────────── */
    builder
      .addCase(confirmSuperAdminMfa.pending, (state) => {
        state.mfaConfirmLoading = true;
        state.loading = true;
        state.error = null;
        state.lastAuthError = null;
        state.message = null;
      })
      .addCase(confirmSuperAdminMfa.fulfilled, (state, action) => {
        state.mfaConfirmLoading = false;
        state.loading = false;

        const rawToken = extractToken(action.payload);
        const token = isUsableToken(rawToken) ? rawToken : null;
        const refreshToken = extractRefreshToken(action.payload);
        const raw = extractSuperAdmin(action.payload);
        const tokenExpiresAt = extractTokenExpiry(action.payload);

        if (token) {
          state.token = token;
          state.authenticated = true;
          state.authStatus = "authenticated";
        }
        if (refreshToken) state.refreshToken = refreshToken;
        if (raw) {
          applyProfileFields(state, withDerivedFields(raw));
        }
        if (tokenExpiresAt) state.tokenExpiresAt = tokenExpiresAt;

        state.mfaEnrollmentConfirmed = true;
        state.mfaEnrollment = null;
        state.mfaPendingToken = null;
        state.mfaSetupRequired = false;
        state.mfaRequired = false;
        state.lastLoginAt = Date.now();
        state.message = getResponseMessage(
          action.payload,
          "MFA enabled successfully."
        );
        state.lastOperation = "MFA_CONFIRM";
      })
      .addCase(confirmSuperAdminMfa.rejected, (state, action) => {
        state.mfaConfirmLoading = false;
        state.loading = false;

        const p = action.payload;
        if (isPlainObject(p)) {
          state.lastAuthError = p;
          state.error =
            p.message || "Failed to confirm MFA enrollment.";
        } else {
          state.lastAuthError = null;
          state.error = String(
            p || "Failed to confirm MFA enrollment."
          );
        }
      });

    /* ─────────────────────────────────────────────────────
       LOGOUT
       ───────────────────────────────────────────────────── */
    builder
      .addCase(logoutSuperAdmin.pending, (state) => {
        state.logoutLoading = true;
        state.error = null;
      })
      .addCase(logoutSuperAdmin.fulfilled, (state) => {
        state.logoutLoading = false;
        Object.assign(state, initialState);
        state.authStatus = "unauthenticated";
        state.message = "Logged out successfully.";
        state.lastOperation = "LOGOUT";
        state.hydrated = true;
      })
      .addCase(logoutSuperAdmin.rejected, (state, action) => {
        state.logoutLoading = false;
        Object.assign(state, initialState);
        state.authStatus = "unauthenticated";
        state.hydrated = true;

        const p = action.payload;
        const message =
          typeof p === "string" ? p : p?.message || "";
        const silent =
          message === "REQUEST_ABORTED" ||
          message ===
            "Super-admin authentication token is missing. Please login again.";
        /* ✅ FIX: record the failed operation so callers can
           distinguish a failed logout from any other failure. */
        state.lastOperation = "LOGOUT_FAILED";
        state.error = silent ? null : message || "Failed to logout.";
      });

    /* ─────────────────────────────────────────────────────
       ME
       ───────────────────────────────────────────────────── */
    builder
      .addCase(getSuperAdminMe.pending, (state) => {
        state.meLoading = true;
        state.error = null;
      })
      .addCase(getSuperAdminMe.fulfilled, (state, action) => {
        state.meLoading = false;

        const raw = extractSuperAdmin(action.payload);
        if (raw) {
          applyProfileFields(state, withDerivedFields(raw));
        }

        state.message = getResponseMessage(
          action.payload,
          "Profile loaded."
        );
        state.lastOperation = "ME";
      })
      .addCase(getSuperAdminMe.rejected, (state, action) => {
        state.meLoading = false;

        const p = action.payload;
        if (isPlainObject(p)) {
          state.lastAuthError = p;
          state.error =
            p.message || "Failed to load super-admin profile.";
        } else {
          state.lastAuthError = null;
          state.error = String(
            p || "Failed to load super-admin profile."
          );
        }

        if (isAuthClearingError(p)) {
          clearProfileFields(state);
          state.token = null;
          state.refreshToken = null;
          state.authenticated = false;
          state.authStatus = "unauthenticated";
          state.tokenExpiresAt = null;
        }
      });

    /* ─────────────────────────────────────────────────────
       ROTATE RECOVERY KEY
       ───────────────────────────────────────────────────── */
    builder
      .addCase(rotateSuperAdminRecoveryKey.pending, (state) => {
        state.rotateLoading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(rotateSuperAdminRecoveryKey.fulfilled, (state, action) => {
        state.rotateLoading = false;

        const key = extractRecoveryKey(action.payload);
        if (key) state.newRecoveryKey = String(key);

        state.mustRotateRecoveryKey = false;
        state.message = getResponseMessage(
          action.payload,
          "Recovery key rotated. Store it securely now."
        );
        state.lastOperation = "ROTATE_RECOVERY";
      })
      .addCase(rotateSuperAdminRecoveryKey.rejected, (state, action) => {
        state.rotateLoading = false;

        const p = action.payload;
        if (isPlainObject(p)) {
          state.lastAuthError = p;
          state.error = p.message || "Failed to rotate recovery key.";
        } else {
          state.lastAuthError = null;
          state.error = String(
            p || "Failed to rotate recovery key."
          );
        }
      });

    /* ─────────────────────────────────────────────────────
       HYDRATE
       ───────────────────────────────────────────────────── */
    builder.addCase(hydrateSuperAdminAuth.fulfilled, (state, action) => {
      const p = action.payload || {};
      const raw = isPlainObject(p.superAdmin) ? p.superAdmin : null;
      const rawToken = p.token || null;
      const token = isUsableToken(rawToken) ? rawToken : null;
      const refreshToken = p.refreshToken || null;
      const mfaPending = p.mfaPendingToken || null;

      /* 🔴 FIX: only keep the profile when the token is
         usable. A stale profile blob with a dead token
         previously left `superAdmin` visible to the UI even
         though the session was unauthenticated. */
      const sa = token && raw ? withDerivedFields(raw) : null;

      if (sa) applyProfileFields(state, sa);
      else clearProfileFields(state);

      state.token = token;
      state.refreshToken = refreshToken;
      state.mfaPendingToken = mfaPending;
      state.authenticated = Boolean(token);

      if (token) state.authStatus = "authenticated";
      else if (raw) state.authStatus = "unauthenticated";
      else state.authStatus = "idle";

      state.hydrated = true;
      state.lastAuthError = null;
    });
  },
});

/* =========================================================
   ACTIONS
========================================================= */

export const {
  setSuperAdmin,
  updateSuperAdmin,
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
} = superAdminAuthSlice.actions;

/* =========================================================
   AUTH INVALIDATION REGISTRATION
   ---------------------------------------------------------
   Register the invalidation handler with the bridge.
   Without this, a 401 from either API fires
   `notifyAuthInvalidated()` into an empty handler slot.

   The handler:
     1. Purges storage (idempotent; normally already done
        by the API's 401 branch).
     2. Dispatches `logout()` — the synchronous reducer that
        resets state without a network call.

   Registration is idempotent w.r.t. the dispatch
   reference. Re-registering with the same dispatch is a
   no-op so the bridge does not emit its dev replacement
   warning on every boot.
========================================================= */

let _registeredDispatch = null;

export function registerSuperAdminAuthInvalidationHandler(dispatch) {
  if (typeof dispatch !== "function") return;
  if (_registeredDispatch === dispatch) return;
  _registeredDispatch = dispatch;

  setAuthInvalidationHandler(() => {
    /* Defensive purge — the API's 401 path already did
       this, but a future caller might fire the bridge
       without purging. Idempotent. */
    try {
      purgeStoredAuth();
    } catch {
      /* ignore */
    }
    try {
      dispatch(logout());
    } catch {
      /* ignore — the bridge swallows handler errors anyway */
    }
  });
}

/* Compatibility shim: if a global store is present at
   module-load time, auto-register. Explicit registration
   from `store.js` remains the primary, deterministic path.
   The bridge's own header notes it exists to avoid a
   `window.__store` hack — this shim is only a safety net
   for apps that forgot to register. */
try {
  if (
    typeof window !== "undefined" &&
    window.__SJR_STORE__ &&
    typeof window.__SJR_STORE__.dispatch === "function"
  ) {
    registerSuperAdminAuthInvalidationHandler(window.__SJR_STORE__.dispatch);
  }
} catch {
  /* ignore — explicit registration is the primary path */
}

/* =========================================================
   SELECTORS
========================================================= */

export const selectSuperAdmin = (state) =>
  state.superAdminAuth?.superAdmin || null;

export const selectSuperAdminId = (state) =>
  state.superAdminAuth?.superAdminId || null;

export const selectSuperAdminUuid = (state) =>
  state.superAdminAuth?.uuid || null;

export const selectSuperAdminUserId = (state) =>
  state.superAdminAuth?.userId || null;

export const selectSuperAdminEmail = (state) =>
  state.superAdminAuth?.superAdmin?.email || null;

export const selectSuperAdminDisplayName = (state) =>
  deriveDisplayName(state.superAdminAuth?.superAdmin);

export const selectSuperAdminToken = (state) =>
  state.superAdminAuth?.token || null;

export const selectSuperAdminRefreshToken = (state) =>
  state.superAdminAuth?.refreshToken || null;

export const selectIsSuperAdminAuthenticated = (state) =>
  Boolean(state.superAdminAuth?.authenticated);

export const selectSuperAdminAuthStatus = (state) =>
  state.superAdminAuth?.authStatus || "idle";

export const selectIsSuperAdminAuthIdle = (state) =>
  state.superAdminAuth?.authStatus === "idle";

export const selectIsSuperAdminAuthPending = (state) =>
  state.superAdminAuth?.authStatus === "pending";

export const selectIsSuperAdminAuthUnauthenticated = (state) =>
  state.superAdminAuth?.authStatus === "unauthenticated";

export const selectIsFullyAuthenticatedSuperAdmin = (state) => {
  const s = state.superAdminAuth || {};
  return Boolean(
    isUsableToken(s.token) &&
      s.superAdmin &&
      s.authStatus === "authenticated"
  );
};

export const selectSuperAdminHydrated = (state) =>
  Boolean(state.superAdminAuth?.hydrated);

export const selectCanManageSuperAdmins = (state) =>
  Boolean(state.superAdminAuth?.canManageSuperAdmins);

export const selectSuperAdminMfaEnabled = (state) =>
  Boolean(state.superAdminAuth?.mfaEnabled);

export const selectSuperAdminIpAllowlist = (state) =>
  Array.isArray(state.superAdminAuth?.ipAllowlist)
    ? state.superAdminAuth.ipAllowlist
    : null;

export const selectMfaRequired = (state) =>
  Boolean(state.superAdminAuth?.mfaRequired);

export const selectMfaSetupRequired = (state) =>
  Boolean(state.superAdminAuth?.mfaSetupRequired);

export const selectMfaPendingToken = (state) =>
  state.superAdminAuth?.mfaPendingToken || null;

export const selectMfaEnrollment = (state) =>
  state.superAdminAuth?.mfaEnrollment || null;

export const selectMfaEnrollmentConfirmed = (state) =>
  Boolean(state.superAdminAuth?.mfaEnrollmentConfirmed);

export const selectMfaEnrollmentUrl = (state) => {
  const e = state.superAdminAuth?.mfaEnrollment;
  return e && typeof e.otpauth_url === "string" ? e.otpauth_url : null;
};

export const selectMfaEnrollmentSecret = (state) => {
  const e = state.superAdminAuth?.mfaEnrollment;
  return e && typeof e.secret === "string" ? e.secret : null;
};

export const selectMustRotateRecoveryKey = (state) =>
  Boolean(state.superAdminAuth?.mustRotateRecoveryKey);

export const selectNewRecoveryKey = (state) =>
  state.superAdminAuth?.newRecoveryKey || null;

/* 🔴 FIX: use `??` not `||` so an epoch 0 sentinel survives. */
export const selectSuperAdminTokenExpiresAt = (state) =>
  state.superAdminAuth?.tokenExpiresAt ?? null;

export const selectSuperAdminLastLoginAt = (state) =>
  state.superAdminAuth?.lastLoginAt ?? null;

export const selectIsSuperAdminTokenExpired = (state) => {
  const expiry = state.superAdminAuth?.tokenExpiresAt;
  if (!expiry || typeof expiry !== "number") return false;
  return Date.now() >= expiry;
};

export const selectSuperAdminAuthLoading = (state) =>
  Boolean(state.superAdminAuth?.loading);

export const selectSuperAdminAuthError = (state) =>
  state.superAdminAuth?.error || null;

export const selectSuperAdminAuthMessage = (state) =>
  state.superAdminAuth?.message || null;

export const selectSuperAdminLastOperation = (state) =>
  state.superAdminAuth?.lastOperation || null;

export const selectLastAuthError = (state) =>
  isPlainObject(state.superAdminAuth?.lastAuthError)
    ? state.superAdminAuth.lastAuthError
    : null;

export const selectLastAuthErrorCode = (state) => {
  const e = state.superAdminAuth?.lastAuthError;
  return isPlainObject(e) && typeof e.code === "string" ? e.code : null;
};

/* NOTE: `selectLastEnrollError` is a back-compat alias of
   `selectLastAuthError`. It reflects the most recent rejected
   thunk of ANY kind, not just enroll. Prefer
   `selectLastAuthErrorCode()` + a scope check when you need
   enroll-specific errors. */
export const selectLastEnrollError = selectLastAuthError;

export const selectSuperAdminLoginLoading = (state) =>
  Boolean(state.superAdminAuth?.loginLoading);

export const selectSuperAdminRecoveryLoading = (state) =>
  Boolean(state.superAdminAuth?.recoveryLoading);

export const selectSuperAdminRefreshLoading = (state) =>
  Boolean(state.superAdminAuth?.refreshLoading);

export const selectMfaEnrollLoading = (state) =>
  Boolean(state.superAdminAuth?.mfaEnrollLoading);

export const selectMfaConfirmLoading = (state) =>
  Boolean(state.superAdminAuth?.mfaConfirmLoading);

export const selectSuperAdminLogoutLoading = (state) =>
  Boolean(state.superAdminAuth?.logoutLoading);

export const selectSuperAdminMeLoading = (state) =>
  Boolean(state.superAdminAuth?.meLoading);

export const selectRotateRecoveryKeyLoading = (state) =>
  Boolean(state.superAdminAuth?.rotateLoading);

export const selectSuperAdminAuthSnapshot = (state) => {
  const s = state.superAdminAuth || {};
  return {
    superAdmin: s.superAdmin || null,
    superAdminId: s.superAdminId || null,
    uuid: s.uuid || null,
    userId: s.userId || null,
    token: s.token || null,
    refreshToken: s.refreshToken || null,
    authenticated: Boolean(s.authenticated),
    authStatus: s.authStatus || "idle",
    canManageSuperAdmins: Boolean(s.canManageSuperAdmins),
    mfaEnabled: Boolean(s.mfaEnabled),
    ipAllowlist: Array.isArray(s.ipAllowlist) ? [...s.ipAllowlist] : null,
    mfaRequired: Boolean(s.mfaRequired),
    mfaSetupRequired: Boolean(s.mfaSetupRequired),
    mfaPendingToken: s.mfaPendingToken || null,
    mfaEnrollment: s.mfaEnrollment || null,
    mfaEnrollmentConfirmed: Boolean(s.mfaEnrollmentConfirmed),
    mustRotateRecoveryKey: Boolean(s.mustRotateRecoveryKey),
    tokenExpiresAt: s.tokenExpiresAt ?? null,
    lastLoginAt: s.lastLoginAt ?? null,
    loading: Boolean(s.loading),
    error: s.error || null,
    lastAuthError: s.lastAuthError || null,
    message: s.message || null,
    hydrated: Boolean(s.hydrated),
  };
};

export const selectIsSuperAdminReady = (state) => {
  const s = state.superAdminAuth || {};
  if (!isUsableToken(s.token)) return false;
  if (s.mfaRequired) return false;
  if (s.mfaSetupRequired) return false;
  return Boolean(s.authenticated && s.authStatus === "authenticated");
};

export default superAdminAuthSlice.reducer;