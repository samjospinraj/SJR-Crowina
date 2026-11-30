"use strict";

/**
 * =========================================================
 * SJR CROWNIA
 * SELLER PROFILE SERVICE
 *
 * FILE:
 * src/services/seller/profile/sellerProfileService.js
 *
 * ✅ FIXES IN THIS VERSION
 * ---------------------------------------------------------
 * • upsertSellerProfile is now race-safe:
 *     - uses a two-phase find + create/update
 *     - relies on the unique constraint if a concurrent
 *       request beats us to the insert
 * • Model-thrown "Seller is missing required account data"
 *   errors are wrapped with 422 / SELLER_PROFILE_SELLER_DATA_INCOMPLETE
 *   so the controller returns a clean response instead of a 500.
 * • logStart / logResult are gated behind NODE_ENV !== "production".
 * • Docstrings updated: the auto-fill now lives in the
 *   SellerProfile.beforeValidate hook (see SellerProfile.js).
 * • createSellerProfile no longer sends email / phone at all
 *   (they are 100% derived from the Seller row by the hook).
 * • Cleaner transaction handling in updateSellerProfile.
 * • Kept: sellerId BigInt validation, error shape, isProfileComplete
 *   recompute, email/phone lock at the service layer.
 * =========================================================
 */

const { sequelize } = require("../../../models");

const SellerProfile = require("../../../models/seller/profile/SellerProfile");

const {
  validateSellerProfileForCreate,
  validateSellerProfileForUpdate,

  REQUIRED_FIELDS,
  LOGIN_LOCKED_FIELDS,
  FRONTEND_CONTROLLED_FIELDS,

  LIMITS,
  DEFAULTS,

  isPlainObject,
  isProvided,
} = require(
  "../../../validators/seller/profile/sellerProfileValidator"
);

/* =========================================================
   NODE ENV
========================================================= */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

/* =========================================================
   CONSTANTS
========================================================= */

/**
 * Fields the caller is allowed to supply.
 * email / phone are auto-filled by the model's
 * beforeValidate hook from the parent Seller row.
 */
const PROFILE_FIELDS = Object.freeze([
  /* Caller may supply; auto-filled if missing */
  "sellerName",
  "businessName",

  /* Auto-filled from Seller — caller values are discarded */
  "phone",
  "email",

  /* Caller-supplied required fields */
  "address",
  "city",
  "state",
  "pincode",

  /* Optional — location */
  "country",
  "landmark",
  "area",
  "latitude",
  "longitude",
  "googleMapUrl",

  /* Optional — images */
  "profileImage",
  "logo",

  /* Optional — alternate contact */
  "alternatePhone",
  "whatsappNumber",

  /* Optional — business */
  "businessDetails",
  "gstNumber",
  "panNumber",
]);

/** Fields auto-filled from login/Seller at CREATE. */
const LOGIN_FIELDS = Object.freeze(["email", "phone"]);

/** Backend-managed source flags. */
const SOURCE_FIELDS = Object.freeze(["emailSource", "phoneSource"]);

/**
 * Fields the service must NEVER accept from the client.
 * Stripped at the service level regardless of the validator.
 */
const EXTRA_STRIPPED_FIELDS = Object.freeze([
  "id",
  "sellerId",
  "emailSource",
  "phoneSource",
  "isProfileComplete",
  "isActive",
  "createdAt",
  "updatedAt",
]);

/** Fields that must not be updated via PATCH. */
const UPDATE_LOCKED_FIELDS = Object.freeze(["email", "phone"]);

/* =========================================================
   ERROR HELPER
========================================================= */

const createError = (
  message,
  statusCode = 400,
  code = "SELLER_PROFILE_ERROR",
  details = undefined
) => {
  const error = new Error(message);

  error.name = "SellerProfileServiceError";
  error.statusCode = statusCode;
  error.status = statusCode;
  error.code = code;

  if (details !== undefined) {
    error.details = details;
    error.errors = details;
  }

  return error;
};

/**
 * Wrap an unknown error thrown by the model into a service
 * error with a proper statusCode / code.
 */
const wrapModelError = (error) => {
  if (!error) return error;

  /* Already a service error */
  if (error.name === "SellerProfileServiceError") return error;

  const message = String(error.message || "");

  /* Model auto-fill hook — missing Seller account data */
  if (message.startsWith("Cannot create SellerProfile:")) {
    const wrapped = createError(message, 422, "SELLER_PROFILE_SELLER_DATA_INCOMPLETE");
    wrapped.original = error;
    return wrapped;
  }

  /* Sequelize unique constraint */
  if (error.name === "SequelizeUniqueConstraintError") {
    const wrapped = createError(
      "Seller profile already exists.",
      409,
      "SELLER_PROFILE_ALREADY_EXISTS"
    );
    wrapped.original = error;
    return wrapped;
  }

  /* Sequelize validation errors */
  if (error.name === "SequelizeValidationError") {
    const details = (error.errors || []).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    const wrapped = createError(
      "Seller profile validation failed.",
      422,
      "SELLER_PROFILE_VALIDATION_ERROR",
      details
    );
    wrapped.original = error;
    return wrapped;
  }

  return error;
};

/* =========================================================
   HELPERS
========================================================= */

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function cleanUndefined(object = {}) {
  const result = {};

  for (const [key, value] of Object.entries(object)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }

  return result;
}

function pickFields(source = {}, allowedFields = []) {
  const result = {};

  if (!isPlainObject(source)) {
    return result;
  }

  for (const field of allowedFields) {
    if (source[field] !== undefined) {
      result[field] = source[field];
    }
  }

  return result;
}

/**
 * Strip fields the client must NEVER control.
 */
function stripFrontendControlledFields(payload = {}) {
  const safe = { ...payload };

  for (const field of FRONTEND_CONTROLLED_FIELDS) {
    delete safe[field];
  }

  for (const field of EXTRA_STRIPPED_FIELDS) {
    delete safe[field];
  }

  return safe;
}

/**
 * Strip fields that cannot be updated via PATCH.
 * email / phone are login-locked.
 */
function stripUpdateLockedFields(payload = {}) {
  const safe = { ...payload };

  for (const field of UPDATE_LOCKED_FIELDS) {
    delete safe[field];
  }

  return safe;
}

/**
 * Validate sellerId — required (*), positive integer.
 * MUST come from JWT.
 *
 * Uses BigInt internally so BIGINT.UNSIGNED columns
 * beyond Number.MAX_SAFE_INTEGER work correctly.
 * Returns a STRING (safe for Sequelize BIGINT columns).
 */
function validateSellerId(sellerId) {
  if (sellerId === undefined || sellerId === null || sellerId === "") {
    throw createError(
      "Authenticated seller is required.",
      401,
      "SELLER_AUTH_REQUIRED"
    );
  }

  let bigValue;

  if (typeof sellerId === "bigint") {
    bigValue = sellerId;
  } else if (typeof sellerId === "number") {
    if (!Number.isFinite(sellerId) || !Number.isInteger(sellerId)) {
      throw createError(
        "Invalid authenticated seller ID.",
        401,
        "INVALID_SELLER_ID"
      );
    }
    bigValue = BigInt(sellerId);
  } else if (typeof sellerId === "string") {
    const value = sellerId.trim();
    if (!/^\d+$/.test(value)) {
      throw createError(
        "Invalid authenticated seller ID.",
        401,
        "INVALID_SELLER_ID"
      );
    }
    try {
      bigValue = BigInt(value);
    } catch {
      throw createError(
        "Invalid authenticated seller ID.",
        401,
        "INVALID_SELLER_ID"
      );
    }
  } else {
    throw createError(
      "Invalid authenticated seller ID.",
      401,
      "INVALID_SELLER_ID"
    );
  }

  if (bigValue < 1n) {
    throw createError(
      "Seller ID must be greater than 0.",
      401,
      "SELLER_ID_OUT_OF_RANGE"
    );
  }

  return bigValue.toString();
}

/* =========================================================
   AUTO-COMPUTE isProfileComplete
========================================================= */

const REQUIRED_FOR_COMPLETION = Object.freeze([
  "sellerName",
  "businessName",
  "phone",
  "email",
  "address",
  "city",
  "state",
  "pincode",
]);

function computeIsProfileComplete(profile) {
  if (!profile) return false;

  for (const field of REQUIRED_FOR_COMPLETION) {
    const value = profile[field];

    if (
      value === undefined ||
      value === null ||
      (typeof value === "string" && value.trim() === "")
    ) {
      return false;
    }
  }

  return true;
}

/* =========================================================
   LOGGING (dev only)
========================================================= */

function logStart(action, sellerId, extra = {}) {
  if (IS_PRODUCTION) return;

  console.log(
    "\n╔══════════════════════════════════════════════════════╗"
  );
  console.log(
    "║  SJR CROWNIA — SELLER PROFILE SERVICE               ║"
  );
  console.log(
    "╚══════════════════════════════════════════════════════╝"
  );
  console.log("► ACTION              :", action);
  console.log("► SELLER ID           :", sellerId);
  console.log(
    "► REQUIRED (*) FIELDS :",
    REQUIRED_FIELDS.join(", ")
  );
  console.log(
    "► LOGIN-LOCKED FIELDS :",
    LOGIN_LOCKED_FIELDS.join(", ")
  );

  if (Object.keys(extra).length > 0) {
    console.log("► EXTRA               :", JSON.stringify(extra));
  }

  console.log(
    "──────────────────────────────────────────────────────"
  );
}

/* =========================================================
   GET SELLER PROFILE
========================================================= */

async function getSellerProfile(sellerId, options = {}) {
  const { transaction = null } = options;

  const normalizedSellerId = validateSellerId(sellerId);

  logStart("GET_SELLER_PROFILE", normalizedSellerId);

  const profile = await SellerProfile.findOne({
    where: { sellerId: normalizedSellerId },
    transaction,
  });

  if (!profile) {
    if (!IS_PRODUCTION) console.log("► RESULT              : NOT FOUND");
    return { exists: false, profile: null };
  }

  if (!IS_PRODUCTION) {
    console.log("► RESULT              : FOUND");
    console.log(
      "► PROFILE COMPLETE    :",
      Boolean(profile.isProfileComplete)
    );
  }

  return { exists: true, profile };
}

async function getSellerProfileOrThrow(sellerId, options = {}) {
  const result = await getSellerProfile(sellerId, options);
  if (!result.exists || !result.profile) {
    throw createError(
      "Seller profile not found. Please create it first.",
      404,
      "SELLER_PROFILE_NOT_FOUND"
    );
  }
  return result.profile;
}

/* =========================================================
   CREATE SELLER PROFILE (FIRST-TIME SELLER)
   ---------------------------------------------------------
   • email + phone are auto-filled by the SellerProfile
     model's `beforeValidate` hook from the parent Seller row.
   • sellerName / businessName are also auto-filled if the
     caller omits them.
   • The service NEVER sets email / phone directly.
========================================================= */

async function createSellerProfile({
  sellerId,
  body = {},
  loginContext = {},
  transaction: externalTransaction = null,
}) {
  const normalizedSellerId = validateSellerId(sellerId);

  logStart("CREATE_SELLER_PROFILE", normalizedSellerId);

  if (!isPlainObject(body)) {
    throw createError(
      "Seller profile payload must be an object.",
      400,
      "INVALID_SELLER_PROFILE_BODY"
    );
  }

  /* loginContext is kept as an optional hint but the model
     hook reads from the Seller row directly. */
  if (!isPlainObject(loginContext)) {
    throw createError(
      "Login context must be an object.",
      400,
      "INVALID_LOGIN_CONTEXT"
    );
  }

  /* Strip frontend-controlled fields */
  const safeBody = stripFrontendControlledFields(body);

  /* email / phone are auto-filled — never accept them here */
  delete safeBody.email;
  delete safeBody.phone;

  /* Validate remaining fields */
  const validation = validateSellerProfileForCreate(safeBody);

  if (!validation.valid) {
    throw createError(
      "Seller profile validation failed.",
      422,
      "SELLER_PROFILE_VALIDATION_ERROR",
      validation.errors
    );
  }

  const transaction =
    externalTransaction || (await sequelize.transaction());

  const ownsTransaction = !externalTransaction;

  try {
    /* Ensure one profile per seller */
    const existing = await SellerProfile.findOne({
      where: { sellerId: normalizedSellerId },
      transaction,
    });

    if (existing) {
      throw createError(
        "Seller profile already exists. Use PATCH to update.",
        409,
        "SELLER_PROFILE_ALREADY_EXISTS"
      );
    }

    /* Build payload — email / phone are NOT included */
    const payload = cleanUndefined(pickFields(safeBody, PROFILE_FIELDS));
    payload.sellerId = normalizedSellerId;

    /* Create — the beforeValidate hook fills email / phone /
       sellerName / businessName from the Seller row. */
    const profile = await SellerProfile.create(payload, {
      transaction,
      validate: true,
    });

    /* Recompute isProfileComplete using the persisted instance
       (so auto-filled fields are counted). */
    const complete = computeIsProfileComplete(profile);

    if (profile.isProfileComplete !== complete) {
      await profile.update(
        { isProfileComplete: complete },
        { transaction, validate: true }
      );
    }

    if (ownsTransaction) {
      await transaction.commit();
    }

    if (!IS_PRODUCTION) {
      console.log("► RESULT              : ✅ CREATED");
      console.log("► PROFILE ID          :", profile.id);
      console.log(
        "► PROFILE COMPLETE    :",
        Boolean(profile.isProfileComplete)
      );
      console.log(
        "══════════════════════════════════════════════════════\n"
      );
    }

    return { created: true, profile };
  } catch (error) {
    if (ownsTransaction && !transaction.finished) {
      await transaction.rollback();
    }

    console.error(
      "[SJR CROWNIA] SELLER PROFILE CREATE FAILED:",
      {
        sellerId: normalizedSellerId,
        code: error?.code,
        message: error?.message,
      }
    );

    throw wrapModelError(error);
  }
}

/* =========================================================
   UPDATE SELLER PROFILE (PARTIAL / PATCH)
   ---------------------------------------------------------
   • email + phone are LOGIN-LOCKED → cannot be changed.
   • all other fields validated with min/max.
   • isProfileComplete recomputed in the same UPDATE.
========================================================= */

async function updateSellerProfile({
  sellerId,
  body = {},
  transaction: externalTransaction = null,
}) {
  const normalizedSellerId = validateSellerId(sellerId);

  logStart("UPDATE_SELLER_PROFILE", normalizedSellerId);

  if (!isPlainObject(body)) {
    throw createError(
      "Seller profile payload must be an object.",
      400,
      "INVALID_SELLER_PROFILE_BODY"
    );
  }

  /* Strip frontend-controlled fields */
  const safeBody = stripFrontendControlledFields(body);

  /* Hard-block email / phone at the service level */
  for (const field of UPDATE_LOCKED_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(safeBody, field)) {
      throw createError(
        `${field} is captured at LOGIN and cannot be changed from the profile.`,
        422,
        `${field.toUpperCase()}_LOGIN_LOCKED`
      );
    }
  }

  /* Validate (partial mode) */
  const validation = validateSellerProfileForUpdate(safeBody);

  if (!validation.valid) {
    throw createError(
      "Seller profile validation failed.",
      422,
      "SELLER_PROFILE_VALIDATION_ERROR",
      validation.errors
    );
  }

  const transaction =
    externalTransaction || (await sequelize.transaction());

  const ownsTransaction = !externalTransaction;

  try {
    /* Load existing profile (row-locked) */
    const profile = await SellerProfile.findOne({
      where: { sellerId: normalizedSellerId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!profile) {
      throw createError(
        "Seller profile not found. Please create it first.",
        404,
        "SELLER_PROFILE_NOT_FOUND"
      );
    }

    /* Only allow profile contract fields */
    const updateData = cleanUndefined(pickFields(safeBody, PROFILE_FIELDS));

    /* Belt-and-braces: never accept these */
    delete updateData.email;
    delete updateData.phone;
    delete updateData.isProfileComplete;
    delete updateData.isActive;
    delete updateData.emailSource;
    delete updateData.phoneSource;

    /* Compute isProfileComplete from the MERGED state */
    const previewInstance = {
      ...profile.get({ plain: true }),
      ...updateData,
    };
    const nextComplete = computeIsProfileComplete(previewInstance);

    const hasUpdates = Object.keys(updateData).length > 0;
    const completeChanged = profile.isProfileComplete !== nextComplete;

    if (hasUpdates || completeChanged) {
      await profile.update(
        { ...updateData, isProfileComplete: nextComplete },
        { transaction, validate: true }
      );
    }

    if (ownsTransaction) {
      await transaction.commit();
    }

    if (!IS_PRODUCTION) {
      console.log("► RESULT              : ✅ UPDATED");
      console.log("► PROFILE ID          :", profile.id);
      console.log(
        "► PROFILE COMPLETE    :",
        Boolean(profile.isProfileComplete)
      );
      console.log(
        "══════════════════════════════════════════════════════\n"
      );
    }

    return { updated: true, profile };
  } catch (error) {
    if (ownsTransaction && !transaction.finished) {
      await transaction.rollback();
    }

    console.error(
      "[SJR CROWNIA] SELLER PROFILE UPDATE FAILED:",
      {
        sellerId: normalizedSellerId,
        code: error?.code,
        message: error?.message,
      }
    );

    throw wrapModelError(error);
  }
}

/* =========================================================
   UPSERT SELLER PROFILE
   ---------------------------------------------------------
   Race-safe: if a concurrent request beats us to the
   insert, we fall through to the update path.

   ✅ FIX: no premature transaction commit. The unique
   constraint on sellerId handles the race.
========================================================= */

async function upsertSellerProfile({
  sellerId,
  body = {},
  loginContext = {},
}) {
  const normalizedSellerId = validateSellerId(sellerId);

  /* Look up first (no transaction needed — read is cheap) */
  const existing = await SellerProfile.findOne({
    where: { sellerId: normalizedSellerId },
  });

  if (existing) {
    /* Update path — strip email/phone so the login-locked
       guard in updateSellerProfile does not fire. */
    const safeBody = stripUpdateLockedFields(body);

    return updateSellerProfile({
      sellerId: normalizedSellerId,
      body: safeBody,
    });
  }

  try {
    return await createSellerProfile({
      sellerId: normalizedSellerId,
      body,
      loginContext,
    });
  } catch (error) {
    /* If a concurrent request beat us to the insert, fall
       through to update. */
    if (
      error?.code === "SELLER_PROFILE_ALREADY_EXISTS" ||
      error?.original?.name === "SequelizeUniqueConstraintError"
    ) {
      const safeBody = stripUpdateLockedFields(body);
      return updateSellerProfile({
        sellerId: normalizedSellerId,
        body: safeBody,
      });
    }

    throw error;
  }
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  /* Main operations */
  getSellerProfile,
  getSellerProfileOrThrow,
  createSellerProfile,
  updateSellerProfile,
  upsertSellerProfile,

  /* Helpers */
  validateSellerId,
  computeIsProfileComplete,
  stripFrontendControlledFields,
  stripUpdateLockedFields,
  pickFields,
  cleanUndefined,
  createError,
  wrapModelError,

  /* Constants */
  PROFILE_FIELDS,
  LOGIN_FIELDS,
  SOURCE_FIELDS,
  EXTRA_STRIPPED_FIELDS,
  UPDATE_LOCKED_FIELDS,
  REQUIRED_FOR_COMPLETION,

  /* Validator re-exports */
  REQUIRED_FIELDS,
  LOGIN_LOCKED_FIELDS,
  FRONTEND_CONTROLLED_FIELDS,
  LIMITS,
  DEFAULTS,
};