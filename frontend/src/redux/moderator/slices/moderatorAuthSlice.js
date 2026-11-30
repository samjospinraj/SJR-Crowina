"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR AUTH SLICE

   FILE:
   src/redux/slices/moderatorAuthSlice.js

   MIRRORS sellerAuthSlice.js
   ---------------------------------------------------------
   Same state shape (moderator/token/authenticated/status),
   same thunk pattern, same error normalization, same
   selector convention. Consumes moderatorAuthApi.js.

   FIXES (this revision)
   ---------------------------------------------------------
   • extractToken now reads data.access_token (snake_case)
     in addition to data.token / data.accessToken. Prior
     revision only read camelCase, so after login
     state.token stayed null and state.authenticated stayed
     false — the UI logged the user in but every selector
     behaved as if they were anonymous.
   • extractRefreshToken now reads data.refresh_token.
   • extractTokenExpiry now converts the backend's
     expires_in (a delta in seconds) into an absolute
     Date.now() + expires_in * 1000 timestamp. It still
     honours explicit expires_at / tokenExpiresAt fields if
     the backend ever adds them. Prior revision only read
     absolute fields, so tokenExpiresAt stayed null and
     selectIsModeratorTokenExpired always returned false.
   • lastLoginAt after login now prefers the server's
     last_login_at from the moderator payload over
     Date.now(), matching what the backend actually stored.
   • The silent-error check in logoutModerator.rejected
     now reads both a plain string payload and an
     { message, code } object payload, and tolerates the
     MODERATOR_TOKEN_MISSING code even if the message text
     changes. Prior revision compared against a message
     literal.
   • Thunk rejections now carry { message, code } so the
     reducer can distinguish a "silent" case without
     matching message strings. Reducers accept both string
     and object payloads for backward compatibility.
   • Dead hydrateAuth reducer action documented. It is kept
     for callers who dispatch it manually; the hydrating
     thunk's extraReducer is the canonical path.
========================================================= */

import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import moderatorAuthApi from "../../../api/moderator/moderatorAuthApi";

/* =========================================================
   INITIAL STATE
========================================================= */

const initialState = {
  moderator: null,
  moderatorId: null,
  userId: null,
  token: null,
  refreshToken: null,
  authenticated: false,
  authStatus: "idle", // idle | pending | authenticated | unauthenticated
  permissions: [],
  assignedCategoryIds: null,
  tokenExpiresAt: null,
  lastLoginAt: null,
  loading: false,
  error: null,
  loginLoading: false,
  refreshLoading: false,
  logoutLoading: false,
  meLoading: false,
  message: null,
  lastOperation: null,
  hydrated: false,
};

/* =========================================================
   HELPERS
========================================================= */

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

const pickModeratorId = (moderator) => {
  if (!isPlainObject(moderator)) return null;
  const id =
    moderator.id ??
    moderator.moderatorId ??
    moderator.moderator_id ??
    moderator.uuid ??
    null;
  return id === undefined || id === null ? null : String(id);
};

const pickUserId = (moderator) => {
  if (!isPlainObject(moderator)) return null;
  const id = moderator.userId ?? moderator.user_id ?? null;
  return id === undefined || id === null ? null : String(id);
};

const pickPermissions = (moderator) => {
  if (!isPlainObject(moderator)) return [];
  const raw = moderator.permissions;
  if (!Array.isArray(raw)) return [];
  return raw.filter((p) => typeof p === "string");
};

const pickAssignedCategoryIds = (moderator) => {
  if (!isPlainObject(moderator)) return null;
  const raw =
    moderator.assignedCategoryIds ??
    moderator.assigned_category_ids ??
    null;
  if (raw === null || raw === undefined) return null;
  if (!Array.isArray(raw)) return null;
  return raw
    .map((v) => Number(v))
    .filter((v) => Number.isInteger(v));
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

const deriveModeratorName = (moderator) => {
  if (!isPlainObject(moderator)) return "";
  return firstNonEmpty(
    moderator.name,
    moderator.fullName,
    moderator.full_name,
    moderator.displayName,
    moderator.display_name
  );
};

const withDerivedFields = (moderator) => {
  if (!isPlainObject(moderator)) return null;
  const name = deriveModeratorName(moderator);
  return {
    ...moderator,
    ...(name ? { displayName: name } : {}),
  };
};

/* =========================================================
   RESPONSE SHAPE

   Backend login/refresh return the raw envelope directly:
     {
       success: true,
       moderator: {...},
       access_token: "...",      <-- snake_case
       refresh_token: "...",     <-- snake_case
       expires_in: 1800,         <-- delta in seconds
       refresh_expires_in: 604800,
       ...
     }

   Earlier versions of these helpers assumed a
   `{ data: {...} }` wrapper. Some callers may still receive
   that shape from a proxy or a different service, so the
   helpers accept BOTH.
========================================================= */

const getResponseData = (response) => {
  if (!response || typeof response !== "object") return null;

  // Prefer an explicit `data` wrapper if present.
  if (response.data !== undefined && response.data !== null) {
    // Guard against double-wrap { data: { data: {...} } }
    if (
      isPlainObject(response.data.data) &&
      response.data.token === undefined &&
      response.data.access_token === undefined &&
      response.data.moderator === undefined
    ) {
      return response.data.data;
    }
    return response.data;
  }
  return response;
};

const extractToken = (response) => {
  const data = getResponseData(response);
  if (!data) return null;
  return (
    data.access_token ||
    data.accessToken ||
    data.token ||
    null
  );
};

const extractRefreshToken = (response) => {
  const data = getResponseData(response);
  if (!data) return null;
  return (
    data.refresh_token ||
    data.refreshToken ||
    null
  );
};

const extractModerator = (response) => {
  const data = getResponseData(response);
  if (!data) return null;
  return (
    data.moderator ||
    data.user ||
    data.moderatorInfo ||
    null
  );
};

const extractTokenExpiry = (response) => {
  const data = getResponseData(response);
  if (!data) return null;

  // Explicit absolute timestamp if the backend ever adds it.
  const absolute =
    data.tokenExpiresAt ??
    data.token_expires_at ??
    data.expiresAt ??
    data.expires_at ??
    data.exp ??
    null;

  if (absolute !== null && absolute !== undefined) {
    if (typeof absolute === "number" && Number.isFinite(absolute)) {
      return absolute < 1e12 ? absolute * 1000 : absolute;
    }
    if (typeof absolute === "string") {
      const ms = Date.parse(absolute);
      if (Number.isFinite(ms)) return ms;
    }
  }

  // Backend's actual field: expires_in (delta in seconds).
  const deltaSeconds =
    data.expires_in ??
    data.expiresIn ??
    null;

  if (typeof deltaSeconds === "number" && Number.isFinite(deltaSeconds) && deltaSeconds > 0) {
    return Date.now() + deltaSeconds * 1000;
  }

  return null;
};

const extractServerLastLoginAt = (response) => {
  const data = getResponseData(response);
  if (!data) return null;

  const raw =
    data.last_login_at ??
    data.lastLoginAt ??
    (isPlainObject(data.moderator) ? data.moderator.last_login_at : null) ??
    (isPlainObject(data.moderator) ? data.moderator.lastLoginAt : null) ??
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

/* =========================================================
   ERROR HELPERS
========================================================= */

/**
 * Normalize a caught error into { message, code } so the
 * thunk can rejectWithValue with a stable, code-bearing
 * object while keeping backward compatibility.
 */
const toRejection = (error, fallbackMessage = "Something went wrong.") => {
  const message = (() => {
    if (!error) return fallbackMessage;
    if (error.name === "AbortError" || error.code === "REQUEST_ABORTED") {
      return "REQUEST_ABORTED";
    }
    return (
      error?.response?.message ||
      error?.response?.error ||
      error?.response?.errors?.[0]?.message ||
      error?.message ||
      fallbackMessage
    );
  })();

  return {
    message,
    code: typeof error?.code === "string" ? error.code : null,
    status: typeof error?.status === "number" ? error.status : null,
  };
};

/**
 * Read a rejection payload whether it is a string (legacy
 * shape) or a { message, code } object (this revision).
 */
const rejectionMessage = (payload, fallback) => {
  if (typeof payload === "string") return payload;
  if (isPlainObject(payload) && typeof payload.message === "string") {
    return payload.message;
  }
  return fallback;
};

const rejectionCode = (payload) => {
  if (isPlainObject(payload) && typeof payload.code === "string") {
    return payload.code;
  }
  return null;
};

const getResponseMessage = (response, fallback) => {
  const data = getResponseData(response);
  return (
    response?.message ||
    (isPlainObject(data) && data.message) ||
    fallback
  );
};

const stripSignal = (arg) => {
  if (!isPlainObject(arg)) return {};
  const { signal, ...rest } = arg;
  return rest;
};

/* =========================================================
   THUNKS
========================================================= */

export const loginModerator = createAsyncThunk(
  "moderatorAuth/loginModerator",
  async (arg, { rejectWithValue }) => {
    try {
      if (!isPlainObject(arg)) {
        return rejectWithValue({
          message: "loginModerator requires a payload object.",
          code: "INVALID_ARGUMENT",
        });
      }
      const response = await moderatorAuthApi.loginModerator(
        stripSignal(arg),
        {
          signal: arg.signal,
          persist: arg.persist,
          sessionOnly: arg.sessionOnly,
        }
      );
      return response;
    } catch (error) {
      return rejectWithValue(toRejection(error, "Failed to login."));
    }
  }
);

export const refreshModeratorToken = createAsyncThunk(
  "moderatorAuth/refreshModeratorToken",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const response = await moderatorAuthApi.refreshModeratorToken(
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
        toRejection(error, "Failed to refresh moderator token.")
      );
    }
  }
);

export const logoutModerator = createAsyncThunk(
  "moderatorAuth/logoutModerator",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const response = await moderatorAuthApi.logoutModerator(
        stripSignal(arg),
        { signal: arg?.signal }
      );
      return response;
    } catch (error) {
      return rejectWithValue(toRejection(error, "Failed to logout."));
    }
  }
);

export const getModeratorMe = createAsyncThunk(
  "moderatorAuth/getModeratorMe",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const response = await moderatorAuthApi.getModeratorMe(
        stripSignal(arg),
        { signal: arg?.signal }
      );
      return response;
    } catch (error) {
      return rejectWithValue(
        toRejection(error, "Failed to load moderator profile.")
      );
    }
  }
);

export const hydrateModeratorAuth = createAsyncThunk(
  "moderatorAuth/hydrateModeratorAuth",
  async (_, { rejectWithValue }) => {
    try {
      const token = moderatorAuthApi.getModeratorToken();
      const refreshToken = moderatorAuthApi.getModeratorRefreshToken();
      const moderator = moderatorAuthApi.getStoredModerator();
      return { token, refreshToken, moderator };
    } catch (error) {
      return rejectWithValue(
        toRejection(error, "Failed to hydrate moderator auth.")
      );
    }
  }
);

/* =========================================================
   SLICE
========================================================= */

const moderatorAuthSlice = createSlice({
  name: "moderatorAuth",
  initialState,

  reducers: {
    setModerator: (state, action) => {
      const raw = isPlainObject(action.payload) ? action.payload : null;
      const moderator = raw ? withDerivedFields(raw) : null;

      state.moderator = moderator;
      state.moderatorId = pickModeratorId(moderator);
      state.userId = pickUserId(moderator);
      state.permissions = pickPermissions(moderator);
      state.assignedCategoryIds = pickAssignedCategoryIds(moderator);

      if (moderator) {
        if (state.token) {
          state.authenticated = true;
          state.authStatus = "authenticated";
        } else if (state.authStatus === "idle") {
          state.authStatus = "pending";
        }
      } else {
        state.authenticated = false;
        state.moderatorId = null;
        state.userId = null;
        state.permissions = [];
        state.assignedCategoryIds = null;
        if (state.authStatus !== "idle") {
          state.authStatus = "unauthenticated";
        }
      }
    },

    updateModerator: (state, action) => {
      if (!isPlainObject(action.payload)) return;

      const merged = withDerivedFields({
        ...(state.moderator || {}),
        ...action.payload,
      });

      state.moderator = merged;
      state.moderatorId = pickModeratorId(merged);
      state.userId = pickUserId(merged);
      state.permissions = pickPermissions(merged);
      state.assignedCategoryIds = pickAssignedCategoryIds(merged);

      try {
        moderatorAuthApi.setStoredModerator(merged);
      } catch {
        /* ignore */
      }
    },

    setModeratorId: (state, action) => {
      const v = action.payload;
      state.moderatorId =
        v === undefined || v === null || String(v).trim() === ""
          ? null
          : String(v).trim();
    },

    setToken: (state, action) => {
      const token =
        typeof action.payload === "string" && action.payload.trim()
          ? action.payload.trim()
          : null;

      state.token = token;

      if (token) {
        state.authenticated = true;
        state.authStatus = "authenticated";

        try {
          moderatorAuthApi.setStoredModeratorToken(token);
        } catch {
          /* ignore */
        }
      } else {
        state.authenticated = false;
        state.authStatus = state.moderator ? "pending" : "unauthenticated";

        try {
          moderatorAuthApi.setStoredModeratorToken(null);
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
        moderatorAuthApi.setStoredModeratorRefreshToken(token);
      } catch {
        /* ignore */
      }
    },

    setPermissions: (state, action) => {
      const raw = action.payload;
      state.permissions = Array.isArray(raw)
        ? raw.filter((p) => typeof p === "string")
        : [];
    },

    setAssignedCategoryIds: (state, action) => {
      const raw = action.payload;
      state.assignedCategoryIds = Array.isArray(raw)
        ? raw
            .map((v) => Number(v))
            .filter((v) => Number.isInteger(v))
        : null;
    },

    setTokenExpiry: (state, action) => {
      const value = action.payload;
      if (value === undefined || value === null) {
        state.tokenExpiresAt = null;
        return;
      }
      state.tokenExpiresAt =
        typeof value === "number"
          ? value
          : Number.isFinite(Date.parse(value))
          ? Date.parse(value)
          : null;
    },

    setLastLoginAt: (state, action) => {
      const value = action.payload;
      if (value === undefined || value === null) {
        state.lastLoginAt = null;
        return;
      }
      state.lastLoginAt =
        typeof value === "number"
          ? value
          : Number.isFinite(Date.parse(value))
          ? Date.parse(value)
          : null;
    },

    setModeratorAndToken: (state, action) => {
      const payload = isPlainObject(action.payload) ? action.payload : {};
      const raw = isPlainObject(payload.moderator) ? payload.moderator : null;
      const moderator = raw ? withDerivedFields(raw) : null;
      const token =
        typeof payload.token === "string" && payload.token.trim()
          ? payload.token.trim()
          : null;
      const refreshToken =
        typeof payload.refreshToken === "string" && payload.refreshToken.trim()
          ? payload.refreshToken.trim()
          : null;

      state.moderator = moderator;
      state.moderatorId = pickModeratorId(moderator);
      state.userId = pickUserId(moderator);
      state.permissions = pickPermissions(moderator);
      state.assignedCategoryIds = pickAssignedCategoryIds(moderator);
      state.token = token;
      state.refreshToken = refreshToken;
      state.authenticated = Boolean(token);

      if (token) {
        state.authStatus = "authenticated";
      } else if (moderator) {
        state.authStatus = "pending";
      } else {
        state.authStatus = "unauthenticated";
      }

      if (payload.tokenExpiresAt !== undefined) {
        const v = payload.tokenExpiresAt;
        state.tokenExpiresAt =
          typeof v === "number"
            ? v
            : Number.isFinite(Date.parse(v))
            ? Date.parse(v)
            : null;
      }
      if (payload.lastLoginAt !== undefined) {
        const v = payload.lastLoginAt;
        state.lastLoginAt =
          typeof v === "number"
            ? v
            : Number.isFinite(Date.parse(v))
            ? Date.parse(v)
            : null;
      }

      try {
        moderatorAuthApi.setStoredModeratorToken(token);
        if (refreshToken) {
          moderatorAuthApi.setStoredModeratorRefreshToken(refreshToken);
        }
        if (moderator) moderatorAuthApi.setStoredModerator(moderator);
      } catch {
        /* ignore */
      }
    },

    setAuthStatus: (state, action) => {
      const next = action.payload;
      const allowed = ["idle", "pending", "authenticated", "unauthenticated"];
      if (!allowed.includes(next)) return;
      state.authStatus = next;
      if (next === "authenticated") state.authenticated = true;
      else if (next === "unauthenticated" || next === "idle")
        state.authenticated = false;
    },

    setAuthLoading: (state, action) => {
      state.loading = Boolean(action.payload);
    },

    setAuthError: (state, action) => {
      state.error =
        typeof action.payload === "string" && action.payload.trim()
          ? action.payload.trim()
          : null;
    },

    clearAuthError: (state) => {
      state.error = null;
    },

    clearAuthMessage: (state) => {
      state.message = null;
      state.lastOperation = null;
    },

    /* Idempotent hydration — safe to dispatch on every boot. */
    hydrateAuth: (state, action) => {
      const payload = isPlainObject(action.payload) ? action.payload : {};
      const raw = isPlainObject(payload.moderator) ? payload.moderator : null;
      const moderator = raw ? withDerivedFields(raw) : null;
      const token =
        typeof payload.token === "string" && payload.token.trim()
          ? payload.token.trim()
          : null;
      const refreshToken =
        typeof payload.refreshToken === "string" && payload.refreshToken.trim()
          ? payload.refreshToken.trim()
          : null;

      state.moderator = moderator;
      state.moderatorId = pickModeratorId(moderator);
      state.userId = pickUserId(moderator);
      state.permissions = pickPermissions(moderator);
      state.assignedCategoryIds = pickAssignedCategoryIds(moderator);
      state.token = token;
      state.refreshToken = refreshToken;
      state.authenticated = Boolean(token);

      state.tokenExpiresAt =
        typeof payload.tokenExpiresAt === "number"
          ? payload.tokenExpiresAt
          : null;
      state.lastLoginAt =
        typeof payload.lastLoginAt === "number" ? payload.lastLoginAt : null;

      if (token) state.authStatus = "authenticated";
      else if (moderator) state.authStatus = "pending";
      else state.authStatus = "idle";

      state.loading = false;
      state.error = null;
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
      .addCase(loginModerator.pending, (state) => {
        state.loginLoading = true;
        state.loading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(loginModerator.fulfilled, (state, action) => {
        state.loginLoading = false;
        state.loading = false;

        const token = extractToken(action.payload);
        const refreshToken = extractRefreshToken(action.payload);
        const raw = extractModerator(action.payload);
        const tokenExpiresAt = extractTokenExpiry(action.payload);
        const serverLastLoginAt = extractServerLastLoginAt(action.payload);

        if (token) {
          state.token = token;
          state.authenticated = true;
          state.authStatus = "authenticated";
        }
        if (refreshToken) {
          state.refreshToken = refreshToken;
        }
        if (raw) {
          const moderator = withDerivedFields(raw);
          state.moderator = moderator;
          state.moderatorId = pickModeratorId(moderator);
          state.userId = pickUserId(moderator);
          state.permissions = pickPermissions(moderator);
          state.assignedCategoryIds = pickAssignedCategoryIds(moderator);
        }
        if (tokenExpiresAt) {
          state.tokenExpiresAt = tokenExpiresAt;
        }

        state.lastLoginAt = serverLastLoginAt || Date.now();
        state.message = getResponseMessage(
          action.payload,
          "Logged in successfully."
        );
        state.lastOperation = "LOGIN";
      })
      .addCase(loginModerator.rejected, (state, action) => {
        state.loginLoading = false;
        state.loading = false;
        state.error = rejectionMessage(action.payload, "Failed to login.");
      });

    /* ─────────────────────────────────────────────────────
       REFRESH
       ───────────────────────────────────────────────────── */
    builder
      .addCase(refreshModeratorToken.pending, (state) => {
        state.refreshLoading = true;
        state.loading = true;
        state.error = null;
      })
      .addCase(refreshModeratorToken.fulfilled, (state, action) => {
        state.refreshLoading = false;
        state.loading = false;

        const token = extractToken(action.payload);
        const refreshToken = extractRefreshToken(action.payload);
        const tokenExpiresAt = extractTokenExpiry(action.payload);

        if (token) {
          state.token = token;
          state.authenticated = true;
          state.authStatus = "authenticated";
        }
        if (refreshToken) {
          state.refreshToken = refreshToken;
        }
        if (tokenExpiresAt) {
          state.tokenExpiresAt = tokenExpiresAt;
        }

        state.message = getResponseMessage(
          action.payload,
          "Session refreshed."
        );
        state.lastOperation = "REFRESH";
      })
      .addCase(refreshModeratorToken.rejected, (state, action) => {
        state.refreshLoading = false;
        state.loading = false;
        state.error = rejectionMessage(
          action.payload,
          "Failed to refresh moderator token."
        );

        state.moderator = null;
        state.moderatorId = null;
        state.userId = null;
        state.token = null;
        state.refreshToken = null;
        state.authenticated = false;
        state.authStatus = "unauthenticated";
        state.permissions = [];
        state.assignedCategoryIds = null;
        state.tokenExpiresAt = null;
      });

    /* ─────────────────────────────────────────────────────
       LOGOUT
       ───────────────────────────────────────────────────── */
    builder
      .addCase(logoutModerator.pending, (state) => {
        state.logoutLoading = true;
        state.error = null;
      })
      .addCase(logoutModerator.fulfilled, (state) => {
        state.logoutLoading = false;
        state.moderator = null;
        state.moderatorId = null;
        state.userId = null;
        state.token = null;
        state.refreshToken = null;
        state.authenticated = false;
        state.authStatus = "unauthenticated";
        state.permissions = [];
        state.assignedCategoryIds = null;
        state.tokenExpiresAt = null;
        state.lastLoginAt = null;
        state.loading = false;
        state.error = null;
        state.message = "Logged out successfully.";
        state.lastOperation = "LOGOUT";
      })
      .addCase(logoutModerator.rejected, (state, action) => {
        state.logoutLoading = false;
        state.moderator = null;
        state.moderatorId = null;
        state.userId = null;
        state.token = null;
        state.refreshToken = null;
        state.authenticated = false;
        state.authStatus = "unauthenticated";
        state.permissions = [];
        state.assignedCategoryIds = null;
        state.tokenExpiresAt = null;
        state.lastLoginAt = null;
        state.loading = false;

        const p = action.payload;
        const code = rejectionCode(p);
        const message = rejectionMessage(p, "Failed to logout.");

        // FIX: silent when aborted, or when the token was
        // already gone — checked by code first, message
        // second, so a wording change cannot regress this.
        const isSilent =
          code === "MODERATOR_TOKEN_MISSING" ||
          code === "REQUEST_ABORTED" ||
          message === "REQUEST_ABORTED";

        state.error = isSilent ? null : message;
      });

    /* ─────────────────────────────────────────────────────
       ME
       ───────────────────────────────────────────────────── */
    builder
      .addCase(getModeratorMe.pending, (state) => {
        state.meLoading = true;
        state.error = null;
      })
      .addCase(getModeratorMe.fulfilled, (state, action) => {
        state.meLoading = false;

        const raw = extractModerator(action.payload);
        if (raw) {
          const moderator = withDerivedFields(raw);
          state.moderator = moderator;
          state.moderatorId = pickModeratorId(moderator);
          state.userId = pickUserId(moderator);
          state.permissions = pickPermissions(moderator);
          state.assignedCategoryIds = pickAssignedCategoryIds(moderator);
        }

        state.message = getResponseMessage(
          action.payload,
          "Profile loaded."
        );
        state.lastOperation = "ME";
      })
      .addCase(getModeratorMe.rejected, (state, action) => {
        state.meLoading = false;
        state.error = rejectionMessage(
          action.payload,
          "Failed to load moderator profile."
        );

        state.moderator = null;
        state.moderatorId = null;
        state.userId = null;
        state.token = null;
        state.authenticated = false;
        state.authStatus = "unauthenticated";
        state.permissions = [];
        state.assignedCategoryIds = null;
      });

    /* ─────────────────────────────────────────────────────
       HYDRATE
       ───────────────────────────────────────────────────── */
    builder.addCase(hydrateModeratorAuth.fulfilled, (state, action) => {
      const token = action.payload?.token || null;
      const refreshToken = action.payload?.refreshToken || null;
      const raw = isPlainObject(action.payload?.moderator)
        ? action.payload.moderator
        : null;
      const moderator = raw ? withDerivedFields(raw) : null;

      state.moderator = moderator;
      state.moderatorId = pickModeratorId(moderator);
      state.userId = pickUserId(moderator);
      state.permissions = pickPermissions(moderator);
      state.assignedCategoryIds = pickAssignedCategoryIds(moderator);
      state.token = token;
      state.refreshToken = refreshToken;
      state.authenticated = Boolean(token);

      if (token) {
        state.authStatus = "authenticated";
      } else if (moderator) {
        state.authStatus = "pending";
      } else {
        state.authStatus = "idle";
      }

      state.hydrated = true;
    });
  },
});

/* =========================================================
   ACTIONS
========================================================= */

export const {
  setModerator,
  updateModerator,
  setModeratorId,
  setToken,
  setRefreshToken,
  setPermissions,
  setAssignedCategoryIds,
  setTokenExpiry,
  setLastLoginAt,
  setModeratorAndToken,
  setAuthStatus,
  setAuthLoading,
  setAuthError,
  clearAuthError,
  clearAuthMessage,
  hydrateAuth,
  logout,
  resetAuth,
  clearAuth,
} = moderatorAuthSlice.actions;

/* =========================================================
   SELECTORS
========================================================= */

export const selectModerator = (state) =>
  state.moderatorAuth?.moderator || null;

export const selectModeratorId = (state) =>
  state.moderatorAuth?.moderatorId || null;

export const selectModeratorUserId = (state) =>
  state.moderatorAuth?.userId || null;

export const selectModeratorToken = (state) =>
  state.moderatorAuth?.token || null;

export const selectModeratorRefreshToken = (state) =>
  state.moderatorAuth?.refreshToken || null;

export const selectIsModeratorAuthenticated = (state) =>
  Boolean(state.moderatorAuth?.authenticated);

export const selectModeratorAuthStatus = (state) =>
  state.moderatorAuth?.authStatus || "idle";

export const selectIsModeratorAuthIdle = (state) =>
  state.moderatorAuth?.authStatus === "idle";

export const selectIsModeratorAuthPending = (state) =>
  state.moderatorAuth?.authStatus === "pending";

export const selectIsModeratorAuthUnauthenticated = (state) =>
  state.moderatorAuth?.authStatus === "unauthenticated";

export const selectIsFullyAuthenticatedModerator = (state) => {
  const slice = state.moderatorAuth || {};
  return Boolean(
    slice.token &&
      slice.moderator &&
      slice.authStatus === "authenticated"
  );
};

export const selectModeratorHydrated = (state) =>
  Boolean(state.moderatorAuth?.hydrated);

export const selectModeratorPermissions = (state) =>
  Array.isArray(state.moderatorAuth?.permissions)
    ? state.moderatorAuth.permissions
    : [];

export const selectModeratorHasPermission = (state, permission) => {
  if (typeof permission !== "string") return false;
  return selectModeratorPermissions(state).includes(permission);
};

export const selectModeratorAssignedCategoryIds = (state) =>
  Array.isArray(state.moderatorAuth?.assignedCategoryIds)
    ? state.moderatorAuth.assignedCategoryIds
    : null;

export const selectModeratorCanAccessCategory = (state, categoryId) => {
  const ids = selectModeratorAssignedCategoryIds(state);
  if (ids === null) return true; // unrestricted
  const id = Number(categoryId);
  if (!Number.isInteger(id)) return false;
  return ids.includes(id);
};

export const selectModeratorEmail = (state) =>
  state.moderatorAuth?.moderator?.email || null;

export const selectModeratorPhone = (state) =>
  state.moderatorAuth?.moderator?.phone || null;

export const selectModeratorDisplayName = (state) =>
  deriveModeratorName(state.moderatorAuth?.moderator);

export const selectModeratorName = selectModeratorDisplayName;

export const selectModeratorTokenExpiresAt = (state) =>
  state.moderatorAuth?.tokenExpiresAt || null;

export const selectModeratorLastLoginAt = (state) =>
  state.moderatorAuth?.lastLoginAt || null;

export const selectIsModeratorTokenExpired = (state) => {
  const expiry = state.moderatorAuth?.tokenExpiresAt;
  if (!expiry || typeof expiry !== "number") return false;
  return Date.now() >= expiry;
};

export const selectModeratorAuthLoading = (state) =>
  Boolean(state.moderatorAuth?.loading);

export const selectModeratorAuthError = (state) =>
  state.moderatorAuth?.error || null;

export const selectModeratorAuthMessage = (state) =>
  state.moderatorAuth?.message || null;

export const selectModeratorLastOperation = (state) =>
  state.moderatorAuth?.lastOperation || null;

export const selectModeratorLoginLoading = (state) =>
  Boolean(state.moderatorAuth?.loginLoading);

export const selectModeratorRefreshLoading = (state) =>
  Boolean(state.moderatorAuth?.refreshLoading);

export const selectModeratorLogoutLoading = (state) =>
  Boolean(state.moderatorAuth?.logoutLoading);

export const selectModeratorMeLoading = (state) =>
  Boolean(state.moderatorAuth?.meLoading);

export const selectModeratorAuthSnapshot = (state) => {
  const s = state.moderatorAuth || {};
  return {
    moderator: s.moderator || null,
    moderatorId: s.moderatorId || null,
    userId: s.userId || null,
    token: s.token || null,
    refreshToken: s.refreshToken || null,
    authenticated: Boolean(s.authenticated),
    authStatus: s.authStatus || "idle",
    permissions: Array.isArray(s.permissions) ? [...s.permissions] : [],
    assignedCategoryIds: Array.isArray(s.assignedCategoryIds)
      ? [...s.assignedCategoryIds]
      : null,
    tokenExpiresAt: s.tokenExpiresAt || null,
    lastLoginAt: s.lastLoginAt || null,
    loading: Boolean(s.loading),
    error: s.error || null,
    message: s.message || null,
    hydrated: Boolean(s.hydrated),
  };
};

export default moderatorAuthSlice.reducer;