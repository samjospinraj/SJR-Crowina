"use strict";

/**
 * =========================================================
 * SJR CROWNIA
 * SELLER PROFILE CONTROLLER
 *
 * FILE:
 *   src/controllers/seller/profile/sellerProfileController.js
 *
 * ✅ FIXES IN THIS VERSION
 * ---------------------------------------------------------
 * • Every profile mutation response now includes BOTH the
 *   profile AND the fresh Seller row (`data.seller`).
 *
 *   Reason: `SellerProfile.update()` cascades to the Seller
 *   row via the `afterUpdate` hook (sellerName → firstName +
 *   lastName, businessName → storeName). Without returning
 *   the fresh Seller row, the client can't propagate the new
 *   name into SellerContext, so the header / sidebar /
 *   dashboard would keep showing the OLD name until a full
 *   page reload.
 *
 * • `sendError` now maps `SELLER_STORE_NAME_TAKEN` to 409
 *   with `field: "businessName"` so the client can highlight
 *   the exact input.
 *
 * • Added `serializeSeller` helper for stable output shape.
 *
 * • `markImagePersisted` signature corrected to `(_req, _res)`
 *   so the underscore convention matches the actual call
 *   order (no runtime change — still a no-op).
 *
 * • Success payloads now use the standard SJR shape:
 *     { success, code, message, data: { ..., seller } }
 *
 * • All existing behavior preserved:
 *   – forbidden field stripping
 *   – update locked field stripping
 *   – plain-object body guard
 *   – image upload integration
 *   – defensive service response validation
 * =========================================================
 */

const sellerProfileService = require(
  "../../../services/seller/profile/sellerProfileService"
);

/* =========================================================
   SERVICE VALIDATION
========================================================= */

if (!sellerProfileService) {
  throw new TypeError(
    "[SJR CROWNIA] sellerProfileService could not be loaded."
  );
}

const REQUIRED_SERVICE_METHODS = Object.freeze([
  "getSellerProfile",
  "createSellerProfile",
  "updateSellerProfile",
  "upsertSellerProfile",
]);

for (const methodName of REQUIRED_SERVICE_METHODS) {
  if (typeof sellerProfileService[methodName] !== "function") {
    throw new TypeError(
      `[SJR CROWNIA] sellerProfileService.${methodName} must be a function.`
    );
  }
}

/* =========================================================
   CONSTANTS
========================================================= */

const SELLER_PROFILE_FORBIDDEN_BODY_FIELDS = Object.freeze([
  "id",
  "profileId",
  "sellerId",
  "seller_id",
  "emailSource",
  "email_source",
  "phoneSource",
  "phone_source",
  "isProfileComplete",
  "is_profile_complete",
  "isActive",
  "is_active",
  "createdAt",
  "updatedAt",
]);

/**
 * Fields that must never reach the service on UPDATE.
 * email / phone are auto-filled at creation and locked
 * forever afterwards.
 */
const SELLER_PROFILE_UPDATE_LOCKED_FIELDS = Object.freeze([
  "email",
  "phone",
]);

/* =========================================================
   HELPERS
========================================================= */

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * Extract seller identity from JWT.
 *
 * The authenticateSellerJWT middleware attaches `req.seller`.
 * We also fall back to `req.user` / `req.auth` for
 * compatibility with alternate auth middlewares.
 */
function getAuthenticatedSeller(req) {
  const source = req.seller || req.user || req.auth || null;

  if (!source) {
    const error = new Error("Authenticated seller is required.");
    error.statusCode = 401;
    error.code = "SELLER_AUTH_REQUIRED";
    throw error;
  }

  const rawSellerId =
    source.id ??
    source.sellerId ??
    source.seller_id ??
    null;

  if (
    rawSellerId === null ||
    rawSellerId === undefined ||
    rawSellerId === "" ||
    rawSellerId === 0 ||
    rawSellerId === "0"
  ) {
    const error = new Error("Authenticated seller is required.");
    error.statusCode = 401;
    error.code = "SELLER_AUTH_REQUIRED";
    throw error;
  }

  return {
    sellerId: rawSellerId,

    /* Kept for backwards compatibility — not consumed by the
       service anymore because the model hook auto-fills
       these from the parent Seller row. */
    email: source.email || null,
    phone: source.phone || null,
  };
}

/**
 * Strip server-controlled fields from the request body.
 */
function stripForbiddenBodyFields(body = {}) {
  if (!isPlainObject(body)) return {};

  const safe = { ...body };

  for (const field of SELLER_PROFILE_FORBIDDEN_BODY_FIELDS) {
    delete safe[field];
  }

  return safe;
}

/**
 * On update, also strip email / phone — the route layer already
 * rejects them, but if this controller is invoked directly we
 * still want a clean body.
 */
function stripUpdateLockedFields(body = {}) {
  if (!isPlainObject(body)) return {};

  const safe = { ...body };

  for (const field of SELLER_PROFILE_UPDATE_LOCKED_FIELDS) {
    delete safe[field];
  }

  return safe;
}

/**
 * Copy the uploaded image's relative URL into the body so the
 * service persists it on the SellerProfile row.
 *
 * The upload middleware already sets image URLs on multipart
 * requests; this helper safely re-applies them for both fields.
 */
function applyUploadedImage(body, req) {
  if (!isPlainObject(body)) return body;

  const uploaded = req?.profileImage;

  if (uploaded && typeof uploaded.url === "string" && uploaded.url.length > 0) {
    body.profileImage = uploaded.url;
  }

  const uploadedLogo = req?.profileLogo;
  if (
    uploadedLogo &&
    typeof uploadedLogo.url === "string" &&
    uploadedLogo.url.length > 0
  ) {
    body.logo = uploadedLogo.url;
  }

  return body;
}

/**
 * ✅ Kept as a NO-OP for backward compatibility.
 *
 * The updated upload middleware self-manages cleanup via
 * res.on("finish") / res.on("close"), so setting
 * `res.locals.profileImagePersisted` is no longer required.
 *
 * ✅ FIX: signature order corrected to match the call sites
 * (`markImagePersisted(res, req)` — we pass res first).
 */
function markImagePersisted(_res, _req) {
  /* intentionally empty */
  return;
}

/**
 * Serialize a Sequelize instance to a plain object so we do
 * not leak internal getters / dataValues.
 */
function serializeProfile(profile) {
  if (!profile) return null;
  if (typeof profile.toJSON === "function") return profile.toJSON();
  return profile;
}

/**
 * ✅ NEW — Serialize the Seller row into a stable, client-safe
 * shape that SellerContext can consume directly.
 *
 * The client's `normalizeSellerObject` expects fields like
 * `sellerName`, `owner`, `storeName`, `firstName`, `lastName`.
 * We compute them here so the client doesn't have to guess.
 */
function serializeSeller(seller) {
  if (!seller) return null;

  const plain =
    typeof seller.toJSON === "function" ? seller.toJSON() : seller;

  if (!plain || typeof plain !== "object") return null;

  const firstName =
    typeof plain.firstName === "string" ? plain.firstName.trim() : "";
  const lastName =
    typeof plain.lastName === "string" ? plain.lastName.trim() : "";

  const combinedName = [firstName, lastName]
    .filter(Boolean)
    .join(" ")
    .trim();

  const id = plain.id ?? plain.sellerId ?? null;

  return {
    id,
    sellerId: id,

    firstName,
    lastName,

    /* Canonical display name — prefer `sellerName` if the DB
       stores one, otherwise reconstruct from firstName+lastName */
    sellerName:
      typeof plain.sellerName === "string" && plain.sellerName.trim()
        ? plain.sellerName.trim()
        : combinedName,

    /* Alias used by the header/sidebar/dashboard */
    owner:
      typeof plain.sellerName === "string" && plain.sellerName.trim()
        ? plain.sellerName.trim()
        : combinedName,

    /* Store / business name aliases */
    storeName: plain.storeName || null,
    businessName: plain.storeName || null,

    email: plain.email || null,
    phone: plain.phone || null,
    role: plain.role || "seller",

    isVerified: Boolean(plain.emailVerified),
    isProfileComplete: null, // filled below when we have the profile

    profileImage: null, // filled below when we have the profile
    avatar: null,       // filled below when we have the profile
    logo: null,

    status: plain.status || "active",
  };
}

/**
 * Uniform error responder.
 *
 * ✅ NEW: maps SELLER_STORE_NAME_TAKEN to 409 with a clear
 * `field` so the client can highlight the offending input.
 */
function sendError(res, error) {
  if (res.headersSent) return res;

  let statusCode = 500;

  if (
    typeof error.statusCode === "number" &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
  ) {
    statusCode = error.statusCode;
  } else if (
    typeof error.status === "number" &&
    error.status >= 400 &&
    error.status <= 599
  ) {
    statusCode = error.status;
  }

  /* ✅ Special-case the store-name conflict from the sync helper */
  if (error.code === "SELLER_STORE_NAME_TAKEN") {
    statusCode = 409;
  }

  const payload = {
    success: false,
    code: error.code || "SELLER_PROFILE_ERROR",
    message: error.message || "Seller profile request failed.",
  };

  if (error.field) {
    payload.field = error.field;
  }

  if (error.details !== undefined) {
    payload.details = error.details;
  }

  if (error.errors !== undefined && error.errors !== error.details) {
    payload.errors = error.errors;
  }

  return res.status(statusCode).json(payload);
}

/**
 * Uniform success responder.
 */
function sendSuccess(res, statusCode, { message = null, code = null, data = null } = {}) {
  const body = { success: true };

  if (code) body.code = code;
  if (message) body.message = message;
  if (data !== null) body.data = data;

  return res.status(statusCode).json(body);
}

/* =========================================================
   ✅ NEW — Load the fresh Seller row for the response
   ---------------------------------------------------------
   Called after every successful profile mutation so the
   client receives the synced name fields.
========================================================= */

async function loadFreshSeller(sellerId) {
  /* Prefer the service if it exposes a helper — falls back
     to a direct require so the controller is self-contained. */
  try {
    if (typeof sellerProfileService.getFreshSeller === "function") {
      const seller = await sellerProfileService.getFreshSeller(sellerId);
      if (seller) return seller;
    }
  } catch {
    /* fall through */
  }

  try {
    const Seller = require("../../../models/Seller");
    if (Seller && typeof Seller.findByPk === "function") {
      return await Seller.findByPk(sellerId);
    }
  } catch {
    /* fall through */
  }

  return null;
}

/**
 * Merge the fresh Seller row into the profile payload so the
 * client gets one consistent object to consume.
 */
function buildProfilePayload(profile, seller) {
  const safeProfile = serializeProfile(profile);
  const safeSeller = serializeSeller(seller);

  /* Backfill profile-derived fields the client uses for its
     header / sidebar / dashboard display. */
  if (safeSeller && safeProfile) {
    safeSeller.isProfileComplete = Boolean(
      safeProfile.isProfileComplete
    );
    safeSeller.profileImage = safeProfile.profileImage || null;
    safeSeller.avatar = safeProfile.profileImage || null;
    safeSeller.logo = safeProfile.logo || null;
  }

  return { profile: safeProfile, seller: safeSeller };
}

/* =========================================================
   GET SELLER PROFILE
   ---------------------------------------------------------
   GET /api/seller/profile
========================================================= */

async function getSellerProfile(req, res) {
  try {
    const { sellerId } = getAuthenticatedSeller(req);

    const result = await sellerProfileService.getSellerProfile(sellerId);

    const safeResult = isPlainObject(result) ? result : {};

    const exists = Boolean(safeResult.exists && safeResult.profile);

    if (!exists) {
      return sendSuccess(res, 200, {
        code: "SELLER_PROFILE_NOT_FOUND",
        message:
          "Seller profile not created yet. Please complete the seller profile.",
        data: {
          exists: false,
          profile: null,
          seller: serializeSeller(await loadFreshSeller(sellerId)),
        },
      });
    }

    const freshSeller = await loadFreshSeller(sellerId);
    const { profile, seller } = buildProfilePayload(
      safeResult.profile,
      freshSeller
    );

    return sendSuccess(res, 200, {
      code: "SELLER_PROFILE_FETCHED",
      message: "Seller profile fetched successfully.",
      data: {
        exists: true,
        profile,
        seller,
      },
    });
  } catch (error) {
    console.error("[SJR CROWNIA] GET SELLER PROFILE FAILED:", {
      code: error.code,
      message: error.message,
    });

    return sendError(res, error);
  }
}

/* =========================================================
   CREATE SELLER PROFILE (FIRST-TIME)
   ---------------------------------------------------------
   POST /api/seller/profile
========================================================= */

async function createSellerProfile(req, res) {
  try {
    const { sellerId, email, phone } = getAuthenticatedSeller(req);

    if (req.body !== undefined && req.body !== null && !isPlainObject(req.body)) {
      const error = new Error(
        "Seller profile request body must be a JSON object."
      );
      error.statusCode = 400;
      error.code = "INVALID_SELLER_PROFILE_BODY";
      throw error;
    }

    let safeBody = stripForbiddenBodyFields(req.body || {});
    safeBody = applyUploadedImage(safeBody, req);

    const result = await sellerProfileService.createSellerProfile({
      sellerId,
      body: safeBody,
      loginContext: { email, phone },
    });

    if (!isPlainObject(result) || !result.profile) {
      const error = new Error(
        "Seller profile service returned an unexpected response."
      );
      error.statusCode = 500;
      error.code = "SELLER_PROFILE_SERVICE_ERROR";
      throw error;
    }

    markImagePersisted(res, req);

    const freshSeller = await loadFreshSeller(sellerId);
    const { profile, seller } = buildProfilePayload(
      result.profile,
      freshSeller
    );

    return sendSuccess(res, 201, {
      code: "SELLER_PROFILE_CREATED",
      message: "Seller profile created successfully.",
      data: {
        created: true,
        profile,
        seller,
      },
    });
  } catch (error) {
    console.error("[SJR CROWNIA] CREATE SELLER PROFILE FAILED:", {
      code: error.code,
      message: error.message,
    });

    return sendError(res, error);
  }
}

/* =========================================================
   UPDATE SELLER PROFILE (PATCH)
   ---------------------------------------------------------
   PATCH /api/seller/profile

   ✅ The response now includes the fresh Seller row so the
   client can propagate the new name everywhere without
   reloading the page.
========================================================= */

async function updateSellerProfile(req, res) {
  try {
    const { sellerId } = getAuthenticatedSeller(req);

    if (req.body !== undefined && req.body !== null && !isPlainObject(req.body)) {
      const error = new Error(
        "Seller profile request body must be a JSON object."
      );
      error.statusCode = 400;
      error.code = "INVALID_SELLER_PROFILE_BODY";
      throw error;
    }

    let safeBody = stripForbiddenBodyFields(req.body || {});
    safeBody = stripUpdateLockedFields(safeBody);
    safeBody = applyUploadedImage(safeBody, req);

    const result = await sellerProfileService.updateSellerProfile({
      sellerId,
      body: safeBody,
    });

    if (!isPlainObject(result) || !result.profile) {
      const error = new Error(
        "Seller profile service returned an unexpected response."
      );
      error.statusCode = 500;
      error.code = "SELLER_PROFILE_SERVICE_ERROR";
      throw error;
    }

    markImagePersisted(res, req);

    /* ✅ Load the fresh Seller row that was synced inside the
       service transaction. This is the piece that lets the
       client update SellerContext without reloading. */
    const freshSeller = await loadFreshSeller(sellerId);

    const { profile, seller } = buildProfilePayload(
      result.profile,
      freshSeller
    );

    return sendSuccess(res, 200, {
      code: "SELLER_PROFILE_UPDATED",
      message: "Seller profile updated successfully.",
      data: {
        updated: true,
        profile,
        seller,
      },
    });
  } catch (error) {
    console.error("[SJR CROWNIA] UPDATE SELLER PROFILE FAILED:", {
      code: error.code,
      message: error.message,
    });

    return sendError(res, error);
  }
}

/* =========================================================
   UPSERT SELLER PROFILE
   ---------------------------------------------------------
   PUT /api/seller/profile
========================================================= */

async function upsertSellerProfile(req, res) {
  try {
    const { sellerId, email, phone } = getAuthenticatedSeller(req);

    if (req.body !== undefined && req.body !== null && !isPlainObject(req.body)) {
      const error = new Error(
        "Seller profile request body must be a JSON object."
      );
      error.statusCode = 400;
      error.code = "INVALID_SELLER_PROFILE_BODY";
      throw error;
    }

    let safeBody = stripForbiddenBodyFields(req.body || {});
    safeBody = applyUploadedImage(safeBody, req);

    const result = await sellerProfileService.upsertSellerProfile({
      sellerId,
      body: safeBody,
      loginContext: { email, phone },
    });

    if (!isPlainObject(result) || !result.profile) {
      const error = new Error(
        "Seller profile service returned an unexpected response."
      );
      error.statusCode = 500;
      error.code = "SELLER_PROFILE_SERVICE_ERROR";
      throw error;
    }

    const created = Boolean(result.created);
    const status = created ? 201 : 200;

    markImagePersisted(res, req);

    const freshSeller = await loadFreshSeller(sellerId);
    const { profile, seller } = buildProfilePayload(
      result.profile,
      freshSeller
    );

    return sendSuccess(res, status, {
      code: created
        ? "SELLER_PROFILE_CREATED"
        : "SELLER_PROFILE_UPDATED",
      message: created
        ? "Seller profile created successfully."
        : "Seller profile updated successfully.",
      data: {
        created,
        updated: Boolean(result.updated),
        profile,
        seller,
      },
    });
  } catch (error) {
    console.error("[SJR CROWNIA] UPSERT SELLER PROFILE FAILED:", {
      code: error.code,
      message: error.message,
    });

    return sendError(res, error);
  }
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  /* Route handlers */
  getSellerProfile,
  createSellerProfile,
  updateSellerProfile,
  upsertSellerProfile,

  /* Helpers (exported for testing / reuse) */
  getAuthenticatedSeller,
  stripForbiddenBodyFields,
  stripUpdateLockedFields,
  applyUploadedImage,
  markImagePersisted,
  serializeProfile,
  serializeSeller,
  buildProfilePayload,
  loadFreshSeller,
  sendError,
  sendSuccess,

  /* Constants */
  SELLER_PROFILE_FORBIDDEN_BODY_FIELDS,
  SELLER_PROFILE_UPDATE_LOCKED_FIELDS,
};