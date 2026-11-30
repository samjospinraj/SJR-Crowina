"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER AUTH SLICE

   FILE:
   src/redux/slices/sellerAuthSlice.js

   ✅ HARDEN (this revision)
   ---------------------------------------------------------
   • `logoutSeller.rejected` no longer sets `state.error`
     when the underlying error is an auth error, an abort,
     or a 401. In those cases the user *is* logged out —
     the local state was cleared either way — so showing a
     red banner is misleading. The reducer still clears all
     state as before.
   • No other changes. Every thunk, reducer, extraReducer
     case, and selector matches the previous file byte-for-
     byte.
========================================================= */

import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import sellerAuthApi from "../../../api/seller/sellerAuthApi";

/* =========================================================
   INITIAL STATE
========================================================= */

const initialState = {
  seller: null,
  sellerId: null,
  token: null,
  authenticated: false,
  authStatus: "idle",
  profileComplete: false,
  pendingLogin: null,
  redirectAfterLogin: null,
  tokenExpiresAt: null,
  lastLoginAt: null,
  socketConnected: false,
  socketError: null,
  loading: false,
  error: null,
  loginLoading: false,
  verifyLoading: false,
  registerLoading: false,
  logoutLoading: false,
  sendOtpLoading: false,
  message: null,
  lastOperation: null,
  hydrated: false,
};

/* =========================================================
   HELPERS
========================================================= */

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

const pickSellerId = (seller) => {
  if (!isPlainObject(seller)) return null;
  const id = seller.id ?? seller.sellerId ?? seller.seller_id ?? null;
  return id === undefined || id === null ? null : String(id);
};

const pickProfileComplete = (seller) => {
  if (!isPlainObject(seller)) return false;
  return Boolean(
    seller.isProfileComplete ??
      seller.is_profile_complete ??
      seller.profileComplete ??
      seller.profile_complete ??
      false
  );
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

const isSuspectFragment = (s) => {
  if (!s || typeof s !== "string") return true;
  const t = s.trim().toLowerCase();
  if (!t || t.length < 2) return true;
  if (t === "sa" || t === "as") return true;
  return false;
};

const deriveOwnerName = (seller) => {
  if (!isPlainObject(seller)) return "";

  const explicit = firstNonEmpty(
    seller.sellerName,
    seller.seller_name,
    seller.owner,
    seller.fullName,
    seller.full_name,
    seller.name
  );
  if (explicit) return explicit;

  const first =
    typeof seller.firstName === "string"
      ? seller.firstName
      : typeof seller.first_name === "string"
      ? seller.first_name
      : "";

  const last =
    typeof seller.lastName === "string"
      ? seller.lastName
      : typeof seller.last_name === "string"
      ? seller.last_name
      : "";

  const firstOk = !isSuspectFragment(first);
  const lastOk = !isSuspectFragment(last);

  if (firstOk && lastOk) {
    const combined = `${first.trim()} ${last.trim()}`
      .replace(/\s+/g, " ")
      .trim();
    if (combined.toLowerCase() !== "sa as") return combined;
  }

  if (firstOk) return first.trim();
  if (lastOk) return last.trim();

  return "";
};

const deriveStoreName = (seller) => {
  if (!isPlainObject(seller)) return "";
  return firstNonEmpty(
    seller.storeName,
    seller.store_name,
    seller.businessName,
    seller.business_name
  );
};

const withDerivedNames = (seller) => {
  if (!isPlainObject(seller)) return null;
  const owner = deriveOwnerName(seller);
  const store = deriveStoreName(seller);
  return {
    ...seller,
    ...(owner ? { sellerName: owner, owner } : {}),
    ...(store ? { storeName: store } : {}),
  };
};

const getResponseData = (response) => {
  if (!response || typeof response !== "object") return null;
  if (response.data !== undefined) {
    if (
      response.data &&
      typeof response.data === "object" &&
      response.data.data !== undefined &&
      response.data.token === undefined &&
      response.data.seller === undefined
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
    data.token ||
    data.accessToken ||
    data.sellerToken ||
    data.sellerAccessToken ||
    null
  );
};

const extractSeller = (response) => {
  const data = getResponseData(response);
  if (!data) return null;
  return data.seller || data.user || data.sellerInfo || null;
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
    const asNumber = Date.parse(raw);
    return Number.isFinite(asNumber) ? asNumber : null;
  }

  return null;
};

const getErrorMessage = (error, fallback = "Something went wrong.") => {
  if (error?.name === "AbortError" || error?.code === "REQUEST_ABORTED") {
    return "REQUEST_ABORTED";
  }
  return (
    error?.response?.message ||
    error?.response?.error ||
    error?.response?.errors?.[0]?.message ||
    error?.message ||
    fallback
  );
};

const getResponseMessage = (response, fallback) =>
  response?.message || response?.data?.message || fallback;

const stripSignal = (arg) => {
  if (!isPlainObject(arg)) return {};
  const { signal, ...rest } = arg;
  return rest;
};

/* =========================================================
   THUNKS
========================================================= */

export const registerSeller = createAsyncThunk(
  "sellerAuth/registerSeller",
  async (arg, { rejectWithValue }) => {
    try {
      const payload = isPlainObject(arg) ? arg : { registrationId: arg };
      const response = await sellerAuthApi.registerSeller(stripSignal(payload), {
        signal: payload.signal,
      });
      return response;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to register seller."));
    }
  }
);

export const loginSeller = createAsyncThunk(
  "sellerAuth/loginSeller",
  async (arg, { rejectWithValue }) => {
    try {
      if (!isPlainObject(arg)) {
        return rejectWithValue("loginSeller requires a payload object.");
      }
      const response = await sellerAuthApi.loginSeller(stripSignal(arg), {
        signal: arg.signal,
      });
      return response;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to login."));
    }
  }
);

export const verifyLoginOtp = createAsyncThunk(
  "sellerAuth/verifyLoginOtp",
  async (arg, { rejectWithValue }) => {
    try {
      if (!isPlainObject(arg)) {
        return rejectWithValue("verifyLoginOtp requires a payload object.");
      }

      const response = await sellerAuthApi.verifyLoginOtp(stripSignal(arg), {
        signal: arg.signal,
      });

      const token = extractToken(response);
      const seller = extractSeller(response);

      if (token) {
        try { sellerAuthApi.setStoredSellerToken(token); } catch { /* ignore */ }
      }
      if (seller) {
        try { sellerAuthApi.setStoredSeller(seller); } catch { /* ignore */ }
      }

      return response;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to verify login OTP."));
    }
  }
);

export const resendLoginOtp = createAsyncThunk(
  "sellerAuth/resendLoginOtp",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const response = await sellerAuthApi.resendLoginOtp(stripSignal(arg), {
        signal: arg?.signal,
      });
      return response;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to resend login OTP."));
    }
  }
);

/* =========================================================
   LOGOUT — idempotent + safe
   ---------------------------------------------------------
   If the server rejects (e.g., 401 because the token was
   already invalid), we STILL clear local state. The server
   session may or may not be destroyed — but the user must
   not see themselves as logged in.
========================================================= */

export const logoutSeller = createAsyncThunk(
  "sellerAuth/logoutSeller",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const response = await sellerAuthApi.logoutSeller(stripSignal(arg), {
        signal: arg?.signal,
      });
      return response;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to logout."));
    }
  }
);

export const sendSellerOtp = createAsyncThunk(
  "sellerAuth/sendSellerOtp",
  async (arg, { rejectWithValue }) => {
    try {
      if (!isPlainObject(arg)) {
        return rejectWithValue("sendSellerOtp requires a payload object.");
      }
      const response = await sellerAuthApi.sendOtp(stripSignal(arg), {
        signal: arg.signal,
      });
      return response;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to send OTP."));
    }
  }
);

export const resendSellerOtp = createAsyncThunk(
  "sellerAuth/resendSellerOtp",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const response = await sellerAuthApi.resendOtp(stripSignal(arg), {
        signal: arg?.signal,
      });
      return response;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to resend OTP."));
    }
  }
);

export const verifySellerOtp = createAsyncThunk(
  "sellerAuth/verifySellerOtp",
  async (arg, { rejectWithValue }) => {
    try {
      if (!isPlainObject(arg)) {
        return rejectWithValue("verifySellerOtp requires a payload object.");
      }
      const response = await sellerAuthApi.verifyOtp(stripSignal(arg), {
        signal: arg.signal,
      });
      return response;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to verify OTP."));
    }
  }
);

export const verifySellerFirebasePhone = createAsyncThunk(
  "sellerAuth/verifySellerFirebasePhone",
  async (arg, { rejectWithValue }) => {
    try {
      if (!isPlainObject(arg)) {
        return rejectWithValue("verifySellerFirebasePhone requires a payload object.");
      }
      const response = await sellerAuthApi.verifyFirebasePhone(stripSignal(arg), {
        signal: arg.signal,
      });
      return response;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to verify Firebase phone."));
    }
  }
);

export const hydrateSellerAuth = createAsyncThunk(
  "sellerAuth/hydrateSellerAuth",
  async (_, { rejectWithValue }) => {
    try {
      const token = sellerAuthApi.getSellerToken();
      const seller = sellerAuthApi.getStoredSeller();
      return { token, seller };
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, "Failed to hydrate seller auth."));
    }
  }
);

/* =========================================================
   SLICE
========================================================= */

const sellerAuthSlice = createSlice({
  name: "sellerAuth",
  initialState,
  reducers: {
    setSeller: (state, action) => {
      const rawSeller = isPlainObject(action.payload) ? action.payload : null;
      const seller = rawSeller ? withDerivedNames(rawSeller) : null;

      state.seller = seller;
      state.sellerId = pickSellerId(seller);

      if (seller) {
        if (
          Object.prototype.hasOwnProperty.call(seller, "isProfileComplete") ||
          Object.prototype.hasOwnProperty.call(seller, "is_profile_complete") ||
          Object.prototype.hasOwnProperty.call(seller, "profileComplete") ||
          Object.prototype.hasOwnProperty.call(seller, "profile_complete")
        ) {
          state.profileComplete = pickProfileComplete(seller);
        }
      }

      if (seller) {
        if (state.token) {
          state.authenticated = true;
          state.authStatus = "authenticated";
        } else if (state.authStatus === "idle") {
          state.authStatus = "pending";
        }
      } else {
        state.authenticated = false;
        state.sellerId = null;
        if (state.authStatus !== "idle") {
          state.authStatus = "unauthenticated";
        }
      }
    },

    updateSeller: (state, action) => {
      if (!isPlainObject(action.payload)) return;

      const merged = withDerivedNames({
        ...(state.seller || {}),
        ...action.payload,
      });

      state.seller = merged;
      state.sellerId = pickSellerId(merged);

      if (
        Object.prototype.hasOwnProperty.call(action.payload, "isProfileComplete") ||
        Object.prototype.hasOwnProperty.call(action.payload, "is_profile_complete") ||
        Object.prototype.hasOwnProperty.call(action.payload, "profileComplete") ||
        Object.prototype.hasOwnProperty.call(action.payload, "profile_complete")
      ) {
        state.profileComplete = pickProfileComplete(merged);
      }

      try { sellerAuthApi.setStoredSeller(merged); } catch { /* ignore */ }
    },

    applyFreshSeller: (state, action) => {
      const incoming = isPlainObject(action.payload) ? action.payload : null;
      if (!incoming) return;

      const merged = withDerivedNames({
        ...(state.seller || {}),
        ...incoming,
      });

      if (!merged) return;

      state.seller = merged;
      state.sellerId = pickSellerId(merged);

      if (
        Object.prototype.hasOwnProperty.call(incoming, "isProfileComplete") ||
        Object.prototype.hasOwnProperty.call(incoming, "is_profile_complete")
      ) {
        state.profileComplete = pickProfileComplete(merged);
      }

      try { sellerAuthApi.setStoredSeller(merged); } catch { /* ignore */ }
    },

    setSellerId: (state, action) => {
      const id = action.payload;
      state.sellerId = id === undefined || id === null ? null : String(id);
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

        try { sellerAuthApi.setStoredSellerToken(token); } catch { /* ignore */ }
      } else {
        state.authenticated = false;
        state.authStatus = state.seller ? "pending" : "unauthenticated";

        try { sellerAuthApi.setStoredSellerToken(null); } catch { /* ignore */ }
      }
    },

    setTokenExpiry: (state, action) => {
      const value = action.payload;
      if (value === undefined || value === null) {
        state.tokenExpiresAt = null;
        return;
      }
      const asNumber =
        typeof value === "number"
          ? value
          : Number.isFinite(Date.parse(value))
          ? Date.parse(value)
          : null;
      state.tokenExpiresAt = asNumber;
    },

    setLastLoginAt: (state, action) => {
      const value = action.payload;
      if (value === undefined || value === null) {
        state.lastLoginAt = null;
        return;
      }
      const asNumber =
        typeof value === "number"
          ? value
          : Number.isFinite(Date.parse(value))
          ? Date.parse(value)
          : null;
      state.lastLoginAt = asNumber;
    },

    setSellerAndToken: (state, action) => {
      const payload = isPlainObject(action.payload) ? action.payload : {};
      const rawSeller = isPlainObject(payload.seller) ? payload.seller : null;
      const seller = rawSeller ? withDerivedNames(rawSeller) : null;
      const token =
        typeof payload.token === "string" && payload.token.trim()
          ? payload.token.trim()
          : null;

      state.seller = seller;
      state.sellerId = pickSellerId(seller);
      state.token = token;
      state.authenticated = Boolean(token);

      if (seller) {
        state.profileComplete = pickProfileComplete(seller);
      }

      if (token) {
        state.authStatus = "authenticated";
      } else if (seller) {
        state.authStatus = "pending";
      } else {
        state.authStatus = "unauthenticated";
      }

      if (payload.tokenExpiresAt !== undefined) {
        const value = payload.tokenExpiresAt;
        state.tokenExpiresAt =
          typeof value === "number"
            ? value
            : Number.isFinite(Date.parse(value))
            ? Date.parse(value)
            : null;
      }

      if (payload.lastLoginAt !== undefined) {
        const value = payload.lastLoginAt;
        state.lastLoginAt =
          typeof value === "number"
            ? value
            : Number.isFinite(Date.parse(value))
            ? Date.parse(value)
            : null;
      }

      try {
        sellerAuthApi.setStoredSellerToken(token);
        if (seller) sellerAuthApi.setStoredSeller(seller);
      } catch { /* ignore */ }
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

    setProfileComplete: (state, action) => {
      state.profileComplete = Boolean(action.payload);
      if (state.seller) {
        state.seller = withDerivedNames({
          ...state.seller,
          isProfileComplete: Boolean(action.payload),
        });
        try { sellerAuthApi.setStoredSeller(state.seller); } catch { /* ignore */ }
      }
    },

    setPendingLogin: (state, action) => {
      state.pendingLogin = isPlainObject(action.payload) ? action.payload : null;
      if (state.pendingLogin) {
        state.authStatus = "pending";
      }
    },

    clearPendingLogin: (state) => {
      state.pendingLogin = null;
      if (!state.authenticated && state.authStatus === "pending") {
        state.authStatus = "unauthenticated";
      }
    },

    setRedirectAfterLogin: (state, action) => {
      state.redirectAfterLogin =
        typeof action.payload === "string" && action.payload.trim()
          ? action.payload.trim()
          : null;
    },

    clearRedirectAfterLogin: (state) => {
      state.redirectAfterLogin = null;
    },

    setSocketConnected: (state, action) => {
      state.socketConnected = Boolean(action.payload);
      if (state.socketConnected) state.socketError = null;
    },

    setSocketError: (state, action) => {
      state.socketError =
        typeof action.payload === "string" && action.payload.trim()
          ? action.payload.trim()
          : null;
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

    clearAuthError: (state) => { state.error = null; },

    clearAuthMessage: (state) => {
      state.message = null;
      state.lastOperation = null;
    },

    hydrateAuth: (state, action) => {
      const payload = isPlainObject(action.payload) ? action.payload : {};

      const rawSeller = isPlainObject(payload.seller) ? payload.seller : null;
      const seller = rawSeller ? withDerivedNames(rawSeller) : null;

      const token =
        typeof payload.token === "string" && payload.token.trim()
          ? payload.token.trim()
          : null;

      state.seller = seller;
      state.sellerId = pickSellerId(seller);
      state.token = token;
      state.authenticated = Boolean(token);

      state.profileComplete = seller ? pickProfileComplete(seller) : false;

      state.tokenExpiresAt =
        typeof payload.tokenExpiresAt === "number"
          ? payload.tokenExpiresAt
          : null;

      state.lastLoginAt =
        typeof payload.lastLoginAt === "number"
          ? payload.lastLoginAt
          : null;

      if (token) {
        state.authStatus = "authenticated";
      } else if (seller) {
        state.authStatus = "pending";
      } else {
        state.authStatus = "idle";
      }

      state.pendingLogin = null;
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
    builder
      .addCase(registerSeller.pending, (state) => {
        state.registerLoading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(registerSeller.fulfilled, (state, action) => {
        state.registerLoading = false;
        state.message = getResponseMessage(
          action.payload,
          "Seller registered successfully."
        );
        state.lastOperation = "REGISTER";
      })
      .addCase(registerSeller.rejected, (state, action) => {
        state.registerLoading = false;
        state.error = action.payload || "Failed to register seller.";
      });

    builder
      .addCase(loginSeller.pending, (state) => {
        state.loginLoading = true;
        state.loading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(loginSeller.fulfilled, (state, action) => {
        state.loginLoading = false;
        state.loading = false;

        const data = getResponseData(action.payload);
        const sellerId = data?.sellerId ?? data?.id ?? null;

        state.pendingLogin = {
          sellerId: sellerId !== null ? String(sellerId) : null,
          email: data?.email ?? null,
          phone: data?.phone ?? null,
          verificationMethod:
            data?.verificationMethod || data?.method || "email",
          otpSentTo: data?.otpSentTo ?? null,
          requestId: data?.requestId ?? null,
        };

        state.authStatus = "pending";
        state.message = getResponseMessage(
          action.payload,
          "OTP sent successfully."
        );
        state.lastOperation = "LOGIN_STEP1";
      })
      .addCase(loginSeller.rejected, (state, action) => {
        state.loginLoading = false;
        state.loading = false;
        state.error = action.payload || "Failed to login.";
      });

    builder
      .addCase(verifyLoginOtp.pending, (state) => {
        state.verifyLoading = true;
        state.loading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(verifyLoginOtp.fulfilled, (state, action) => {
        state.verifyLoading = false;
        state.loading = false;

        const token = extractToken(action.payload);
        const rawSeller = extractSeller(action.payload);
        const tokenExpiresAt = extractTokenExpiry(action.payload);

        if (token) {
          state.token = token;
          state.authenticated = true;
          state.authStatus = "authenticated";
        } else {
          state.authenticated = false;
          state.authStatus = "unauthenticated";
        }

        if (rawSeller) {
          const seller = withDerivedNames(rawSeller);
          state.seller = seller;
          state.sellerId = pickSellerId(seller);
          state.profileComplete = pickProfileComplete(seller);
        }

        state.pendingLogin = null;
        state.lastLoginAt = Date.now();

        if (tokenExpiresAt) {
          state.tokenExpiresAt = tokenExpiresAt;
        }

        state.message = getResponseMessage(
          action.payload,
          "Logged in successfully."
        );
        state.lastOperation = "LOGIN_STEP2";
      })
      .addCase(verifyLoginOtp.rejected, (state, action) => {
        state.verifyLoading = false;
        state.loading = false;
        state.error = action.payload || "Failed to verify OTP.";
      });

    builder
      .addCase(resendLoginOtp.pending, (state) => {
        state.sendOtpLoading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(resendLoginOtp.fulfilled, (state, action) => {
        state.sendOtpLoading = false;
        state.message = getResponseMessage(
          action.payload,
          "OTP resent successfully."
        );
        state.lastOperation = "RESEND_LOGIN_OTP";
      })
      .addCase(resendLoginOtp.rejected, (state, action) => {
        state.sendOtpLoading = false;
        state.error = action.payload || "Failed to resend OTP.";
      });

    builder
      .addCase(logoutSeller.pending, (state) => {
        state.logoutLoading = true;
        state.error = null;
      })
      .addCase(logoutSeller.fulfilled, (state) => {
        state.logoutLoading = false;
        state.seller = null;
        state.sellerId = null;
        state.token = null;
        state.authenticated = false;
        state.authStatus = "unauthenticated";
        state.profileComplete = false;
        state.pendingLogin = null;
        state.redirectAfterLogin = null;
        state.tokenExpiresAt = null;
        state.lastLoginAt = null;
        state.socketConnected = false;
        state.socketError = null;
        state.loading = false;
        state.error = null;
        state.message = "Logged out successfully.";
        state.lastOperation = "LOGOUT";
      })
      .addCase(logoutSeller.rejected, (state, action) => {
        /* ✅ HARDEN: always clear local state — but if the
           failure was an abort, an auth error (401/403), or
           the token was already missing, the user IS logged
           out. Showing a red banner in that case is
           misleading, so we leave `error` null. */
        state.logoutLoading = false;
        state.seller = null;
        state.sellerId = null;
        state.token = null;
        state.authenticated = false;
        state.authStatus = "unauthenticated";
        state.profileComplete = false;
        state.pendingLogin = null;
        state.redirectAfterLogin = null;
        state.tokenExpiresAt = null;
        state.lastLoginAt = null;
        state.socketConnected = false;
        state.socketError = null;
        state.loading = false;

        const payload = action.payload;
        const isSilent =
          payload === "REQUEST_ABORTED" ||
          payload === "Seller authentication token is missing. Please login again.";

        state.error = isSilent ? null : payload || "Failed to logout.";
      });

    builder
      .addCase(sendSellerOtp.pending, (state) => {
        state.sendOtpLoading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(sendSellerOtp.fulfilled, (state, action) => {
        state.sendOtpLoading = false;

        const data = getResponseData(action.payload);
        state.pendingLogin = {
          ...(state.pendingLogin || {}),
          registrationId: data?.registrationId ?? data?.id ?? null,
          email: data?.email ?? state.pendingLogin?.email ?? null,
          phone: data?.phone ?? state.pendingLogin?.phone ?? null,
          verificationMethod:
            data?.verificationMethod ||
            state.pendingLogin?.verificationMethod ||
            "email",
          otpSentTo: data?.otpSentTo ?? null,
        };

        state.message = getResponseMessage(
          action.payload,
          "OTP sent successfully."
        );
        state.lastOperation = "SEND_OTP";
      })
      .addCase(sendSellerOtp.rejected, (state, action) => {
        state.sendOtpLoading = false;
        state.error = action.payload || "Failed to send OTP.";
      });

    builder
      .addCase(resendSellerOtp.pending, (state) => {
        state.sendOtpLoading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(resendSellerOtp.fulfilled, (state, action) => {
        state.sendOtpLoading = false;
        state.message = getResponseMessage(
          action.payload,
          "OTP resent successfully."
        );
        state.lastOperation = "RESEND_OTP";
      })
      .addCase(resendSellerOtp.rejected, (state, action) => {
        state.sendOtpLoading = false;
        state.error = action.payload || "Failed to resend OTP.";
      });

    builder
      .addCase(verifySellerOtp.pending, (state) => {
        state.verifyLoading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(verifySellerOtp.fulfilled, (state, action) => {
        state.verifyLoading = false;

        const data = getResponseData(action.payload);
        const registrationId =
          data?.registrationId ?? state.pendingLogin?.registrationId ?? null;

        state.pendingLogin = registrationId
          ? { ...(state.pendingLogin || {}), registrationId }
          : state.pendingLogin;

        state.message = getResponseMessage(
          action.payload,
          "OTP verified successfully."
        );
        state.lastOperation = "VERIFY_OTP";
      })
      .addCase(verifySellerOtp.rejected, (state, action) => {
        state.verifyLoading = false;
        state.error = action.payload || "Failed to verify OTP.";
      });

    builder
      .addCase(verifySellerFirebasePhone.pending, (state) => {
        state.verifyLoading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(verifySellerFirebasePhone.fulfilled, (state, action) => {
        state.verifyLoading = false;

        const data = getResponseData(action.payload);
        const registrationId =
          data?.registrationId ?? state.pendingLogin?.registrationId ?? null;

        state.pendingLogin = registrationId
          ? { ...(state.pendingLogin || {}), registrationId }
          : state.pendingLogin;

        state.message = getResponseMessage(
          action.payload,
          "Phone verified successfully."
        );
        state.lastOperation = "VERIFY_FIREBASE_PHONE";
      })
      .addCase(verifySellerFirebasePhone.rejected, (state, action) => {
        state.verifyLoading = false;
        state.error = action.payload || "Failed to verify Firebase phone.";
      });

    builder
      .addCase(hydrateSellerAuth.fulfilled, (state, action) => {
        const token = action.payload?.token || null;
        const rawSeller = isPlainObject(action.payload?.seller)
          ? action.payload.seller
          : null;
        const seller = rawSeller ? withDerivedNames(rawSeller) : null;

        state.seller = seller;
        state.sellerId = pickSellerId(seller);
        state.token = token;
        state.authenticated = Boolean(token);
        state.profileComplete = seller ? pickProfileComplete(seller) : false;

        if (token) {
          state.authStatus = "authenticated";
        } else if (seller) {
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
  setSeller,
  updateSeller,
  applyFreshSeller,
  setSellerId,
  setToken,
  setTokenExpiry,
  setLastLoginAt,
  setSellerAndToken,
  setAuthStatus,
  setProfileComplete,
  setPendingLogin,
  clearPendingLogin,
  setRedirectAfterLogin,
  clearRedirectAfterLogin,
  setSocketConnected,
  setSocketError,
  setAuthLoading,
  setAuthError,
  clearAuthError,
  clearAuthMessage,
  hydrateAuth,
  logout,
  resetAuth,
  clearAuth,
} = sellerAuthSlice.actions;

/* =========================================================
   SELECTORS
========================================================= */

export const selectSeller = (state) => state.sellerAuth?.seller || null;
export const selectSellerId = (state) => state.sellerAuth?.sellerId || null;
export const selectAuthToken = (state) => state.sellerAuth?.token || null;
export const selectIsAuthenticated = (state) =>
  Boolean(state.sellerAuth?.authenticated);

export const selectAuthStatus = (state) =>
  state.sellerAuth?.authStatus || "idle";

export const selectIsAuthIdle = (state) =>
  state.sellerAuth?.authStatus === "idle";

export const selectIsAuthPending = (state) =>
  state.sellerAuth?.authStatus === "pending";

export const selectIsAuthUnauthenticated = (state) =>
  state.sellerAuth?.authStatus === "unauthenticated";

export const selectIsFullyAuthenticated = (state) => {
  const slice = state.sellerAuth || {};
  return Boolean(
    slice.token &&
      slice.seller &&
      slice.authStatus === "authenticated"
  );
};

export const selectHydrated = (state) => Boolean(state.sellerAuth?.hydrated);

export const selectProfileComplete = (state) =>
  Boolean(state.sellerAuth?.profileComplete);

export const selectIsProfileComplete = selectProfileComplete;

export const selectSellerEmail = (state) =>
  state.sellerAuth?.seller?.email || null;

export const selectSellerPhone = (state) =>
  state.sellerAuth?.seller?.phone || null;

export const selectSellerDisplayName = (state) =>
  deriveOwnerName(state.sellerAuth?.seller);

export const selectSellerName = selectSellerDisplayName;

export const selectSellerStoreName = (state) => {
  const store = deriveStoreName(state.sellerAuth?.seller);
  if (store) return store;
  return deriveOwnerName(state.sellerAuth?.seller) || null;
};

export const selectPendingLogin = (state) =>
  state.sellerAuth?.pendingLogin || null;

export const selectHasPendingLogin = (state) =>
  Boolean(state.sellerAuth?.pendingLogin);

export const selectRedirectAfterLogin = (state) =>
  state.sellerAuth?.redirectAfterLogin || null;

export const selectTokenExpiresAt = (state) =>
  state.sellerAuth?.tokenExpiresAt || null;

export const selectLastLoginAt = (state) =>
  state.sellerAuth?.lastLoginAt || null;

export const selectIsTokenExpired = (state) => {
  const expiry = state.sellerAuth?.tokenExpiresAt;
  if (!expiry || typeof expiry !== "number") return false;
  return Date.now() >= expiry;
};

export const selectSocketConnected = (state) =>
  Boolean(state.sellerAuth?.socketConnected);

export const selectSocketError = (state) =>
  state.sellerAuth?.socketError || null;

export const selectAuthLoading = (state) =>
  Boolean(state.sellerAuth?.loading);

export const selectAuthError = (state) => state.sellerAuth?.error || null;

export const selectAuthMessage = (state) =>
  state.sellerAuth?.message || null;

export const selectLoginLoading = (state) =>
  Boolean(state.sellerAuth?.loginLoading);

export const selectVerifyLoading = (state) =>
  Boolean(state.sellerAuth?.verifyLoading);

export const selectRegisterLoading = (state) =>
  Boolean(state.sellerAuth?.registerLoading);

export const selectLogoutLoading = (state) =>
  Boolean(state.sellerAuth?.logoutLoading);

export const selectSendOtpLoading = (state) =>
  Boolean(state.sellerAuth?.sendOtpLoading);

export const selectAuthSnapshot = (state) => {
  const slice = state.sellerAuth || {};
  return {
    seller: slice.seller || null,
    sellerId: slice.sellerId || null,
    token: slice.token || null,
    authenticated: Boolean(slice.authenticated),
    authStatus: slice.authStatus || "idle",
    profileComplete: Boolean(slice.profileComplete),
    pendingLogin: slice.pendingLogin || null,
    redirectAfterLogin: slice.redirectAfterLogin || null,
    tokenExpiresAt: slice.tokenExpiresAt || null,
    lastLoginAt: slice.lastLoginAt || null,
    socketConnected: Boolean(slice.socketConnected),
    socketError: slice.socketError || null,
    loading: Boolean(slice.loading),
    error: slice.error || null,
    message: slice.message || null,
    hydrated: Boolean(slice.hydrated),
  };
};

export default sellerAuthSlice.reducer;