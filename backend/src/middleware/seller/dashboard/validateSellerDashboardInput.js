"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER DASHBOARD INPUT VALIDATION MIDDLEWARE

   FILE:
   src/middleware/seller/dashboard/validateSellerDashboardInput.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Validate & normalize seller dashboard query parameters
   • Reject unknown query parameters
   • Validate `dateRange` presets
   • Validate `startDate` / `endDate` (custom range only)
   • Validate `groupBy` (day | week | month)
   • Validate `limit` (positive integer, clamped per scope)
   • Validate `page` (positive integer)
   • Validate `sortBy` / `sortOrder` (recent lists)
   • Validate `status` (orders vs products vocabulary)
   • Validate `categoryId` / `subcategoryId` /
     `subSubCategoryId` (UUID v4)
   • Normalize everything into `req.dashboardQuery`
   • Attach `req.validation` for downstream introspection
   • Never trust values from req.body — query only
   • Support per-route override of allowed fields via
     `options.allowedFields`
   • Support `options.scope` to fine-tune which subset of
     the schema is enforced

   ✅ FIXES IN THIS REVISION
   ---------------------------------------------------------
   • `dateRange`, `startDate`, `endDate` are now accepted
     on EVERY scope. The frontend sends `dateRange` on
     every dashboard request; only /analytics,
     /top-products, and / (summary) actually consume it,
     but the rest must not reject it.

     Previously:  notifications/recent/low-stock scopes
     rejected dateRange with UNKNOWN_QUERY_PARAMS → 422.

   • `groupBy` is still scope-restricted because it's
     meaningless outside analytics/summary scopes.

   • `status`, `sortBy`, `sortOrder`, `page`, and UUID
     filters remain scope-restricted where appropriate.

   • Everything else from the previous revision is
     preserved: duplicate detection, prototype-key
     rejection, strict date parsing, UUID v4 validation,
     clamped limits, flat error shape.
========================================================= */

const { isUUID } = require("validator");

/* =========================================================
   CONSTANTS
========================================================= */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

/* ---------------------------------------------------------
   DATE RANGE PRESETS
--------------------------------------------------------- */

const DATE_RANGE_PRESETS = Object.freeze([
  "today",
  "yesterday",
  "last_7_days",
  "last_30_days",
  "last_90_days",
  "this_month",
  "last_month",
  "this_year",
  "custom",
]);

const DATE_RANGE_PRESET_SET = new Set(DATE_RANGE_PRESETS);

/* ---------------------------------------------------------
   GROUP BY
--------------------------------------------------------- */

const GROUP_BY_OPTIONS = Object.freeze(["day", "week", "month"]);
const GROUP_BY_SET = new Set(GROUP_BY_OPTIONS);

/* ---------------------------------------------------------
   SORT ORDER
--------------------------------------------------------- */

const SORT_ORDER_OPTIONS = Object.freeze(["ASC", "DESC"]);
const SORT_ORDER_SET = new Set(SORT_ORDER_OPTIONS);

/* ---------------------------------------------------------
   ORDER STATUSES
--------------------------------------------------------- */

const ORDER_STATUSES = Object.freeze([
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
  "RETURNED",
  "REFUNDED",
  "FAILED",
]);

const ORDER_STATUS_SET = new Set(ORDER_STATUSES);

/* ---------------------------------------------------------
   PRODUCT STATUSES
--------------------------------------------------------- */

const PRODUCT_STATUSES = Object.freeze([
  "DRAFT",
  "PENDING",
  "ACTIVE",
  "INACTIVE",
  "REJECTED",
]);

const PRODUCT_STATUS_SET = new Set(PRODUCT_STATUSES);

/* ---------------------------------------------------------
   LIMITS
--------------------------------------------------------- */

const LIMITS = Object.freeze({
  PAGE_MIN: 1,
  PAGE_MAX: 1_000_000,

  LIMIT_MIN: 1,

  LIMIT_MAX_RECENT_ORDERS: 50,
  LIMIT_MAX_RECENT_PRODUCTS: 50,
  LIMIT_MAX_LOW_STOCK: 50,
  LIMIT_MAX_TOP_PRODUCTS: 50,
  LIMIT_MAX_NOTIFICATIONS: 50,
  LIMIT_MAX_ORDERS: 100,
  LIMIT_MAX_PRODUCTS: 100,
  LIMIT_MAX_DEFAULT: 100,

  DATE_RANGE_MAX_DAYS: 730,

  MIN_YEAR: 1900,
  MAX_YEAR: 9999,
});

/* ---------------------------------------------------------
   SORTABLE FIELDS PER SCOPE
--------------------------------------------------------- */

const SORTABLE_FIELDS = Object.freeze({
  recent_orders: Object.freeze([
    "createdAt",
    "updatedAt",
    "totalAmount",
    "status",
  ]),

  recent_products: Object.freeze([
    "createdAt",
    "updatedAt",
    "name",
    "price",
    "stockQuantity",
    "status",
  ]),

  recent: Object.freeze([
    "createdAt",
    "updatedAt",
    "totalAmount",
    "status",
    "name",
    "price",
    "stockQuantity",
  ]),

  orders: Object.freeze([
    "createdAt",
    "updatedAt",
    "totalAmount",
    "status",
  ]),

  products: Object.freeze([
    "createdAt",
    "updatedAt",
    "name",
    "price",
    "stockQuantity",
    "status",
  ]),
});

/* ---------------------------------------------------------
   DEFAULT SORT
--------------------------------------------------------- */

const DEFAULT_SORT = Object.freeze({
  sortBy: "createdAt",
  sortOrder: "DESC",
});

/* ---------------------------------------------------------
   COMMON DATE FIELDS
   ---------------------------------------------------------
   These are accepted on every scope. Only some endpoints
   actually consume them; the controller ignores the rest.
--------------------------------------------------------- */

const DATE_FIELDS = Object.freeze([
  "dateRange",
  "startDate",
  "endDate",
]);

/* ---------------------------------------------------------
   SCOPE -> ALLOWED QUERY FIELDS
   ---------------------------------------------------------
   ✅ Every scope now includes DATE_FIELDS.
--------------------------------------------------------- */

const SCOPE_ALLOWED_FIELDS = Object.freeze({
  summary: Object.freeze([
    ...DATE_FIELDS,
    "groupBy",
  ]),

  recent: Object.freeze([
    ...DATE_FIELDS,
    "limit",
    "page",
    "sortBy",
    "sortOrder",
  ]),

  analytics: Object.freeze([
    ...DATE_FIELDS,
    "groupBy",
  ]),

  top: Object.freeze([
    ...DATE_FIELDS,
    "limit",
  ]),

  "low-stock": Object.freeze([
    ...DATE_FIELDS,
    "limit",
  ]),

  notifications: Object.freeze([
    ...DATE_FIELDS,
    "limit",
    "page",
  ]),

  orders: Object.freeze([
    ...DATE_FIELDS,
    "limit",
    "page",
    "sortBy",
    "sortOrder",
    "status",
  ]),

  products: Object.freeze([
    ...DATE_FIELDS,
    "limit",
    "page",
    "sortBy",
    "sortOrder",
    "status",
    "categoryId",
    "subcategoryId",
    "subSubcategoryId",
  ]),

  all: Object.freeze([
    ...DATE_FIELDS,
    "groupBy",
    "limit",
    "page",
    "sortBy",
    "sortOrder",
    "status",
    "categoryId",
    "subcategoryId",
    "subSubcategoryId",
  ]),
});

/* ---------------------------------------------------------
   RESERVED QUERY KEYS
--------------------------------------------------------- */

const RESERVED_QUERY_KEYS = Object.freeze(new Set([
  "__proto__",
  "prototype",
  "constructor",
]));

/* =========================================================
   HELPERS — GENERIC
========================================================= */

const isPlainObject = (value) => {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;

  const proto = Object.getPrototypeOf(value);

  return proto === Object.prototype || proto === null;
};

const hasOwn = (obj, key) => {
  if (obj === null || obj === undefined) return false;

  try {
    return Object.prototype.hasOwnProperty.call(obj, key);
  } catch {
    return false;
  }
};

const isEffectivelyMissing = (value) => {
  if (value === undefined || value === null) return true;
  if (typeof value === "string" && value.trim() === "") return true;
  return false;
};

/* =========================================================
   ERROR FACTORY
========================================================= */

const createValidationError = (message) => {
  const error = new Error(message);
  error.name = "SellerDashboardValidationError";
  error.code = "SELLER_DASHBOARD_VALIDATION_ERROR";
  error.statusCode = 422;
  error.status = 422;
  return error;
};

/* =========================================================
   FLAT ERROR SHAPE
========================================================= */

const flatError = (field, message, code = null, extra = {}) => ({
  field,
  message,
  ...(code ? { code } : {}),
  ...extra,
});

/* =========================================================
   DUPLICATE QUERY PARAM CHECK
========================================================= */

const rejectDuplicateQueryValues = (query) => {
  for (const key of Object.keys(query)) {
    if (Array.isArray(query[key])) {
      return flatError(
        key,
        `Query parameter "${key}" must be provided only once.`,
        "DUPLICATE_QUERY_PARAMETER"
      );
    }
  }

  return null;
};

/* =========================================================
   PROTOTYPE KEY CHECK
========================================================= */

const rejectPrototypeKeys = (query) => {
  for (const key of Object.keys(query)) {
    if (RESERVED_QUERY_KEYS.has(key)) {
      return flatError(
        key,
        `Query parameter "${key}" is not allowed.`,
        "INVALID_QUERY_PARAMETER"
      );
    }
  }

  return null;
};

/* =========================================================
   OPTIONS VALIDATION
========================================================= */

const validateOptions = (options) => {
  if (options === null || options === undefined) {
    return {};
  }

  if (!isPlainObject(options)) {
    throw new TypeError(
      "[validateSellerDashboardInput] options must be a plain object."
    );
  }

  return options;
};

const validateAllowedFieldsOption = (allowedFields) => {
  if (allowedFields === undefined || allowedFields === null) {
    return null;
  }

  if (!Array.isArray(allowedFields)) {
    throw new TypeError(
      "[validateSellerDashboardInput] options.allowedFields must be an array."
    );
  }

  const seen = new Set();

  for (const field of allowedFields) {
    if (typeof field !== "string" || field.trim() === "") {
      throw new TypeError(
        "[validateSellerDashboardInput] options.allowedFields must contain only non-empty strings."
      );
    }

    const normalized = field.trim();

    if (RESERVED_QUERY_KEYS.has(normalized)) {
      throw new TypeError(
        `[validateSellerDashboardInput] options.allowedFields contains a reserved key: "${normalized}".`
      );
    }

    if (seen.has(normalized)) {
      throw new TypeError(
        `[validateSellerDashboardInput] options.allowedFields contains a duplicate: "${normalized}".`
      );
    }

    seen.add(normalized);
  }

  return seen;
};

/* =========================================================
   STRICT DATE (YYYY-MM-DD)
========================================================= */

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const parseDateOnly = (value, field) => {
  if (typeof value !== "string") {
    return {
      ok: false,
      error: flatError(
        field,
        `${field} must be a YYYY-MM-DD string.`,
        "INVALID_DATE_TYPE"
      ),
    };
  }

  const trimmed = value.trim();

  if (!DATE_ONLY_REGEX.test(trimmed)) {
    return {
      ok: false,
      error: flatError(
        field,
        `${field} must use YYYY-MM-DD format.`,
        "INVALID_DATE_FORMAT"
      ),
    };
  }

  const [yearString, monthString, dayString] = trimmed.split("-");

  const year = Number(yearString);
  const month = Number(monthString);
  const day = Number(dayString);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return {
      ok: false,
      error: flatError(
        field,
        `${field} contains invalid numeric parts.`,
        "INVALID_DATE_PARTS"
      ),
    };
  }

  if (year < LIMITS.MIN_YEAR || year > LIMITS.MAX_YEAR) {
    return {
      ok: false,
      error: flatError(
        field,
        `${field} year must be between ${LIMITS.MIN_YEAR} and ${LIMITS.MAX_YEAR}.`,
        "INVALID_DATE_YEAR"
      ),
    };
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return {
      ok: false,
      error: flatError(
        field,
        `${field} is not a valid calendar date.`,
        "INVALID_CALENDAR_DATE"
      ),
    };
  }

  return {
    ok: true,
    value: trimmed,
    startOfDay: new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0)),
    endOfDay: new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999)),
  };
};

/* =========================================================
   VALIDATE DATE RANGE PRESET
========================================================= */

const validateDateRangePreset = (value) => {
  if (isEffectivelyMissing(value)) {
    return { ok: true, value: undefined };
  }

  if (typeof value !== "string") {
    return {
      ok: false,
      error: flatError(
        "dateRange",
        "dateRange must be a string.",
        "INVALID_DATE_RANGE_TYPE"
      ),
    };
  }

  const normalized = value.trim().toLowerCase();

  if (!DATE_RANGE_PRESET_SET.has(normalized)) {
    return {
      ok: false,
      error: flatError(
        "dateRange",
        `dateRange must be one of: ${DATE_RANGE_PRESETS.join(", ")}.`,
        "INVALID_DATE_RANGE",
        { allowed: [...DATE_RANGE_PRESETS] }
      ),
    };
  }

  return { ok: true, value: normalized };
};

/* =========================================================
   VALIDATE GROUP BY
========================================================= */

const validateGroupBy = (value) => {
  if (isEffectivelyMissing(value)) {
    return { ok: true, value: undefined };
  }

  if (typeof value !== "string") {
    return {
      ok: false,
      error: flatError(
        "groupBy",
        "groupBy must be a string.",
        "INVALID_GROUP_BY_TYPE"
      ),
    };
  }

  const normalized = value.trim().toLowerCase();

  if (!GROUP_BY_SET.has(normalized)) {
    return {
      ok: false,
      error: flatError(
        "groupBy",
        `groupBy must be one of: ${GROUP_BY_OPTIONS.join(", ")}.`,
        "INVALID_GROUP_BY",
        { allowed: [...GROUP_BY_OPTIONS] }
      ),
    };
  }

  return { ok: true, value: normalized };
};

/* =========================================================
   VALIDATE LIMIT
========================================================= */

const validateLimit = (value, max, field = "limit") => {
  if (isEffectivelyMissing(value)) {
    return { ok: true, value: undefined };
  }

  if (typeof value === "string" && !/^\d+$/.test(value.trim())) {
    return {
      ok: false,
      error: flatError(
        field,
        `${field} must be a positive integer.`,
        "INVALID_LIMIT"
      ),
    };
  }

  const num = Number(value);

  if (!Number.isSafeInteger(num)) {
    return {
      ok: false,
      error: flatError(
        field,
        `${field} must be a safe integer.`,
        "INVALID_LIMIT"
      ),
    };
  }

  if (num < LIMITS.LIMIT_MIN) {
    return {
      ok: false,
      error: flatError(
        field,
        `${field} must be at least ${LIMITS.LIMIT_MIN}.`,
        "LIMIT_TOO_SMALL",
        { min: LIMITS.LIMIT_MIN }
      ),
    };
  }

  if (num > max) {
    return {
      ok: false,
      error: flatError(
        field,
        `${field} must not exceed ${max}.`,
        "LIMIT_TOO_LARGE",
        { max }
      ),
    };
  }

  return { ok: true, value: num };
};

/* =========================================================
   VALIDATE PAGE
========================================================= */

const validatePage = (value) => {
  if (isEffectivelyMissing(value)) {
    return { ok: true, value: undefined };
  }

  if (typeof value === "string" && !/^\d+$/.test(value.trim())) {
    return {
      ok: false,
      error: flatError(
        "page",
        "page must be a positive integer.",
        "INVALID_PAGE"
      ),
    };
  }

  const num = Number(value);

  if (!Number.isSafeInteger(num)) {
    return {
      ok: false,
      error: flatError(
        "page",
        "page must be a safe integer.",
        "INVALID_PAGE"
      ),
    };
  }

  if (num < LIMITS.PAGE_MIN) {
    return {
      ok: false,
      error: flatError(
        "page",
        `page must be at least ${LIMITS.PAGE_MIN}.`,
        "PAGE_TOO_SMALL",
        { min: LIMITS.PAGE_MIN }
      ),
    };
  }

  if (num > LIMITS.PAGE_MAX) {
    return {
      ok: false,
      error: flatError(
        "page",
        `page must not exceed ${LIMITS.PAGE_MAX}.`,
        "PAGE_TOO_LARGE",
        { max: LIMITS.PAGE_MAX }
      ),
    };
  }

  return { ok: true, value: num };
};

/* =========================================================
   VALIDATE SORT BY
========================================================= */

const validateSortBy = (value, scope) => {
  if (isEffectivelyMissing(value)) {
    return { ok: true, value: undefined };
  }

  if (typeof value !== "string") {
    return {
      ok: false,
      error: flatError(
        "sortBy",
        "sortBy must be a string.",
        "INVALID_SORT_BY_TYPE"
      ),
    };
  }

  const normalized = value.trim();

  const allowed =
    SORTABLE_FIELDS[scope] ||
    SORTABLE_FIELDS.recent_orders ||
    null;

  if (allowed && !allowed.includes(normalized)) {
    return {
      ok: false,
      error: flatError(
        "sortBy",
        `sortBy must be one of: ${allowed.join(", ")}.`,
        "INVALID_SORT_FIELD",
        { allowed: [...allowed] }
      ),
    };
  }

  return { ok: true, value: normalized };
};

/* =========================================================
   VALIDATE SORT ORDER
========================================================= */

const validateSortOrder = (value) => {
  if (isEffectivelyMissing(value)) {
    return { ok: true, value: undefined };
  }

  if (typeof value !== "string") {
    return {
      ok: false,
      error: flatError(
        "sortOrder",
        "sortOrder must be a string.",
        "INVALID_SORT_ORDER_TYPE"
      ),
    };
  }

  const normalized = value.trim().toUpperCase();

  if (!SORT_ORDER_SET.has(normalized)) {
    return {
      ok: false,
      error: flatError(
        "sortOrder",
        `sortOrder must be one of: ${SORT_ORDER_OPTIONS.join(", ")}.`,
        "INVALID_SORT_ORDER",
        { allowed: [...SORT_ORDER_OPTIONS] }
      ),
    };
  }

  return { ok: true, value: normalized };
};

/* =========================================================
   VALIDATE ORDER STATUS
========================================================= */

const validateOrderStatus = (value) => {
  if (isEffectivelyMissing(value)) {
    return { ok: true, value: undefined };
  }

  if (typeof value !== "string") {
    return {
      ok: false,
      error: flatError(
        "status",
        "status must be a string.",
        "INVALID_STATUS_TYPE"
      ),
    };
  }

  const normalized = value.trim().toUpperCase();

  if (!ORDER_STATUS_SET.has(normalized)) {
    return {
      ok: false,
      error: flatError(
        "status",
        `status must be one of: ${ORDER_STATUSES.join(", ")}.`,
        "INVALID_ORDER_STATUS",
        { allowed: [...ORDER_STATUSES] }
      ),
    };
  }

  return { ok: true, value: normalized };
};

/* =========================================================
   VALIDATE PRODUCT STATUS
========================================================= */

const validateProductStatus = (value) => {
  if (isEffectivelyMissing(value)) {
    return { ok: true, value: undefined };
  }

  if (typeof value !== "string") {
    return {
      ok: false,
      error: flatError(
        "status",
        "status must be a string.",
        "INVALID_STATUS_TYPE"
      ),
    };
  }

  const normalized = value.trim().toUpperCase();

  if (!PRODUCT_STATUS_SET.has(normalized)) {
    return {
      ok: false,
      error: flatError(
        "status",
        `status must be one of: ${PRODUCT_STATUSES.join(", ")}.`,
        "INVALID_PRODUCT_STATUS",
        { allowed: [...PRODUCT_STATUSES] }
      ),
    };
  }

  return { ok: true, value: normalized };
};

/* =========================================================
   VALIDATE UUID V4
========================================================= */

const validateUuidV4 = (value, field) => {
  if (isEffectivelyMissing(value)) {
    return { ok: true, value: undefined };
  }

  if (typeof value !== "string") {
    return {
      ok: false,
      error: flatError(
        field,
        `${field} must be a string UUID v4.`,
        "INVALID_UUID_TYPE"
      ),
    };
  }

  const normalized = value.trim().toLowerCase();

  if (!isUUID(normalized, 4)) {
    return {
      ok: false,
      error: flatError(
        field,
        `${field} must be a valid UUID v4.`,
        "INVALID_UUID"
      ),
    };
  }

  return { ok: true, value: normalized };
};

/* =========================================================
   SCOPE RESOLUTION
========================================================= */

const resolveScope = (options = {}) => {
  if (typeof options.scope === "string" && options.scope.trim()) {
    const scope = options.scope.trim().toLowerCase();

    if (SCOPE_ALLOWED_FIELDS[scope]) {
      return scope;
    }
  }

  return "all";
};

/* =========================================================
   ALLOWED FIELDS RESOLUTION
========================================================= */

const resolveAllowedFields = (scope, options = {}) => {
  const explicit = validateAllowedFieldsOption(options.allowedFields);

  if (explicit) {
    return explicit;
  }

  const scopeFields = SCOPE_ALLOWED_FIELDS[scope];

  return new Set(scopeFields || SCOPE_ALLOWED_FIELDS.all);
};

/* =========================================================
   LIMIT MAX RESOLUTION
========================================================= */

const resolveLimitMax = (scope) => {
  switch (scope) {
    case "recent":
      return LIMITS.LIMIT_MAX_RECENT_ORDERS;

    case "low-stock":
      return LIMITS.LIMIT_MAX_LOW_STOCK;

    case "top":
      return LIMITS.LIMIT_MAX_TOP_PRODUCTS;

    case "notifications":
      return LIMITS.LIMIT_MAX_NOTIFICATIONS;

    case "orders":
      return LIMITS.LIMIT_MAX_ORDERS;

    case "products":
      return LIMITS.LIMIT_MAX_PRODUCTS;

    case "analytics":
    case "summary":
    case "all":
    default:
      return LIMITS.LIMIT_MAX_DEFAULT;
  }
};

/* =========================================================
   SCOPE -> STATUS VALIDATOR
========================================================= */

const resolveStatusValidator = (scope) => {
  if (scope === "products") return validateProductStatus;
  if (scope === "orders") return validateOrderStatus;

  return (value) => {
    const order = validateOrderStatus(value);

    if (order.ok && order.value !== undefined) return order;
    if (order.ok && order.value === undefined) return order;

    const product = validateProductStatus(value);

    if (product.ok && product.value !== undefined) return product;
    if (product.ok && product.value === undefined) return product;

    return order;
  };
};

/* =========================================================
   MAIN VALIDATOR
========================================================= */

const validateDashboardQuery = (query, options = {}) => {
  const errors = [];

  if (!isPlainObject(query)) {
    return {
      valid: false,
      errors: [
        flatError(
          "query",
          "Query parameters must be an object.",
          "INVALID_QUERY"
        ),
      ],
    };
  }

  const scope = resolveScope(options);
  const allowedFields = resolveAllowedFields(scope, options);
  const limitMax = resolveLimitMax(scope);
  const statusValidator = resolveStatusValidator(scope);

  /* =====================================================
     DUPLICATE / PROTOTYPE KEYS
  ===================================================== */

  const duplicateError = rejectDuplicateQueryValues(query);
  if (duplicateError) {
    return { valid: false, errors: [duplicateError] };
  }

  const protoError = rejectPrototypeKeys(query);
  if (protoError) {
    return { valid: false, errors: [protoError] };
  }

  /* =====================================================
     UNKNOWN FIELDS
  ===================================================== */

  for (const key of Object.keys(query)) {
    if (!allowedFields.has(key)) {
      errors.push(
        flatError(
          key,
          `Unsupported query parameter: ${key}.`,
          "UNKNOWN_QUERY_PARAMS"
        )
      );
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const normalized = {};

  /* =====================================================
     dateRange
  ===================================================== */

  if (hasOwn(query, "dateRange")) {
    const result = validateDateRangePreset(query.dateRange);

    if (!result.ok) {
      errors.push(result.error);
    } else if (result.value !== undefined) {
      normalized.dateRange = result.value;
    }
  }

  /* =====================================================
     startDate / endDate
  ===================================================== */

  const hasStart = hasOwn(query, "startDate");
  const hasEnd = hasOwn(query, "endDate");

  const parsedStart = hasStart
    ? parseDateOnly(query.startDate, "startDate")
    : null;

  const parsedEnd = hasEnd
    ? parseDateOnly(query.endDate, "endDate")
    : null;

  if (parsedStart && !parsedStart.ok) errors.push(parsedStart.error);
  if (parsedEnd && !parsedEnd.ok) errors.push(parsedEnd.error);

  const startValid = parsedStart && parsedStart.ok;
  const endValid = parsedEnd && parsedEnd.ok;

  const isCustom = normalized.dateRange === "custom";

  if (!isCustom && startValid) {
    errors.push(
      flatError(
        "startDate",
        "startDate is only allowed when dateRange is custom.",
        "START_DATE_NOT_ALLOWED"
      )
    );
  }

  if (!isCustom && endValid) {
    errors.push(
      flatError(
        "endDate",
        "endDate is only allowed when dateRange is custom.",
        "END_DATE_NOT_ALLOWED"
      )
    );
  }

  if (isCustom) {
    if (!startValid) {
      errors.push(
        flatError(
          "startDate",
          "startDate is required when dateRange is custom.",
          "START_DATE_REQUIRED"
        )
      );
    }

    if (!endValid) {
      errors.push(
        flatError(
          "endDate",
          "endDate is required when dateRange is custom.",
          "END_DATE_REQUIRED"
        )
      );
    }
  }

  if (startValid && endValid) {
    if (parsedEnd.startOfDay < parsedStart.startOfDay) {
      errors.push(
        flatError(
          "endDate",
          "endDate cannot be before startDate.",
          "INVALID_DATE_RANGE_ORDER"
        )
      );
    } else {
      const diffDays = Math.ceil(
        (parsedEnd.startOfDay - parsedStart.startOfDay) /
          (24 * 60 * 60 * 1000)
      );

      if (diffDays > LIMITS.DATE_RANGE_MAX_DAYS) {
        errors.push(
          flatError(
            "endDate",
            `Date range cannot exceed ${LIMITS.DATE_RANGE_MAX_DAYS} days.`,
            "DATE_RANGE_TOO_LARGE",
            { max: LIMITS.DATE_RANGE_MAX_DAYS }
          )
        );
      }

      normalized.startDate = parsedStart.value;
      normalized.endDate = parsedEnd.value;

      normalized.startOfDay = parsedStart.startOfDay;
      normalized.endOfDay = parsedEnd.endOfDay;
    }
  }

  /* =====================================================
     groupBy
  ===================================================== */

  if (hasOwn(query, "groupBy")) {
    if (!allowedFields.has("groupBy")) {
      errors.push(
        flatError(
          "groupBy",
          "groupBy is only allowed for analytics or summary scope.",
          "GROUP_BY_NOT_ALLOWED"
        )
      );
    } else {
      const result = validateGroupBy(query.groupBy);

      if (!result.ok) errors.push(result.error);
      else if (result.value !== undefined) normalized.groupBy = result.value;
    }
  }

  /* =====================================================
     limit
  ===================================================== */

  if (hasOwn(query, "limit")) {
    const result = validateLimit(query.limit, limitMax);

    if (!result.ok) errors.push(result.error);
    else if (result.value !== undefined) normalized.limit = result.value;
  }

  /* =====================================================
     page
  ===================================================== */

  if (hasOwn(query, "page")) {
    const result = validatePage(query.page);

    if (!result.ok) errors.push(result.error);
    else if (result.value !== undefined) normalized.page = result.value;
  }

  /* =====================================================
     sortBy
  ===================================================== */

  if (hasOwn(query, "sortBy")) {
    const result = validateSortBy(query.sortBy, scope);

    if (!result.ok) errors.push(result.error);
    else if (result.value !== undefined) normalized.sortBy = result.value;
  }

  /* =====================================================
     sortOrder
  ===================================================== */

  if (hasOwn(query, "sortOrder")) {
    const result = validateSortOrder(query.sortOrder);

    if (!result.ok) errors.push(result.error);
    else if (result.value !== undefined) normalized.sortOrder = result.value;
  }

  /* =====================================================
     status
  ===================================================== */

  if (hasOwn(query, "status")) {
    const result = statusValidator(query.status);

    if (!result.ok) errors.push(result.error);
    else if (result.value !== undefined) normalized.status = result.value;
  }

  /* =====================================================
     category UUIDs
  ===================================================== */

  for (const field of [
    "categoryId",
    "subcategoryId",
    "subSubcategoryId",
  ]) {
    if (!hasOwn(query, field)) continue;

    const result = validateUuidV4(query[field], field);

    if (!result.ok) errors.push(result.error);
    else if (result.value !== undefined) normalized[field] = result.value;
  }

  /* =====================================================
     FINAL
  ===================================================== */

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  if (
    (scope === "recent" ||
      scope === "orders" ||
      scope === "products") &&
    (normalized.sortBy === undefined || normalized.sortOrder === undefined)
  ) {
    if (normalized.sortBy === undefined) {
      normalized.sortBy = DEFAULT_SORT.sortBy;
    }

    if (normalized.sortOrder === undefined) {
      normalized.sortOrder = DEFAULT_SORT.sortOrder;
    }
  }

  normalized.scope = scope;

  return { valid: true, data: normalized, errors: [] };
};

/* =========================================================
   MIDDLEWARE FACTORY
========================================================= */

const createValidateSellerDashboardInput = (options = {}) => {
  const safeOptions = validateOptions(options);

  validateAllowedFieldsOption(safeOptions.allowedFields);

  return function validateSellerDashboardInput(req, res, next) {
    try {
      if (!req || typeof req !== "object") {
        return next(
          createValidationError("Invalid request object.")
        );
      }

      const result = validateDashboardQuery(req.query || {}, safeOptions);

      if (!result.valid) {
        if (!IS_PRODUCTION) {
          // eslint-disable-next-line no-console
          console.warn(
            "[validateSellerDashboardInput] Validation failed:",
            {
              scope: resolveScope(safeOptions),
              errors: result.errors,
            }
          );
        }

        req.validation = {
          valid: false,
          field: "query",
          validator: "validateSellerDashboardInput",
          errors: result.errors,
        };

        return res.status(422).json({
          success: false,
          message: "Seller dashboard query validation failed.",
          code: "SELLER_DASHBOARD_VALIDATION_ERROR",
          errors: result.errors,
        });
      }

      req.dashboardQuery = result.data;

      req.validation = {
        valid: true,
        field: "query",
        validator: "validateSellerDashboardInput",
        errors: [],
      };

      return next();
    } catch (error) {
      return next(error);
    }
  };
};

/* =========================================================
   PRESET MIDDLEWARES
========================================================= */

const validateSellerDashboardInput = createValidateSellerDashboardInput({
  scope: "all",
});

const validateSellerDashboardSummary = createValidateSellerDashboardInput({
  scope: "summary",
});

const validateSellerDashboardRecent = createValidateSellerDashboardInput({
  scope: "recent",
});

const validateSellerDashboardAnalytics = createValidateSellerDashboardInput({
  scope: "analytics",
});

const validateSellerDashboardTop = createValidateSellerDashboardInput({
  scope: "top",
});

const validateSellerDashboardLowStock = createValidateSellerDashboardInput({
  scope: "low-stock",
});

const validateSellerDashboardNotifications = createValidateSellerDashboardInput({
  scope: "notifications",
});

const validateSellerDashboardOrders = createValidateSellerDashboardInput({
  scope: "orders",
});

const validateSellerDashboardProducts = createValidateSellerDashboardInput({
  scope: "products",
});

/* =========================================================
   PUBLIC API
========================================================= */

module.exports = validateSellerDashboardInput;

module.exports.validateSellerDashboardInput = validateSellerDashboardInput;
module.exports.createValidateSellerDashboardInput =
  createValidateSellerDashboardInput;

module.exports.validateSellerDashboardSummary = validateSellerDashboardSummary;
module.exports.validateSellerDashboardRecent = validateSellerDashboardRecent;
module.exports.validateSellerDashboardAnalytics =
  validateSellerDashboardAnalytics;
module.exports.validateSellerDashboardTop = validateSellerDashboardTop;
module.exports.validateSellerDashboardLowStock =
  validateSellerDashboardLowStock;
module.exports.validateSellerDashboardNotifications =
  validateSellerDashboardNotifications;
module.exports.validateSellerDashboardOrders =
  validateSellerDashboardOrders;
module.exports.validateSellerDashboardProducts =
  validateSellerDashboardProducts;

/* Core helpers */
module.exports.validateDashboardQuery = validateDashboardQuery;
module.exports.validateDateRangePreset = validateDateRangePreset;
module.exports.validateGroupBy = validateGroupBy;
module.exports.validateLimit = validateLimit;
module.exports.validatePage = validatePage;
module.exports.validateSortBy = validateSortBy;
module.exports.validateSortOrder = validateSortOrder;
module.exports.validateOrderStatus = validateOrderStatus;
module.exports.validateProductStatus = validateProductStatus;
module.exports.validateUuidV4 = validateUuidV4;
module.exports.parseDateOnly = parseDateOnly;

/* Introspection helpers */
module.exports.resolveScope = resolveScope;
module.exports.resolveAllowedFields = resolveAllowedFields;
module.exports.resolveLimitMax = resolveLimitMax;
module.exports.resolveStatusValidator = resolveStatusValidator;

/* Utils */
module.exports.isPlainObject = isPlainObject;
module.exports.hasOwn = hasOwn;
module.exports.isEffectivelyMissing = isEffectivelyMissing;
module.exports.createValidationError = createValidationError;
module.exports.validateOptions = validateOptions;
module.exports.validateAllowedFieldsOption = validateAllowedFieldsOption;
module.exports.rejectDuplicateQueryValues = rejectDuplicateQueryValues;
module.exports.rejectPrototypeKeys = rejectPrototypeKeys;

/* Constants */
module.exports.DATE_RANGE_PRESETS = DATE_RANGE_PRESETS;
module.exports.GROUP_BY_OPTIONS = GROUP_BY_OPTIONS;
module.exports.SORT_ORDER_OPTIONS = SORT_ORDER_OPTIONS;
module.exports.ORDER_STATUSES = ORDER_STATUSES;
module.exports.PRODUCT_STATUSES = PRODUCT_STATUSES;
module.exports.SORTABLE_FIELDS = SORTABLE_FIELDS;
module.exports.SCOPE_ALLOWED_FIELDS = SCOPE_ALLOWED_FIELDS;
module.exports.DEFAULT_SORT = DEFAULT_SORT;
module.exports.LIMITS = LIMITS;
module.exports.RESERVED_QUERY_KEYS = RESERVED_QUERY_KEYS;
module.exports.DATE_FIELDS = DATE_FIELDS;