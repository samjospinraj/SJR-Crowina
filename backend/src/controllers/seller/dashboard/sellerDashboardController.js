"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER DASHBOARD CONTROLLER

   FILE:
   src/controllers/seller/dashboard/sellerDashboardController.js

   ✅ FIXES IN THIS REVISION
   ---------------------------------------------------------
   • CRITICAL: models barrel is loaded with FULL ERROR
     REPORTING. No try/catch swallow. If loading fails, the
     real error is printed.

   • FALLBACK: if the barrel does not export `Seller`, the
     controller falls back to requiring the model file
     DIRECTLY (src/models/Seller.js). This unblocks the
     dashboard even when the barrel is broken.

   • MODEL_LOAD_REPORT lists exactly which models loaded.

   • GET /api/seller/dashboard diagnostic returns the barrel
     path, load error, load report, and fallback status.

   • All previous fixes preserved:
     - SellerOrderItem queries filter via SellerOrder include
     - handleError coerces status codes
     - requireSeller sets both .statusCode and .status
     - sendSuccess always includes data
     - parallel queries in getDashboardSummary
     - response-field whitelists
     - resolveDateRange rejects future ranges
========================================================= */

/* =========================================================
   DEPENDENCIES
========================================================= */

const path = require("path");
const { Op, fn, col, literal } = require("sequelize");

/* =========================================================
   ENVIRONMENT
========================================================= */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

/* =========================================================
   MODELS BARREL — FULL ERROR REPORTING + FALLBACK
========================================================= */

const MODELS_BARREL_PATH = path.resolve(
  process.cwd(),
  "src",
  "models",
  "index.js"
);

let modelsBarrel = {};
let modelsBarrelLoadError = null;

try {
  // eslint-disable-next-line global-require, import/no-dynamic-require
  modelsBarrel = require(MODELS_BARREL_PATH) || {};
} catch (error) {
  modelsBarrelLoadError = error;

  // eslint-disable-next-line no-console
  console.error(
    "[sellerDashboardController] ❌ FAILED to load models barrel:"
  );
  // eslint-disable-next-line no-console
  console.error("  path:", MODELS_BARREL_PATH);
  // eslint-disable-next-line no-console
  console.error("  message:", error?.message);
  // eslint-disable-next-line no-console
  console.error("  stack:", error?.stack);

  modelsBarrel = {};
}

/* Unwrap `default` if the barrel was compiled from ESM. */
if (
  modelsBarrel &&
  typeof modelsBarrel === "object" &&
  modelsBarrel.default &&
  typeof modelsBarrel.default === "object" &&
  Object.keys(modelsBarrel).length <= 3
) {
  modelsBarrel = modelsBarrel.default;
}

/* ---------------------------------------------------------
   Debug output
--------------------------------------------------------- */

if (!IS_PRODUCTION) {
  // eslint-disable-next-line no-console
  console.info(
    "[sellerDashboardController] models barrel path:",
    MODELS_BARREL_PATH
  );
  // eslint-disable-next-line no-console
  console.info(
    "[sellerDashboardController] models barrel keys:",
    Object.keys(modelsBarrel).join(", ") || "(empty)"
  );
}

/* ---------------------------------------------------------
   pickModel
--------------------------------------------------------- */

function pickModel(...names) {
  for (const name of names) {
    const candidate = modelsBarrel[name];
    if (candidate && typeof candidate === "object") {
      return candidate;
    }
  }
  return null;
}

/* ---------------------------------------------------------
   DIRECT-FILE FALLBACK LOADER
   ---------------------------------------------------------
   If the barrel is broken, try loading models directly from
   their known file paths. This is the safety net that lets
   the dashboard work even when src/models/index.js throws.
--------------------------------------------------------- */

function tryRequireDirect(modulePath) {
  try {
    // eslint-disable-next-line global-require, import/no-dynamic-require
    return require(modulePath) || null;
  } catch (error) {
    if (!IS_PRODUCTION) {
      // eslint-disable-next-line no-console
      console.warn(
        `[sellerDashboardController] direct require failed: ${modulePath} — ${error?.message}`
      );
    }
    return null;
  }
}

const FALLBACK_DIRECT_PATHS = Object.freeze({
  Seller: path.resolve(process.cwd(), "src", "models", "Seller.js"),
  Product: path.resolve(
    process.cwd(),
    "src",
    "models",
    "seller",
    "product",
    "Product.js"
  ),
  SellerOrder: path.resolve(
    process.cwd(),
    "src",
    "models",
    "seller",
    "order",
    "SellerOrder.js"
  ),
  SellerOrderItem: path.resolve(
    process.cwd(),
    "src",
    "models",
    "seller",
    "order",
    "SellerOrderItem.js"
  ),
  ProductVariant: path.resolve(
    process.cwd(),
    "src",
    "models",
    "seller",
    "product",
    "ProductVariant.js"
  ),
  ProductMedia: path.resolve(
    process.cwd(),
    "src",
    "models",
    "seller",
    "product",
    "ProductMedia.js"
  ),
  SellerNotification: path.resolve(
    process.cwd(),
    "src",
    "models",
    "seller",
    "notification",
    "SellerNotification.js"
  ),
  SellerPayout: path.resolve(
    process.cwd(),
    "src",
    "models",
    "seller",
    "payout",
    "SellerPayout.js"
  ),
});

const Seller =
  pickModel("Seller") ||
  tryRequireDirect(FALLBACK_DIRECT_PATHS.Seller);

const Product =
  pickModel("Product") ||
  tryRequireDirect(FALLBACK_DIRECT_PATHS.Product);

const SellerOrder =
  pickModel("SellerOrder", "Order") ||
  tryRequireDirect(FALLBACK_DIRECT_PATHS.SellerOrder);

const SellerOrderItem =
  pickModel("SellerOrderItem", "OrderItem") ||
  tryRequireDirect(FALLBACK_DIRECT_PATHS.SellerOrderItem);

const ProductVariant =
  pickModel("ProductVariant") ||
  tryRequireDirect(FALLBACK_DIRECT_PATHS.ProductVariant);

const ProductMedia =
  pickModel("ProductMedia") ||
  tryRequireDirect(FALLBACK_DIRECT_PATHS.ProductMedia);

const SellerNotification =
  pickModel("SellerNotification", "Notification") ||
  tryRequireDirect(FALLBACK_DIRECT_PATHS.SellerNotification);

const SellerPayout =
  pickModel("SellerPayout", "Payout") ||
  tryRequireDirect(FALLBACK_DIRECT_PATHS.SellerPayout);

/* ---------------------------------------------------------
   MODEL LOAD REPORT
--------------------------------------------------------- */

const MODEL_LOAD_REPORT = Object.freeze({
  Seller: Boolean(Seller),
  Product: Boolean(Product),
  SellerOrder: Boolean(SellerOrder),
  SellerOrderItem: Boolean(SellerOrderItem),
  ProductVariant: Boolean(ProductVariant),
  ProductMedia: Boolean(ProductMedia),
  SellerNotification: Boolean(SellerNotification),
  SellerPayout: Boolean(SellerPayout),
});

if (!Seller) {
  // eslint-disable-next-line no-console
  console.error(
    "[sellerDashboardController] ❌ Seller model was NOT loaded.\n" +
      "  Models that DID load: " +
      (Object.entries(MODEL_LOAD_REPORT)
        .filter(([, ok]) => ok)
        .map(([name]) => name)
        .join(", ") || "(none)") +
      "\n" +
      "  If NO models loaded, the barrel itself failed. See the error above.\n" +
      "  If SOME models loaded but not Seller, check that " +
      "src/models/index.js exports a `Seller` key."
  );
} else if (!IS_PRODUCTION) {
  // eslint-disable-next-line no-console
  console.info(
    "[sellerDashboardController] models loaded:",
    Object.entries(MODEL_LOAD_REPORT)
      .map(([name, ok]) => `${ok ? "✅" : "❌"} ${name}`)
      .join("  ")
  );
}

/* =========================================================
   CONSTANTS
========================================================= */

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

const PRODUCT_STATUSES = Object.freeze([
  "DRAFT",
  "PENDING",
  "ACTIVE",
  "INACTIVE",
  "REJECTED",
]);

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

const GROUP_BY_OPTIONS = Object.freeze(["day", "week", "month"]);
const GROUP_BY_SET = new Set(GROUP_BY_OPTIONS);

const LIMITS = Object.freeze({
  RECENT_ORDERS_DEFAULT: 5,
  RECENT_ORDERS_MAX: 50,

  RECENT_PRODUCTS_DEFAULT: 5,
  RECENT_PRODUCTS_MAX: 50,

  LOW_STOCK_DEFAULT: 5,
  LOW_STOCK_MAX: 50,

  TOP_PRODUCTS_DEFAULT: 5,
  TOP_PRODUCTS_MAX: 50,

  ACTIVITY_DEFAULT: 10,
  ACTIVITY_MAX: 50,

  NOTIFICATIONS_DEFAULT: 10,
  NOTIFICATIONS_MAX: 50,

  PAYOUTS_DEFAULT: 10,
  PAYOUTS_MAX: 50,

  DATE_RANGE_MAX_DAYS: 730,
});

const DASHBOARD_SCOPE_FIELDS = Object.freeze([
  "dateRange",
  "startDate",
  "endDate",
  "groupBy",
  "limit",
  "page",
]);

const ALLOWED_DASHBOARD_QUERY_FIELDS = new Set(DASHBOARD_SCOPE_FIELDS);
const ALLOWED_RECENT_QUERY_FIELDS = new Set(DASHBOARD_SCOPE_FIELDS);
const ALLOWED_ANALYTICS_QUERY_FIELDS = new Set(DASHBOARD_SCOPE_FIELDS);
const ALLOWED_NOTIFICATIONS_QUERY_FIELDS = new Set(DASHBOARD_SCOPE_FIELDS);
const ALLOWED_PAYOUTS_QUERY_FIELDS = new Set(DASHBOARD_SCOPE_FIELDS);

const RESERVED_QUERY_KEYS = Object.freeze(
  new Set(["__proto__", "prototype", "constructor"])
);

const ORDER_RESPONSE_FIELDS = Object.freeze([
  "id",
  "orderNumber",
  "status",
  "totalAmount",
  "currency",
  "paymentStatus",
  "createdAt",
  "updatedAt",
]);

const NOTIFICATION_RESPONSE_FIELDS = Object.freeze([
  "id",
  "type",
  "title",
  "message",
  "isRead",
  "readAt",
  "link",
  "createdAt",
  "updatedAt",
]);

const PAYOUT_RESPONSE_FIELDS = Object.freeze([
  "id",
  "amount",
  "currency",
  "status",
  "method",
  "reference",
  "processedAt",
  "createdAt",
  "updatedAt",
]);

function pickFields(row, fields) {
  if (!row || typeof row !== "object") return row;

  const out = {};
  for (const field of fields) {
    if (Object.prototype.hasOwnProperty.call(row, field)) {
      out[field] = row[field];
    }
  }
  return out;
}

/* =========================================================
   HELPERS — AUTH
========================================================= */

const getSellerId = (req) => {
  const candidates = [
    req?.seller?.id,
    req?.seller?.sellerId,
    req?.user?.id,
    req?.user?.sellerId,
    req?.auth?.id,
    req?.auth?.sellerId,
  ];

  for (const candidate of candidates) {
    if (
      candidate !== undefined &&
      candidate !== null &&
      candidate !== "" &&
      candidate !== 0 &&
      candidate !== "0"
    ) {
      return String(candidate).trim();
    }
  }

  return null;
};

const getSellerIdFromRequest = getSellerId;

const requireSeller = (req) => {
  const sellerId = getSellerId(req);

  if (sellerId === null) {
    const error = new Error("Seller authentication required.");
    error.statusCode = 401;
    error.status = 401;
    error.code = "SELLER_AUTH_REQUIRED";
    throw error;
  }

  return sellerId;
};

/* =========================================================
   HELPERS — GENERAL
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

const parsePositiveInteger = (
  value,
  { min = 1, max, field = "value" } = {}
) => {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }

  if (Array.isArray(value)) {
    const error = new Error(`${field} must be provided only once.`);
    error.statusCode = 400;
    error.status = 400;
    error.code = "DUPLICATE_QUERY_PARAMETER";
    throw error;
  }

  if (typeof value === "string" && !/^\d+$/.test(value.trim())) {
    const error = new Error(`${field} must be a positive integer.`);
    error.statusCode = 422;
    error.status = 422;
    error.code = "INVALID_INTEGER";
    throw error;
  }

  const num = Number(value);

  if (!Number.isSafeInteger(num)) {
    const error = new Error(`${field} must be a positive integer.`);
    error.statusCode = 422;
    error.status = 422;
    error.code = "INVALID_INTEGER";
    throw error;
  }

  if (num < min) {
    const error = new Error(`${field} must be at least ${min}.`);
    error.statusCode = 422;
    error.status = 422;
    error.code = "INTEGER_TOO_SMALL";
    throw error;
  }

  if (max !== undefined && num > max) {
    const error = new Error(`${field} must not exceed ${max}.`);
    error.statusCode = 422;
    error.status = 422;
    error.code = "INTEGER_TOO_LARGE";
    throw error;
  }

  return num;
};

/* ---------------------------------------------------------
   STRICT DATE PARSER
--------------------------------------------------------- */

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const parseDateOnly = (value, field) => {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (Array.isArray(value)) {
    const error = new Error(`${field} must be provided only once.`);
    error.statusCode = 400;
    error.status = 400;
    error.code = "DUPLICATE_QUERY_PARAMETER";
    throw error;
  }

  if (typeof value !== "string") {
    const error = new Error(`${field} must be a YYYY-MM-DD string.`);
    error.statusCode = 422;
    error.status = 422;
    error.code = "INVALID_DATE_TYPE";
    throw error;
  }

  const trimmed = value.trim();

  if (!DATE_ONLY_REGEX.test(trimmed)) {
    const error = new Error(`${field} must use YYYY-MM-DD format.`);
    error.statusCode = 422;
    error.status = 422;
    error.code = "INVALID_DATE_FORMAT";
    throw error;
  }

  const [year, month, day] = trimmed.split("-").map(Number);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    const error = new Error(`${field} contains invalid numeric parts.`);
    error.statusCode = 422;
    error.status = 422;
    error.code = "INVALID_DATE_PARTS";
    throw error;
  }

  if (year < 1900 || year > 9999) {
    const error = new Error(`${field} year is out of range.`);
    error.statusCode = 422;
    error.status = 422;
    error.code = "INVALID_DATE_YEAR";
    throw error;
  }

  if (month < 1 || month > 12) {
    const error = new Error(`${field} contains an invalid month.`);
    error.statusCode = 422;
    error.status = 422;
    error.code = "INVALID_DATE_MONTH";
    throw error;
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    const error = new Error(`${field} is not a valid calendar date.`);
    error.statusCode = 422;
    error.status = 422;
    error.code = "INVALID_CALENDAR_DATE";
    throw error;
  }

  return {
    value: trimmed,
    date,
    startOfDay: new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0)),
    endOfDay: new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999)),
  };
};

/* ---------------------------------------------------------
   RESOLVE DATE RANGE
--------------------------------------------------------- */

const resolveDateRange = (dateRange, startDateRaw, endDateRaw) => {
  const preset = dateRange
    ? String(dateRange).trim().toLowerCase()
    : "last_30_days";

  if (!DATE_RANGE_PRESET_SET.has(preset)) {
    const error = new Error(
      `dateRange must be one of: ${DATE_RANGE_PRESETS.join(", ")}.`
    );
    error.statusCode = 422;
    error.status = 422;
    error.code = "INVALID_DATE_RANGE";
    throw error;
  }

  const now = new Date();

  const today = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      0,
      0,
      0,
      0
    )
  );

  const MS_PER_DAY = 24 * 60 * 60 * 1000;

  let start;
  let end;

  switch (preset) {
    case "today":
      start = today;
      end = new Date(today.getTime() + MS_PER_DAY - 1);
      break;

    case "yesterday":
      start = new Date(today.getTime() - MS_PER_DAY);
      end = new Date(today.getTime() - 1);
      break;

    case "last_7_days":
      start = new Date(today.getTime() - 6 * MS_PER_DAY);
      end = new Date(today.getTime() + MS_PER_DAY - 1);
      break;

    case "last_30_days":
      start = new Date(today.getTime() - 29 * MS_PER_DAY);
      end = new Date(today.getTime() + MS_PER_DAY - 1);
      break;

    case "last_90_days":
      start = new Date(today.getTime() - 89 * MS_PER_DAY);
      end = new Date(today.getTime() + MS_PER_DAY - 1);
      break;

    case "this_month":
      start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      end = new Date(
        Date.UTC(
          now.getUTCFullYear(),
          now.getUTCMonth() + 1,
          0,
          23,
          59,
          59,
          999
        )
      );
      break;

    case "last_month": {
      start = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)
      );
      end = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 23, 59, 59, 999)
      );
      break;
    }

    case "this_year":
      start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
      end = new Date(
        Date.UTC(now.getUTCFullYear(), 11, 31, 23, 59, 59, 999)
      );
      break;

    case "custom":
      start = null;
      end = null;
      break;

    default:
      start = new Date(today.getTime() - 29 * MS_PER_DAY);
      end = new Date(today.getTime() + MS_PER_DAY - 1);
  }

  if (preset === "custom") {
    if (!startDateRaw || !endDateRaw) {
      const error = new Error(
        "startDate and endDate are required when dateRange is custom."
      );
      error.statusCode = 422;
      error.status = 422;
      error.code = "CUSTOM_DATE_RANGE_REQUIRED";
      throw error;
    }

    const parsedStart = parseDateOnly(startDateRaw, "startDate");
    const parsedEnd = parseDateOnly(endDateRaw, "endDate");

    if (!parsedStart || !parsedEnd) {
      const error = new Error(
        "startDate and endDate are required when dateRange is custom."
      );
      error.statusCode = 422;
      error.status = 422;
      error.code = "CUSTOM_DATE_RANGE_REQUIRED";
      throw error;
    }

    if (parsedEnd.startOfDay < parsedStart.startOfDay) {
      const error = new Error("endDate cannot be before startDate.");
      error.statusCode = 422;
      error.status = 422;
      error.code = "INVALID_DATE_RANGE_ORDER";
      throw error;
    }

    if (parsedEnd.startOfDay > today) {
      const error = new Error("endDate cannot be in the future.");
      error.statusCode = 422;
      error.status = 422;
      error.code = "DATE_RANGE_IN_FUTURE";
      throw error;
    }

    const diffDays = Math.ceil(
      (parsedEnd.startOfDay - parsedStart.startOfDay) / MS_PER_DAY
    );

    if (diffDays > LIMITS.DATE_RANGE_MAX_DAYS) {
      const error = new Error(
        `Date range cannot exceed ${LIMITS.DATE_RANGE_MAX_DAYS} days.`
      );
      error.statusCode = 422;
      error.status = 422;
      error.code = "DATE_RANGE_TOO_LARGE";
      throw error;
    }

    return {
      preset,
      startDate: parsedStart.startOfDay,
      endDate: parsedEnd.endOfDay,
      startDateString: parsedStart.value,
      endDateString: parsedEnd.value,
    };
  }

  return {
    preset,
    startDate: start,
    endDate: end,
    startDateString: start.toISOString().slice(0, 10),
    endDateString: end.toISOString().slice(0, 10),
  };
};

/* ---------------------------------------------------------
   UNKNOWN QUERY FIELD REJECTION
--------------------------------------------------------- */

const rejectUnknownQueryFields = (query, allowedFields) => {
  if (!isPlainObject(query)) {
    const error = new Error("Query parameters must be an object.");
    error.statusCode = 400;
    error.status = 400;
    error.code = "INVALID_QUERY";
    throw error;
  }

  for (const key of Object.keys(query)) {
    if (RESERVED_QUERY_KEYS.has(key)) {
      const error = new Error(`Unsupported query parameter: ${key}.`);
      error.statusCode = 400;
      error.status = 400;
      error.code = "INVALID_QUERY_PARAMETER";
      throw error;
    }
  }

  const unknown = Object.keys(query).filter(
    (key) => !allowedFields.has(key)
  );

  if (unknown.length > 0) {
    const error = new Error(
      `Unsupported query parameter(s): ${unknown.join(", ")}.`
    );
    error.statusCode = 400;
    error.status = 400;
    error.code = "UNKNOWN_QUERY_PARAMS";
    throw error;
  }

  return true;
};

/* ---------------------------------------------------------
   VALIDATE DASHBOARD QUERY
--------------------------------------------------------- */

const validateDashboardQuery = (query = {}) => {
  rejectUnknownQueryFields(query, ALLOWED_DASHBOARD_QUERY_FIELDS);

  return {
    dateRange: query.dateRange,
    startDate: query.startDate,
    endDate: query.endDate,
    groupBy: query.groupBy,
    limit: query.limit,
    page: query.page,
  };
};

/* ---------------------------------------------------------
   VALIDATE GROUP BY
--------------------------------------------------------- */

const validateGroupBy = (value) => {
  if (value === undefined || value === null || value === "") {
    return "day";
  }

  if (Array.isArray(value)) {
    const error = new Error("groupBy must be provided only once.");
    error.statusCode = 400;
    error.status = 400;
    error.code = "DUPLICATE_QUERY_PARAMETER";
    throw error;
  }

  const normalized = String(value).trim().toLowerCase();

  if (!GROUP_BY_SET.has(normalized)) {
    const error = new Error(
      `groupBy must be one of: ${GROUP_BY_OPTIONS.join(", ")}.`
    );
    error.statusCode = 422;
    error.status = 422;
    error.code = "INVALID_GROUP_BY";
    throw error;
  }

  return normalized;
};

/* =========================================================
   HELPERS — RESPONSE
========================================================= */

const sendSuccess = ({
  res,
  statusCode = 200,
  code = null,
  message = "Operation successful.",
  data = null,
}) => {
  const response = {
    success: true,
    message,
    data: data === undefined ? null : data,
  };

  if (code) response.code = code;

  return res.status(statusCode).json(response);
};

/* =========================================================
   HELPERS — MONEY
========================================================= */

const roundCurrency = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100) / 100;
};

const toNumber = (value) => {
  if (value === null || value === undefined) return 0;
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
};

/* =========================================================
   ERROR HANDLER
========================================================= */

const handleError = (res, error) => {
  if (res && res.headersSent) {
    try {
      return res.end();
    } catch {
      return undefined;
    }
  }

  if (!IS_PRODUCTION) {
    // eslint-disable-next-line no-console
    console.error("[SJR CROWNIA] Seller Dashboard Error:", {
      name: error?.name,
      code: error?.code,
      message: error?.message,
      statusCode: error?.statusCode,
      status: error?.status,
    });
  }

  const rawStatus = (() => {
    const sc = Number(error?.statusCode);
    if (Number.isInteger(sc) && sc >= 400 && sc <= 599) return sc;

    const s = Number(error?.status);
    if (Number.isInteger(s) && s >= 400 && s <= 599) return s;

    return null;
  })();

  if (rawStatus !== null) {
    return res.status(rawStatus).json({
      success: false,
      message: error.message || "Dashboard request failed.",
      code: error.code || "DASHBOARD_ERROR",
      ...(error.details !== undefined ? { details: error.details } : {}),
    });
  }

  if (error?.name === "SequelizeValidationError") {
    return res.status(422).json({
      success: false,
      message: "Dashboard validation failed.",
      code: "DASHBOARD_VALIDATION_ERROR",
      errors:
        error.errors?.map((item) => ({
          field: item.path,
          message: item.message,
        })) || [],
    });
  }

  if (error?.name === "SequelizeDatabaseError") {
    return res.status(500).json({
      success: false,
      message: "A database error occurred while loading the dashboard.",
      code: "DASHBOARD_DATABASE_ERROR",
    });
  }

  if (error?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(422).json({
      success: false,
      message: "Invalid reference in dashboard query.",
      code: "DASHBOARD_FOREIGN_KEY_ERROR",
    });
  }

  return res.status(500).json({
    success: false,
    message: "Unable to load seller dashboard.",
    code: error?.code || "SELLER_DASHBOARD_ERROR",
  });
};

/* =========================================================
   SAFE MODEL CHECK
========================================================= */

const modelExists = (model) =>
  model !== null &&
  model !== undefined &&
  typeof model.findAll === "function" &&
  typeof model.findOne === "function" &&
  typeof model.count === "function";

/* =========================================================
   GET DASHBOARD SUMMARY
========================================================= */

const getDashboardSummary = async (req, res) => {
  try {
    const sellerId = requireSeller(req);

    if (!Seller || typeof Seller.findByPk !== "function") {
      // eslint-disable-next-line no-console
      console.error(
        "[sellerDashboardController] Seller model is not loaded. " +
          "Verify that src/models/index.js exports `Seller`."
      );

      return res.status(500).json({
        success: false,
        message:
          "Seller model is not loaded. Contact the backend administrator.",
        code: "SELLER_MODEL_NOT_LOADED",
        diagnostics: {
          modelsBarrelPath: MODELS_BARREL_PATH,
          modelsBarrelLoadError: modelsBarrelLoadError?.message || null,
          modelsLoaded: MODEL_LOAD_REPORT,
        },
      });
    }

    const query = validateDashboardQuery(req.query || {});

    const dateRange = resolveDateRange(
      query.dateRange,
      query.startDate,
      query.endDate
    );

    const recentOrdersLimit = LIMITS.RECENT_ORDERS_DEFAULT;
    const lowStockLimit = LIMITS.LOW_STOCK_DEFAULT;

    const seller = await Seller.findByPk(sellerId, {
      attributes: [
        "id",
        "firstName",
        "lastName",
        "storeName",
        "email",
        "phone",
        "status",
        "role",
        "emailVerified",
        "phoneVerified",
        "verificationMethod",
      ],
    });

    if (!seller) {
      // eslint-disable-next-line no-console
      console.warn(
        `[sellerDashboardController] Seller not found for sellerId=${sellerId}.`
      );

      return res.status(404).json({
        success: false,
        message:
          "Seller account not found. The JWT is valid but no matching " +
          "seller row exists. Please contact support.",
        code: "SELLER_NOT_FOUND",
        sellerId,
      });
    }

    /* ---------- Product counts ---------- */

    const productCountsPromise = (async () => {
      const productCounts = {
        total: 0,
        draft: 0,
        pending: 0,
        active: 0,
        inactive: 0,
        rejected: 0,
      };

      if (!modelExists(Product)) return productCounts;

      const rows = await Product.findAll({
        where: { sellerId },
        attributes: ["status", [fn("COUNT", col("id")), "count"]],
        group: ["status"],
        raw: true,
      });

      for (const row of rows) {
        const status = String(row.status || "").toUpperCase();
        const count = Number(row.count) || 0;

        productCounts.total += count;

        const key = status.toLowerCase();

        if (Object.prototype.hasOwnProperty.call(productCounts, key)) {
          productCounts[key] = count;
        }
      }

      return productCounts;
    })();

    /* ---------- Order summary + revenue ---------- */

    const orderSummaryPromise = (async () => {
      const orderCounts = {
        total: 0,
        pending: 0,
        confirmed: 0,
        processing: 0,
        shipped: 0,
        outForDelivery: 0,
        delivered: 0,
        cancelled: 0,
        returned: 0,
        refunded: 0,
        failed: 0,
      };

      const revenue = {
        totalRevenue: 0,
        rangeRevenue: 0,
        averageOrderValue: 0,
        deliveredRevenue: 0,
      };

      const orderStatusBreakdown = [];

      if (!modelExists(SellerOrder)) {
        return { orderCounts, revenue, orderStatusBreakdown };
      }

      const orderRows = await SellerOrder.findAll({
        where: { sellerId },
        attributes: [
          "status",
          [fn("COUNT", col("id")), "count"],
          [fn("SUM", col("totalAmount")), "total"],
        ],
        group: ["status"],
        raw: true,
      });

      for (const row of orderRows) {
        const status = String(row.status || "").toUpperCase();
        const count = Number(row.count) || 0;
        const total = toNumber(row.total);

        orderCounts.total += count;

        const key = status
          .toLowerCase()
          .replace(/_([a-z])/g, (_, c) => c.toUpperCase());

        if (Object.prototype.hasOwnProperty.call(orderCounts, key)) {
          orderCounts[key] = count;
        }

        orderStatusBreakdown.push({
          status,
          count,
          revenue: roundCurrency(total),
        });
      }

      const [
        totalRevenueRow,
        deliveredRevenueRow,
        rangeRevenueRow,
        totalOrdersForAvg,
      ] = await Promise.all([
        SellerOrder.findOne({
          where: {
            sellerId,
            status: {
              [Op.in]: ["DELIVERED", "SHIPPED", "OUT_FOR_DELIVERY"],
            },
          },
          attributes: [[fn("SUM", col("totalAmount")), "total"]],
          raw: true,
        }),
        SellerOrder.findOne({
          where: { sellerId, status: "DELIVERED" },
          attributes: [[fn("SUM", col("totalAmount")), "total"]],
          raw: true,
        }),
        SellerOrder.findOne({
          where: {
            sellerId,
            status: {
              [Op.in]: ["DELIVERED", "SHIPPED", "OUT_FOR_DELIVERY"],
            },
            createdAt: {
              [Op.between]: [dateRange.startDate, dateRange.endDate],
            },
          },
          attributes: [[fn("SUM", col("totalAmount")), "total"]],
          raw: true,
        }),
        SellerOrder.count({
          where: {
            sellerId,
            status: { [Op.ne]: "CANCELLED" },
          },
        }),
      ]);

      revenue.totalRevenue = roundCurrency(
        toNumber(totalRevenueRow?.total)
      );
      revenue.deliveredRevenue = roundCurrency(
        toNumber(deliveredRevenueRow?.total)
      );
      revenue.rangeRevenue = roundCurrency(
        toNumber(rangeRevenueRow?.total)
      );
      revenue.averageOrderValue =
        totalOrdersForAvg > 0
          ? roundCurrency(revenue.totalRevenue / totalOrdersForAvg)
          : 0;

      return { orderCounts, revenue, orderStatusBreakdown };
    })();

    /* ---------- Recent orders ---------- */

    const recentOrdersPromise = (async () => {
      if (!modelExists(SellerOrder)) return [];

      return SellerOrder.findAll({
        where: { sellerId },
        order: [["createdAt", "DESC"]],
        limit: recentOrdersLimit,
        attributes: ORDER_RESPONSE_FIELDS,
        raw: true,
      });
    })();

    /* ---------- Low stock ---------- */

    const lowStockPromise = (async () => {
      if (!modelExists(Product)) return [];

      return Product.findAll({
        where: {
          sellerId,
          status: "ACTIVE",
          stockQuantity: { [Op.gt]: 0 },
          [Op.and]: [literal("stockQuantity <= lowStockAlert")],
        },
        order: [["stockQuantity", "ASC"]],
        limit: lowStockLimit,
        attributes: [
          "id",
          "name",
          "sku",
          "stockQuantity",
          "lowStockAlert",
          "status",
        ],
        raw: true,
      });
    })();

    /* ---------- Out of stock count ---------- */

    const outOfStockPromise = (async () => {
      if (!modelExists(Product)) return 0;

      return Product.count({
        where: {
          sellerId,
          status: "ACTIVE",
          stockQuantity: 0,
        },
      });
    })();

    const [
      productCounts,
      { orderCounts, revenue, orderStatusBreakdown },
      recentOrders,
      lowStockProducts,
      outOfStockCount,
    ] = await Promise.all([
      productCountsPromise,
      orderSummaryPromise,
      recentOrdersPromise,
      lowStockPromise,
      outOfStockPromise,
    ]);

    return sendSuccess({
      res,
      statusCode: 200,
      code: "SELLER_DASHBOARD_FETCHED",
      message: "Seller dashboard fetched successfully.",
      data: {
        seller: {
          id: seller.id,
          firstName: seller.firstName,
          lastName: seller.lastName,
          storeName: seller.storeName,
          email: seller.email,
          phone: seller.phone,
          status: seller.status,
          role: seller.role,
          emailVerified: seller.emailVerified,
          phoneVerified: seller.phoneVerified,
          verificationMethod: seller.verificationMethod,
        },

        dateRange: {
          preset: dateRange.preset,
          startDate: dateRange.startDateString,
          endDate: dateRange.endDateString,
        },

        products: productCounts,
        orders: orderCounts,
        revenue,
        orderStatusBreakdown,

        recentOrders: recentOrders.map((order) => ({
          id: order.id,
          orderNumber: order.orderNumber,
          status: order.status,
          totalAmount: roundCurrency(order.totalAmount),
          currency: order.currency || "INR",
          paymentStatus: order.paymentStatus || null,
          createdAt: order.createdAt,
          updatedAt: order.updatedAt,
        })),

        lowStock: {
          count: lowStockProducts.length,
          products: lowStockProducts.map((p) => ({
            id: p.id,
            name: p.name,
            sku: p.sku,
            stockQuantity: p.stockQuantity,
            lowStockAlert: p.lowStockAlert,
            status: p.status,
          })),
        },

        outOfStockCount,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   GET RECENT ORDERS
========================================================= */

const getRecentOrders = async (req, res) => {
  try {
    const sellerId = requireSeller(req);

    rejectUnknownQueryFields(req.query || {}, ALLOWED_RECENT_QUERY_FIELDS);

    const limit =
      parsePositiveInteger(req.query?.limit, {
        min: 1,
        max: LIMITS.RECENT_ORDERS_MAX,
        field: "limit",
      }) ?? LIMITS.RECENT_ORDERS_DEFAULT;

    const page =
      parsePositiveInteger(req.query?.page, {
        min: 1,
        field: "page",
      }) ?? 1;

    if (!modelExists(SellerOrder)) {
      return sendSuccess({
        res,
        statusCode: 200,
        code: "SELLER_RECENT_ORDERS_FETCHED",
        message: "Recent orders fetched successfully.",
        data: { orders: [], count: 0, limit, page },
      });
    }

    const orders = await SellerOrder.findAll({
      where: { sellerId },
      order: [["createdAt", "DESC"]],
      limit,
      offset: (page - 1) * limit,
      attributes: ORDER_RESPONSE_FIELDS,
      raw: true,
    });

    return sendSuccess({
      res,
      statusCode: 200,
      code: "SELLER_RECENT_ORDERS_FETCHED",
      message: "Recent orders fetched successfully.",
      data: {
        orders: orders.map((o) => ({
          ...pickFields(o, ORDER_RESPONSE_FIELDS),
          totalAmount: roundCurrency(o.totalAmount),
          currency: o.currency || "INR",
        })),
        count: orders.length,
        limit,
        page,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   GET RECENT PRODUCTS
========================================================= */

const getRecentProducts = async (req, res) => {
  try {
    const sellerId = requireSeller(req);

    rejectUnknownQueryFields(req.query || {}, ALLOWED_RECENT_QUERY_FIELDS);

    const limit =
      parsePositiveInteger(req.query?.limit, {
        min: 1,
        max: LIMITS.RECENT_PRODUCTS_MAX,
        field: "limit",
      }) ?? LIMITS.RECENT_PRODUCTS_DEFAULT;

    const page =
      parsePositiveInteger(req.query?.page, {
        min: 1,
        field: "page",
      }) ?? 1;

    if (!modelExists(Product)) {
      return sendSuccess({
        res,
        statusCode: 200,
        code: "SELLER_RECENT_PRODUCTS_FETCHED",
        message: "Recent products fetched successfully.",
        data: { products: [], count: 0, limit, page },
      });
    }

    const products = await Product.findAll({
      where: { sellerId },
      order: [["createdAt", "DESC"]],
      limit,
      offset: (page - 1) * limit,
      attributes: [
        "id",
        "name",
        "sku",
        "price",
        "stockQuantity",
        "status",
        "productType",
        "categoryId",
        "createdAt",
        "updatedAt",
      ],
      raw: true,
    });

    return sendSuccess({
      res,
      statusCode: 200,
      code: "SELLER_RECENT_PRODUCTS_FETCHED",
      message: "Recent products fetched successfully.",
      data: {
        products: products.map((p) => ({
          ...p,
          price: roundCurrency(p.price),
        })),
        count: products.length,
        limit,
        page,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   GET LOW STOCK ALERTS
========================================================= */

const getLowStockAlerts = async (req, res) => {
  try {
    const sellerId = requireSeller(req);

    rejectUnknownQueryFields(req.query || {}, ALLOWED_RECENT_QUERY_FIELDS);

    const limit =
      parsePositiveInteger(req.query?.limit, {
        min: 1,
        max: LIMITS.LOW_STOCK_MAX,
        field: "limit",
      }) ?? LIMITS.LOW_STOCK_DEFAULT;

    if (!modelExists(Product)) {
      return sendSuccess({
        res,
        statusCode: 200,
        code: "SELLER_LOW_STOCK_FETCHED",
        message: "Low stock alerts fetched successfully.",
        data: {
          lowStock: [],
          outOfStock: [],
          count: 0,
          outOfStockCount: 0,
          limit,
        },
      });
    }

    const [lowStock, outOfStock, outOfStockCount] = await Promise.all([
      Product.findAll({
        where: {
          sellerId,
          status: "ACTIVE",
          stockQuantity: { [Op.gt]: 0 },
          [Op.and]: [literal("stockQuantity <= lowStockAlert")],
        },
        order: [["stockQuantity", "ASC"]],
        limit,
        attributes: [
          "id",
          "name",
          "sku",
          "stockQuantity",
          "lowStockAlert",
          "status",
        ],
        raw: true,
      }),

      Product.findAll({
        where: {
          sellerId,
          status: "ACTIVE",
          stockQuantity: 0,
        },
        order: [["updatedAt", "DESC"]],
        limit,
        attributes: [
          "id",
          "name",
          "sku",
          "stockQuantity",
          "lowStockAlert",
          "status",
        ],
        raw: true,
      }),

      Product.count({
        where: { sellerId, status: "ACTIVE", stockQuantity: 0 },
      }),
    ]);

    return sendSuccess({
      res,
      statusCode: 200,
      code: "SELLER_LOW_STOCK_FETCHED",
      message: "Low stock alerts fetched successfully.",
      data: {
        lowStock,
        outOfStock,
        count: lowStock.length,
        outOfStockCount,
        limit,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   GET SALES ANALYTICS
========================================================= */

const getSalesAnalytics = async (req, res) => {
  try {
    const sellerId = requireSeller(req);

    rejectUnknownQueryFields(req.query || {}, ALLOWED_ANALYTICS_QUERY_FIELDS);

    const dateRange = resolveDateRange(
      req.query?.dateRange,
      req.query?.startDate,
      req.query?.endDate
    );

    const groupBy = validateGroupBy(req.query?.groupBy);

    if (!modelExists(SellerOrder)) {
      return sendSuccess({
        res,
        statusCode: 200,
        code: "SELLER_ANALYTICS_FETCHED",
        message: "Sales analytics fetched successfully.",
        data: {
          dateRange: {
            preset: dateRange.preset,
            startDate: dateRange.startDateString,
            endDate: dateRange.endDateString,
          },
          groupBy,
          series: [],
          totals: {
            orders: 0,
            revenue: 0,
            averageOrderValue: 0,
            itemsSold: 0,
          },
        },
      });
    }

    let dateGroupExpr;

    switch (groupBy) {
      case "week":
        dateGroupExpr = literal("DATE_FORMAT(createdAt, '%x-W%v')");
        break;

      case "month":
        dateGroupExpr = literal("DATE_FORMAT(createdAt, '%Y-%m')");
        break;

      case "day":
      default:
        dateGroupExpr = literal("DATE(createdAt)");
    }

    const rows = await SellerOrder.findAll({
      where: {
        sellerId,
        createdAt: {
          [Op.between]: [dateRange.startDate, dateRange.endDate],
        },
        status: { [Op.ne]: "CANCELLED" },
      },
      attributes: [
        [dateGroupExpr, "period"],
        [fn("COUNT", col("id")), "orders"],
        [fn("SUM", col("totalAmount")), "revenue"],
      ],
      group: [literal("period")],
      order: [[literal("period"), "ASC"]],
      raw: true,
    });

    const series = rows.map((row) => ({
      period: row.period,
      orders: Number(row.orders) || 0,
      revenue: roundCurrency(row.revenue),
    }));

    const totals = series.reduce(
      (acc, point) => {
        acc.orders += point.orders;
        acc.revenue += point.revenue;
        return acc;
      },
      { orders: 0, revenue: 0 }
    );

    totals.revenue = roundCurrency(totals.revenue);

    totals.averageOrderValue =
      totals.orders > 0
        ? roundCurrency(totals.revenue / totals.orders)
        : 0;

    let itemsSold = 0;

    if (modelExists(SellerOrderItem) && modelExists(SellerOrder)) {
      const itemRow = await SellerOrderItem.findOne({
        include: [
          {
            model: SellerOrder,
            required: true,
            attributes: [],
            where: {
              sellerId,
              createdAt: {
                [Op.between]: [dateRange.startDate, dateRange.endDate],
              },
              status: { [Op.ne]: "CANCELLED" },
            },
          },
        ],
        attributes: [[fn("SUM", col("SellerOrderItem.quantity")), "total"]],
        raw: true,
      });

      itemsSold = Number(itemRow?.total) || 0;
    }

    totals.itemsSold = itemsSold;

    return sendSuccess({
      res,
      statusCode: 200,
      code: "SELLER_ANALYTICS_FETCHED",
      message: "Sales analytics fetched successfully.",
      data: {
        dateRange: {
          preset: dateRange.preset,
          startDate: dateRange.startDateString,
          endDate: dateRange.endDateString,
        },
        groupBy,
        series,
        totals,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   GET TOP PRODUCTS
========================================================= */

const getTopProducts = async (req, res) => {
  try {
    const sellerId = requireSeller(req);

    rejectUnknownQueryFields(req.query || {}, ALLOWED_ANALYTICS_QUERY_FIELDS);

    const dateRange = resolveDateRange(
      req.query?.dateRange,
      req.query?.startDate,
      req.query?.endDate
    );

    const limit =
      parsePositiveInteger(req.query?.limit, {
        min: 1,
        max: LIMITS.TOP_PRODUCTS_MAX,
        field: "limit",
      }) ?? LIMITS.TOP_PRODUCTS_DEFAULT;

    if (!modelExists(SellerOrderItem) || !modelExists(SellerOrder)) {
      return sendSuccess({
        res,
        statusCode: 200,
        code: "SELLER_TOP_PRODUCTS_FETCHED",
        message: "Top products fetched successfully.",
        data: { products: [], count: 0, limit },
      });
    }

    const rows = await SellerOrderItem.findAll({
      include: [
        {
          model: SellerOrder,
          required: true,
          attributes: [],
          where: {
            sellerId,
            createdAt: {
              [Op.between]: [dateRange.startDate, dateRange.endDate],
            },
            status: { [Op.ne]: "CANCELLED" },
          },
        },
      ],
      attributes: [
        "productId",
        [fn("SUM", col("SellerOrderItem.quantity")), "quantitySold"],
        [fn("SUM", col("SellerOrderItem.totalPrice")), "revenue"],
      ],
      group: ["productId"],
      order: [[literal("quantitySold"), "DESC"]],
      limit,
      raw: true,
    });

    const productIds = rows.map((r) => r.productId).filter(Boolean);

    let productMap = new Map();

    if (productIds.length > 0 && modelExists(Product)) {
      const products = await Product.findAll({
        where: { id: { [Op.in]: productIds }, sellerId },
        attributes: ["id", "name", "sku", "price", "status"],
        raw: true,
      });

      productMap = new Map(products.map((p) => [p.id, p]));
    }

    const topProducts = rows.map((row) => {
      const product = productMap.get(row.productId);

      return {
        productId: row.productId,
        name: product?.name || null,
        sku: product?.sku || null,
        status: product?.status || null,
        quantitySold: Number(row.quantitySold) || 0,
        revenue: roundCurrency(row.revenue),
      };
    });

    return sendSuccess({
      res,
      statusCode: 200,
      code: "SELLER_TOP_PRODUCTS_FETCHED",
      message: "Top products fetched successfully.",
      data: {
        dateRange: {
          preset: dateRange.preset,
          startDate: dateRange.startDateString,
          endDate: dateRange.endDateString,
        },
        products: topProducts,
        count: topProducts.length,
        limit,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   GET ORDER STATUS BREAKDOWN
========================================================= */

const getOrderStatusBreakdown = async (req, res) => {
  try {
    const sellerId = requireSeller(req);

    rejectUnknownQueryFields(req.query || {}, ALLOWED_RECENT_QUERY_FIELDS);

    if (!modelExists(SellerOrder)) {
      return sendSuccess({
        res,
        statusCode: 200,
        code: "SELLER_ORDER_STATUS_FETCHED",
        message: "Order status breakdown fetched successfully.",
        data: { breakdown: [], total: 0 },
      });
    }

    const rows = await SellerOrder.findAll({
      where: { sellerId },
      attributes: [
        "status",
        [fn("COUNT", col("id")), "count"],
        [fn("SUM", col("totalAmount")), "revenue"],
      ],
      group: ["status"],
      raw: true,
    });

    const breakdown = rows.map((row) => ({
      status: row.status,
      count: Number(row.count) || 0,
      revenue: roundCurrency(row.revenue),
    }));

    const total = breakdown.reduce((sum, b) => sum + b.count, 0);

    return sendSuccess({
      res,
      statusCode: 200,
      code: "SELLER_ORDER_STATUS_FETCHED",
      message: "Order status breakdown fetched successfully.",
      data: { breakdown, total },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   GET NOTIFICATIONS
========================================================= */

const getNotifications = async (req, res) => {
  try {
    const sellerId = requireSeller(req);

    rejectUnknownQueryFields(
      req.query || {},
      ALLOWED_NOTIFICATIONS_QUERY_FIELDS
    );

    const limit =
      parsePositiveInteger(req.query?.limit, {
        min: 1,
        max: LIMITS.NOTIFICATIONS_MAX,
        field: "limit",
      }) ?? LIMITS.NOTIFICATIONS_DEFAULT;

    const page =
      parsePositiveInteger(req.query?.page, {
        min: 1,
        field: "page",
      }) ?? 1;

    if (!modelExists(SellerNotification)) {
      return sendSuccess({
        res,
        statusCode: 200,
        code: "SELLER_NOTIFICATIONS_FETCHED",
        message: "Notifications fetched successfully.",
        data: {
          notifications: [],
          count: 0,
          unreadCount: 0,
          limit,
          page,
        },
      });
    }

    const [notifications, unreadCount] = await Promise.all([
      SellerNotification.findAll({
        where: { sellerId },
        order: [["createdAt", "DESC"]],
        limit,
        offset: (page - 1) * limit,
        attributes: NOTIFICATION_RESPONSE_FIELDS,
        raw: true,
      }),
      SellerNotification.count({
        where: { sellerId, isRead: false },
      }),
    ]);

    return sendSuccess({
      res,
      statusCode: 200,
      code: "SELLER_NOTIFICATIONS_FETCHED",
      message: "Notifications fetched successfully.",
      data: {
        notifications: notifications.map((n) =>
          pickFields(n, NOTIFICATION_RESPONSE_FIELDS)
        ),
        count: notifications.length,
        unreadCount,
        limit,
        page,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   GET PAYOUT SUMMARY
========================================================= */

const getPayoutSummary = async (req, res) => {
  try {
    const sellerId = requireSeller(req);

    rejectUnknownQueryFields(req.query || {}, ALLOWED_PAYOUTS_QUERY_FIELDS);

    const limit =
      parsePositiveInteger(req.query?.limit, {
        min: 1,
        max: LIMITS.PAYOUTS_MAX,
        field: "limit",
      }) ?? LIMITS.PAYOUTS_DEFAULT;

    if (!modelExists(SellerPayout)) {
      return sendSuccess({
        res,
        statusCode: 200,
        code: "SELLER_PAYOUTS_FETCHED",
        message: "Payout summary fetched successfully.",
        data: {
          totalPayouts: 0,
          totalAmount: 0,
          pendingAmount: 0,
          completedAmount: 0,
          recent: [],
          limit,
        },
      });
    }

    const [recent, totals, totalPayouts] = await Promise.all([
      SellerPayout.findAll({
        where: { sellerId },
        order: [["createdAt", "DESC"]],
        limit,
        attributes: PAYOUT_RESPONSE_FIELDS,
        raw: true,
      }),

      SellerPayout.findAll({
        where: { sellerId },
        attributes: [
          "status",
          [fn("COUNT", col("id")), "count"],
          [fn("SUM", col("amount")), "total"],
        ],
        group: ["status"],
        raw: true,
      }),

      SellerPayout.count({ where: { sellerId } }),
    ]);

    let totalAmount = 0;
    let pendingAmount = 0;
    let completedAmount = 0;

    for (const row of totals) {
      const amount = toNumber(row.total);
      totalAmount += amount;

      const status = String(row.status || "").toUpperCase();

      if (status === "PENDING" || status === "PROCESSING") {
        pendingAmount += amount;
      }

      if (status === "COMPLETED" || status === "PAID") {
        completedAmount += amount;
      }
    }

    return sendSuccess({
      res,
      statusCode: 200,
      code: "SELLER_PAYOUTS_FETCHED",
      message: "Payout summary fetched successfully.",
      data: {
        totalPayouts,
        totalAmount: roundCurrency(totalAmount),
        pendingAmount: roundCurrency(pendingAmount),
        completedAmount: roundCurrency(completedAmount),
        recent: recent.map((p) => ({
          ...pickFields(p, PAYOUT_RESPONSE_FIELDS),
          amount: roundCurrency(p.amount),
        })),
        limit,
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  /* Route handlers */
  getDashboardSummary,
  getRecentOrders,
  getRecentProducts,
  getLowStockAlerts,
  getSalesAnalytics,
  getTopProducts,
  getOrderStatusBreakdown,
  getNotifications,
  getPayoutSummary,

  /* Helpers */
  getSellerId,
  getSellerIdFromRequest,
  requireSeller,
  isPlainObject,
  hasOwn,
  parsePositiveInteger,
  parseDateOnly,
  resolveDateRange,
  rejectUnknownQueryFields,
  validateDashboardQuery,
  validateGroupBy,
  roundCurrency,
  toNumber,
  handleError,
  sendSuccess,
  modelExists,
  pickFields,

  /* Constants */
  ORDER_STATUSES,
  PRODUCT_STATUSES,
  DATE_RANGE_PRESETS,
  GROUP_BY_OPTIONS,
  LIMITS,
  ALLOWED_DASHBOARD_QUERY_FIELDS,
  ALLOWED_RECENT_QUERY_FIELDS,
  ALLOWED_ANALYTICS_QUERY_FIELDS,
  ALLOWED_NOTIFICATIONS_QUERY_FIELDS,
  ALLOWED_PAYOUTS_QUERY_FIELDS,
  RESERVED_QUERY_KEYS,
  ORDER_RESPONSE_FIELDS,
  NOTIFICATION_RESPONSE_FIELDS,
  PAYOUT_RESPONSE_FIELDS,

  /* Model introspection */
  MODEL_LOAD_REPORT,
  MODELS_BARREL_PATH,
  modelsBarrelLoadError,

  models: Object.freeze({
    Seller,
    Product,
    SellerOrder,
    SellerOrderItem,
    ProductVariant,
    ProductMedia,
    SellerNotification,
    SellerPayout,
  }),
};