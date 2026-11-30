"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PROFILE ROUTES

   FILE:
   src/routes/seller/profile/sellerProfileRoutes.js

   MOUNTED AT:
   /api/seller/profile

   ENDPOINTS
   ---------------------------------------------------------
   GET    /api/seller/profile
   POST   /api/seller/profile
   PATCH  /api/seller/profile
   PUT    /api/seller/profile

   FLOW POSITION
   ---------------------------------------------------------
   SELLER LOGIN (email / phone captured at login)
       ↓
   JWT AUTHENTICATION (sellerId from JWT)
       ↓
   THIS ROUTER
       ↓
   EXISTS / NOT EXISTS
       ↓
   UNIVERSAL PRODUCT FORM

   IMPORTANT
   ---------------------------------------------------------
   Parent router already applies:
       authenticateSellerJWT
       rejectClientSellerIdentity

   DO NOT apply another authenticateSellerJWT here.

   ✅ FIXES IN THIS VERSION
   ---------------------------------------------------------
   • Removed the redundant `optionalImageCleanup` middleware
     from the chains. The upload middleware in
     uploadSellerProfileImage.js now self-manages cleanup
     via res.on("finish") / res.on("close") listeners.
   • `updateProfileChain` is now built from explicit
     middleware lists instead of `validateExtendedChain.slice(1)`.
     This makes it resilient to additions to
     `validateExtendedChain`.
   • `optionalImageUpload` is idempotent: if `req.file` is
     already populated by an outer middleware, it skips.
   • Kept the previous fixes:
       - sellerName / businessName are NOT required on create
       - rejectLoginLockedFields is part of createProfileChain
       - validateBodyStructure allows empty body when a file
         was uploaded
       - multipart/form-data image upload wired into
         POST / PATCH / PUT
   • PUT semantics documented: the full set of required
     fields (address / city / state / pincode) must be sent.
========================================================= */

const express = require("express");

const router = express.Router();

/* =========================================================
   CONTROLLER
========================================================= */

const sellerProfileController = require(
  "../../../controllers/seller/profile/sellerProfileController"
);

if (!sellerProfileController) {
  throw new TypeError(
    "[SJR CROWNIA] sellerProfileController could not be loaded."
  );
}

const {
  getSellerProfile,
  createSellerProfile,
  updateSellerProfile,
  upsertSellerProfile,
} = sellerProfileController;

const REQUIRED_CONTROLLER_METHODS = Object.freeze([
  ["getSellerProfile", getSellerProfile],
  ["createSellerProfile", createSellerProfile],
  ["updateSellerProfile", updateSellerProfile],
  ["upsertSellerProfile", upsertSellerProfile],
]);

for (const [name, fn] of REQUIRED_CONTROLLER_METHODS) {
  if (typeof fn !== "function") {
    throw new TypeError(
      `[SJR CROWNIA] sellerProfileController.${name} must be a function.`
    );
  }
}

/* =========================================================
   OPTIONAL IMAGE-UPLOAD MIDDLEWARE
   ---------------------------------------------------------
   Loaded lazily so the route module still works in
   environments where multer/sharp are not installed
   (e.g. read-only API deployments).
========================================================= */

let uploadSellerProfileImage = null;

try {
  ({
    uploadSellerProfileImage,
  } = require(
    "../../../middleware/seller/profile/uploadSellerProfileImage"
  ));
} catch (error) {
  if (process.env.NODE_ENV !== "production") {
    console.warn(
      "[sellerProfileRoutes] upload middleware unavailable:",
      error?.message
    );
  }
}

/**
 * Runs the upload middleware ONLY when the request is
 * multipart/form-data. JSON requests pass through untouched.
 *
 * Idempotent: if `req.file` or `req.profileImage` is already
 * populated (e.g. by an outer middleware), it skips.
 */
function optionalImageUpload(req, res, next) {
  if (typeof uploadSellerProfileImage !== "function") {
    return next();
  }

  /* Already handled by an outer middleware */
  if (req.file || req.profileImage || req.profileLogo || req.files) {
    return next();
  }

  const contentType = String(req.headers["content-type"] || "");

  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    return next();
  }

  return uploadSellerProfileImage(req, res, next);
}

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
  SELLER_NAME_MIN: 2,
  SELLER_NAME_MAX: 120,

  BUSINESS_NAME_MIN: 2,
  BUSINESS_NAME_MAX: 180,

  PHONE_MIN: 7,
  PHONE_MAX: 15,

  EMAIL_MIN: 5,
  EMAIL_MAX: 180,

  ADDRESS_MIN: 5,
  ADDRESS_MAX: 500,

  CITY_MIN: 2,
  CITY_MAX: 100,

  STATE_MIN: 2,
  STATE_MAX: 100,

  PINCODE_MIN: 4,
  PINCODE_MAX: 10,

  COUNTRY_MIN: 2,
  COUNTRY_MAX: 100,

  LANDMARK_MIN: 2,
  LANDMARK_MAX: 180,

  AREA_MIN: 2,
  AREA_MAX: 180,

  LATITUDE_MIN: -90,
  LATITUDE_MAX: 90,

  LONGITUDE_MIN: -180,
  LONGITUDE_MAX: 180,

  URL_MIN: 1,
  URL_MAX: 1000,

  BUSINESS_DETAILS_MIN: 2,
  BUSINESS_DETAILS_MAX: 5000,

  GST_LENGTH: 15,
  PAN_LENGTH: 10,
});

/* =========================================================
   ALLOWED BODY FIELDS
   ---------------------------------------------------------
   NOTE: email / phone are NOT in this set because they are
   LOGIN-locked and are rejected by rejectLoginLockedFields.
========================================================= */

const ALLOWED_FIELDS = new Set([
  "sellerName",
  "businessName",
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

  /* Optional — alternate contacts */
  "alternatePhone",
  "whatsappNumber",

  /* Optional — business */
  "businessDetails",
  "gstNumber",
  "panNumber",
]);

/* =========================================================
   SERVER-CONTROLLED FIELDS
========================================================= */

const FORBIDDEN_FIELDS = new Set([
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

/* =========================================================
   LOGIN-LOCKED FIELDS
========================================================= */

const LOGIN_LOCKED_FIELDS = new Set(["email", "phone"]);

/* =========================================================
   REGEX
========================================================= */

const PHONE_REGEX = /^\+?[0-9]+$/;
const PINCODE_REGEX = /^[A-Za-z0-9\- ]+$/;
const GST_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const URL_REGEX = /^(https?:\/\/[^\s]+|\/[^\s]+)$/i;

/* =========================================================
   HELPERS
========================================================= */

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasOwn(object, property) {
  return Object.prototype.hasOwnProperty.call(object, property);
}

/* =========================================================
   ERROR RESPONDER
========================================================= */

function sendValidationError(
  res,
  { code, field, message, details = null, statusCode = 400 }
) {
  if (res.headersSent) return res;

  return res.status(statusCode).json({
    success: false,
    code,
    field,
    message,
    ...(details ? { details } : {}),
  });
}

/* =========================================================
   BODY STRUCTURE
   ---------------------------------------------------------
   Accepts an empty body when a file was uploaded via
   multipart/form-data (upload-only request).
========================================================= */

function validateBodyStructure(req, res, next) {
  const hasUploadedFile = Boolean(
    req.file ||
      req.profileImage ||
      req.profileLogo ||
      req.files?.profileImage?.length ||
      req.files?.logo?.length
  );

  if (req.body === undefined || req.body === null) {
    if (hasUploadedFile) {
      req.body = {};
      return next();
    }

    return sendValidationError(res, {
      code: "SELLER_PROFILE_BODY_REQUIRED",
      field: "body",
      message: "Seller profile request body is required.",
    });
  }

  if (!isPlainObject(req.body)) {
    return sendValidationError(res, {
      code: "INVALID_SELLER_PROFILE_BODY",
      field: "body",
      message: "Seller profile request body must be a JSON object.",
    });
  }

  if (Object.keys(req.body).length === 0 && !hasUploadedFile) {
    return sendValidationError(res, {
      code: "EMPTY_SELLER_PROFILE_BODY",
      field: "body",
      message: "Seller profile request body cannot be empty.",
    });
  }

  return next();
}

/* =========================================================
   FORBIDDEN FIELD CHECK
========================================================= */

function rejectForbiddenFields(req, res, next) {
  if (!isPlainObject(req.body)) return next();

  const forbiddenFields = Object.keys(req.body).filter((field) =>
    FORBIDDEN_FIELDS.has(field)
  );

  if (forbiddenFields.length > 0) {
    return sendValidationError(res, {
      code: "SELLER_PROFILE_FORBIDDEN_FIELDS",
      field: "body",
      message:
        "Server-controlled fields are not allowed in the seller profile payload.",
      details: forbiddenFields.map((field) => ({
        field,
        message: `${field} is controlled by the server.`,
      })),
    });
  }

  return next();
}

/* =========================================================
   LOGIN-LOCKED FIELD CHECK
   ---------------------------------------------------------
   MUST run before rejectUnknownFields so the client sees
   the correct "LOGIN-locked" error instead of a generic
   "unknown field" error.
========================================================= */

function rejectLoginLockedFields(req, res, next) {
  if (!isPlainObject(req.body)) return next();

  const supplied = Object.keys(req.body).filter((field) =>
    LOGIN_LOCKED_FIELDS.has(field)
  );

  if (supplied.length > 0) {
    return sendValidationError(res, {
      code: "SELLER_PROFILE_LOGIN_LOCKED_FIELDS",
      field: supplied[0],
      message:
        "email and phone are captured at LOGIN and cannot be changed from the profile.",
      details: supplied.map((field) => ({
        field,
        message: `${field} is LOGIN-locked.`,
      })),
    });
  }

  return next();
}

/* =========================================================
   UNKNOWN FIELD CHECK
========================================================= */

function rejectUnknownFields(req, res, next) {
  if (!isPlainObject(req.body)) return next();

  const unknownFields = Object.keys(req.body).filter(
    (field) => !ALLOWED_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    return sendValidationError(res, {
      code: "SELLER_PROFILE_UNKNOWN_FIELDS",
      field: "body",
      message: "Seller profile request contains unsupported fields.",
      details: unknownFields.map((field) => ({
        field,
        message: `${field} is not allowed in the seller profile payload.`,
      })),
    });
  }

  return next();
}

/* =========================================================
   STRING FIELD VALIDATOR
========================================================= */

function validateStringField(
  body,
  field,
  min,
  max,
  { required = false, regex = null, regexMessage = null } = {}
) {
  if (!hasOwn(body, field)) {
    if (required) {
      return {
        code: `${field.toUpperCase()}_REQUIRED`,
        field,
        message: `${field} is required.`,
      };
    }
    return null;
  }

  const value = body[field];

  if (value === undefined || value === null) {
    if (required) {
      return {
        code: `${field.toUpperCase()}_REQUIRED`,
        field,
        message: `${field} is required.`,
      };
    }
    return null;
  }

  if (typeof value !== "string") {
    return {
      code: `INVALID_${field.toUpperCase()}_TYPE`,
      field,
      message: `${field} must be a string.`,
    };
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    if (required) {
      return {
        code: `${field.toUpperCase()}_REQUIRED`,
        field,
        message: `${field} is required.`,
      };
    }
    return null;
  }

  if (trimmed.length < min) {
    return {
      code: `${field.toUpperCase()}_MIN_LENGTH`,
      field,
      message: `${field} must contain at least ${min} characters.`,
    };
  }

  if (trimmed.length > max) {
    return {
      code: `${field.toUpperCase()}_MAX_LENGTH`,
      field,
      message: `${field} must not exceed ${max} characters.`,
    };
  }

  if (regex && !regex.test(trimmed)) {
    return {
      code: `INVALID_${field.toUpperCase()}_FORMAT`,
      field,
      message: regexMessage || `${field} format is invalid.`,
    };
  }

  body[field] = trimmed;
  return null;
}

/* =========================================================
   REQUIRED (*) STRING FIELDS  (address / city / state / pincode)
   ---------------------------------------------------------
   sellerName / businessName are AUTO-FILLED by the model
   from the Seller row when omitted. They are validated only
   if the client supplies them.
========================================================= */

function validateRequiredFields(req, res, next) {
  const body = req.body;

  /* Truly required — the model hook does NOT auto-fill these. */
  const requiredList = [
    ["address", LIMITS.ADDRESS_MIN, LIMITS.ADDRESS_MAX, null, null],
    ["city", LIMITS.CITY_MIN, LIMITS.CITY_MAX, null, null],
    ["state", LIMITS.STATE_MIN, LIMITS.STATE_MAX, null, null],
    [
      "pincode",
      LIMITS.PINCODE_MIN,
      LIMITS.PINCODE_MAX,
      PINCODE_REGEX,
      "Pincode may contain only letters, numbers, spaces, and hyphens.",
    ],
  ];

  for (const [field, min, max, regex, regexMessage] of requiredList) {
    const error = validateStringField(body, field, min, max, {
      required: true,
      regex,
      regexMessage,
    });
    if (error) return sendValidationError(res, error);
  }

  /* sellerName / businessName — OPTIONAL on create because
     the model fills them from the Seller row when missing. */
  const optionalNamedFields = [
    ["sellerName", LIMITS.SELLER_NAME_MIN, LIMITS.SELLER_NAME_MAX],
    ["businessName", LIMITS.BUSINESS_NAME_MIN, LIMITS.BUSINESS_NAME_MAX],
  ];

  for (const [field, min, max] of optionalNamedFields) {
    const error = validateStringField(body, field, min, max, {
      required: false,
    });
    if (error) return sendValidationError(res, error);
  }

  return next();
}

/* =========================================================
   OPTIONAL STRING FIELDS
========================================================= */

function validateOptionalFields(req, res, next) {
  const body = req.body;

  const optionalList = [
    ["country", LIMITS.COUNTRY_MIN, LIMITS.COUNTRY_MAX],
    ["landmark", LIMITS.LANDMARK_MIN, LIMITS.LANDMARK_MAX],
    ["area", LIMITS.AREA_MIN, LIMITS.AREA_MAX],
    [
      "businessDetails",
      LIMITS.BUSINESS_DETAILS_MIN,
      LIMITS.BUSINESS_DETAILS_MAX,
    ],
  ];

  for (const [field, min, max] of optionalList) {
    const error = validateStringField(body, field, min, max);
    if (error) return sendValidationError(res, error);
  }

  return next();
}

/* =========================================================
   URL FIELDS  (profileImage / logo / googleMapUrl)
========================================================= */

function validateUrlFields(req, res, next) {
  const body = req.body;

  const urlFields = ["profileImage", "logo", "googleMapUrl"];

  for (const field of urlFields) {
    const error = validateStringField(
      body,
      field,
      LIMITS.URL_MIN,
      LIMITS.URL_MAX,
      {
        regex: URL_REGEX,
        regexMessage: `${field} must be a valid HTTP/HTTPS URL or relative path.`,
      }
    );
    if (error) return sendValidationError(res, error);
  }

  return next();
}

/* =========================================================
   ALTERNATE PHONE / WHATSAPP
========================================================= */

function validateAlternatePhones(req, res, next) {
  const body = req.body;
  const phoneFields = ["alternatePhone", "whatsappNumber"];

  for (const field of phoneFields) {
    if (!hasOwn(body, field)) continue;

    const value = body[field];

    if (value === undefined || value === null) continue;

    if (typeof value !== "string") {
      return sendValidationError(res, {
        code: `INVALID_${field.toUpperCase()}_TYPE`,
        field,
        message: `${field} must be a string.`,
      });
    }

    const cleaned = value.replace(/[\s\-().]/g, "").trim();

    if (cleaned.length === 0) {
      body[field] = null;
      continue;
    }

    if (
      cleaned.length < LIMITS.PHONE_MIN ||
      cleaned.length > LIMITS.PHONE_MAX
    ) {
      return sendValidationError(res, {
        code: `${field.toUpperCase()}_LENGTH`,
        field,
        message: `${field} must be between ${LIMITS.PHONE_MIN} and ${LIMITS.PHONE_MAX} digits.`,
      });
    }

    if (!PHONE_REGEX.test(cleaned)) {
      return sendValidationError(res, {
        code: `INVALID_${field.toUpperCase()}_FORMAT`,
        field,
        message: `${field} may contain only digits, optionally prefixed with +.`,
      });
    }

    body[field] = cleaned;
  }

  return next();
}

/* =========================================================
   LATITUDE / LONGITUDE
========================================================= */

function validateLocationNumbers(req, res, next) {
  const body = req.body;

  const geoFields = [
    ["latitude", LIMITS.LATITUDE_MIN, LIMITS.LATITUDE_MAX],
    ["longitude", LIMITS.LONGITUDE_MIN, LIMITS.LONGITUDE_MAX],
  ];

  for (const [field, min, max] of geoFields) {
    if (!hasOwn(body, field)) continue;

    const value = body[field];

    if (value === undefined || value === null || value === "") {
      body[field] = null;
      continue;
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
      return sendValidationError(res, {
        code: `INVALID_${field.toUpperCase()}`,
        field,
        message: `${field} must be a valid number.`,
      });
    }

    if (number < min || number > max) {
      return sendValidationError(res, {
        code: `${field.toUpperCase()}_OUT_OF_RANGE`,
        field,
        message: `${field} must be between ${min} and ${max}.`,
      });
    }

    body[field] = number;
  }

  return next();
}

/* =========================================================
   GST / PAN
========================================================= */

function validateTaxFields(req, res, next) {
  const body = req.body;

  if (hasOwn(body, "gstNumber")) {
    const value = body.gstNumber;

    if (value === undefined || value === null || value === "") {
      body.gstNumber = null;
    } else if (typeof value !== "string") {
      return sendValidationError(res, {
        code: "INVALID_GST_NUMBER_TYPE",
        field: "gstNumber",
        message: "gstNumber must be a string.",
      });
    } else {
      const normalized = value.trim().toUpperCase();

      if (normalized.length === 0) {
        body.gstNumber = null;
      } else if (normalized.length !== LIMITS.GST_LENGTH) {
        return sendValidationError(res, {
          code: "INVALID_GST_NUMBER_LENGTH",
          field: "gstNumber",
          message: `gstNumber must be exactly ${LIMITS.GST_LENGTH} characters.`,
        });
      } else if (!GST_REGEX.test(normalized)) {
        return sendValidationError(res, {
          code: "INVALID_GST_NUMBER_FORMAT",
          field: "gstNumber",
          message: "gstNumber must be a valid 15-character GSTIN.",
        });
      } else {
        body.gstNumber = normalized;
      }
    }
  }

  if (hasOwn(body, "panNumber")) {
    const value = body.panNumber;

    if (value === undefined || value === null || value === "") {
      body.panNumber = null;
    } else if (typeof value !== "string") {
      return sendValidationError(res, {
        code: "INVALID_PAN_NUMBER_TYPE",
        field: "panNumber",
        message: "panNumber must be a string.",
      });
    } else {
      const normalized = value.trim().toUpperCase();

      if (normalized.length === 0) {
        body.panNumber = null;
      } else if (normalized.length !== LIMITS.PAN_LENGTH) {
        return sendValidationError(res, {
          code: "INVALID_PAN_NUMBER_LENGTH",
          field: "panNumber",
          message: `panNumber must be exactly ${LIMITS.PAN_LENGTH} characters.`,
        });
      } else if (!PAN_REGEX.test(normalized)) {
        return sendValidationError(res, {
          code: "INVALID_PAN_NUMBER_FORMAT",
          field: "panNumber",
          message: "panNumber must be a valid 10-character PAN.",
        });
      } else {
        body.panNumber = normalized;
      }
    }
  }

  return next();
}

/* =========================================================
   ✅ EXTENDED VALIDATOR COMPONENTS
   ---------------------------------------------------------
   Each validator is a separate reference so the chains can
   list them explicitly. This avoids the fragile pattern of
   `validateExtendedChain.slice(1)`.
========================================================= */

const EXTENDED_VALIDATORS = Object.freeze({
  optional: validateOptionalFields,
  url: validateUrlFields,
  alternatePhones: validateAlternatePhones,
  locationNumbers: validateLocationNumbers,
  tax: validateTaxFields,
});

/* =========================================================
   MIDDLEWARE CHAINS
   ---------------------------------------------------------
   CREATE (POST, PUT) — full validation
     - address / city / state / pincode are REQUIRED
     - sellerName / businessName validated only if present
     - email / phone REJECTED at the route level
     - optional fields validated if present

   UPDATE (PATCH) — partial validation
     - only fields present in the payload are validated
     - email / phone REJECTED at the route level
========================================================= */

const createProfileChain = [
  optionalImageUpload,
  validateBodyStructure,
  rejectForbiddenFields,
  rejectLoginLockedFields,
  rejectUnknownFields,
  validateRequiredFields,
  EXTENDED_VALIDATORS.optional,
  EXTENDED_VALIDATORS.url,
  EXTENDED_VALIDATORS.alternatePhones,
  EXTENDED_VALIDATORS.locationNumbers,
  EXTENDED_VALIDATORS.tax,
];

const updateProfileChain = [
  optionalImageUpload,
  validateBodyStructure,
  rejectForbiddenFields,
  rejectLoginLockedFields,
  rejectUnknownFields,
  EXTENDED_VALIDATORS.optional,
  EXTENDED_VALIDATORS.url,
  EXTENDED_VALIDATORS.alternatePhones,
  EXTENDED_VALIDATORS.locationNumbers,
  EXTENDED_VALIDATORS.tax,
];

/* =========================================================
   ROUTES
   ---------------------------------------------------------
   Parent router already applies:
       authenticateSellerJWT
       rejectClientSellerIdentity
========================================================= */

/* ---------------------------------------------------------
   GET /api/seller/profile
--------------------------------------------------------- */

router.get("/", getSellerProfile);

/* ---------------------------------------------------------
   POST /api/seller/profile
   First-time create.
   sellerName / businessName / email / phone are auto-filled
   from the Seller row when omitted.
--------------------------------------------------------- */

router.post("/", createProfileChain, createSellerProfile);

/* ---------------------------------------------------------
   PATCH /api/seller/profile
   Partial update. email + phone LOGIN-locked.
--------------------------------------------------------- */

router.patch("/", updateProfileChain, updateSellerProfile);

/* ---------------------------------------------------------
   PUT /api/seller/profile
   Full upsert.
   PUT has "replace" semantics: the full set of required
   fields (address / city / state / pincode) must be sent
   in the body.
--------------------------------------------------------- */

router.put("/", createProfileChain, upsertSellerProfile);

/* =========================================================
   EXPORT
========================================================= */

module.exports = router;

module.exports.LIMITS = LIMITS;
module.exports.ALLOWED_FIELDS = ALLOWED_FIELDS;
module.exports.FORBIDDEN_FIELDS = FORBIDDEN_FIELDS;
module.exports.LOGIN_LOCKED_FIELDS = LOGIN_LOCKED_FIELDS;