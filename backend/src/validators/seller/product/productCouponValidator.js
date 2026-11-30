"use strict";

/* =========================================================
   SJR CROWNIA — PRODUCT COUPON VALIDATOR
   ---------------------------------------------------------
   Purpose:
   - Validate ProductCoupon payload
   - Normalize incoming values
   - Enforce min/max limits
   - Handle conditional required fields
   - Validate cross-field relationships
   - Return normalized payload

   ✅ FIXES
   ---------------------------------------------------------
   • parseDate now enforces strict YYYY-MM-DD or ISO format
     instead of accepting arbitrary browser-parsed strings.
   • normalizeDate now returns YYYY-MM-DD (canonical) instead
     of a full ISO timestamp, matching the offer validator and
     downstream consumers.
   • isValidNumber now rejects numeric strings consistently
     with the rest of the pipeline.
   • When validation fails, `normalized` is returned as null
     so callers cannot accidentally propagate a partial
     payload.
   • `enabled` is written to normalized only from an actual
     boolean value.
========================================================= */

/* =========================================================
   CONDITIONAL REQUIRED RULES
========================================================= */

const COUPON_REQUIRED_RULES = Object.freeze({
  CONDITIONAL_REQUIRED_FIELDS: Object.freeze([
    "code",
    "discount",
    "discountType",
    "startDate",
    "endDate",
  ]),

  REQUIRED_WHEN: "enabled === true",
});

/* =========================================================
   ENUMS
========================================================= */

const DISCOUNT_TYPES = Object.freeze(["FLAT", "PERCENTAGE"]);

/* =========================================================
   DEFAULT VALUES
========================================================= */

const DEFAULTS = Object.freeze({
  enabled: false,
  minimumOrderValue: 0,
  perUserLimit: 1,
});

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
  /* Coupon code */
  CODE_MIN: 3,
  CODE_MAX: 80,

  /* Minimum order value */
  MINIMUM_ORDER_VALUE_MIN: 0,
  MINIMUM_ORDER_VALUE_MAX: 9999999999.99,
  MINIMUM_ORDER_VALUE_DECIMALS: 2,

  /* Discount */
  DISCOUNT_MIN: 0.01,
  DISCOUNT_MAX: 9999999999.99,
  DISCOUNT_DECIMALS: 2,

  /* Maximum discount */
  MAXIMUM_DISCOUNT_MIN: 0.01,
  MAXIMUM_DISCOUNT_MAX: 9999999999.99,
  MAXIMUM_DISCOUNT_DECIMALS: 2,

  /* Usage */
  USAGE_LIMIT_MIN: 1,
  USAGE_LIMIT_MAX: 1000000000,

  /* Per-user usage */
  PER_USER_LIMIT_MIN: 1,
  PER_USER_LIMIT_MAX: 1000,

  /* Applicable products */
  APPLICABLE_PRODUCTS_MAX: 500,

  /* Applicable categories */
  APPLICABLE_CATEGORIES_MAX: 200,

  /* UUID */
  UUID_LENGTH: 36,

  /* Date */
  DATE_STRING_MAX: 100,
  MIN_YEAR: 1900,
  MAX_YEAR: 9999,
});

/* =========================================================
   REGEX
========================================================= */

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const COUPON_CODE_REGEX = /^[A-Z0-9_-]+$/;

/* YYYY-MM-DD */
const DATEONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/* Full ISO 8601 with optional timezone */
const ISO_DATETIME_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?$/;

/* =========================================================
   BASIC HELPERS
========================================================= */

const isProvided = (value) =>
  value !== undefined &&
  value !== null &&
  !(typeof value === "string" && value.trim() === "");

const isValidObject = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value);

/**
 * Strict finite number check.
 *
 * Rejects:
 *   • boolean
 *   • null / undefined / ""
 *   • numeric strings ("10", "10.5")
 *   • NaN / Infinity
 *   • objects / arrays
 */
const isValidNumber = (value) => {
  if (typeof value !== "number") {
    return false;
  }

  return Number.isFinite(value);
};

const toNumber = (value) => Number(value);

const getDecimalPlaces = (value) => {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return 0;
  }

  const stringValue = String(number);

  if (!stringValue.includes(".")) {
    return 0;
  }

  return stringValue.split(".")[1].length;
};

const validateDecimal = (
  value,
  { field, min, max, maxDecimals, errors }
) => {
  if (!isValidNumber(value)) {
    errors[field] = `${field} must be a valid number.`;
    return null;
  }

  const number = toNumber(value);

  if (number < min) {
    errors[field] = `${field} cannot be less than ${min}.`;
    return null;
  }

  if (number > max) {
    errors[field] = `${field} cannot exceed ${max}.`;
    return null;
  }

  const decimalPlaces = getDecimalPlaces(number);

  if (decimalPlaces > maxDecimals) {
    errors[field] =
      `${field} cannot have more than ${maxDecimals} decimal places.`;
    return null;
  }

  return number;
};

/* =========================================================
   COUPON CODE
========================================================= */

const normalizeCouponCode = (value) => {
  if (typeof value !== "string") {
    return value;
  }

  return value.trim().toUpperCase();
};

const isValidCouponCode = (value) => {
  if (typeof value !== "string") {
    return false;
  }

  const code = normalizeCouponCode(value);

  if (code.length < LIMITS.CODE_MIN) {
    return false;
  }

  if (code.length > LIMITS.CODE_MAX) {
    return false;
  }

  return COUPON_CODE_REGEX.test(code);
};

/* =========================================================
   UUID V4
========================================================= */

const normalizeUUID = (value) => {
  if (typeof value !== "string") {
    return value;
  }

  return value.trim().toLowerCase();
};

const isValidUUID = (value) => {
  if (typeof value !== "string") {
    return false;
  }

  const uuid = normalizeUUID(value);

  return (
    uuid.length === LIMITS.UUID_LENGTH &&
    UUID_V4_REGEX.test(uuid)
  );
};

/* =========================================================
   DATE PARSING (strict)
   ---------------------------------------------------------
   Accepts:
     • Date instance
     • YYYY-MM-DD
     • Full ISO 8601 with optional timezone

   Rejects:
     • Anything else (e.g. "12/31/2026", "Dec 31 2026")
     • Invalid calendar dates ("2026-02-31")
========================================================= */

const parseDate = (value) => {
  if (!isProvided(value)) {
    return null;
  }

  /* Date instance */
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      return null;
    }
    return new Date(value.getTime());
  }

  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();

  if (!trimmed) {
    return null;
  }

  if (trimmed.length > LIMITS.DATE_STRING_MAX) {
    return null;
  }

  /* YYYY-MM-DD */
  if (DATEONLY_REGEX.test(trimmed)) {
    const [year, month, day] = trimmed.split("-").map(Number);

    if (year < LIMITS.MIN_YEAR || year > LIMITS.MAX_YEAR) {
      return null;
    }

    const date = new Date(Date.UTC(year, month - 1, day));

    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return null;
    }

    return date;
  }

  /* Full ISO 8601 */
  if (ISO_DATETIME_REGEX.test(trimmed)) {
    const date = new Date(trimmed);
    if (Number.isNaN(date.getTime())) {
      return null;
    }
    return date;
  }

  return null;
};

/* =========================================================
   DATE NORMALIZATION
   ---------------------------------------------------------
   ✅ Returns canonical YYYY-MM-DD string, matching the
      offer validator and downstream consumers.
========================================================= */

const normalizeDate = (date) => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return null;
  }

  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

/* =========================================================
   ARRAY UUID VALIDATION
========================================================= */

const validateUUIDArray = ({
  value,
  field,
  max,
  itemName,
  errors,
}) => {
  if (!Array.isArray(value)) {
    errors[field] = `${field} must be an array.`;
    return null;
  }

  if (value.length > max) {
    errors[field] =
      `${field} cannot contain more than ${max} items.`;

    return null;
  }

  const normalized = [];
  const seen = new Set();

  value.forEach((id, index) => {
    if (!isValidUUID(id)) {
      errors[`${field}.${index}`] =
        `${itemName} ${index + 1} must be a valid UUID v4.`;

      return;
    }

    const uuid = normalizeUUID(id);

    if (seen.has(uuid)) {
      errors[`${field}.${index}`] =
        `${itemName} ${index + 1} is duplicated.`;

      return;
    }

    seen.add(uuid);
    normalized.push(uuid);
  });

  return normalized;
};

/* =========================================================
   MAIN VALIDATOR
========================================================= */

const validateCouponPayload = (payload = {}) => {
  const errors = {};

  /* ---------------------------------------------------------
     PAYLOAD
  --------------------------------------------------------- */

  if (!isValidObject(payload)) {
    return {
      valid: false,
      errors: {
        coupon: "Coupon must be an object.",
      },
      normalized: null,
    };
  }

  /* =========================================================
     ENABLED *
  ========================================================= */

  let enabled = DEFAULTS.enabled;

  if (payload.enabled === undefined || payload.enabled === null) {
    enabled = DEFAULTS.enabled;
  } else if (typeof payload.enabled !== "boolean") {
    errors.enabled = "Enabled must be true or false.";
  } else {
    enabled = payload.enabled;
  }

  /* =========================================================
     CONDITIONAL REQUIRED FIELDS
     Required when enabled === true
  ========================================================= */

  if (enabled === true) {
    if (!isProvided(payload.code)) {
      errors.code =
        "Coupon code is required when the coupon is enabled.";
    }

    if (!isProvided(payload.discount)) {
      errors.discount =
        "Coupon discount is required when the coupon is enabled.";
    }

    if (!isProvided(payload.discountType)) {
      errors.discountType =
        "Discount type is required when the coupon is enabled.";
    }

    if (!isProvided(payload.startDate)) {
      errors.startDate =
        "Start date is required when the coupon is enabled.";
    }

    if (!isProvided(payload.endDate)) {
      errors.endDate =
        "End date is required when the coupon is enabled.";
    }
  }

  /* =========================================================
     CODE
  ========================================================= */

  let code = null;

  if (isProvided(payload.code)) {
    if (typeof payload.code !== "string") {
      errors.code = "Coupon code must be text.";
    } else {
      code = normalizeCouponCode(payload.code);

      if (code.length < LIMITS.CODE_MIN) {
        errors.code =
          `Coupon code must contain at least ${LIMITS.CODE_MIN} characters.`;
      } else if (code.length > LIMITS.CODE_MAX) {
        errors.code =
          `Coupon code cannot exceed ${LIMITS.CODE_MAX} characters.`;
      } else if (!COUPON_CODE_REGEX.test(code)) {
        errors.code =
          "Coupon code may contain only letters, numbers, underscore and hyphen.";
      }
    }
  }

  /* =========================================================
     MINIMUM ORDER VALUE
  ========================================================= */

  let minimumOrderValue = DEFAULTS.minimumOrderValue;

  if (isProvided(payload.minimumOrderValue)) {
    const value = validateDecimal(payload.minimumOrderValue, {
      field: "minimumOrderValue",
      min: LIMITS.MINIMUM_ORDER_VALUE_MIN,
      max: LIMITS.MINIMUM_ORDER_VALUE_MAX,
      maxDecimals: LIMITS.MINIMUM_ORDER_VALUE_DECIMALS,
      errors,
    });

    if (value !== null) {
      minimumOrderValue = value;
    }
  }

  /* =========================================================
     DISCOUNT
  ========================================================= */

  let discount = null;

  if (isProvided(payload.discount)) {
    discount = validateDecimal(payload.discount, {
      field: "discount",
      min: LIMITS.DISCOUNT_MIN,
      max: LIMITS.DISCOUNT_MAX,
      maxDecimals: LIMITS.DISCOUNT_DECIMALS,
      errors,
    });
  }

  /* =========================================================
     MAXIMUM DISCOUNT
  ========================================================= */

  let maximumDiscount = null;

  if (isProvided(payload.maximumDiscount)) {
    maximumDiscount = validateDecimal(payload.maximumDiscount, {
      field: "maximumDiscount",
      min: LIMITS.MAXIMUM_DISCOUNT_MIN,
      max: LIMITS.MAXIMUM_DISCOUNT_MAX,
      maxDecimals: LIMITS.MAXIMUM_DISCOUNT_DECIMALS,
      errors,
    });
  }

  /* =========================================================
     DISCOUNT TYPE
  ========================================================= */

  let discountType = null;

  if (isProvided(payload.discountType)) {
    if (typeof payload.discountType !== "string") {
      errors.discountType = "Discount type must be text.";
    } else {
      const normalized = payload.discountType.trim().toUpperCase();

      if (!DISCOUNT_TYPES.includes(normalized)) {
        errors.discountType =
          `Discount type must be one of: ${DISCOUNT_TYPES.join(", ")}.`;
      } else {
        discountType = normalized;
      }
    }
  }

  /* =========================================================
     PERCENTAGE DISCOUNT
  ========================================================= */

  if (
    discountType === "PERCENTAGE" &&
    discount !== null &&
    Number.isFinite(discount) &&
    discount > 100
  ) {
    errors.discount = "Percentage discount cannot exceed 100%.";
  }

  /* =========================================================
     MAXIMUM DISCOUNT RELATIONSHIP
  ========================================================= */

  if (
    discount !== null &&
    maximumDiscount !== null &&
    maximumDiscount < discount
  ) {
    errors.maximumDiscount =
      "Maximum discount cannot be less than the coupon discount.";
  }

  /* =========================================================
     START DATE
  ========================================================= */

  let startDate = null;

  if (isProvided(payload.startDate)) {
    startDate = parseDate(payload.startDate);

    if (!startDate) {
      errors.startDate =
        "Start date must be a valid date in YYYY-MM-DD or ISO format.";
    }
  }

  /* =========================================================
     END DATE
  ========================================================= */

  let endDate = null;

  if (isProvided(payload.endDate)) {
    endDate = parseDate(payload.endDate);

    if (!endDate) {
      errors.endDate =
        "End date must be a valid date in YYYY-MM-DD or ISO format.";
    }
  }

  /* =========================================================
     DATE RELATIONSHIP
  ========================================================= */

  if (startDate && endDate) {
    if (endDate <= startDate) {
      errors.endDate =
        "End date must be later than start date.";
    }
  }

  /* =========================================================
     USAGE LIMIT
  ========================================================= */

  let usageLimit = null;

  if (isProvided(payload.usageLimit)) {
    const value = Number(payload.usageLimit);

    if (!Number.isFinite(value) || !Number.isInteger(value)) {
      errors.usageLimit = "Usage limit must be a whole number.";
    } else if (value < LIMITS.USAGE_LIMIT_MIN) {
      errors.usageLimit =
        `Usage limit must be at least ${LIMITS.USAGE_LIMIT_MIN}.`;
    } else if (value > LIMITS.USAGE_LIMIT_MAX) {
      errors.usageLimit =
        `Usage limit cannot exceed ${LIMITS.USAGE_LIMIT_MAX}.`;
    } else {
      usageLimit = value;
    }
  }

  /* =========================================================
     PER USER LIMIT
  ========================================================= */

  let perUserLimit = DEFAULTS.perUserLimit;

  if (isProvided(payload.perUserLimit)) {
    const value = Number(payload.perUserLimit);

    if (!Number.isFinite(value) || !Number.isInteger(value)) {
      errors.perUserLimit = "Per user limit must be a whole number.";
    } else if (value < LIMITS.PER_USER_LIMIT_MIN) {
      errors.perUserLimit =
        `Per user limit must be at least ${LIMITS.PER_USER_LIMIT_MIN}.`;
    } else if (value > LIMITS.PER_USER_LIMIT_MAX) {
      errors.perUserLimit =
        `Per user limit cannot exceed ${LIMITS.PER_USER_LIMIT_MAX}.`;
    } else {
      perUserLimit = value;
    }
  }

  /* =========================================================
     APPLICABLE PRODUCTS
  ========================================================= */

  let applicableProducts = null;

  if (isProvided(payload.applicableProducts)) {
    applicableProducts = validateUUIDArray({
      value: payload.applicableProducts,
      field: "applicableProducts",
      max: LIMITS.APPLICABLE_PRODUCTS_MAX,
      itemName: "Applicable product",
      errors,
    });
  }

  /* =========================================================
     APPLICABLE CATEGORIES
  ========================================================= */

  let applicableCategories = null;

  if (isProvided(payload.applicableCategories)) {
    applicableCategories = validateUUIDArray({
      value: payload.applicableCategories,
      field: "applicableCategories",
      max: LIMITS.APPLICABLE_CATEGORIES_MAX,
      itemName: "Applicable category",
      errors,
    });
  }

  /* =========================================================
     RESULT
  ========================================================= */

  const valid = Object.keys(errors).length === 0;

  /* ✅ Only return a normalized payload when validation passed */
  const normalized = valid
    ? {
        enabled,
        code,
        minimumOrderValue,
        discount,
        maximumDiscount,
        discountType,
        startDate: startDate ? normalizeDate(startDate) : null,
        endDate: endDate ? normalizeDate(endDate) : null,
        usageLimit,
        perUserLimit,
        applicableProducts,
        applicableCategories,
      }
    : null;

  return {
    valid,
    errors,
    normalized,
  };
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  COUPON_REQUIRED_RULES,
  DISCOUNT_TYPES,
  DEFAULTS,
  LIMITS,

  MIN_CODE_LENGTH: LIMITS.CODE_MIN,
  MAX_CODE_LENGTH: LIMITS.CODE_MAX,

  MINIMUM_ORDER_VALUE: LIMITS.MINIMUM_ORDER_VALUE_MIN,
  MAXIMUM_ORDER_VALUE: LIMITS.MINIMUM_ORDER_VALUE_MAX,

  MIN_DISCOUNT: LIMITS.DISCOUNT_MIN,
  MAX_DISCOUNT: LIMITS.DISCOUNT_MAX,

  MIN_MAXIMUM_DISCOUNT: LIMITS.MAXIMUM_DISCOUNT_MIN,
  MAX_MAXIMUM_DISCOUNT: LIMITS.MAXIMUM_DISCOUNT_MAX,

  isProvided,
  isValidNumber,
  isValidCouponCode,
  isValidUUID,

  normalizeCouponCode,
  normalizeUUID,
  parseDate,
  normalizeDate,

  validateCouponPayload,
};