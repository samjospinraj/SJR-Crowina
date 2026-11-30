"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PASSWORD RESET SLICE

   FILE:
   src/redux/slices/sellerPasswordResetSlice.js

   PURPOSE
   ---------------------------------------------------------
   Client-side state for the seller password reset flow.

   Endpoints (via sellerPasswordResetApi):
     POST /api/seller/password-reset/request
     POST /api/seller/password-reset/resend
     GET  /api/seller/password-reset/verify?token=…
     POST /api/seller/password-reset/verify-otp
     POST /api/seller/password-reset/reset
     GET  /api/seller/password-reset/status/:resetId
     POST /api/seller/password-reset/cancel

   STATE MODEL
   ---------------------------------------------------------
   request/resend → resetId, channel, expiresAt, cooldown
   verify-token  → tokenVerified, verifiedViaToken
   verify-otp    → otpVerified, verifiedViaToken = false
   reset         → completed, completedAt (final success)
   status        → snapshot of the server row
   cancel        → cancelled

   All state resets to initialState after a successful
   /reset (completed) or /cancel (cancelled), except the
   flags that tell the caller what happened.
========================================================= */

import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import sellerPasswordResetApi from "../../../api/seller/sellerPasswordResetApi";

/* =========================================================
   HELPERS — response unwrapping
========================================================= */

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

/**
 * Normalize the response envelope. Matches the pattern used
 * by sellerAuthSlice so both slices behave identically even
 * if the backend ever wraps differently.
 */
const getResponseData = (response) => {
  if (!response || typeof response !== "object") return null;
  if (response.data !== undefined) {
    if (
      response.data &&
      typeof response.data === "object" &&
      response.data.data !== undefined &&
      response.data.resetId === undefined &&
      response.data.sellerId === undefined
    ) {
      return response.data.data;
    }
    return response.data;
  }
  return response;
};

/**
 * Extract the flat error message that our client-side
 * PasswordResetApiError already puts on `.message`. Falls
 * back to a per-call string.
 */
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

const getResponseMessage = (response, fallback) => {
  const data = getResponseData(response);
  return (
    response?.message ||
    (isPlainObject(data) && data.message) ||
    fallback
  );
};

/**
 * Keep only the cooldown/lock metadata that matters to the UI
 * when the API rejects. The client already extracts these on
 * `error.remainingSeconds`, `error.lockedUntil`, etc.
 */
const extractRateLimitMeta = (error) => ({
  remainingSeconds:
    typeof error?.remainingSeconds === "number"
      ? error.remainingSeconds
      : typeof error?.retryAfterSeconds === "number"
      ? error.retryAfterSeconds
      : null,
  resendAllowedAt:
    typeof error?.resendAllowedAt === "string" ? error.resendAllowedAt : null,
  lockedUntil:
    typeof error?.lockedUntil === "string" ? error.lockedUntil : null,
  expiresAt:
    typeof error?.expiresAt === "string" ? error.expiresAt : null,
  remainingAttempts:
    typeof error?.remainingAttempts === "number"
      ? error.remainingAttempts
      : null,
  code:
    typeof error?.code === "string" && error.code.trim()
      ? error.code.trim()
      : null,
  field:
    typeof error?.field === "string" && error.field.trim()
      ? error.field.trim()
      : null,
});

/**
 * Compute an absolute millisecond timestamp for the cooldown
 * countdown so the UI can tick down even if the tab is
 * reloaded (the source of truth is `resendAllowedAt`).
 */
const cooldownMsFromResponse = (data) => {
  if (!isPlainObject(data)) return null;
  const remaining =
    typeof data.remainingSeconds === "number"
      ? data.remainingSeconds
      : typeof data.resendCooldownSeconds === "number"
      ? data.resendCooldownSeconds
      : null;
  if (remaining !== null && Number.isFinite(remaining) && remaining >= 0) {
    return Date.now() + Math.floor(remaining) * 1000;
  }
  const allowedAt = data.resendAllowedAt;
  if (typeof allowedAt === "string") {
    const ms = Date.parse(allowedAt);
    if (Number.isFinite(ms)) return ms;
  }
  return null;
};

/**
 * Strip `signal` from the payload before sending it as body.
 * Mirrors sellerAuthSlice.stripSignal.
 */
const stripSignal = (arg) => {
  if (!isPlainObject(arg)) return {};
  const { signal, ...rest } = arg;
  return rest;
};

/* =========================================================
   INITIAL STATE
========================================================= */

const initialState = {
  /* Reset identity */
  resetId: null,
  sellerId: null,
  channel: null, // "email" | "telegram"
  deliveryMethod: null,

  /* Timing */
  requestedAt: null,
  expiresAt: null,          // ISO string
  expiresAtMs: null,        // derived numeric ms for countdown
  resendAllowedAt: null,    // ISO string
  cooldownEndsAtMs: null,   // derived numeric ms

  /* Verification */
  tokenVerified: false,
  otpVerified: false,
  verifiedViaToken: false,
  verifiedAt: null,

  /* Outcomes */
  completed: false,
  completedAt: null,
  cancelled: false,
  cancelledAt: null,

  /* Attempts / lock */
  attempts: null,
  maxAttempts: null,
  remainingAttempts: null,
  lockedUntil: null,
  lockedUntilMs: null,

  /* Server status snapshot (from GET /status/:resetId) */
  serverStatus: null,
  serverSnapshot: null,

  /* Meta */
  lastOperation: null,
  message: null,
  error: null,

  /* Per-operation loading flags */
  requestLoading: false,
  resendLoading: false,
  verifyTokenLoading: false,
  verifyOtpLoading: false,
  resetLoading: false,
  statusLoading: false,
  cancelLoading: false,

  /* Aggregate */
  loading: false,
};

/* =========================================================
   THUNKS
   ---------------------------------------------------------
   Every thunk strips `signal` from the payload (it would
   otherwise be serialized as JSON) while forwarding it as
   the AbortController signal.
========================================================= */

/**
 * requestPasswordReset
 * Payload: { email?, sellerId?, channel?, signal? }
 */
export const requestPasswordReset = createAsyncThunk(
  "sellerPasswordReset/request",
  async (arg, { rejectWithValue }) => {
    try {
      if (!isPlainObject(arg)) {
        return rejectWithValue("requestPasswordReset requires a payload object.");
      }
      const response = await sellerPasswordResetApi.requestPasswordReset(
        stripSignal(arg),
        { signal: arg.signal }
      );
      return response;
    } catch (error) {
      return rejectWithValue({
        message: getErrorMessage(error, "Failed to request password reset."),
        meta: extractRateLimitMeta(error),
      });
    }
  }
);

/**
 * resendPasswordReset
 * Payload: { resetId? , email?, channel?, signal? }
 */
export const resendPasswordReset = createAsyncThunk(
  "sellerPasswordReset/resend",
  async (arg, { rejectWithValue }) => {
    try {
      if (!isPlainObject(arg)) {
        return rejectWithValue("resendPasswordReset requires a payload object.");
      }
      const response = await sellerPasswordResetApi.resendPasswordReset(
        stripSignal(arg),
        { signal: arg.signal }
      );
      return response;
    } catch (error) {
      return rejectWithValue({
        message: getErrorMessage(error, "Failed to resend password reset."),
        meta: extractRateLimitMeta(error),
      });
    }
  }
);

/**
 * verifyResetToken
 * Payload: string token OR { token, signal? }
 */
export const verifyResetToken = createAsyncThunk(
  "sellerPasswordReset/verifyToken",
  async (arg, { rejectWithValue }) => {
    try {
      const token = typeof arg === "string" ? arg : arg?.token;
      const signal = typeof arg === "object" ? arg?.signal : undefined;

      const response = await sellerPasswordResetApi.verifyResetToken(token, {
        signal,
      });
      return response;
    } catch (error) {
      return rejectWithValue({
        message: getErrorMessage(error, "Failed to verify reset token."),
        meta: extractRateLimitMeta(error),
      });
    }
  }
);

/**
 * verifyResetOtp
 * Payload: { resetId, otp, signal? }
 */
export const verifyResetOtp = createAsyncThunk(
  "sellerPasswordReset/verifyOtp",
  async (arg, { rejectWithValue }) => {
    try {
      if (!isPlainObject(arg)) {
        return rejectWithValue("verifyResetOtp requires a payload object.");
      }
      const response = await sellerPasswordResetApi.verifyResetOtp(
        stripSignal(arg),
        { signal: arg.signal }
      );
      return response;
    } catch (error) {
      return rejectWithValue({
        message: getErrorMessage(error, "Failed to verify reset OTP."),
        meta: extractRateLimitMeta(error),
      });
    }
  }
);

/**
 * resetPassword
 * Payload: { token?, resetId?, otp?, newPassword, confirmPassword?, signal? }
 */
export const resetPassword = createAsyncThunk(
  "sellerPasswordReset/reset",
  async (arg, { rejectWithValue }) => {
    try {
      if (!isPlainObject(arg)) {
        return rejectWithValue("resetPassword requires a payload object.");
      }
      const response = await sellerPasswordResetApi.resetPassword(
        stripSignal(arg),
        { signal: arg.signal }
      );
      return response;
    } catch (error) {
      return rejectWithValue({
        message: getErrorMessage(error, "Failed to reset password."),
        meta: extractRateLimitMeta(error),
      });
    }
  }
);

/**
 * getResetStatus
 * Payload: resetId (number/string) OR { resetId, signal? }
 */
export const getResetStatus = createAsyncThunk(
  "sellerPasswordReset/getStatus",
  async (arg, { rejectWithValue }) => {
    try {
      const resetId =
        typeof arg === "object" && arg !== null ? arg.resetId : arg;
      const signal =
        typeof arg === "object" && arg !== null ? arg.signal : undefined;

      const response = await sellerPasswordResetApi.getResetStatus(resetId, {
        signal,
      });
      return response;
    } catch (error) {
      return rejectWithValue({
        message: getErrorMessage(error, "Failed to load reset status."),
        meta: extractRateLimitMeta(error),
      });
    }
  }
);

/**
 * cancelPasswordReset
 * Payload: { resetId, reason?, signal? }
 */
export const cancelPasswordReset = createAsyncThunk(
  "sellerPasswordReset/cancel",
  async (arg, { rejectWithValue }) => {
    try {
      if (!isPlainObject(arg)) {
        return rejectWithValue("cancelPasswordReset requires a payload object.");
      }
      const response = await sellerPasswordResetApi.cancelPasswordReset(
        stripSignal(arg),
        { signal: arg.signal }
      );
      return response;
    } catch (error) {
      return rejectWithValue({
        message: getErrorMessage(error, "Failed to cancel password reset."),
        meta: extractRateLimitMeta(error),
      });
    }
  }
);

/* =========================================================
   SLICE
========================================================= */

const sellerPasswordResetSlice = createSlice({
  name: "sellerPasswordReset",
  initialState,

  reducers: {
    /* Clear the whole reset flow — used when the user navigates
       away or starts over. */
    resetPasswordResetState: () => ({ ...initialState }),

    /* Clear only the error, keep everything else. */
    clearPasswordResetError: (state) => {
      state.error = null;
    },

    /* Clear only the message. */
    clearPasswordResetMessage: (state) => {
      state.message = null;
      state.lastOperation = null;
    },

    /* Manually set the resetId — useful when the UI recovered
       it from a URL param after a page reload. */
    setPasswordResetId: (state, action) => {
      const v = action.payload;
      state.resetId =
        v === undefined || v === null || String(v).trim() === ""
          ? null
          : String(v).trim();
    },

    /* Manually seed channel/email/timings — useful for SSR /
       hydration when the reset was started on another device. */
    hydratePasswordReset: (state, action) => {
      const p = isPlainObject(action.payload) ? action.payload : {};

      if (p.resetId !== undefined) {
        state.resetId =
          p.resetId === null ? null : String(p.resetId).trim() || null;
      }
      if (p.sellerId !== undefined) {
        state.sellerId = p.sellerId === null ? null : String(p.sellerId);
      }
      if (p.channel !== undefined) {
        state.channel =
          p.channel === "email" || p.channel === "telegram"
            ? p.channel
            : null;
      }
      if (p.deliveryMethod !== undefined) {
        state.deliveryMethod =
          typeof p.deliveryMethod === "string"
            ? p.deliveryMethod
            : null;
      }
      if (p.requestedAt !== undefined) {
        state.requestedAt =
          typeof p.requestedAt === "string" ? p.requestedAt : null;
      }
      if (p.expiresAt !== undefined) {
        state.expiresAt =
          typeof p.expiresAt === "string" ? p.expiresAt : null;
        state.expiresAtMs = state.expiresAt
          ? Date.parse(state.expiresAt) || null
          : null;
      }
      if (p.resendAllowedAt !== undefined) {
        state.resendAllowedAt =
          typeof p.resendAllowedAt === "string"
            ? p.resendAllowedAt
            : null;
        state.cooldownEndsAtMs = state.resendAllowedAt
          ? Date.parse(state.resendAllowedAt) || null
          : null;
      }
      if (p.tokenVerified !== undefined) {
        state.tokenVerified = Boolean(p.tokenVerified);
      }
      if (p.otpVerified !== undefined) {
        state.otpVerified = Boolean(p.otpVerified);
      }
      if (p.verifiedViaToken !== undefined) {
        state.verifiedViaToken = Boolean(p.verifiedViaToken);
      }
      if (p.attempts !== undefined) {
        state.attempts =
          typeof p.attempts === "number" ? p.attempts : null;
      }
      if (p.maxAttempts !== undefined) {
        state.maxAttempts =
          typeof p.maxAttempts === "number" ? p.maxAttempts : null;
      }
    },

    /* Clear the cooldown — useful when the user refreshed the
       page and the timer needs to re-arm from `resendAllowedAt`. */
    clearPasswordResetCooldown: (state) => {
      state.cooldownEndsAtMs = null;
      state.resendAllowedAt = null;
    },
  },

  extraReducers: (builder) => {
    /* ─────────────────────────────────────────────────────
       REQUEST
       ───────────────────────────────────────────────────── */
    builder
      .addCase(requestPasswordReset.pending, (state) => {
        state.requestLoading = true;
        state.loading = true;
        state.error = null;
        state.message = null;
        state.completed = false;
        state.cancelled = false;
      })
      .addCase(requestPasswordReset.fulfilled, (state, action) => {
        state.requestLoading = false;
        state.loading = false;

        const data = getResponseData(action.payload);

        if (isPlainObject(data)) {
          /* Only trust fields the server actually returned. */
          if (data.resetId !== undefined && data.resetId !== null) {
            state.resetId = String(data.resetId);
          }
          if (data.sellerId !== undefined && data.sellerId !== null) {
            state.sellerId = String(data.sellerId);
          }
          if (data.channel === "email" || data.channel === "telegram") {
            state.channel = data.channel;
          }
          if (typeof data.deliveryMethod === "string") {
            state.deliveryMethod = data.deliveryMethod;
          }
          if (typeof data.expiresAt === "string") {
            state.expiresAt = data.expiresAt;
            state.expiresAtMs = Date.parse(data.expiresAt) || null;
          }
          if (typeof data.resendAllowedAt === "string") {
            state.resendAllowedAt = data.resendAllowedAt;
            state.cooldownEndsAtMs =
              Date.parse(data.resendAllowedAt) || null;
          }
          if (data.maxAttempts !== undefined) {
            state.maxAttempts =
              typeof data.maxAttempts === "number"
                ? data.maxAttempts
                : null;
          }

          const cooldown = cooldownMsFromResponse(data);
          if (cooldown !== null) {
            state.cooldownEndsAtMs = cooldown;
          }
        }

        state.tokenVerified = false;
        state.otpVerified = false;
        state.verifiedViaToken = false;
        state.verifiedAt = null;

        state.message = getResponseMessage(
          action.payload,
          "If the account exists, a password reset has been sent."
        );
        state.lastOperation = "REQUEST";
      })
      .addCase(requestPasswordReset.rejected, (state, action) => {
        state.requestLoading = false;
        state.loading = false;
        const p = action.payload;
        state.error =
          typeof p === "string"
            ? p
            : p?.message || "Failed to request password reset.";
        if (p?.meta) {
          if (typeof p.meta.remainingSeconds === "number") {
            state.cooldownEndsAtMs =
              Date.now() + p.meta.remainingSeconds * 1000;
          }
          if (typeof p.meta.lockedUntil === "string") {
            state.lockedUntil = p.meta.lockedUntil;
            state.lockedUntilMs = Date.parse(p.meta.lockedUntil) || null;
          }
        }
      });

    /* ─────────────────────────────────────────────────────
       RESEND
       ───────────────────────────────────────────────────── */
    builder
      .addCase(resendPasswordReset.pending, (state) => {
        state.resendLoading = true;
        state.loading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(resendPasswordReset.fulfilled, (state, action) => {
        state.resendLoading = false;
        state.loading = false;

        const data = getResponseData(action.payload);

        if (isPlainObject(data)) {
          if (data.resetId !== undefined && data.resetId !== null) {
            state.resetId = String(data.resetId);
          }
          if (typeof data.expiresAt === "string") {
            state.expiresAt = data.expiresAt;
            state.expiresAtMs = Date.parse(data.expiresAt) || null;
          }
          if (typeof data.resendAllowedAt === "string") {
            state.resendAllowedAt = data.resendAllowedAt;
            state.cooldownEndsAtMs =
              Date.parse(data.resendAllowedAt) || null;
          }
          const cooldown = cooldownMsFromResponse(data);
          if (cooldown !== null) {
            state.cooldownEndsAtMs = cooldown;
          }
        }

        state.message = getResponseMessage(
          action.payload,
          "Password reset sent again."
        );
        state.lastOperation = "RESEND";
      })
      .addCase(resendPasswordReset.rejected, (state, action) => {
        state.resendLoading = false;
        state.loading = false;
        const p = action.payload;
        state.error =
          typeof p === "string"
            ? p
            : p?.message || "Failed to resend password reset.";
        if (p?.meta) {
          if (typeof p.meta.remainingSeconds === "number") {
            state.cooldownEndsAtMs =
              Date.now() + p.meta.remainingSeconds * 1000;
          }
          if (typeof p.meta.lockedUntil === "string") {
            state.lockedUntil = p.meta.lockedUntil;
            state.lockedUntilMs = Date.parse(p.meta.lockedUntil) || null;
          }
        }
      });

    /* ─────────────────────────────────────────────────────
       VERIFY TOKEN
       ───────────────────────────────────────────────────── */
    builder
      .addCase(verifyResetToken.pending, (state) => {
        state.verifyTokenLoading = true;
        state.loading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(verifyResetToken.fulfilled, (state, action) => {
        state.verifyTokenLoading = false;
        state.loading = false;

        const data = getResponseData(action.payload);
        if (isPlainObject(data)) {
          if (data.resetId !== undefined && data.resetId !== null) {
            state.resetId = String(data.resetId);
          }
          if (data.sellerId !== undefined && data.sellerId !== null) {
            state.sellerId = String(data.sellerId);
          }
          if (data.channel === "email" || data.channel === "telegram") {
            state.channel = data.channel;
          }
          if (typeof data.status === "string") {
            state.serverStatus = data.status;
          }
          if (typeof data.verifiedAt === "string") {
            state.verifiedAt = data.verifiedAt;
          }
          if (typeof data.expiresAt === "string") {
            state.expiresAt = data.expiresAt;
            state.expiresAtMs = Date.parse(data.expiresAt) || null;
          }
        }

        state.tokenVerified = true;
        state.otpVerified = false;
        state.verifiedViaToken = true;
        state.message = getResponseMessage(
          action.payload,
          "Reset link verified."
        );
        state.lastOperation = "VERIFY_TOKEN";
      })
      .addCase(verifyResetToken.rejected, (state, action) => {
        state.verifyTokenLoading = false;
        state.loading = false;
        const p = action.payload;
        state.error =
          typeof p === "string"
            ? p
            : p?.message || "Failed to verify reset token.";
        if (p?.meta?.expiresAt) {
          state.expiresAt = p.meta.expiresAt;
          state.expiresAtMs = Date.parse(p.meta.expiresAt) || null;
        }
      });

    /* ─────────────────────────────────────────────────────
       VERIFY OTP
       ───────────────────────────────────────────────────── */
    builder
      .addCase(verifyResetOtp.pending, (state) => {
        state.verifyOtpLoading = true;
        state.loading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(verifyResetOtp.fulfilled, (state, action) => {
        state.verifyOtpLoading = false;
        state.loading = false;

        const data = getResponseData(action.payload);
        if (isPlainObject(data)) {
          if (data.resetId !== undefined && data.resetId !== null) {
            state.resetId = String(data.resetId);
          }
          if (typeof data.status === "string") {
            state.serverStatus = data.status;
          }
          if (typeof data.verifiedAt === "string") {
            state.verifiedAt = data.verifiedAt;
          }
          if (data.attempts !== undefined) {
            state.attempts =
              typeof data.attempts === "number" ? data.attempts : null;
          }
          if (data.remainingAttempts !== undefined) {
            state.remainingAttempts =
              typeof data.remainingAttempts === "number"
                ? data.remainingAttempts
                : null;
          }
        }

        state.otpVerified = true;
        state.tokenVerified = false;
        state.verifiedViaToken = false;
        state.lockedUntil = null;
        state.lockedUntilMs = null;
        state.attempts = 0;
        state.message = getResponseMessage(
          action.payload,
          "OTP verified."
        );
        state.lastOperation = "VERIFY_OTP";
      })
      .addCase(verifyResetOtp.rejected, (state, action) => {
        state.verifyOtpLoading = false;
        state.loading = false;
        const p = action.payload;
        state.error =
          typeof p === "string"
            ? p
            : p?.message || "Failed to verify reset OTP.";
        if (p?.meta) {
          if (typeof p.meta.remainingAttempts === "number") {
            state.remainingAttempts = p.meta.remainingAttempts;
          }
          if (typeof p.meta.lockedUntil === "string") {
            state.lockedUntil = p.meta.lockedUntil;
            state.lockedUntilMs = Date.parse(p.meta.lockedUntil) || null;
          }
          if (typeof p.meta.code === "string" && p.meta.code === "INVALID_OTP") {
            /* The failed guess does not clear the counter on
               the client — server is source of truth. */
            state.remainingAttempts =
              typeof p.meta.remainingAttempts === "number"
                ? p.meta.remainingAttempts
                : state.remainingAttempts;
          }
        }
      });

    /* ─────────────────────────────────────────────────────
       RESET (final step)
       ───────────────────────────────────────────────────── */
    builder
      .addCase(resetPassword.pending, (state) => {
        state.resetLoading = true;
        state.loading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(resetPassword.fulfilled, (state, action) => {
        state.resetLoading = false;
        state.loading = false;

        const data = getResponseData(action.payload);
        if (isPlainObject(data)) {
          if (data.resetId !== undefined && data.resetId !== null) {
            state.resetId = String(data.resetId);
          }
          if (data.sellerId !== undefined && data.sellerId !== null) {
            state.sellerId = String(data.sellerId);
          }
        }

        state.completed = true;
        state.completedAt = new Date().toISOString();
        state.serverStatus = "used";
        state.message = getResponseMessage(
          action.payload,
          "Password reset successfully. Please log in with your new password."
        );
        state.lastOperation = "RESET";
      })
      .addCase(resetPassword.rejected, (state, action) => {
        state.resetLoading = false;
        state.loading = false;
        const p = action.payload;
        state.error =
          typeof p === "string"
            ? p
            : p?.message || "Failed to reset password.";
        if (p?.meta?.expiresAt) {
          state.expiresAt = p.meta.expiresAt;
          state.expiresAtMs = Date.parse(p.meta.expiresAt) || null;
        }
      });

    /* ─────────────────────────────────────────────────────
       STATUS
       ───────────────────────────────────────────────────── */
    builder
      .addCase(getResetStatus.pending, (state) => {
        state.statusLoading = true;
        state.error = null;
      })
      .addCase(getResetStatus.fulfilled, (state, action) => {
        state.statusLoading = false;

        const data = getResponseData(action.payload);
        const reset = isPlainObject(data?.reset) ? data.reset : null;
        if (reset) {
          state.serverSnapshot = reset;
          if (reset.id !== undefined && reset.id !== null) {
            state.resetId = String(reset.id);
          }
          if (reset.sellerId !== undefined && reset.sellerId !== null) {
            state.sellerId = String(reset.sellerId);
          }
          if (
            reset.channel === "email" ||
            reset.channel === "telegram"
          ) {
            state.channel = reset.channel;
          }
          if (typeof reset.status === "string") {
            state.serverStatus = reset.status;
          }
          if (typeof reset.requestedAt === "string") {
            state.requestedAt = reset.requestedAt;
          }
          if (typeof reset.expiresAt === "string") {
            state.expiresAt = reset.expiresAt;
            state.expiresAtMs = Date.parse(reset.expiresAt) || null;
          }
          if (typeof reset.resendAllowedAt === "string") {
            state.resendAllowedAt = reset.resendAllowedAt;
            state.cooldownEndsAtMs =
              Date.parse(reset.resendAllowedAt) || null;
          }
          if (typeof reset.verifiedAt === "string") {
            state.verifiedAt = reset.verifiedAt;
          }
          if (typeof reset.attempts === "number") {
            state.attempts = reset.attempts;
          }
          if (typeof reset.maxAttempts === "number") {
            state.maxAttempts = reset.maxAttempts;
          }
          if (typeof reset.lockedUntil === "string") {
            state.lockedUntil = reset.lockedUntil;
            state.lockedUntilMs = Date.parse(reset.lockedUntil) || null;
          }
        }

        state.lastOperation = "STATUS";
      })
      .addCase(getResetStatus.rejected, (state, action) => {
        state.statusLoading = false;
        const p = action.payload;
        state.error =
          typeof p === "string"
            ? p
            : p?.message || "Failed to load reset status.";
      });

    /* ─────────────────────────────────────────────────────
       CANCEL
       ───────────────────────────────────────────────────── */
    builder
      .addCase(cancelPasswordReset.pending, (state) => {
        state.cancelLoading = true;
        state.error = null;
        state.message = null;
      })
      .addCase(cancelPasswordReset.fulfilled, (state, action) => {
        state.cancelLoading = false;

        const data = getResponseData(action.payload);
        if (isPlainObject(data) && data.alreadyCancelled === true) {
          state.message = getResponseMessage(
            action.payload,
            "This reset was already cancelled."
          );
        } else {
          state.message = getResponseMessage(
            action.payload,
            "Password reset cancelled."
          );
        }

        state.cancelled = true;
        state.cancelledAt = new Date().toISOString();
        state.serverStatus = "cancelled";
        state.lastOperation = "CANCEL";
      })
      .addCase(cancelPasswordReset.rejected, (state, action) => {
        state.cancelLoading = false;
        const p = action.payload;
        state.error =
          typeof p === "string"
            ? p
            : p?.message || "Failed to cancel password reset.";
      });
  },
});

/* =========================================================
   ACTIONS
========================================================= */

export const {
  resetPasswordResetState,
  clearPasswordResetError,
  clearPasswordResetMessage,
  setPasswordResetId,
  hydratePasswordReset,
  clearPasswordResetCooldown,
} = sellerPasswordResetSlice.actions;

/* =========================================================
   SELECTORS — STATE SLICE
========================================================= */

const selectSlice = (state) => state.sellerPasswordReset || {};

/* ---------- identity ---------- */

export const selectPasswordResetId = (state) =>
  selectSlice(state).resetId || null;

export const selectPasswordResetSellerId = (state) =>
  selectSlice(state).sellerId || null;

export const selectPasswordResetChannel = (state) =>
  selectSlice(state).channel || null;

export const selectPasswordResetDeliveryMethod = (state) =>
  selectSlice(state).deliveryMethod || null;

/* ---------- timing ---------- */

export const selectPasswordResetRequestedAt = (state) =>
  selectSlice(state).requestedAt || null;

export const selectPasswordResetExpiresAt = (state) =>
  selectSlice(state).expiresAt || null;

export const selectPasswordResetCooldownEndsAtMs = (state) =>
  selectSlice(state).cooldownEndsAtMs || null;

export const selectPasswordResetIsExpired = (state) => {
  const ms = selectSlice(state).expiresAtMs;
  if (!ms) return false;
  return Date.now() >= ms;
};

/**
 * Returns seconds remaining on the cooldown, or 0 if inactive.
 * Callers should re-select on a timer for a live countdown.
 */
export const selectPasswordResetCooldownSeconds = (state) => {
  const ends = selectSlice(state).cooldownEndsAtMs;
  if (!ends) return 0;
  const remaining = ends - Date.now();
  return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
};

export const selectPasswordResetIsInCooldown = (state) =>
  selectPasswordResetCooldownSeconds(state) > 0;

/* ---------- verification ---------- */

export const selectPasswordResetTokenVerified = (state) =>
  Boolean(selectSlice(state).tokenVerified);

export const selectPasswordResetOtpVerified = (state) =>
  Boolean(selectSlice(state).otpVerified);

export const selectPasswordResetVerifiedViaToken = (state) =>
  Boolean(selectSlice(state).verifiedViaToken);

export const selectPasswordResetVerifiedAt = (state) =>
  selectSlice(state).verifiedAt || null;

export const selectPasswordResetIsVerified = (state) => {
  const s = selectSlice(state);
  return Boolean(s.tokenVerified || s.otpVerified);
};

/* ---------- outcomes ---------- */

export const selectPasswordResetCompleted = (state) =>
  Boolean(selectSlice(state).completed);

export const selectPasswordResetCompletedAt = (state) =>
  selectSlice(state).completedAt || null;

export const selectPasswordResetCancelled = (state) =>
  Boolean(selectSlice(state).cancelled);

export const selectPasswordResetCancelledAt = (state) =>
  selectSlice(state).cancelledAt || null;

export const selectPasswordResetIsFinished = (state) => {
  const s = selectSlice(state);
  return Boolean(s.completed || s.cancelled);
};

/* ---------- attempts / lock ---------- */

export const selectPasswordResetAttempts = (state) =>
  selectSlice(state).attempts ?? null;

export const selectPasswordResetMaxAttempts = (state) =>
  selectSlice(state).maxAttempts ?? null;

export const selectPasswordResetRemainingAttempts = (state) =>
  selectSlice(state).remainingAttempts ?? null;

export const selectPasswordResetLockedUntil = (state) =>
  selectSlice(state).lockedUntil || null;

export const selectPasswordResetIsLocked = (state) => {
  const s = selectSlice(state);
  if (!s.lockedUntilMs) return false;
  return Date.now() < s.lockedUntilMs;
};

export const selectPasswordResetLockRemainingSeconds = (state) => {
  const s = selectSlice(state);
  if (!s.lockedUntilMs) return 0;
  const remaining = s.lockedUntilMs - Date.now();
  return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
};

/* ---------- server status ---------- */

export const selectPasswordResetServerStatus = (state) =>
  selectSlice(state).serverStatus || null;

export const selectPasswordResetServerSnapshot = (state) =>
  selectSlice(state).serverSnapshot || null;

/* ---------- meta ---------- */

export const selectPasswordResetError = (state) =>
  selectSlice(state).error || null;

export const selectPasswordResetMessage = (state) =>
  selectSlice(state).message || null;

export const selectPasswordResetLastOperation = (state) =>
  selectSlice(state).lastOperation || null;

/* ---------- loading ---------- */

export const selectPasswordResetLoading = (state) =>
  Boolean(selectSlice(state).loading);

export const selectPasswordResetRequestLoading = (state) =>
  Boolean(selectSlice(state).requestLoading);

export const selectPasswordResetResendLoading = (state) =>
  Boolean(selectSlice(state).resendLoading);

export const selectPasswordResetVerifyTokenLoading = (state) =>
  Boolean(selectSlice(state).verifyTokenLoading);

export const selectPasswordResetVerifyOtpLoading = (state) =>
  Boolean(selectSlice(state).verifyOtpLoading);

export const selectPasswordResetResetLoading = (state) =>
  Boolean(selectSlice(state).resetLoading);

export const selectPasswordResetStatusLoading = (state) =>
  Boolean(selectSlice(state).statusLoading);

export const selectPasswordResetCancelLoading = (state) =>
  Boolean(selectSlice(state).cancelLoading);

/* ---------- composite ---------- */

export const selectPasswordResetSnapshot = (state) => {
  const s = selectSlice(state);
  return {
    resetId: s.resetId || null,
    sellerId: s.sellerId || null,
    channel: s.channel || null,
    deliveryMethod: s.deliveryMethod || null,
    requestedAt: s.requestedAt || null,
    expiresAt: s.expiresAt || null,
    resendAllowedAt: s.resendAllowedAt || null,
    tokenVerified: Boolean(s.tokenVerified),
    otpVerified: Boolean(s.otpVerified),
    verifiedViaToken: Boolean(s.verifiedViaToken),
    verifiedAt: s.verifiedAt || null,
    completed: Boolean(s.completed),
    completedAt: s.completedAt || null,
    cancelled: Boolean(s.cancelled),
    cancelledAt: s.cancelledAt || null,
    attempts: s.attempts ?? null,
    maxAttempts: s.maxAttempts ?? null,
    remainingAttempts: s.remainingAttempts ?? null,
    lockedUntil: s.lockedUntil || null,
    serverStatus: s.serverStatus || null,
    message: s.message || null,
    error: s.error || null,
    lastOperation: s.lastOperation || null,
    loading: Boolean(s.loading),
  };
};

/**
 * The single boolean a guard needs: can the user proceed to
 * POST /reset right now?
 */
export const selectCanSubmitPasswordReset = (state) => {
  const s = selectSlice(state);
  if (s.loading) return false;
  if (s.completed || s.cancelled) return false;
  if (s.lockedUntilMs && Date.now() < s.lockedUntilMs) return false;
  if (s.expiresAtMs && Date.now() >= s.expiresAtMs) return false;
  return Boolean(s.tokenVerified || s.otpVerified || s.resetId);
};

export default sellerPasswordResetSlice.reducer;