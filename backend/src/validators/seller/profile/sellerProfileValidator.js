"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PROFILE VALIDATOR

   FILE:
   src/validators/seller/profile/sellerProfileValidator.js

   FLOW POSITION
   ---------------------------------------------------------
   SELLER LOGIN (email / phone captured at login)
       ↓
   JWT AUTHENTICATION (sellerId from JWT)
       ↓
   GET SELLER PROFILE  ← THIS VALIDATOR
       ↓
   FIRST-TIME SELLER → VALIDATE → SAVE PROFILE
       ↓
   UNIVERSAL PRODUCT FORM

   RESPONSIBILITY
   ---------------------------------------------------------
   • Validate seller profile payload
   • Automatic Required (*) validation
   • Automatic type validation
   • Automatic min / max validation
   • Normalize phone / email / GST / PAN
   • Validate GSTIN / PAN format
   • Validate pincode / phone format
   • Validate OPTIONAL fields when supplied
   • Validate profile image URL
   • Validate alternate phone / WhatsApp number
   • Validate location fields
   • Block email / phone changes on UPDATE (LOGIN-locked)
   • Support partial update (PATCH)
   • Support first-time create (POST)
   • Never trust sellerId from frontend
   • Unknown-field protection

   REQUIRED (*) FIELDS (caller must provide on CREATE)
   ---------------------------------------------------------
   • address
   • city
   • state
   • pincode

   AUTO-FILLED FIELDS (filled from the Seller row by the
   SellerProfile model hook when the caller omits them)
   ---------------------------------------------------------
   • sellerName     ← Seller.firstName + Seller.lastName
   • businessName   ← Seller.storeName
   • phone          ← Seller.phone   (LOCKED)
   • email          ← Seller.email   (LOCKED)

   OPTIONAL FIELDS
   ---------------------------------------------------------
   • country              → default "India"
   • profileImage
   • alternatePhone
   • whatsappNumber
   • landmark
   • area
   • latitude
   • longitude
   • googleMapUrl
   • businessDetails
   • gstNumber
   • panNumber
   • logo

   LOCKED FIELDS (cannot be changed via profile update)
   ---------------------------------------------------------
   • email   ← comes from LOGIN / Seller
   • phone   ← comes from LOGIN / Seller

   IMPORTANT
   ---------------------------------------------------------
   • sellerId is NEVER trusted from the frontend.
   • sellerId MUST come from the authenticated JWT.
   • isProfileComplete / isActive are backend-controlled.

   ✅ FIXES IN THIS VERSION
   ---------------------------------------------------------
   • The main validation loop now iterates over EVERY rule
     (REQUIRED_FIELD_RULES + OPTIONAL_FIELD_RULES) instead of
     the short REQUIRED_FIELDS array. This ensures that
     client-supplied sellerName / businessName / email /
     phone are actually validated on CREATE.
   • Added validateFieldByRule() dispatcher — removes the
     inline branching and keeps the loop readable.
   • Auto-filled rule `required` flags removed: the field is
     required on CREATE only when the caller is expected to
     supply it, and the auto-fill list determines the
     fallback.
   • Logging gated behind NODE_ENV !== "production".
   • DEFAULTS.country = "India" is applied before validation.
========================================================= */

/* =========================================================
   NODE ENV
========================================================= */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

/* =========================================================
   REQUIRED FIELDS (caller MUST provide on CREATE)
   ---------------------------------------------------------
   The auto-filled fields are validated only if the caller
   supplies them — otherwise they are populated by the model
   hook from the Seller row.
========================================================= */

const REQUIRED_FIELDS = Object.freeze([
  "address",
  "city",
  "state",
  "pincode",
]);

/**
 * Fields auto-filled from the Seller row when missing on CREATE.
 * On CREATE, if the caller omits them, they are not required.
 * If the caller supplies them, they ARE validated.
 */
const AUTO_FILLED_FIELDS = Object.freeze([
  "sellerName",
  "businessName",
  "phone",
  "email",
]);

/**
 * Fields that cannot be changed via PATCH (LOGIN-locked).
 */
const LOGIN_LOCKED_FIELDS = Object.freeze([
  "email",
  "phone",
]);

/* =========================================================
   FIELD RULES
   ---------------------------------------------------------
   Every field the payload can contain has a rule here.
   `validateFieldByRule` dispatches based on `rule.type`.
========================================================= */

const FIELD_RULES = Object.freeze({
  /* ---------------------------------------------------
     AUTO-FILLED — validated only if supplied
  --------------------------------------------------- */
  sellerName: Object.freeze({
    type: "string",
    min: 2,
    max: 120,
    label: "Seller name",
  }),

  businessName: Object.freeze({
    type: "string",
    min: 2,
    max: 180,
    label: "Business name",
  }),

  phone: Object.freeze({
    type: "phone",
    min: 7,
    max: 15,
    label: "Phone number",
    pattern: /^\+?[0-9]+$/,
    patternMessage:
      "Phone number may contain only digits, optionally prefixed with +.",
  }),

  email: Object.freeze({
    type: "email",
    min: 5,
    max: 180,
    label: "Email",
  }),

  /* ---------------------------------------------------
     CALLER-REQUIRED ON CREATE
  --------------------------------------------------- */
  address: Object.freeze({
    type: "string",
    min: 5,
    max: 500,
    label: "Address",
  }),

  city: Object.freeze({
    type: "string",
    min: 2,
    max: 100,
    label: "City",
  }),

  state: Object.freeze({
    type: "string",
    min: 2,
    max: 100,
    label: "State",
  }),

  pincode: Object.freeze({
    type: "string",
    min: 4,
    max: 10,
    label: "Pincode",
    pattern: /^[A-Za-z0-9\- ]+$/,
    patternMessage:
      "Pincode may contain only letters, numbers, spaces, and hyphens.",
  }),

  /* ---------------------------------------------------
     OPTIONAL — LOCATION
  --------------------------------------------------- */
  country: Object.freeze({
    type: "string",
    min: 2,
    max: 100,
    label: "Country",
  }),

  landmark: Object.freeze({
    type: "string",
    min: 2,
    max: 180,
    label: "Landmark",
  }),

  area: Object.freeze({
    type: "string",
    min: 2,
    max: 180,
    label: "Area / Locality",
  }),

  latitude: Object.freeze({
    type: "number",
    min: -90,
    max: 90,
    label: "Latitude",
  }),

  longitude: Object.freeze({
    type: "number",
    min: -180,
    max: 180,
    label: "Longitude",
  }),

  googleMapUrl: Object.freeze({
    type: "url",
    min: 1,
    max: 1000,
    label: "Google map URL",
  }),

  /* ---------------------------------------------------
     OPTIONAL — IMAGES
  --------------------------------------------------- */
  profileImage: Object.freeze({
    type: "url",
    min: 1,
    max: 1000,
    label: "Profile image URL",
  }),

  logo: Object.freeze({
    type: "url",
    min: 1,
    max: 1000,
    label: "Logo URL",
  }),

  /* ---------------------------------------------------
     OPTIONAL — ALTERNATE CONTACT
  --------------------------------------------------- */
  alternatePhone: Object.freeze({
    type: "phone",
    min: 7,
    max: 15,
    label: "Alternate phone number",
    pattern: /^\+?[0-9]+$/,
    patternMessage:
      "Alternate phone may contain only digits, optionally prefixed with +.",
  }),

  whatsappNumber: Object.freeze({
    type: "phone",
    min: 7,
    max: 15,
    label: "WhatsApp number",
    pattern: /^\+?[0-9]+$/,
    patternMessage:
      "WhatsApp number may contain only digits, optionally prefixed with +.",
  }),

  /* ---------------------------------------------------
     OPTIONAL — BUSINESS
  --------------------------------------------------- */
  businessDetails: Object.freeze({
    type: "string",
    min: 2,
    max: 5000,
    label: "Business details",
  }),

  gstNumber: Object.freeze({
    type: "string",
    min: 15,
    max: 15,
    label: "GST number",
    pattern: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
    patternMessage: "GST number must be a valid 15-character GSTIN.",
  }),

  panNumber: Object.freeze({
    type: "string",
    min: 10,
    max: 10,
    label: "PAN number",
    pattern: /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/,
    patternMessage: "PAN number must be a valid 10-character PAN.",
  }),
});

/* Backwards-compatible aliases for external callers */
const REQUIRED_FIELD_RULES = Object.freeze(
  Object.fromEntries(
    Object.entries(FIELD_RULES).filter(([key]) =>
      [
        "sellerName",
        "businessName",
        "phone",
        "email",
        "address",
        "city",
        "state",
        "pincode",
      ].includes(key)
    )
  )
);

const OPTIONAL_FIELD_RULES = Object.freeze(
  Object.fromEntries(
    Object.entries(FIELD_RULES).filter(
      ([key]) =>
        ![
          "sellerName",
          "businessName",
          "phone",
          "email",
          "address",
          "city",
          "state",
          "pincode",
        ].includes(key)
    )
  )
);

/* =========================================================
   ALLOWED FIELDS
========================================================= */

const ALLOWED_FIELDS = Object.freeze(Object.keys(FIELD_RULES));

/* =========================================================
   FRONTEND-CONTROLLED FIELDS
========================================================= */

const FRONTEND_CONTROLLED_FIELDS = Object.freeze([
  "id",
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
   DEFAULTS
========================================================= */

const DEFAULTS = Object.freeze({
  country: "India",
});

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

  LANDMARK_MIN: 2,
  LANDMARK_MAX: 180,

  AREA_MIN: 2,
  AREA_MAX: 180,

  CITY_MIN: 2,
  CITY_MAX: 100,

  STATE_MIN: 2,
  STATE_MAX: 100,

  PINCODE_MIN: 4,
  PINCODE_MAX: 10,

  COUNTRY_MIN: 2,
  COUNTRY_MAX: 100,

  LATITUDE_MIN: -90,
  LATITUDE_MAX: 90,

  LONGITUDE_MIN: -180,
  LONGITUDE_MAX: 180,

  BUSINESS_DETAILS_MIN: 2,
  BUSINESS_DETAILS_MAX: 5000,

  GST_LENGTH: 15,
  PAN_LENGTH: 10,

  URL_MIN: 1,
  URL_MAX: 1000,
});

/* =========================================================
   HELPERS
========================================================= */

const isPlainObject = (value) => {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

const isProvided = (value) => {
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  return true;
};

const shouldValidateField = (payload, field, partial) => {
  if (!partial) return true;
  return Object.prototype.hasOwnProperty.call(payload, field);
};

const getTrimmedString = (value) => {
  if (typeof value !== "string") return value;
  return value.trim();
};

const isValidEmail = (value) => {
  if (typeof value !== "string") return false;
  const email = value.trim();
  if (email.length < 5 || email.length > 180) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

const isValidUrl = (value) => {
  if (typeof value !== "string") return false;
  const url = value.trim();
  if (!url) return false;
  const isAbsoluteUrl = /^https?:\/\/[^\s]+$/i.test(url);
  const isRelativePath = /^\/[^\s]+$/i.test(url);
  return isAbsoluteUrl || isRelativePath;
};

const isValidPhoneNumber = (value) => {
  if (typeof value !== "string") return false;
  const cleaned = value.replace(/[\s\-().]/g, "").trim();
  if (!cleaned) return false;
  return /^\+?[0-9]+$/.test(cleaned);
};

const isValidLatitude = (value) => {
  const number = Number(value);
  return (
    Number.isFinite(number) &&
    number >= LIMITS.LATITUDE_MIN &&
    number <= LIMITS.LATITUDE_MAX
  );
};

const isValidLongitude = (value) => {
  const number = Number(value);
  return (
    Number.isFinite(number) &&
    number >= LIMITS.LONGITUDE_MIN &&
    number <= LIMITS.LONGITUDE_MAX
  );
};

/* =========================================================
   UNKNOWN FIELD VALIDATION
========================================================= */

const validateUnknownFields = (payload, errors) => {
  Object.keys(payload).forEach((field) => {
    if (ALLOWED_FIELDS.includes(field)) return;

    if (FRONTEND_CONTROLLED_FIELDS.includes(field)) {
      /* Handled separately — silently stripped by the service. */
      return;
    }

    errors[field] = `Unknown seller profile field '${field}' is not allowed.`;
  });
};

/* =========================================================
   FIELD VALIDATORS
========================================================= */

const validateStringField = (
  payload,
  field,
  rule,
  errors,
  { required = false, partial = false } = {}
) => {
  if (!shouldValidateField(payload, field, partial)) return;

  const value = payload[field];

  if (!isProvided(value)) {
    if (required) errors[field] = `${rule.label} is required.`;
    return;
  }

  if (typeof value !== "string") {
    errors[field] = `${rule.label} must be text.`;
    return;
  }

  const trimmed = value.trim();

  if (rule.min !== undefined && trimmed.length < rule.min) {
    errors[field] =
      `${rule.label} must be between ${rule.min} and ${rule.max} characters.`;
    return;
  }

  if (rule.max !== undefined && trimmed.length > rule.max) {
    errors[field] =
      `${rule.label} must be between ${rule.min} and ${rule.max} characters.`;
    return;
  }

  if (rule.pattern && !rule.pattern.test(trimmed)) {
    errors[field] = rule.patternMessage || `${rule.label} format is invalid.`;
  }
};

const validateEmailField = (
  payload,
  field,
  rule,
  errors,
  { required = false, partial = false } = {}
) => {
  if (!shouldValidateField(payload, field, partial)) return;

  const value = payload[field];

  if (!isProvided(value)) {
    if (required) errors[field] = `${rule.label} is required.`;
    return;
  }

  if (typeof value !== "string") {
    errors[field] = `${rule.label} must be text.`;
    return;
  }

  const trimmed = value.trim();

  if (trimmed.length < rule.min) {
    errors[field] =
      `${rule.label} must be between ${rule.min} and ${rule.max} characters.`;
    return;
  }

  if (trimmed.length > rule.max) {
    errors[field] =
      `${rule.label} must be between ${rule.min} and ${rule.max} characters.`;
    return;
  }

  if (!isValidEmail(trimmed)) {
    errors[field] = `${rule.label} must be a valid email address.`;
  }
};

const validatePhoneField = (
  payload,
  field,
  rule,
  errors,
  { required = false, partial = false } = {}
) => {
  if (!shouldValidateField(payload, field, partial)) return;

  const value = payload[field];

  if (!isProvided(value)) {
    if (required) errors[field] = `${rule.label} is required.`;
    return;
  }

  if (typeof value !== "string") {
    errors[field] = `${rule.label} must be text.`;
    return;
  }

  const cleaned = value.replace(/[\s\-().]/g, "").trim();

  if (cleaned.length < rule.min || cleaned.length > rule.max) {
    errors[field] =
      `${rule.label} must be between ${rule.min} and ${rule.max} digits.`;
    return;
  }

  if (!isValidPhoneNumber(cleaned)) {
    errors[field] = rule.patternMessage || `${rule.label} format is invalid.`;
  }
};

const validateUrlField = (
  payload,
  field,
  rule,
  errors,
  { partial = false } = {}
) => {
  if (!shouldValidateField(payload, field, partial)) return;

  const value = payload[field];

  if (!isProvided(value)) return;

  if (typeof value !== "string") {
    errors[field] = `${rule.label} must be text.`;
    return;
  }

  const trimmed = value.trim();

  if (trimmed.length < rule.min) {
    errors[field] =
      `${rule.label} must be between ${rule.min} and ${rule.max} characters.`;
    return;
  }

  if (trimmed.length > rule.max) {
    errors[field] =
      `${rule.label} must be between ${rule.min} and ${rule.max} characters.`;
    return;
  }

  if (!isValidUrl(trimmed)) {
    errors[field] =
      `${rule.label} must be a valid HTTP/HTTPS URL or relative path.`;
  }
};

const validateNumberField = (
  payload,
  field,
  rule,
  errors,
  { partial = false } = {}
) => {
  if (!shouldValidateField(payload, field, partial)) return;

  const value = payload[field];

  if (!isProvided(value)) return;

  const number = Number(value);

  if (!Number.isFinite(number)) {
    errors[field] = `${rule.label} must be a valid number.`;
    return;
  }

  if (number < rule.min || number > rule.max) {
    errors[field] = `${rule.label} must be between ${rule.min} and ${rule.max}.`;
  }
};

/* =========================================================
   ✅ UNIFIED DISPATCHER
   ---------------------------------------------------------
   Routes a field + rule to the correct validator.
========================================================= */

const validateFieldByRule = (payload, field, rule, errors, options = {}) => {
  switch (rule.type) {
    case "string":
      validateStringField(payload, field, rule, errors, options);
      break;

    case "email":
      validateEmailField(payload, field, rule, errors, options);
      break;

    case "phone":
      validatePhoneField(payload, field, rule, errors, options);
      break;

    case "url":
      validateUrlField(payload, field, rule, errors, options);
      break;

    case "number":
      validateNumberField(payload, field, rule, errors, options);
      break;

    default:
      /* Unknown rule type — skip silently. */
      break;
  }
};

/* =========================================================
   LOGIN-LOCKED FIELD CHECK (PATCH ONLY)
========================================================= */

const validateLoginLockedFields = (payload, errors, { partial = false } = {}) => {
  if (!partial) return;

  LOGIN_LOCKED_FIELDS.forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(payload, field)) {
      errors[field] =
        `${field} is captured at LOGIN and cannot be changed from the profile.`;
    }
  });
};

/* =========================================================
   LOGGING
========================================================= */

const logStart = (payload = {}, options = {}) => {
  if (IS_PRODUCTION) return;

  console.log(
    "\n╔══════════════════════════════════════════════════════╗"
  );
  console.log("║  SJR CROWNIA — SELLER PROFILE VALIDATOR             ║");
  console.log(
    "╚══════════════════════════════════════════════════════╝"
  );
  console.log("► REQUIRED (*) FIELDS :", REQUIRED_FIELDS.join(", "));
  console.log("► LOGIN-LOCKED FIELDS :", LOGIN_LOCKED_FIELDS.join(", "));
  console.log("► AUTO-FILLED FIELDS  :", AUTO_FILLED_FIELDS.join(", "));
  console.log("► PARTIAL MODE        :", Boolean(options.partial));
  console.log(
    "► INCOMING KEYS       :",
    isPlainObject(payload) ? Object.keys(payload).join(", ") : "INVALID PAYLOAD"
  );
  console.log(
    "──────────────────────────────────────────────────────"
  );
};

const logResult = (errors = {}) => {
  if (IS_PRODUCTION) return;

  const count = Object.keys(errors).length;

  if (count === 0) {
    console.log("► RESULT              : ✅ PASS");
  } else {
    console.log("► RESULT              : ❌ FAIL");
    Object.entries(errors).forEach(([field, message], index) => {
      console.log(`   ${index + 1}. [${field}] → ${message}`);
    });
  }

  console.log("══════════════════════════════════════════════════════\n");
};

/* =========================================================
   PAYLOAD SANITIZER (DEFAULTS)
========================================================= */

const applyDefaults = (payload) => {
  const result = { ...payload };

  if (!isProvided(result.country)) {
    result.country = DEFAULTS.country;
  }

  return result;
};

/* =========================================================
   MAIN VALIDATOR
========================================================= */

const validateSellerProfilePayload = (payload = {}, options = {}) => {
  const { partial = false, returnPayload = false } = options;

  const errors = {};

  logStart(payload, { partial });

  if (!isPlainObject(payload)) {
    errors.sellerProfile = "Seller profile payload must be an object.";
    logResult(errors);
    return {
      valid: false,
      errors,
      ...(returnPayload ? { payload: {} } : {}),
    };
  }

  /* Apply defaults (country = "India") */
  const working = applyDefaults(payload);

  /* Unknown fields */
  validateUnknownFields(working, errors);

  /* Login-locked fields — only on PATCH */
  validateLoginLockedFields(working, errors, { partial });

  /* -----------------------------------------------------
     FIELD VALIDATION
     -----------------------------------------------------
     Iterates over EVERY rule so client-supplied
     sellerName / businessName / email / phone are
     validated on CREATE too.

     Required-ness rules:
       • On CREATE:
           - Fields in AUTO_FILLED_FIELDS: skip if missing.
           - Fields in REQUIRED_FIELDS (array): error if
             missing.
           - Everything else: validate only if present.
       • On PATCH:
           - Only validate fields that appear in the payload.
           - Login-locked fields (email/phone) are skipped —
             the login-lock error is the only one the client
             needs to see.
  ----------------------------------------------------- */

  for (const [field, rule] of Object.entries(FIELD_RULES)) {
    /* Skip login-locked fields on PATCH — the login-lock
       error is the only one the client needs to see. */
    if (partial && LOGIN_LOCKED_FIELDS.includes(field)) {
      continue;
    }

    const isAutoFilled = AUTO_FILLED_FIELDS.includes(field);
    const isRequiredOnCreate = REQUIRED_FIELDS.includes(field);

    /* Determine `required` for the current mode */
    let required = false;

    if (!partial) {
      /* CREATE mode */
      if (isRequiredOnCreate) {
        required = true;
      } else if (isAutoFilled) {
        /* Not required if missing — will be auto-filled. */
        required = false;
      } else {
        /* Optional field — not required. */
        required = false;
      }
    } else {
      /* PATCH mode — never required (only validate if present). */
      required = false;
    }

    /* Skip auto-filled fields on CREATE if the caller omitted
       them — the model hook will populate them. */
    if (
      !partial &&
      isAutoFilled &&
      !isProvided(working[field])
    ) {
      continue;
    }

    validateFieldByRule(working, field, rule, errors, {
      required,
      partial,
    });
  }

  /* -----------------------------------------------------
     FRONTEND-CONTROLLED FIELD WARNING
  ----------------------------------------------------- */

  if (!IS_PRODUCTION) {
    const controlledSupplied = FRONTEND_CONTROLLED_FIELDS.filter((field) =>
      Object.prototype.hasOwnProperty.call(working, field)
    );

    if (controlledSupplied.length > 0) {
      console.warn(
        "⚠️ FRONTEND CONTROLLED FIELDS SUPPLIED:",
        controlledSupplied.join(", ")
      );
      console.warn(
        "These fields MUST be ignored/stripped by the service."
      );
    }
  }

  /* -----------------------------------------------------
     RESULT
  ----------------------------------------------------- */

  const valid = Object.keys(errors).length === 0;

  logResult(errors);

  const result = { valid, errors };

  if (returnPayload) {
    result.payload = working;
  }

  return result;
};

/* =========================================================
   CONVENIENCE WRAPPERS
========================================================= */

/**
 * Create-mode validation.
 * sellerName / businessName / email / phone may be omitted —
 * they are auto-filled by the SellerProfile.beforeValidate hook.
 */
const validateSellerProfileForCreate = (payload = {}, options = {}) => {
  return validateSellerProfilePayload(payload, {
    partial: false,
    ...options,
  });
};

/**
 * Update-mode validation (PATCH).
 * email / phone are LOGIN-locked and are rejected if supplied.
 */
const validateSellerProfileForUpdate = (payload = {}, options = {}) => {
  return validateSellerProfilePayload(payload, {
    partial: true,
    ...options,
  });
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  /* Main validator */
  validateSellerProfilePayload,

  /* Convenience wrappers */
  validateSellerProfileForCreate,
  validateSellerProfileForUpdate,

  /* Field contract */
  REQUIRED_FIELDS,
  LOGIN_LOCKED_FIELDS,
  AUTO_FILLED_FIELDS,

  /* Rules */
  FIELD_RULES,
  REQUIRED_FIELD_RULES,
  OPTIONAL_FIELD_RULES,

  /* Allowed / controlled */
  ALLOWED_FIELDS,
  FRONTEND_CONTROLLED_FIELDS,

  /* Limits / defaults */
  LIMITS,
  DEFAULTS,

  /* Helpers */
  isPlainObject,
  isProvided,
  shouldValidateField,
  getTrimmedString,
  isValidEmail,
  isValidUrl,
  isValidPhoneNumber,
  isValidLatitude,
  isValidLongitude,
  applyDefaults,

  /* Field validators */
  validateStringField,
  validateEmailField,
  validatePhoneField,
  validateUrlField,
  validateNumberField,
  validateFieldByRule,
  validateUnknownFields,
  validateLoginLockedFields,

  /* Logging */
  logStart,
  logResult,

  /* Env flag */
  IS_PRODUCTION,
};