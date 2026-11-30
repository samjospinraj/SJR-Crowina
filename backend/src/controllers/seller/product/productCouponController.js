"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT COUPON CONTROLLER

   REQUIRED (*) WHEN enabled = true
   ---------------------------------------------------------
   code *
   discount *
   discountType *
   startDate *
   endDate *

   OPTIONAL
   ---------------------------------------------------------
   enabled
   minimumOrderValue
   maximumDiscount
   usageLimit
   perUserLimit
   applicableProducts
   applicableCategories

   AUTOMATIC VALIDATION
   ---------------------------------------------------------
   - Required fields enforced automatically when enabled
   - Minimum / maximum limits enforced
   - Type validation
   - Date validation
   - Date range validation
   - Discount type validation
   - Percentage discount max 100
   - UUID validation
   - Duplicate UUID prevention
   - Unknown field rejection
   - Server-controlled field rejection
   - Product ownership verification

   ✅ FIXES
   ---------------------------------------------------------
   • upsertOne / deleteChildrenByProduct now called with the
     object-argument signature the child service expects.
   • minimumOrderValue is always sent (defaults to 0) so the
     model's allowNull: false constraint is satisfied.
   • maximumDiscount is now allowed for FLAT coupons too —
     the model permits it, the controller should not reject.
   • Dates are canonicalized to YYYY-MM-DD, matching the
     coupon validator and downstream consumers.
========================================================= */

const { isUUID } = require("validator");

const ProductCoupon = require(
  "../../../models/seller/product/ProductCoupon"
);

const Product = require(
  "../../../models/seller/product/Product"
);

const {
  upsertOne,
  deleteChildrenByProduct,
} = require(
  "../../../services/seller/product/productChildService"
);

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
  /* COUPON CODE */
  CODE_MIN: 3,
  CODE_MAX: 80,

  /* MINIMUM ORDER VALUE */
  MINIMUM_ORDER_VALUE_MIN: 0,
  MINIMUM_ORDER_VALUE_MAX: 9999999999.99,
  MINIMUM_ORDER_VALUE_DEFAULT: 0,

  /* DISCOUNT */
  DISCOUNT_MIN: 0.01,
  DISCOUNT_FLAT_MAX: 9999999999.99,
  DISCOUNT_PERCENTAGE_MAX: 100,

  /* MAXIMUM DISCOUNT */
  MAXIMUM_DISCOUNT_MIN: 0.01,
  MAXIMUM_DISCOUNT_MAX: 9999999999.99,

  /* USAGE */
  USAGE_LIMIT_MIN: 1,
  USAGE_LIMIT_MAX: 1000000000,

  /* PER USER */
  PER_USER_LIMIT_MIN: 1,
  PER_USER_LIMIT_MAX: 1000,

  /* UUID ARRAY LIMITS */
  APPLICABLE_PRODUCTS_MIN: 1,
  APPLICABLE_PRODUCTS_MAX: 500,

  APPLICABLE_CATEGORIES_MIN: 1,
  APPLICABLE_CATEGORIES_MAX: 200,

  /* DATE STRING */
  DATE_MIN: 10,
  DATE_MAX: 100,
});

/* =========================================================
   ENUMS
========================================================= */

const DISCOUNT_TYPES = Object.freeze({
  FLAT: "FLAT",
  PERCENTAGE: "PERCENTAGE",
});

const DISCOUNT_TYPE_SET = new Set(
  Object.values(DISCOUNT_TYPES)
);

/* =========================================================
   ALLOWED FIELDS
========================================================= */

const ALLOWED_FIELDS = new Set([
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
   SERVER-CONTROLLED / FORBIDDEN FIELDS
========================================================= */

const FORBIDDEN_FIELDS = new Set([
  "id",
  "couponId",
  "productId",
  "sellerId",
  "seller",
  "sellerInfo",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
  "deletedAt",
]);

/* =========================================================
   PATTERNS
========================================================= */

const COUPON_CODE_PATTERN = /^[A-Z0-9_-]+$/;

const DATEONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const ISO_DATETIME_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?$/;

const MIN_YEAR = 1900;
const MAX_YEAR = 9999;

/* =========================================================
   HELPERS
========================================================= */

const hasOwn = (obj, key) =>
  Object.prototype.hasOwnProperty.call(obj, key);

/* =========================================================
   SELLER ID
========================================================= */

const getSellerId = (req) =>
  req.seller?.id ||
  req.seller?.sellerId ||
  req.user?.id ||
  req.user?.sellerId ||
  req.auth?.id ||
  req.auth?.sellerId ||
  null;

/* =========================================================
   PLAIN OBJECT
========================================================= */

const isPlainObject = (value) => {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
};

/* =========================================================
   VALIDATION ERROR
========================================================= */

const createValidationError = (
  message,
  code = "PRODUCT_COUPON_VALIDATION_ERROR",
  field = null,
  details = undefined
) => {
  const error = new Error(message);

  error.name = "ProductCouponValidationError";
  error.code = code;
  error.statusCode = 422;
  error.status = 422;

  if (field) {
    error.field = field;
  }

  if (details !== undefined) {
    error.details = details;
  }

  return error;
};

/* =========================================================
   REQUIRE SELLER
========================================================= */

const requireSeller = (req) => {
  const sellerId = getSellerId(req);

  if (!sellerId) {
    throw createValidationError(
      "Seller authentication required.",
      "SELLER_AUTH_REQUIRED"
    );
  }

  return sellerId;
};

/* =========================================================
   PRODUCT ID
========================================================= */

const validateProductId = (req) => {
  const productId = req.params?.productId;

  if (!productId) {
    throw createValidationError(
      "Product ID is required.",
      "PRODUCT_ID_REQUIRED",
      "productId"
    );
  }

  if (
    typeof productId !== "string" ||
    !isUUID(productId, 4)
  ) {
    throw createValidationError(
      "Product ID must be a valid UUID v4.",
      "INVALID_PRODUCT_ID",
      "productId"
    );
  }

  return productId;
};

/* =========================================================
   REQUEST BODY
========================================================= */

const getCouponData = (req) => {
  if (!isPlainObject(req.body)) {
    throw createValidationError(
      "Request body must be a plain object.",
      "INVALID_REQUEST_BODY"
    );
  }

  if (Object.keys(req.body).length === 0) {
    throw createValidationError(
      "Request body cannot be empty.",
      "COUPON_BODY_EMPTY"
    );
  }

  const source =
    req.body.coupon !== undefined
      ? req.body.coupon
      : req.body;

  if (!isPlainObject(source)) {
    throw createValidationError(
      "Coupon data must be a plain object.",
      "INVALID_COUPON_DATA",
      "coupon"
    );
  }

  if (Object.keys(source).length === 0) {
    throw createValidationError(
      "Coupon data cannot be empty.",
      "COUPON_DATA_EMPTY",
      "coupon"
    );
  }

  return { ...source };
};

/* =========================================================
   FORBIDDEN FIELDS
========================================================= */

const rejectForbiddenFields = (coupon) => {
  const forbidden = Object.keys(coupon).filter(
    (field) => FORBIDDEN_FIELDS.has(field)
  );

  if (forbidden.length === 0) {
    return;
  }

  throw createValidationError(
    "Client-controlled coupon fields are not allowed.",
    "COUPON_FORBIDDEN_FIELDS",
    null,
    forbidden.map((field) => ({
      field,
      message: `${field} is controlled by the server.`,
    }))
  );
};

/* =========================================================
   UNKNOWN FIELDS
========================================================= */

const validateAllowedFields = (coupon) => {
  const unknown = Object.keys(coupon).filter(
    (field) => !ALLOWED_FIELDS.has(field)
  );

  if (unknown.length === 0) {
    return;
  }

  throw createValidationError(
    "Coupon contains unsupported fields.",
    "COUPON_UNKNOWN_FIELDS",
    null,
    unknown.map((field) => ({
      field,
      message: `${field} is not allowed in coupon data.`,
    }))
  );
};

/* =========================================================
   ENABLED
========================================================= */

const validateEnabled = (coupon) => {
  if (!hasOwn(coupon, "enabled")) {
    coupon.enabled = false;
    return;
  }

  if (typeof coupon.enabled !== "boolean") {
    throw createValidationError(
      "enabled must be a boolean.",
      "COUPON_ENABLED_TYPE",
      "enabled"
    );
  }
};

/* =========================================================
   CODE
========================================================= */

const validateCode = (coupon) => {
  const enabled = coupon.enabled === true;

  if (enabled) {
    if (
      coupon.code === undefined ||
      coupon.code === null ||
      coupon.code === ""
    ) {
      throw createValidationError(
        "code is required when coupon is enabled.",
        "COUPON_CODE_REQUIRED",
        "code"
      );
    }
  }

  if (
    coupon.code === undefined ||
    coupon.code === null
  ) {
    coupon.code = null;
    return;
  }

  if (typeof coupon.code !== "string") {
    throw createValidationError(
      "code must be a string.",
      "COUPON_CODE_TYPE",
      "code"
    );
  }

  const code = coupon.code.trim().toUpperCase();

  if (code.length === 0) {
    if (enabled) {
      throw createValidationError(
        "code is required when coupon is enabled.",
        "COUPON_CODE_REQUIRED",
        "code"
      );
    }

    coupon.code = null;
    return;
  }

  if (code.length < LIMITS.CODE_MIN) {
    throw createValidationError(
      `code must contain at least ${LIMITS.CODE_MIN} characters.`,
      "COUPON_CODE_MIN_LENGTH",
      "code"
    );
  }

  if (code.length > LIMITS.CODE_MAX) {
    throw createValidationError(
      `code must not exceed ${LIMITS.CODE_MAX} characters.`,
      "COUPON_CODE_MAX_LENGTH",
      "code"
    );
  }

  if (!COUPON_CODE_PATTERN.test(code)) {
    throw createValidationError(
      "code may contain only uppercase letters, numbers, underscores, and hyphens.",
      "COUPON_CODE_INVALID_FORMAT",
      "code"
    );
  }

  coupon.code = code;
};

/* =========================================================
   DISCOUNT TYPE
========================================================= */

const validateDiscountType = (coupon) => {
  const enabled = coupon.enabled === true;

  if (
    coupon.discountType === undefined ||
    coupon.discountType === null ||
    coupon.discountType === ""
  ) {
    if (enabled) {
      throw createValidationError(
        "discountType is required when coupon is enabled.",
        "COUPON_DISCOUNT_TYPE_REQUIRED",
        "discountType"
      );
    }

    coupon.discountType = null;
    return;
  }

  if (typeof coupon.discountType !== "string") {
    throw createValidationError(
      "discountType must be a string.",
      "COUPON_DISCOUNT_TYPE_TYPE",
      "discountType"
    );
  }

  const type = coupon.discountType.trim().toUpperCase();

  if (!DISCOUNT_TYPE_SET.has(type)) {
    throw createValidationError(
      `discountType must be one of: ${Array.from(
        DISCOUNT_TYPE_SET
      ).join(", ")}.`,
      "INVALID_COUPON_DISCOUNT_TYPE",
      "discountType"
    );
  }

  coupon.discountType = type;
};

/* =========================================================
   NUMBER FIELD
========================================================= */

const validateNumberField = (
  coupon,
  field,
  min,
  max,
  required = false
) => {
  const value = coupon[field];

  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    if (required) {
      throw createValidationError(
        `${field} is required.`,
        `COUPON_${field.toUpperCase()}_REQUIRED`,
        field
      );
    }

    if (hasOwn(coupon, field)) {
      coupon[field] = null;
    }

    return;
  }

  if (
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    throw createValidationError(
      `${field} must be a finite number.`,
      "COUPON_NUMBER_TYPE",
      field
    );
  }

  if (value < min) {
    throw createValidationError(
      `${field} must be at least ${min}.`,
      "COUPON_NUMBER_MIN",
      field
    );
  }

  if (value > max) {
    throw createValidationError(
      `${field} must not exceed ${max}.`,
      "COUPON_NUMBER_MAX",
      field
    );
  }

  coupon[field] = Number(value.toFixed(2));
};

/* =========================================================
   INTEGER FIELD
========================================================= */

const validateIntegerField = (
  coupon,
  field,
  min,
  max
) => {
  const value = coupon[field];

  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    if (hasOwn(coupon, field)) {
      coupon[field] = null;
    }

    return;
  }

  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    !Number.isInteger(value)
  ) {
    throw createValidationError(
      `${field} must be a finite integer.`,
      "COUPON_INTEGER_TYPE",
      field
    );
  }

  if (value < min) {
    throw createValidationError(
      `${field} must be at least ${min}.`,
      "COUPON_INTEGER_MIN",
      field
    );
  }

  if (value > max) {
    throw createValidationError(
      `${field} must not exceed ${max}.`,
      "COUPON_INTEGER_MAX",
      field
    );
  }

  coupon[field] = value;
};

/* =========================================================
   DATE FIELD
   ---------------------------------------------------------
   ✅ Canonicalizes to YYYY-MM-DD, matching the coupon
      validator and downstream consumers.
========================================================= */

const validateDateField = (
  coupon,
  field,
  required = false
) => {
  const value = coupon[field];

  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    if (required) {
      throw createValidationError(
        `${field} is required when coupon is enabled.`,
        `COUPON_${field.toUpperCase()}_REQUIRED`,
        field
      );
    }

    if (hasOwn(coupon, field)) {
      coupon[field] = null;
    }

    return;
  }

  if (typeof value !== "string") {
    throw createValidationError(
      `${field} must be a string.`,
      `COUPON_${field.toUpperCase()}_TYPE`,
      field
    );
  }

  const trimmed = value.trim();

  if (trimmed.length < LIMITS.DATE_MIN) {
    throw createValidationError(
      `${field} must contain at least ${LIMITS.DATE_MIN} characters.`,
      `COUPON_${field.toUpperCase()}_MIN_LENGTH`,
      field
    );
  }

  if (trimmed.length > LIMITS.DATE_MAX) {
    throw createValidationError(
      `${field} must not exceed ${LIMITS.DATE_MAX} characters.`,
      `COUPON_${field.toUpperCase()}_MAX_LENGTH`,
      field
    );
  }

  /* YYYY-MM-DD */
  if (DATEONLY_REGEX.test(trimmed)) {
    const [year, month, day] = trimmed.split("-").map(Number);

    if (year < MIN_YEAR || year > MAX_YEAR) {
      throw createValidationError(
        `${field} year must be between ${MIN_YEAR} and ${MAX_YEAR}.`,
        `INVALID_COUPON_${field.toUpperCase()}`,
        field
      );
    }

    const date = new Date(Date.UTC(year, month - 1, day));

    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      throw createValidationError(
        `${field} must be a valid calendar date.`,
        `INVALID_COUPON_${field.toUpperCase()}`,
        field
      );
    }

    coupon[field] = trimmed;
    return;
  }

  /* Full ISO 8601 */
  if (ISO_DATETIME_REGEX.test(trimmed)) {
    const parsed = new Date(trimmed);

    if (Number.isNaN(parsed.getTime())) {
      throw createValidationError(
        `${field} must be a valid date.`,
        `INVALID_COUPON_${field.toUpperCase()}`,
        field
      );
    }

    const year = parsed.getUTCFullYear();
    const month = String(parsed.getUTCMonth() + 1).padStart(2, "0");
    const day = String(parsed.getUTCDate()).padStart(2, "0");

    coupon[field] = `${year}-${month}-${day}`;
    return;
  }

  throw createValidationError(
    `${field} must be a valid date in YYYY-MM-DD or ISO format.`,
    `INVALID_COUPON_${field.toUpperCase()}`,
    field
  );
};

/* =========================================================
   UUID ARRAY FIELD
========================================================= */

const validateUUIDArrayField = (
  coupon,
  field,
  minItems,
  maxItems
) => {
  const value = coupon[field];

  if (value === undefined || value === null) {
    if (hasOwn(coupon, field)) {
      coupon[field] = null;
    }
    return;
  }

  if (!Array.isArray(value)) {
    throw createValidationError(
      `${field} must be an array.`,
      `COUPON_${field.toUpperCase()}_TYPE`,
      field
    );
  }

  if (value.length === 0) {
    throw createValidationError(
      `${field} must contain at least ${minItems} item.`,
      `COUPON_${field.toUpperCase()}_MIN_ITEMS`,
      field
    );
  }

  if (value.length > maxItems) {
    throw createValidationError(
      `${field} must not contain more than ${maxItems} items.`,
      `COUPON_${field.toUpperCase()}_MAX_ITEMS`,
      field
    );
  }

  const normalized = [];
  const seen = new Set();

  value.forEach((id, index) => {
    if (typeof id !== "string" || !isUUID(id, 4)) {
      throw createValidationError(
        `${field}[${index}] must be a valid UUID v4.`,
        `INVALID_COUPON_${field.toUpperCase()}_UUID`,
        `${field}[${index}]`
      );
    }

    const normalizedId = id.toLowerCase();

    if (seen.has(normalizedId)) {
      throw createValidationError(
        `${field}[${index}] is duplicated.`,
        `COUPON_${field.toUpperCase()}_DUPLICATE`,
        `${field}[${index}]`
      );
    }

    seen.add(normalizedId);
    normalized.push(normalizedId);
  });

  coupon[field] = normalized;
};

/* =========================================================
   DISCOUNT VALIDATION
========================================================= */

const validateDiscount = (coupon) => {
  const required = coupon.enabled === true;

  if (coupon.discountType === "PERCENTAGE") {
    validateNumberField(
      coupon,
      "discount",
      LIMITS.DISCOUNT_MIN,
      LIMITS.DISCOUNT_PERCENTAGE_MAX,
      required
    );
    return;
  }

  if (coupon.discountType === "FLAT") {
    validateNumberField(
      coupon,
      "discount",
      LIMITS.DISCOUNT_MIN,
      LIMITS.DISCOUNT_FLAT_MAX,
      required
    );
    return;
  }

  /* No discountType yet — still validate the money range */
  validateNumberField(
    coupon,
    "discount",
    LIMITS.DISCOUNT_MIN,
    LIMITS.DISCOUNT_FLAT_MAX,
    false
  );
};

/* =========================================================
   RELATIONSHIP VALIDATION
========================================================= */

const validateRelationships = (coupon) => {
  /* PERCENTAGE discount cap */
  if (
    coupon.discountType === "PERCENTAGE" &&
    typeof coupon.discount === "number"
  ) {
    if (coupon.discount > LIMITS.DISCOUNT_PERCENTAGE_MAX) {
      throw createValidationError(
        `Percentage discount cannot exceed ${LIMITS.DISCOUNT_PERCENTAGE_MAX}%.`,
        "INVALID_COUPON_PERCENTAGE",
        "discount"
      );
    }
  }

  /* maximumDiscount sanity */
  if (
    typeof coupon.maximumDiscount === "number" &&
    coupon.maximumDiscount < LIMITS.MAXIMUM_DISCOUNT_MIN
  ) {
    throw createValidationError(
      `maximumDiscount must be at least ${LIMITS.MAXIMUM_DISCOUNT_MIN}.`,
      "MAXIMUM_DISCOUNT_MIN",
      "maximumDiscount"
    );
  }

  /* Date range */
  if (coupon.startDate && coupon.endDate) {
    const start = new Date(coupon.startDate);
    const end = new Date(coupon.endDate);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime())
    ) {
      throw createValidationError(
        "startDate and endDate must be valid dates.",
        "INVALID_COUPON_DATE_RANGE"
      );
    }

    if (end <= start) {
      throw createValidationError(
        "endDate must be later than startDate.",
        "INVALID_COUPON_DATE_RANGE",
        "endDate"
      );
    }
  }

  /* perUserLimit <= usageLimit */
  if (
    typeof coupon.usageLimit === "number" &&
    typeof coupon.perUserLimit === "number"
  ) {
    if (coupon.perUserLimit > coupon.usageLimit) {
      throw createValidationError(
        "perUserLimit cannot be greater than usageLimit.",
        "INVALID_COUPON_USAGE_LIMIT",
        "perUserLimit"
      );
    }
  }
};

/* =========================================================
   PREPARE / COMPLETE VALIDATION
========================================================= */

const prepareCoupon = (req) => {
  const rawCoupon = getCouponData(req);

  rejectForbiddenFields(rawCoupon);
  validateAllowedFields(rawCoupon);

  const coupon = { ...rawCoupon };

  validateEnabled(coupon);
  validateCode(coupon);
  validateDiscountType(coupon);

  /* -------------------------------------------------------
     MINIMUM ORDER VALUE
     ✅ Always sent — the model requires it.
  ------------------------------------------------------- */
  if (
    coupon.minimumOrderValue === undefined ||
    coupon.minimumOrderValue === null
  ) {
    coupon.minimumOrderValue = LIMITS.MINIMUM_ORDER_VALUE_DEFAULT;
  }

  validateNumberField(
    coupon,
    "minimumOrderValue",
    LIMITS.MINIMUM_ORDER_VALUE_MIN,
    LIMITS.MINIMUM_ORDER_VALUE_MAX,
    false
  );

  validateDiscount(coupon);

  validateNumberField(
    coupon,
    "maximumDiscount",
    LIMITS.MAXIMUM_DISCOUNT_MIN,
    LIMITS.MAXIMUM_DISCOUNT_MAX,
    false
  );

  validateDateField(coupon, "startDate", coupon.enabled === true);
  validateDateField(coupon, "endDate", coupon.enabled === true);

  validateIntegerField(
    coupon,
    "usageLimit",
    LIMITS.USAGE_LIMIT_MIN,
    LIMITS.USAGE_LIMIT_MAX
  );

  validateIntegerField(
    coupon,
    "perUserLimit",
    LIMITS.PER_USER_LIMIT_MIN,
    LIMITS.PER_USER_LIMIT_MAX
  );

  validateUUIDArrayField(
    coupon,
    "applicableProducts",
    LIMITS.APPLICABLE_PRODUCTS_MIN,
    LIMITS.APPLICABLE_PRODUCTS_MAX
  );

  validateUUIDArrayField(
    coupon,
    "applicableCategories",
    LIMITS.APPLICABLE_CATEGORIES_MIN,
    LIMITS.APPLICABLE_CATEGORIES_MAX
  );

  validateRelationships(coupon);

  coupon.enabled = Boolean(coupon.enabled);

  return coupon;
};

/* =========================================================
   PRODUCT OWNERSHIP
========================================================= */

const verifyProductOwnership = async (productId, sellerId) => {
  const product = await Product.findOne({
    where: {
      id: productId,
      sellerId,
    },
    attributes: ["id"],
  });

  if (!product) {
    throw createValidationError(
      "Product not found or you do not have permission to access it.",
      "PRODUCT_NOT_FOUND",
      "productId"
    );
  }

  return product;
};

/* =========================================================
   ERROR HANDLER
========================================================= */

const handleError = (
  res,
  error,
  defaultMessage = "Unable to process product coupon."
) => {
  console.error(
    "[SJR CROWNIA] Product Coupon Controller Error:",
    error
  );

  if (
    error?.name === "ProductCouponValidationError" ||
    error?.code === "PRODUCT_COUPON_VALIDATION_ERROR" ||
    error?.code === "COUPON_VALIDATION_ERROR" ||
    error?.code?.startsWith("COUPON_") ||
    error?.code?.startsWith("INVALID_COUPON_") ||
    error?.code?.startsWith("MAXIMUM_DISCOUNT_")
  ) {
    const response = {
      success: false,
      message:
        error.message || "Product coupon validation failed.",
      code:
        error.code || "PRODUCT_COUPON_VALIDATION_ERROR",
    };

    if (error.field) {
      response.field = error.field;
    }

    if (error.details !== undefined) {
      response.details = error.details;
    }

    return res
      .status(
        Number.isInteger(error.statusCode)
          ? error.statusCode
          : 422
      )
      .json(response);
  }

  if (error?.name === "SequelizeValidationError") {
    return res.status(422).json({
      success: false,
      message: "Product coupon validation failed.",
      code: "PRODUCT_COUPON_VALIDATION_ERROR",
      errors:
        error.errors?.map((item) => ({
          field: item.path,
          message: item.message,
          value: item.value,
        })) || [],
    });
  }

  if (error?.name === "SequelizeUniqueConstraintError") {
    const fields = error.fields || {};

    const isCode =
      Boolean(fields.code) ||
      error.errors?.some((item) => item.path === "code");

    return res.status(409).json({
      success: false,
      message: isCode
        ? "Coupon code already exists."
        : "Product coupon already exists.",
      code: isCode
        ? "COUPON_CODE_EXISTS"
        : "PRODUCT_COUPON_ALREADY_EXISTS",
      errors:
        error.errors?.map((item) => ({
          field: item.path,
          message: item.message,
        })) || [],
    });
  }

  if (error?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(422).json({
      success: false,
      message: "Invalid product reference.",
      code: "INVALID_PRODUCT_REFERENCE",
    });
  }

  if (error?.name === "SequelizeDatabaseError") {
    return res.status(500).json({
      success: false,
      message:
        "A database error occurred while processing product coupon.",
      code: "PRODUCT_COUPON_DATABASE_ERROR",
    });
  }

  const status =
    Number.isInteger(error?.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
      ? error.statusCode
      : Number.isInteger(error?.status) &&
        error.status >= 400 &&
        error.status <= 599
      ? error.status
      : 500;

  const response = {
    success: false,
    message: error?.message || defaultMessage,
    code: error?.code || "PRODUCT_COUPON_ERROR",
  };

  if (error?.details !== undefined) {
    response.details = error.details;
  }

  return res.status(status).json(response);
};

/* =========================================================
   CREATE / UPDATE
========================================================= */

const upsertCoupon = async (req, res) => {
  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req);
    const normalizedCoupon = prepareCoupon(req);

    await verifyProductOwnership(productId, sellerId);

    /* ✅ Object-argument call to upsertOne */
    const savedCoupon = await upsertOne({
      Model: ProductCoupon,
      productId,
      sellerId,
      data: normalizedCoupon,
    });

    return res.status(200).json({
      success: true,
      message: "Product coupon saved successfully.",
      code: "PRODUCT_COUPON_SAVED",
      data: {
        productId,
        coupon: savedCoupon,
      },
    });
  } catch (error) {
    return handleError(
      res,
      error,
      "Unable to save product coupon."
    );
  }
};

/* =========================================================
   GET
========================================================= */

const getCoupon = async (req, res) => {
  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req);

    await verifyProductOwnership(productId, sellerId);

    const coupon = await ProductCoupon.findOne({
      where: { productId },
    });

    return res.status(200).json({
      success: true,
      message: "Product coupon fetched successfully.",
      code: "PRODUCT_COUPON_FETCHED",
      data: {
        productId,
        coupon: coupon || null,
      },
    });
  } catch (error) {
    return handleError(
      res,
      error,
      "Unable to fetch product coupon."
    );
  }
};

/* =========================================================
   DELETE
========================================================= */

const deleteCoupon = async (req, res) => {
  try {
    const sellerId = requireSeller(req);
    const productId = validateProductId(req);

    await verifyProductOwnership(productId, sellerId);

    /* ✅ deleteChildrenByProduct — the correct API for
          deleting the one-to-one coupon for a product. */
    const result = await deleteChildrenByProduct({
      Model: ProductCoupon,
      productId,
      sellerId,
    });

    if (!result || result.deletedCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Product coupon not found.",
        code: "PRODUCT_COUPON_NOT_FOUND",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product coupon deleted successfully.",
      code: "PRODUCT_COUPON_DELETED",
      data: {
        productId,
        deletedCount: result.deletedCount,
      },
    });
  } catch (error) {
    return handleError(
      res,
      error,
      "Unable to delete product coupon."
    );
  }
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  upsertCoupon,
  saveCoupon: upsertCoupon,

  getCoupon,
  deleteCoupon,

  getSellerId,
  requireSeller,
  validateProductId,

  prepareCoupon,
  validateEnabled,
  validateCode,
  validateDiscountType,
  validateDiscount,
  validateDateField,
  validateNumberField,
  validateIntegerField,
  validateUUIDArrayField,
  validateRelationships,

  handleError,

  LIMITS,
  DISCOUNT_TYPES,
};