"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PRODUCT COUPON ROUTES

   FILE:
   src/routes/seller/product/productCouponRoutes.js

   ROUTES:
   PUT    /api/seller/products/:productId/coupon
   GET    /api/seller/products/:productId/coupon
   DELETE /api/seller/products/:productId/coupon

   RESPONSIBILITIES:
   - Product UUID validation
   - Coupon body validation
   - Required (*) validation
   - Min / max validation
   - Numeric validation
   - Decimal precision validation
   - Enum validation
   - Date validation
   - UUID-array validation
   - Duplicate detection
   - Cross-field validation
   - Client sellerId protection
   - Backend-controlled field protection
   - Final coupon validator execution

   ✅ FIXES
   ---------------------------------------------------------
   • minimumOrderValue is now OPTIONAL at the router layer.
     When omitted, it defaults to 0 so the model's
     allowNull: false constraint is satisfied.
   • maximumDiscount >= discount is only enforced for FLAT
     coupons. For PERCENTAGE, `discount` is a percent and
     `maximumDiscount` is a money cap — comparing them
     numerically is meaningless.
========================================================= */

const express = require("express");

const router = express.Router({
  mergeParams: true,
});

/* =========================================================
   CONTROLLER
========================================================= */

const productCouponController = require(
  "../../../controllers/seller/product/productCouponController"
);

if (
  !productCouponController ||
  typeof productCouponController !== "object"
) {
  throw new TypeError(
    "[SJR CROWNIA] productCouponController must export an object."
  );
}

const {
  saveCoupon,
  getCoupon,
  deleteCoupon,
} = productCouponController;

/* =========================================================
   CONTROLLER SANITY CHECK
========================================================= */

const REQUIRED_CONTROLLER_METHODS = Object.freeze([
  "saveCoupon",
  "getCoupon",
  "deleteCoupon",
]);

for (const methodName of REQUIRED_CONTROLLER_METHODS) {
  if (typeof productCouponController[methodName] !== "function") {
    throw new TypeError(
      `[SJR CROWNIA] productCouponController.${methodName} must be a function.`
    );
  }
}

/* =========================================================
   VALIDATION MIDDLEWARE
========================================================= */

const validatePayload = require(
  "../../../middleware/seller/validatePayload"
);

/* =========================================================
   COUPON VALIDATOR
========================================================= */

const {
  validateCouponPayload,
} = require(
  "../../../validators/seller/product/productCouponValidator"
);

if (typeof validatePayload !== "function") {
  throw new TypeError(
    "[SJR CROWNIA] validatePayload must be a function."
  );
}

if (typeof validateCouponPayload !== "function") {
  throw new TypeError(
    "[SJR CROWNIA] validateCouponPayload must be a function."
  );
}

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
  UUID_MIN_LENGTH: 36,
  UUID_MAX_LENGTH: 36,

  MAX_BODY_FIELDS: 20,

  CODE_MIN: 3,
  CODE_MAX: 80,

  MINIMUM_ORDER_VALUE_MIN: 0,
  MINIMUM_ORDER_VALUE_MAX: 9_999_999_999.99,
  MINIMUM_ORDER_VALUE_DEFAULT: 0,

  DISCOUNT_MIN: 0.01,
  DISCOUNT_MAX: 9_999_999_999.99,

  MAXIMUM_DISCOUNT_MIN: 0.01,
  MAXIMUM_DISCOUNT_MAX: 9_999_999_999.99,

  PERCENTAGE_MIN: 0.01,
  PERCENTAGE_MAX: 100,

  USAGE_LIMIT_MIN: 1,
  USAGE_LIMIT_MAX: 1_000_000_000,

  PER_USER_LIMIT_MIN: 1,
  PER_USER_LIMIT_MAX: 1_000,

  APPLICABLE_PRODUCTS_MIN: 1,
  APPLICABLE_PRODUCTS_MAX: 500,

  APPLICABLE_CATEGORIES_MIN: 1,
  APPLICABLE_CATEGORIES_MAX: 200,

  DATE_MIN_LENGTH: 10,
  DATE_MAX_LENGTH: 100,

  MAX_DECIMAL_PLACES: 2,
});

/* =========================================================
   UUID V4
========================================================= */

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   COUPON CODE
========================================================= */

const COUPON_CODE_REGEX = /^[A-Z0-9_-]+$/;

/* =========================================================
   DISCOUNT TYPES
========================================================= */

const DISCOUNT_TYPES = Object.freeze([
  "FLAT",
  "PERCENTAGE",
]);

/* =========================================================
   ALLOWED BODY FIELDS
========================================================= */

const ALLOWED_COUPON_FIELDS = new Set([
  "enabled",
  "code",
  "minimumOrderValue",
  "discount",
  "maximumDiscount",
  "discountType",
  "startDate",
  "endDate",
  "usageLimit",
  "perUserLimit",
  "applicableProducts",
  "applicableCategories",
]);

/* =========================================================
   BACKEND CONTROLLED FIELDS
========================================================= */

const PROTECTED_CLIENT_FIELDS = new Set([
  "id",
  "productId",
  "sellerId",
]);

/* =========================================================
   HELPERS
========================================================= */

function isPlainObject(value) {
  if (value === null || typeof value !== "object") {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function hasOwn(object, key) {
  return (
    object !== null &&
    object !== undefined &&
    Object.prototype.hasOwnProperty.call(object, key)
  );
}

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function isStrictInteger(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Number.isInteger(value)
  );
}

function isValidUUIDv4(value) {
  return (
    typeof value === "string" &&
    value.length === LIMITS.UUID_MAX_LENGTH &&
    UUID_V4_REGEX.test(value)
  );
}

function hasValidDecimalPlaces(value) {
  if (!isFiniteNumber(value)) {
    return false;
  }

  const stringValue = String(value);
  const decimalPart = stringValue.split(".")[1];

  if (!decimalPart) {
    return true;
  }

  return decimalPart.length <= LIMITS.MAX_DECIMAL_PLACES;
}

function hasControlCharacters(value) {
  if (typeof value !== "string") {
    return false;
  }

  return /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value);
}

function isEmptyValue(value) {
  if (value === undefined || value === null) {
    return true;
  }

  if (typeof value === "string" && value.trim() === "") {
    return true;
  }

  return false;
}

/* =========================================================
   VALIDATION ERROR
========================================================= */

function validationError(
  res,
  {
    field,
    message,
    code = "PRODUCT_COUPON_VALIDATION_ERROR",
    statusCode = 400,
    extra = {},
  }
) {
  return res.status(statusCode).json({
    success: false,
    code,
    field,
    message,
    ...extra,
  });
}

/* =========================================================
   PRODUCT ID
========================================================= */

function validateProductId(req, res, next) {
  const productId = req.params?.productId;

  if (productId === undefined || productId === null || productId === "") {
    return validationError(res, {
      field: "params.productId",
      message: "Product ID is required.",
      code: "PRODUCT_ID_REQUIRED",
    });
  }

  if (typeof productId !== "string") {
    return validationError(res, {
      field: "params.productId",
      message: "Product ID must be a string.",
      code: "INVALID_PRODUCT_ID_TYPE",
    });
  }

  const normalized = productId.trim();

  if (normalized.length < LIMITS.UUID_MIN_LENGTH) {
    return validationError(res, {
      field: "params.productId",
      message: `Product ID must contain at least ${LIMITS.UUID_MIN_LENGTH} characters.`,
      code: "PRODUCT_ID_TOO_SHORT",
    });
  }

  if (normalized.length > LIMITS.UUID_MAX_LENGTH) {
    return validationError(res, {
      field: "params.productId",
      message: `Product ID must not exceed ${LIMITS.UUID_MAX_LENGTH} characters.`,
      code: "PRODUCT_ID_TOO_LONG",
    });
  }

  if (!isValidUUIDv4(normalized)) {
    return validationError(res, {
      field: "params.productId",
      message: "Product ID must be a valid UUID v4.",
      code: "INVALID_PRODUCT_ID",
    });
  }

  req.params.productId = normalized.toLowerCase();

  return next();
}

/* =========================================================
   SELLER ID PROTECTION
========================================================= */

function rejectClientSellerId(req, res, next) {
  if (isPlainObject(req.body) && hasOwn(req.body, "sellerId")) {
    return validationError(res, {
      field: "body.sellerId",
      message:
        "sellerId must not be provided by the client. Seller identity comes from the authenticated JWT.",
      code: "CLIENT_SELLER_ID_NOT_ALLOWED",
    });
  }

  if (req.params && hasOwn(req.params, "sellerId")) {
    return validationError(res, {
      field: "params.sellerId",
      message: "sellerId must not be provided in route parameters.",
      code: "CLIENT_SELLER_ID_NOT_ALLOWED",
    });
  }

  if (req.query && hasOwn(req.query, "sellerId")) {
    return validationError(res, {
      field: "query.sellerId",
      message: "sellerId must not be provided in query parameters.",
      code: "CLIENT_SELLER_ID_NOT_ALLOWED",
    });
  }

  return next();
}

/* =========================================================
   BODY STRUCTURE
========================================================= */

function validateCouponBodyStructure(req, res, next) {
  const body = req.body;

  if (body === undefined || body === null) {
    return validationError(res, {
      field: "body",
      message: "Coupon request body is required.",
      code: "COUPON_BODY_REQUIRED",
    });
  }

  if (!isPlainObject(body)) {
    return validationError(res, {
      field: "body",
      message: "Coupon request body must be a JSON object.",
      code: "INVALID_COUPON_BODY",
    });
  }

  if (Object.keys(body).length === 0) {
    return validationError(res, {
      field: "body",
      message: "Coupon request body cannot be empty.",
      code: "EMPTY_COUPON_BODY",
    });
  }

  if (Object.keys(body).length > LIMITS.MAX_BODY_FIELDS) {
    return validationError(res, {
      field: "body",
      message: `Coupon body must not contain more than ${LIMITS.MAX_BODY_FIELDS} fields.`,
      code: "COUPON_TOO_MANY_FIELDS",
    });
  }

  return next();
}

/* =========================================================
   ALLOWED BODY FIELDS
========================================================= */

function validateAllowedFields(req, res, next) {
  const body = req.body;

  const unknownFields = Object.keys(body).filter(
    (field) => !ALLOWED_COUPON_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    return validationError(res, {
      field: "body",
      message: "Coupon request contains unsupported field(s).",
      code: "COUPON_UNKNOWN_FIELDS",
      extra: {
        fields: unknownFields,
        allowed: [...ALLOWED_COUPON_FIELDS],
      },
    });
  }

  return next();
}

/* =========================================================
   PROTECTED FIELD VALIDATION
========================================================= */

function rejectProtectedFields(req, res, next) {
  const body = req.body;

  for (const field of PROTECTED_CLIENT_FIELDS) {
    if (hasOwn(body, field)) {
      return validationError(res, {
        field: `body.${field}`,
        message: `"${field}" must not be provided by the client.`,
        code: "CLIENT_CONTROLLED_FIELD_NOT_ALLOWED",
      });
    }
  }

  return next();
}

/* =========================================================
   ENABLED
========================================================= */

function validateEnabled(req, res, next) {
  if (!hasOwn(req.body, "enabled")) {
    req.body.enabled = false;
    return next();
  }

  if (typeof req.body.enabled !== "boolean") {
    return validationError(res, {
      field: "body.enabled",
      message: "enabled must be a boolean.",
      code: "INVALID_COUPON_ENABLED",
    });
  }

  return next();
}

/* =========================================================
   CONDITIONAL REQUIRED FIELDS
   ---------------------------------------------------------
   ✅ minimumOrderValue is now OPTIONAL here.
      The controller applies a default of 0.
========================================================= */

function validateConditionalRequired(req, res, next) {
  const { enabled } = req.body;

  const missing = [];

  if (enabled === true) {
    const requiredWhenEnabled = [
      "code",
      "discount",
      "discountType",
      "startDate",
      "endDate",
    ];

    for (const field of requiredWhenEnabled) {
      if (
        !hasOwn(req.body, field) ||
        isEmptyValue(req.body[field])
      ) {
        missing.push(field);
      }
    }
  }

  if (missing.length > 0) {
    return validationError(res, {
      field: "body",
      message: `Missing required coupon field(s): ${missing.join(", ")}.`,
      code: "COUPON_REQUIRED_FIELDS_MISSING",
      extra: { missing },
    });
  }

  return next();
}

/* =========================================================
   COUPON CODE
========================================================= */

function validateCouponCode(req, res, next) {
  if (!hasOwn(req.body, "code")) {
    return next();
  }

  const value = req.body.code;

  if (typeof value !== "string") {
    return validationError(res, {
      field: "body.code",
      message: "Coupon code must be a string.",
      code: "INVALID_COUPON_CODE_TYPE",
    });
  }

  const code = value.trim().toUpperCase();

  if (code.length === 0) {
    if (req.body.enabled === true) {
      return validationError(res, {
        field: "body.code",
        message: "Coupon code is required when enabled=true.",
        code: "COUPON_CODE_REQUIRED",
      });
    }

    req.body.code = null;
    return next();
  }

  if (hasControlCharacters(code)) {
    return validationError(res, {
      field: "body.code",
      message: "Coupon code contains invalid characters.",
      code: "INVALID_COUPON_CODE",
    });
  }

  if (code.length < LIMITS.CODE_MIN) {
    return validationError(res, {
      field: "body.code",
      message: `Coupon code must contain at least ${LIMITS.CODE_MIN} characters.`,
      code: "COUPON_CODE_TOO_SHORT",
    });
  }

  if (code.length > LIMITS.CODE_MAX) {
    return validationError(res, {
      field: "body.code",
      message: `Coupon code must not exceed ${LIMITS.CODE_MAX} characters.`,
      code: "COUPON_CODE_TOO_LONG",
    });
  }

  if (!COUPON_CODE_REGEX.test(code)) {
    return validationError(res, {
      field: "body.code",
      message:
        "Coupon code may contain only A-Z, 0-9, underscore and hyphen.",
      code: "INVALID_COUPON_CODE_FORMAT",
    });
  }

  req.body.code = code;

  return next();
}

/* =========================================================
   GENERIC NUMBER VALIDATOR
========================================================= */

function makeNumberValidator(
  field,
  min,
  max,
  { required = false, integer = false, decimalPlaces = null } = {}
) {
  return function numberValidator(req, res, next) {
    const value = req.body[field];

    if (value === undefined || value === null || value === "") {
      if (required) {
        return validationError(res, {
          field: `body.${field}`,
          message: `${field} is required.`,
          code: `${field.toUpperCase()}_REQUIRED`,
        });
      }

      return next();
    }

    if (!isFiniteNumber(value)) {
      return validationError(res, {
        field: `body.${field}`,
        message: `${field} must be a finite number.`,
        code: `INVALID_${field.toUpperCase()}`,
      });
    }

    if (integer && !isStrictInteger(value)) {
      return validationError(res, {
        field: `body.${field}`,
        message: `${field} must be an integer.`,
        code: `INVALID_${field.toUpperCase()}`,
      });
    }

    if (
      !integer &&
      decimalPlaces !== null &&
      !hasValidDecimalPlaces(value)
    ) {
      return validationError(res, {
        field: `body.${field}`,
        message: `${field} must not contain more than ${decimalPlaces} decimal places.`,
        code: `${field.toUpperCase()}_DECIMAL_PRECISION`,
      });
    }

    if (value < min) {
      return validationError(res, {
        field: `body.${field}`,
        message: `${field} must be at least ${min}.`,
        code: `${field.toUpperCase()}_TOO_SMALL`,
      });
    }

    if (value > max) {
      return validationError(res, {
        field: `body.${field}`,
        message: `${field} must not exceed ${max}.`,
        code: `${field.toUpperCase()}_TOO_LARGE`,
      });
    }

    return next();
  };
}

/* =========================================================
   NUMBER VALIDATORS
   ---------------------------------------------------------
   ✅ minimumOrderValue is now OPTIONAL.
========================================================= */

const validateMinimumOrderValue = makeNumberValidator(
  "minimumOrderValue",
  LIMITS.MINIMUM_ORDER_VALUE_MIN,
  LIMITS.MINIMUM_ORDER_VALUE_MAX,
  {
    required: false,
    decimalPlaces: LIMITS.MAX_DECIMAL_PLACES,
  }
);

const validateDiscount = makeNumberValidator(
  "discount",
  LIMITS.DISCOUNT_MIN,
  LIMITS.DISCOUNT_MAX,
  {
    required: false,
    decimalPlaces: LIMITS.MAX_DECIMAL_PLACES,
  }
);

const validateMaximumDiscount = makeNumberValidator(
  "maximumDiscount",
  LIMITS.MAXIMUM_DISCOUNT_MIN,
  LIMITS.MAXIMUM_DISCOUNT_MAX,
  {
    required: false,
    decimalPlaces: LIMITS.MAX_DECIMAL_PLACES,
  }
);

const validateUsageLimit = makeNumberValidator(
  "usageLimit",
  LIMITS.USAGE_LIMIT_MIN,
  LIMITS.USAGE_LIMIT_MAX,
  {
    required: false,
    integer: true,
  }
);

const validatePerUserLimit = makeNumberValidator(
  "perUserLimit",
  LIMITS.PER_USER_LIMIT_MIN,
  LIMITS.PER_USER_LIMIT_MAX,
  {
    required: false,
    integer: true,
  }
);

/* =========================================================
   DEFAULT APPLIER
========================================================= */

function applyCouponDefaults(req, res, next) {
  if (!hasOwn(req.body, "perUserLimit")) {
    req.body.perUserLimit = 1;
  }

  if (!hasOwn(req.body, "minimumOrderValue")) {
    req.body.minimumOrderValue = LIMITS.MINIMUM_ORDER_VALUE_DEFAULT;
  }

  return next();
}

/* =========================================================
   DISCOUNT TYPE
========================================================= */

function validateDiscountType(req, res, next) {
  if (!hasOwn(req.body, "discountType")) {
    return next();
  }

  if (typeof req.body.discountType !== "string") {
    return validationError(res, {
      field: "body.discountType",
      message: "discountType must be a string.",
      code: "INVALID_DISCOUNT_TYPE",
    });
  }

  const type = req.body.discountType.trim().toUpperCase();

  if (type.length === 0) {
    return validationError(res, {
      field: "body.discountType",
      message: "discountType cannot be empty.",
      code: "DISCOUNT_TYPE_REQUIRED",
    });
  }

  if (!DISCOUNT_TYPES.includes(type)) {
    return validationError(res, {
      field: "body.discountType",
      message: "discountType must be FLAT or PERCENTAGE.",
      code: "INVALID_DISCOUNT_TYPE",
      extra: {
        allowed: [...DISCOUNT_TYPES],
      },
    });
  }

  req.body.discountType = type;

  return next();
}

/* =========================================================
   STRICT DATE PARSER
========================================================= */

function parseDateStrict(value) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();

  if (normalized.length === 0) {
    return null;
  }

  const timestamp = Date.parse(normalized);

  if (Number.isNaN(timestamp)) {
    return null;
  }

  return timestamp;
}

/* =========================================================
   START DATE
========================================================= */

function validateStartDate(req, res, next) {
  if (!hasOwn(req.body, "startDate")) {
    return next();
  }

  const value = req.body.startDate;

  if (typeof value !== "string") {
    return validationError(res, {
      field: "body.startDate",
      message: "startDate must be a string.",
      code: "INVALID_START_DATE_TYPE",
    });
  }

  const normalized = value.trim();

  if (normalized.length === 0) {
    return validationError(res, {
      field: "body.startDate",
      message: "startDate cannot be empty.",
      code: "START_DATE_EMPTY",
    });
  }

  if (normalized.length < LIMITS.DATE_MIN_LENGTH) {
    return validationError(res, {
      field: "body.startDate",
      message: `startDate must contain at least ${LIMITS.DATE_MIN_LENGTH} characters.`,
      code: "START_DATE_TOO_SHORT",
    });
  }

  if (normalized.length > LIMITS.DATE_MAX_LENGTH) {
    return validationError(res, {
      field: "body.startDate",
      message: `startDate must not exceed ${LIMITS.DATE_MAX_LENGTH} characters.`,
      code: "START_DATE_TOO_LONG",
    });
  }

  if (hasControlCharacters(normalized)) {
    return validationError(res, {
      field: "body.startDate",
      message: "startDate contains invalid control characters.",
      code: "INVALID_START_DATE",
    });
  }

  const parsed = parseDateStrict(normalized);

  if (parsed === null) {
    return validationError(res, {
      field: "body.startDate",
      message: "startDate must be a valid date.",
      code: "INVALID_START_DATE",
    });
  }

  req.body.startDate = normalized;

  return next();
}

/* =========================================================
   END DATE
========================================================= */

function validateEndDate(req, res, next) {
  if (!hasOwn(req.body, "endDate")) {
    return next();
  }

  const value = req.body.endDate;

  if (typeof value !== "string") {
    return validationError(res, {
      field: "body.endDate",
      message: "endDate must be a string.",
      code: "INVALID_END_DATE_TYPE",
    });
  }

  const normalized = value.trim();

  if (normalized.length === 0) {
    return validationError(res, {
      field: "body.endDate",
      message: "endDate cannot be empty.",
      code: "END_DATE_EMPTY",
    });
  }

  if (normalized.length < LIMITS.DATE_MIN_LENGTH) {
    return validationError(res, {
      field: "body.endDate",
      message: `endDate must contain at least ${LIMITS.DATE_MIN_LENGTH} characters.`,
      code: "END_DATE_TOO_SHORT",
    });
  }

  if (normalized.length > LIMITS.DATE_MAX_LENGTH) {
    return validationError(res, {
      field: "body.endDate",
      message: `endDate must not exceed ${LIMITS.DATE_MAX_LENGTH} characters.`,
      code: "END_DATE_TOO_LONG",
    });
  }

  if (hasControlCharacters(normalized)) {
    return validationError(res, {
      field: "body.endDate",
      message: "endDate contains invalid control characters.",
      code: "INVALID_END_DATE",
    });
  }

  const endTimestamp = parseDateStrict(normalized);

  if (endTimestamp === null) {
    return validationError(res, {
      field: "body.endDate",
      message: "endDate must be a valid date.",
      code: "INVALID_END_DATE",
    });
  }

  if (hasOwn(req.body, "startDate")) {
    const startTimestamp = parseDateStrict(req.body.startDate);

    if (startTimestamp !== null && endTimestamp <= startTimestamp) {
      return validationError(res, {
        field: "body.endDate",
        message: "endDate must be later than startDate.",
        code: "INVALID_COUPON_DATE_RANGE",
      });
    }
  }

  req.body.endDate = normalized;

  return next();
}

/* =========================================================
   UUID ARRAY VALIDATOR
========================================================= */

function validateUUIDArrayField(field, minItems, maxItems) {
  return function uuidArrayValidator(req, res, next) {
    const value = req.body[field];

    if (value === undefined || value === null) {
      return next();
    }

    if (!Array.isArray(value)) {
      return validationError(res, {
        field: `body.${field}`,
        message: `${field} must be an array.`,
        code: `INVALID_${field.toUpperCase()}`,
      });
    }

    if (value.length < minItems) {
      return validationError(res, {
        field: `body.${field}`,
        message: `${field} must contain at least ${minItems} item(s).`,
        code: `${field.toUpperCase()}_TOO_FEW_ITEMS`,
      });
    }

    if (value.length > maxItems) {
      return validationError(res, {
        field: `body.${field}`,
        message: `${field} must not contain more than ${maxItems} items.`,
        code: `${field.toUpperCase()}_TOO_MANY_ITEMS`,
      });
    }

    const seen = new Set();
    const normalized = [];

    for (let index = 0; index < value.length; index += 1) {
      const item = value[index];
      const itemField = `body.${field}[${index}]`;

      if (typeof item !== "string") {
        return validationError(res, {
          field: itemField,
          message: `${field}[${index}] must be a string UUID.`,
          code: `INVALID_${field.toUpperCase()}_UUID`,
        });
      }

      const uuid = item.trim().toLowerCase();

      if (!isValidUUIDv4(uuid)) {
        return validationError(res, {
          field: itemField,
          message: `${field}[${index}] must be a valid UUID v4.`,
          code: `INVALID_${field.toUpperCase()}_UUID`,
        });
      }

      if (seen.has(uuid)) {
        return validationError(res, {
          field: itemField,
          message: `${field} must not contain duplicate UUIDs.`,
          code: `DUPLICATE_${field.toUpperCase()}_UUID`,
        });
      }

      seen.add(uuid);
      normalized.push(uuid);
    }

    req.body[field] = normalized;

    return next();
  };
}

const validateApplicableProducts = validateUUIDArrayField(
  "applicableProducts",
  LIMITS.APPLICABLE_PRODUCTS_MIN,
  LIMITS.APPLICABLE_PRODUCTS_MAX
);

const validateApplicableCategories = validateUUIDArrayField(
  "applicableCategories",
  LIMITS.APPLICABLE_CATEGORIES_MIN,
  LIMITS.APPLICABLE_CATEGORIES_MAX
);

/* =========================================================
   CROSS-FIELD COUPON VALIDATION
   ---------------------------------------------------------
   ✅ maximumDiscount >= discount is only enforced for FLAT
      coupons. For PERCENTAGE, `discount` is a percent and
      `maximumDiscount` is a money cap.
========================================================= */

function validateCouponRelationships(req, res, next) {
  const {
    enabled,
    discount,
    maximumDiscount,
    discountType,
    startDate,
    endDate,
  } = req.body;

  /* ENABLED CONDITIONAL SAFETY */
  if (enabled === true) {
    if (typeof discount !== "number") {
      return validationError(res, {
        field: "body.discount",
        message:
          "discount is required and must be a number when enabled=true.",
        code: "DISCOUNT_REQUIRED",
      });
    }

    if (typeof discountType !== "string") {
      return validationError(res, {
        field: "body.discountType",
        message: "discountType is required when enabled=true.",
        code: "DISCOUNT_TYPE_REQUIRED",
      });
    }

    if (typeof startDate !== "string") {
      return validationError(res, {
        field: "body.startDate",
        message: "startDate is required when enabled=true.",
        code: "START_DATE_REQUIRED",
      });
    }

    if (typeof endDate !== "string") {
      return validationError(res, {
        field: "body.endDate",
        message: "endDate is required when enabled=true.",
        code: "END_DATE_REQUIRED",
      });
    }
  }

  /* PERCENTAGE RANGE */
  if (discountType === "PERCENTAGE" && typeof discount === "number") {
    if (discount < LIMITS.PERCENTAGE_MIN) {
      return validationError(res, {
        field: "body.discount",
        message: `Percentage discount must be at least ${LIMITS.PERCENTAGE_MIN}%.`,
        code: "INVALID_COUPON_PERCENTAGE",
      });
    }

    if (discount > LIMITS.PERCENTAGE_MAX) {
      return validationError(res, {
        field: "body.discount",
        message: `Percentage discount must not exceed ${LIMITS.PERCENTAGE_MAX}%.`,
        code: "INVALID_COUPON_PERCENTAGE",
      });
    }
  }

  /* MAXIMUM DISCOUNT >= DISCOUNT (FLAT ONLY) */
  if (
    discountType === "FLAT" &&
    typeof discount === "number" &&
    typeof maximumDiscount === "number" &&
    maximumDiscount < discount
  ) {
    return validationError(res, {
      field: "body.maximumDiscount",
      message: "maximumDiscount must be greater than or equal to discount.",
      code: "INVALID_MAXIMUM_DISCOUNT",
    });
  }

  /* DATE RELATIONSHIP */
  if (typeof startDate === "string" && typeof endDate === "string") {
    const start = parseDateStrict(startDate);
    const end = parseDateStrict(endDate);

    if (start !== null && end !== null && end <= start) {
      return validationError(res, {
        field: "body.endDate",
        message: "endDate must be later than startDate.",
        code: "INVALID_COUPON_DATE_RANGE",
      });
    }
  }

  return next();
}

/* =========================================================
   VALIDATION CHAIN
========================================================= */

const validateSaveCoupon = [
  validateProductId,
  validateCouponBodyStructure,

  rejectClientSellerId,
  rejectProtectedFields,
  validateAllowedFields,

  validateEnabled,
  applyCouponDefaults,

  validateConditionalRequired,

  validateCouponCode,
  validateDiscountType,

  validateMinimumOrderValue,
  validateDiscount,
  validateMaximumDiscount,

  validateStartDate,
  validateEndDate,

  validateUsageLimit,
  validatePerUserLimit,

  validateApplicableProducts,
  validateApplicableCategories,

  validateCouponRelationships,

  validatePayload(validateCouponPayload, {
    field: "body",
    message: "Coupon validation failed.",
    code: "PRODUCT_COUPON_VALIDATION_ERROR",
    attachAs: "validatedCoupon",
    required: true,
    allowEmpty: false,
  }),
];

/* =========================================================
   SAVE COUPON
========================================================= */

router.put(
  "/:productId/coupon",
  validateSaveCoupon,
  saveCoupon
);

/* =========================================================
   GET COUPON
========================================================= */

router.get(
  "/:productId/coupon",
  validateProductId,
  rejectClientSellerId,
  getCoupon
);

/* =========================================================
   DELETE COUPON
========================================================= */

router.delete(
  "/:productId/coupon",
  validateProductId,
  rejectClientSellerId,
  deleteCoupon
);

/* =========================================================
   EXPORT
========================================================= */

module.exports = router;