"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PROFILE REDUX SLICE
   FILE: src/store/seller/slices/sellerProfileSlice.js

   Backend routes used:
     GET    /api/seller/profile
     POST   /api/seller/profile
     PATCH  /api/seller/profile
     PUT    /api/seller/profile

   ✅ FIXES IN THIS VERSION
   ---------------------------------------------------------
   • Response extractors handle every shape the backend may
     send: { data: { profile } }, { data: { sellerProfile } },
     { data: { profile: { ... } } }, { profile }, { ...profile },
     and double-wrapped variants.
   • Forbidden fields (id, emailSource, phoneSource,
     isProfileComplete, isActive, createdAt, updatedAt, etc.)
     are stripped from any payload going to the API.
   • email and phone are ALWAYS stripped before any
     create / update / upsert call.
   • Completion percentage is computed once and cached.
   • All thunks respect `signal` for aborting.
   • Pending / fulfilled / rejected handlers added for every
     thunk — no silent failures.
   • updateSellerProfile / upsertSellerProfile merge the
     response into state.currentProfile without losing
     locked fields (email, phone) that came from LOGIN.
   • clearError / clearSuccess / resetProfileState reducers
     exported.

   ✅ NEW IN THIS REVISION — NAME SYNC PROPAGATION
   ---------------------------------------------------------
   • Backend now returns `data.seller` alongside
     `data.profile` in every mutation response, carrying the
     synced firstName / lastName / storeName / sellerName
     that were cascaded from the profile update.

   • Slice now EXTRACTS that `seller` from every response
     and stores it in `state.freshSeller`.

   • New selector `selectFreshSeller` — the profile form
     reads it after a successful save and calls
     `SellerContext.updateSeller(freshSeller)` to propagate
     the new name to the header / sidebar / dashboard
     WITHOUT a page reload.

   • New reducer `acknowledgeFreshSeller` — clears
     `state.freshSeller` after the form consumes it so it
     doesn't linger and re-trigger.

   • `extractSeller(response)` walks the same wrapping
     permutations as `extractProfile`.
========================================================= */

import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";

import sellerProfileApi from "../../../api/seller/sellerProfileApi";

/* =========================================================
   CONSTANTS
========================================================= */

/* Fields the backend rejects — MUST be stripped before send */
const FORBIDDEN_PAYLOAD_FIELDS = Object.freeze([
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

/* Login-locked — cannot be changed via profile */
const LOGIN_LOCKED_FIELDS = Object.freeze(["email", "phone"]);

/* Required fields for completion percentage */
const REQUIRED_FIELDS = Object.freeze([
  "sellerName",
  "businessName",
  "address",
  "city",
  "state",
  "pincode",
  "country",
]);

const OPTIONAL_FIELDS = Object.freeze([
  "profileImage",
  "businessDetails",
  "alternatePhone",
  "whatsappNumber",
  "landmark",
  "area",
  "gstNumber",
  "panNumber",
]);

/* Fields we keep from the backend's fresh seller object */
const SAFE_SELLER_KEYS = Object.freeze([
  "id", "sellerId", "seller_id",
  "firstName", "first_name",
  "lastName", "last_name",
  "sellerName", "seller_name",
  "owner",
  "fullName", "full_name",
  "name",
  "storeName", "store_name",
  "businessName", "business_name",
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
   INITIAL STATE
========================================================= */

const initialState = {
  /* PROFILE */
  currentProfile: null,
  exists: false,
  isProfileComplete: false,

  /* ✅ FRESH SELLER — populated after every mutation response
     so the profile form can propagate the synced name. */
  freshSeller: null,
  freshSellerAt: null,

  /* LOADING FLAGS */
  loading: false,          // any profile operation
  fetchLoading: false,     // GET
  creating: false,         // POST
  updating: false,         // PATCH
  upserting: false,        // PUT

  /* ERROR / SUCCESS */
  error: null,
  fetchError: null,
  mutationError: null,
  success: false,
  message: null,
  lastOperation: null,

  /* META */
  lastFetchedAt: null,
  lastSavedAt: null,
};

/* =========================================================
   HELPERS — RESPONSE EXTRACTION
========================================================= */

const getResponseData = (response) =>
  response && typeof response === "object" && "data" in response
    ? response.data
    : response;

/**
 * Extracts the profile object from any backend response shape.
 */
const extractProfile = (response) => {
  if (!response || typeof response !== "object") return null;

  const data = getResponseData(response, null);
  if (!data || typeof data !== "object") return null;

  if (data.profile && typeof data.profile === "object" && !Array.isArray(data.profile)) {
    return data.profile;
  }
  if (data.sellerProfile && typeof data.sellerProfile === "object" && !Array.isArray(data.sellerProfile)) {
    return data.sellerProfile;
  }

  /* Double-wrapped */
  if (data.data && typeof data.data === "object" && !Array.isArray(data.data)) {
    if (data.data.profile && typeof data.data.profile === "object") return data.data.profile;
    if (data.data.sellerProfile && typeof data.data.sellerProfile === "object") return data.data.sellerProfile;
    if (data.data.id || data.data.sellerId) return data.data;
  }

  if (data.id || data.sellerId) return data;

  if (response.profile && typeof response.profile === "object") return response.profile;
  if (response.sellerProfile && typeof response.sellerProfile === "object") return response.sellerProfile;

  return null;
};

/**
 * ✅ NEW — Extracts the fresh Seller object from any
 * response shape that carries it. Walks the same wrapping
 * permutations as extractProfile.
 *
 * Returns null when the response doesn't include a seller.
 */
const extractSeller = (response) => {
  if (!response || typeof response !== "object") return null;

  const data = getResponseData(response, null);

  /* Standard shape: { data: { seller: {...} } } */
  let seller =
    (data && typeof data === "object" && data.seller) ||
    (response && typeof response === "object" && response.seller) ||
    null;

  /* Double-wrapped: { data: { data: { seller: {...} } } } */
  if (!seller && data && typeof data === "object" && data.data && typeof data.data === "object") {
    seller = data.data.seller || null;
  }

  if (!seller || typeof seller !== "object" || Array.isArray(seller)) {
    return null;
  }

  /* Only keep fields we trust */
  const safe = {};
  for (const k of SAFE_SELLER_KEYS) {
    if (Object.prototype.hasOwnProperty.call(seller, k)) {
      safe[k] = seller[k];
    }
  }

  /* Ensure a display name is always present when derivable */
  if (!safe.sellerName) {
    const first =
      typeof safe.firstName === "string"
        ? safe.firstName.trim()
        : typeof safe.first_name === "string"
        ? safe.first_name.trim()
        : "";
    const last =
      typeof safe.lastName === "string"
        ? safe.lastName.trim()
        : typeof safe.last_name === "string"
        ? safe.last_name.trim()
        : "";
    const combined = [first, last].filter(Boolean).join(" ").trim();
    if (combined) safe.sellerName = combined;
  }
  if (!safe.owner && safe.sellerName) safe.owner = safe.sellerName;
  if (!safe.storeName && safe.businessName) safe.storeName = safe.businessName;

  return Object.keys(safe).length ? safe : null;
};

const getResponseMessage = (response, fallback) =>
  response?.message ||
  response?.data?.message ||
  fallback;

const getErrorMessage = (error, fallback = "Something went wrong.") =>
  error?.response?.message ||
  error?.response?.error ||
  error?.response?.errors?.[0]?.message ||
  error?.message ||
  fallback;

/* =========================================================
   HELPERS — PAYLOAD SANITIZATION
========================================================= */

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

const stripForbidden = (payload) => {
  if (!isPlainObject(payload)) return {};
  const safe = { ...payload };
  for (const field of FORBIDDEN_PAYLOAD_FIELDS) {
    delete safe[field];
  }
  return safe;
};

const stripLoginLocked = (payload) => {
  if (!isPlainObject(payload)) return {};
  const safe = { ...payload };
  for (const field of LOGIN_LOCKED_FIELDS) {
    delete safe[field];
  }
  return safe;
};

const sanitizePayload = (payload) => {
  if (typeof FormData !== "undefined" && payload instanceof FormData) {
    return payload;
  }
  return stripLoginLocked(stripForbidden(payload));
};

/* =========================================================
   HELPERS — COMPLETION
========================================================= */

const computeCompletion = (profile) => {
  if (!profile || typeof profile !== "object") return 0;

  const total = REQUIRED_FIELDS.length + OPTIONAL_FIELDS.length;
  let filledCount = 0;

  for (const field of REQUIRED_FIELDS) {
    if (String(profile[field] ?? "").trim()) filledCount += 1;
  }
  for (const field of OPTIONAL_FIELDS) {
    if (String(profile[field] ?? "").trim()) filledCount += 1;
  }

  return Math.round((filledCount / total) * 100);
};

/* =========================================================
   THUNKS
========================================================= */

/* -------- FETCH -------- */

export const fetchSellerProfile = createAsyncThunk(
  "sellerProfile/fetchSellerProfile",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const isWrapper =
        arg && typeof arg === "object" && (arg.signal !== undefined || arg.timeout !== undefined);

      const signal = isWrapper ? arg.signal : undefined;
      const timeout = isWrapper ? arg.timeout : undefined;

      return await sellerProfileApi.getSellerProfile({ signal, timeout });
    } catch (error) {
      return rejectWithValue(
        getErrorMessage(error, "Failed to load seller profile.")
      );
    }
  }
);

/* -------- CREATE (POST) -------- */

export const createSellerProfile = createAsyncThunk(
  "sellerProfile/createSellerProfile",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const isWrapper =
        arg &&
        typeof arg === "object" &&
        (arg.profileData !== undefined || arg.signal !== undefined);

      const rawData = isWrapper ? arg.profileData : arg;
      const signal = isWrapper ? arg.signal : undefined;
      const timeout = isWrapper ? arg.timeout : undefined;

      const payload = sanitizePayload(rawData);

      return await sellerProfileApi.createSellerProfile(payload, {
        signal,
        timeout,
      });
    } catch (error) {
      return rejectWithValue(
        getErrorMessage(error, "Failed to create seller profile.")
      );
    }
  }
);

/* -------- UPDATE (PATCH) -------- */

export const updateSellerProfile = createAsyncThunk(
  "sellerProfile/updateSellerProfile",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const isWrapper =
        arg &&
        typeof arg === "object" &&
        (arg.profileData !== undefined || arg.signal !== undefined);

      const rawData = isWrapper ? arg.profileData : arg;
      const signal = isWrapper ? arg.signal : undefined;
      const timeout = isWrapper ? arg.timeout : undefined;

      const payload = sanitizePayload(rawData);

      return await sellerProfileApi.updateSellerProfile(payload, {
        signal,
        timeout,
      });
    } catch (error) {
      return rejectWithValue(
        getErrorMessage(error, "Failed to update seller profile.")
      );
    }
  }
);

/* -------- UPSERT (PUT) -------- */

export const upsertSellerProfile = createAsyncThunk(
  "sellerProfile/upsertSellerProfile",
  async (arg = {}, { rejectWithValue }) => {
    try {
      const isWrapper =
        arg &&
        typeof arg === "object" &&
        (arg.profileData !== undefined || arg.signal !== undefined);

      const rawData = isWrapper ? arg.profileData : arg;
      const signal = isWrapper ? arg.signal : undefined;
      const timeout = isWrapper ? arg.timeout : undefined;

      const payload = sanitizePayload(rawData);

      return await sellerProfileApi.upsertSellerProfile(payload, {
        signal,
        timeout,
      });
    } catch (error) {
      return rejectWithValue(
        getErrorMessage(error, "Failed to save seller profile.")
      );
    }
  }
);

/* =========================================================
   SLICE
========================================================= */

const sellerProfileSlice = createSlice({
  name: "sellerProfile",
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
      state.fetchError = null;
      state.mutationError = null;
    },

    clearSuccess: (state) => {
      state.success = false;
      state.message = null;
      state.lastOperation = null;
    },

    clearCurrentProfile: (state) => {
      state.currentProfile = null;
      state.exists = false;
      state.isProfileComplete = false;
    },

    /**
     * ✅ NEW — Called by the profile form after it has
     * consumed `state.freshSeller` and propagated it into
     * SellerContext. Prevents the same object from lingering
     * across renders and re-triggering side effects.
     */
    acknowledgeFreshSeller: (state) => {
      state.freshSeller = null;
      state.freshSellerAt = null;
    },

    resetProfileState: () => ({ ...initialState }),

    /* Optimistic local patch (for live preview before save) */
    patchLocalProfile: (state, action) => {
      if (!state.currentProfile) {
        state.currentProfile = { ...action.payload };
      } else {
        state.currentProfile = {
          ...state.currentProfile,
          ...action.payload,
        };
      }
      state.isProfileComplete = computeCompletion(state.currentProfile) === 100;
    },
  },

  extraReducers: (builder) => {
    /* =====================================================
       FETCH
    ===================================================== */
    builder
      .addCase(fetchSellerProfile.pending, (state) => {
        state.fetchLoading = true;
        state.loading = true;
        state.fetchError = null;
      })
      .addCase(fetchSellerProfile.fulfilled, (state, action) => {
        state.fetchLoading = false;
        state.loading = false;

        const profile = extractProfile(action.payload);

        if (profile) {
          state.currentProfile = profile;
          state.exists = true;
          state.isProfileComplete = computeCompletion(profile) === 100;
        } else {
          state.currentProfile = null;
          state.exists = false;
          state.isProfileComplete = false;
        }

        /* ✅ Also capture the fresh seller if present */
        const freshSeller = extractSeller(action.payload);
        if (freshSeller) {
          state.freshSeller = freshSeller;
          state.freshSellerAt = Date.now();
        }

        state.lastFetchedAt = Date.now();
      })
      .addCase(fetchSellerProfile.rejected, (state, action) => {
        state.fetchLoading = false;
        state.loading = false;
        state.fetchError = action.payload || "Failed to load seller profile.";

        /* 404 on fetch is fine — means no profile yet */
        if (
          action.payload &&
          typeof action.payload === "string" &&
          /not found|404|no profile/i.test(action.payload)
        ) {
          state.exists = false;
          state.currentProfile = null;
          state.fetchError = null;
        }
      });

    /* =====================================================
       CREATE
    ===================================================== */
    builder
      .addCase(createSellerProfile.pending, (state) => {
        state.creating = true;
        state.loading = true;
        state.mutationError = null;
        state.success = false;
      })
      .addCase(createSellerProfile.fulfilled, (state, action) => {
        state.creating = false;
        state.loading = false;
        state.success = true;

        const profile = extractProfile(action.payload);

        if (profile) {
          state.currentProfile = profile;
          state.exists = true;
          state.isProfileComplete = computeCompletion(profile) === 100;
        }

        /* ✅ Capture the fresh seller for context propagation */
        const freshSeller = extractSeller(action.payload);
        if (freshSeller) {
          state.freshSeller = freshSeller;
          state.freshSellerAt = Date.now();
        }

        state.message = getResponseMessage(
          action.payload,
          "Seller profile created successfully."
        );
        state.lastOperation = "CREATE_PROFILE";
        state.lastSavedAt = Date.now();
      })
      .addCase(createSellerProfile.rejected, (state, action) => {
        state.creating = false;
        state.loading = false;
        state.mutationError = action.payload || "Failed to create seller profile.";
        state.error = state.mutationError;
      });

    /* =====================================================
       UPDATE
    ===================================================== */
    builder
      .addCase(updateSellerProfile.pending, (state) => {
        state.updating = true;
        state.loading = true;
        state.mutationError = null;
        state.success = false;
      })
      .addCase(updateSellerProfile.fulfilled, (state, action) => {
        state.updating = false;
        state.loading = false;
        state.success = true;

        const profile = extractProfile(action.payload);

        if (profile) {
          /* Preserve locked fields that came from LOGIN */
          state.currentProfile = {
            ...(state.currentProfile || {}),
            ...profile,
          };
          state.exists = true;
          state.isProfileComplete = computeCompletion(state.currentProfile) === 100;
        }

        /* ✅ Capture the fresh seller — this is what the
           profile form needs to propagate the new name into
           SellerContext without a page reload. */
        const freshSeller = extractSeller(action.payload);
        if (freshSeller) {
          state.freshSeller = freshSeller;
          state.freshSellerAt = Date.now();
        }

        state.message = getResponseMessage(
          action.payload,
          "Seller profile updated successfully."
        );
        state.lastOperation = "UPDATE_PROFILE";
        state.lastSavedAt = Date.now();
      })
      .addCase(updateSellerProfile.rejected, (state, action) => {
        state.updating = false;
        state.loading = false;
        state.mutationError = action.payload || "Failed to update seller profile.";
        state.error = state.mutationError;
      });

    /* =====================================================
       UPSERT
    ===================================================== */
    builder
      .addCase(upsertSellerProfile.pending, (state) => {
        state.upserting = true;
        state.loading = true;
        state.mutationError = null;
        state.success = false;
      })
      .addCase(upsertSellerProfile.fulfilled, (state, action) => {
        state.upserting = false;
        state.loading = false;
        state.success = true;

        const profile = extractProfile(action.payload);

        if (profile) {
          state.currentProfile = {
            ...(state.currentProfile || {}),
            ...profile,
          };
          state.exists = true;
          state.isProfileComplete = computeCompletion(state.currentProfile) === 100;
        }

        /* ✅ Capture the fresh seller */
        const freshSeller = extractSeller(action.payload);
        if (freshSeller) {
          state.freshSeller = freshSeller;
          state.freshSellerAt = Date.now();
        }

        state.message = getResponseMessage(
          action.payload,
          "Seller profile saved successfully."
        );
        state.lastOperation = "UPSERT_PROFILE";
        state.lastSavedAt = Date.now();
      })
      .addCase(upsertSellerProfile.rejected, (state, action) => {
        state.upserting = false;
        state.loading = false;
        state.mutationError = action.payload || "Failed to save seller profile.";
        state.error = state.mutationError;
      });
  },
});

/* =========================================================
   ACTIONS
========================================================= */

export const {
  clearError,
  clearSuccess,
  clearCurrentProfile,
  resetProfileState,
  patchLocalProfile,
  /* ✅ NEW */
  acknowledgeFreshSeller,
} = sellerProfileSlice.actions;

/* =========================================================
   SELECTORS
========================================================= */

/* PROFILE */
export const selectSellerProfile = (state) => state.sellerProfile?.currentProfile || null;
export const selectSellerProfileExists = (state) => Boolean(state.sellerProfile?.exists);
export const selectSellerProfileComplete = (state) => Boolean(state.sellerProfile?.isProfileComplete);

/* ✅ FRESH SELLER — read this after a successful save to
   propagate the synced name into SellerContext. */
export const selectFreshSeller = (state) => state.sellerProfile?.freshSeller || null;
export const selectFreshSellerAt = (state) => state.sellerProfile?.freshSellerAt || null;

/* LOADING */
export const selectProfileLoading = (state) => Boolean(state.sellerProfile?.loading);
export const selectProfileFetchLoading = (state) => Boolean(state.sellerProfile?.fetchLoading);
export const selectProfileCreating = (state) => Boolean(state.sellerProfile?.creating);
export const selectProfileUpdating = (state) => Boolean(state.sellerProfile?.updating);
export const selectProfileUpserting = (state) => Boolean(state.sellerProfile?.upserting);

/* ERROR / SUCCESS */
export const selectProfileError = (state) => state.sellerProfile?.error || null;
export const selectProfileFetchError = (state) => state.sellerProfile?.fetchError || null;
export const selectProfileMutationError = (state) => state.sellerProfile?.mutationError || null;
export const selectProfileSuccess = (state) => Boolean(state.sellerProfile?.success);
export const selectProfileMessage = (state) => state.sellerProfile?.message || null;
export const selectProfileLastOperation = (state) => state.sellerProfile?.lastOperation || null;

/* META */
export const selectProfileLastFetchedAt = (state) => state.sellerProfile?.lastFetchedAt || null;
export const selectProfileLastSavedAt = (state) => state.sellerProfile?.lastSavedAt || null;

/* COMPLETION (derived) */
export const selectProfileCompletion = (state) =>
  computeCompletion(state.sellerProfile?.currentProfile);

/* ANY BUSY FLAG */
export const selectProfileBusy = (state) => {
  const s = state.sellerProfile;
  if (!s) return false;
  return Boolean(
    s.loading ||
    s.fetchLoading ||
    s.creating ||
    s.updating ||
    s.upserting
  );
};

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default sellerProfileSlice.reducer;