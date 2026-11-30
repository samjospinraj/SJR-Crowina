"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER DASHBOARD STATS PROVIDER  (SERVICE)

   FILE:
   src/services/seller/dashboard/sellerDashboardStatsProvider.js

   ⚠️  This file is NOT the bootstrap.
   ⚠️  The bootstrap lives at:
       src/bootstrap/sellerDashboardStatsProvider.js

   THIS file's job is to run the actual SQL aggregations
   that the seller dashboard controller calls at request
   time.

   RESPONSIBILITY
   ---------------------------------------------------------
   • Aggregate dashboard KPIs for a single seller
   • Product counts by status
   • Order counts by status
   • Revenue totals (lifetime, delivered, range)
   • Average order value
   • Recent orders
   • Recent products
   • Low stock / out-of-stock products
   • Sales analytics timeseries (day | week | month)
   • Top-selling products
   • Order status breakdown
   • Notifications feed
   • Payout summary
   • Category / status distributions

   SECURITY
   ---------------------------------------------------------
   • sellerId is ALWAYS a required argument.
   • sellerId is NEVER taken from request data.
   • All queries are scoped by `where: { sellerId }`.
   • Query parameters are validated/coerced before use.
   • sortBy is whitelisted.
   • sortOrder is normalised to ASC | DESC.

   PERFORMANCE
   ---------------------------------------------------------
   • Parallelized reads via Promise.all where safe.
   • Uses fn/col/literal aggregation instead of pulling
     rows into Node when only counts/sums are needed.
   • Guarded model access (see `isModelReady`) so the
     provider degrades gracefully when a model is missing.
   • Every query is capped (limit / max range).

   ERROR MODEL
   ---------------------------------------------------------
   • Throws plain Error objects with `.code`,
     `.statusCode`, and optional `.details`.
   • Never logs sensitive values.

   EXPORTS
   ---------------------------------------------------------
   Namespaced object `sellerDashboardStatsProvider` plus
   individual functions for unit testing.
========================================================= */

/* =========================================================
   DEPENDENCIES
========================================================= */

const { Op, fn, col, literal } = require("sequelize");

/* =========================================================
   MODELS — RESILIENT LOADER
   ---------------------------------------------------------
   The barrel `../../../models` may not export every model
   this provider needs (SellerOrder, SellerPayout, ...). We
   load defensively so the module always initialises and the
   `isModelReady()` guard returns empty data for missing
   models instead of crashing the boot sequence.

   __dirname = src/services/seller/dashboard
       ".."        → src/services/seller
       "../.."     → src/services
       "../../.."  → src
       "../../../models" → src/models
========================================================= */

let modelsBarrel = {};

try {
    // eslint-disable-next-line global-require
    modelsBarrel = require("../../../models") || {};
} catch (error) {
    if (process.env.NODE_ENV !== "production") {
        console.warn(
            "[sellerDashboardStatsProvider] models barrel unavailable:",
            error?.message
        );
    }
    modelsBarrel = {};
}

/* ---------------------------------------------------------
   RESOLVE A MODEL FROM THE BARREL
   ---------------------------------------------------------
   Tries every plausible export name.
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

const Seller = pickModel("Seller");

const Product = pickModel("Product");

const SellerOrder = pickModel(
    "SellerOrder",
    "Order"
);

const SellerOrderItem = pickModel(
    "SellerOrderItem",
    "OrderItem"
);

const SellerNotification = pickModel(
    "SellerNotification",
    "Notification"
);

const SellerPayout = pickModel(
    "SellerPayout",
    "Payout"
);

/* Category model — prefer ProductCategory, fall back to Category */
const ProductCategory = pickModel(
    "ProductCategory",
    "Category"
);

/* Optional — not queried by default, but exposed to consumers */
const ProductVariant = pickModel("ProductVariant");
const ProductMedia = pickModel("ProductMedia");

/* =========================================================
   CONFIGURATION
========================================================= */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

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

/* Statuses counted as "earned" revenue */
const REVENUE_STATUSES = Object.freeze([
    "SHIPPED",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
]);

/* Statuses excluded from all revenue calculations */
const NON_REVENUE_STATUSES = Object.freeze([
    "CANCELLED",
    "FAILED",
]);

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

/* ---------------------------------------------------------
   PAYOUT STATUSES
--------------------------------------------------------- */

const PAYOUT_PENDING_STATUSES = Object.freeze([
    "PENDING",
    "PROCESSING",
]);

const PAYOUT_COMPLETED_STATUSES = Object.freeze([
    "COMPLETED",
    "PAID",
]);

/* ---------------------------------------------------------
   DEFAULTS / LIMITS
--------------------------------------------------------- */

const LIMITS = Object.freeze({
    RECENT_ORDERS_DEFAULT: 5,
    RECENT_ORDERS_MAX: 50,

    RECENT_PRODUCTS_DEFAULT: 5,
    RECENT_PRODUCTS_MAX: 50,

    LOW_STOCK_DEFAULT: 5,
    LOW_STOCK_MAX: 50,

    TOP_PRODUCTS_DEFAULT: 5,
    TOP_PRODUCTS_MAX: 50,

    NOTIFICATIONS_DEFAULT: 10,
    NOTIFICATIONS_MAX: 50,

    PAYOUTS_DEFAULT: 10,
    PAYOUTS_MAX: 50,

    /* Hard cap on the aggregated timeseries range */
    MAX_ANALYTICS_DAYS: 730,

    /* Hard cap on rows returned by analytics */
    MAX_ANALYTICS_POINTS: 800,
});

/* ---------------------------------------------------------
   ANALYTICS GROUPING
--------------------------------------------------------- */

const GROUP_BY = Object.freeze(["day", "week", "month"]);
const GROUP_BY_SET = new Set(GROUP_BY);

/* ---------------------------------------------------------
   SORTABLE FIELDS (whitelisted)
--------------------------------------------------------- */

const SORTABLE_RECENT_ORDERS = new Set([
    "createdAt",
    "updatedAt",
    "totalAmount",
    "status",
]);

const SORTABLE_RECENT_PRODUCTS = new Set([
    "createdAt",
    "updatedAt",
    "name",
    "price",
    "stockQuantity",
    "status",
]);

/* =========================================================
   HELPERS — GENERIC
========================================================= */

const isPlainObject = (value) => {
    if (value === null || typeof value !== "object") return false;
    if (Array.isArray(value)) return false;

    const proto = Object.getPrototypeOf(value);

    return proto === Object.prototype || proto === null;
};

const toNumber = (value) => {
    if (value === null || value === undefined) return 0;
    if (typeof value === "bigint") {
        const n = Number(value);
        return Number.isFinite(n) ? n : 0;
    }
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
};

const roundCurrency = (value) => {
    const n = toNumber(value);
    return Math.round(n * 100) / 100;
};

/* =========================================================
   HELPERS — MODEL GUARD
========================================================= */

const isModelReady = (model) =>
    model !== null &&
    model !== undefined &&
    typeof model.findAll === "function" &&
    typeof model.findOne === "function" &&
    typeof model.count === "function";

/* =========================================================
   HELPERS — ERROR FACTORY
========================================================= */

const createProviderError = (
    message,
    code = "SELLER_DASHBOARD_PROVIDER_ERROR",
    statusCode = 500,
    details
) => {
    const error = new Error(message);
    error.code = code;
    error.statusCode = statusCode;
    error.status = statusCode;

    if (details !== undefined) {
        error.details = details;
    }

    return error;
};

/* =========================================================
   HELPERS — SELLER ID
========================================================= */

const normalizeSellerId = (sellerId) => {
    if (sellerId === undefined || sellerId === null || sellerId === "") {
        throw createProviderError(
            "sellerId is required.",
            "SELLER_ID_REQUIRED",
            400
        );
    }

    if (typeof sellerId === "bigint") {
        if (sellerId < 1n) {
            throw createProviderError(
                "sellerId must be greater than zero.",
                "INVALID_SELLER_ID",
                400
            );
        }
        return sellerId;
    }

    if (typeof sellerId === "number") {
        if (!Number.isSafeInteger(sellerId) || sellerId <= 0) {
            throw createProviderError(
                "sellerId must be a positive safe integer.",
                "INVALID_SELLER_ID",
                400
            );
        }
        return sellerId;
    }

    if (typeof sellerId === "string") {
        const trimmed = sellerId.trim();
        if (!/^\d+$/.test(trimmed)) {
            throw createProviderError(
                "sellerId must be a numeric string.",
                "INVALID_SELLER_ID",
                400
            );
        }
        const big = BigInt(trimmed);
        if (big < 1n) {
            throw createProviderError(
                "sellerId must be greater than zero.",
                "INVALID_SELLER_ID",
                400
            );
        }
        const asNumber = Number(big);
        return Number.isSafeInteger(asNumber) ? asNumber : big;
    }

    throw createProviderError(
        "sellerId must be a number, numeric string, or bigint.",
        "INVALID_SELLER_ID",
        400
    );
};

/* =========================================================
   HELPERS — LIMIT CLAMP
========================================================= */

const clampLimit = (value, defaultValue, maxValue, field = "limit") => {
    if (value === undefined || value === null || value === "") {
        return defaultValue;
    }

    const n = Number(value);

    if (!Number.isSafeInteger(n) || n < 1) {
        throw createProviderError(
            `${field} must be a positive integer.`,
            "INVALID_LIMIT",
            400
        );
    }

    if (n > maxValue) {
        throw createProviderError(
            `${field} must not exceed ${maxValue}.`,
            "LIMIT_TOO_LARGE",
            400,
            { field, max: maxValue, received: n }
        );
    }

    return n;
};

/* =========================================================
   HELPERS — SORT WHITELIST
========================================================= */

const resolveSortBy = (value, allowedSet, fallback) => {
    if (typeof value !== "string" || value.trim() === "") return fallback;
    const candidate = value.trim();
    return allowedSet.has(candidate) ? candidate : fallback;
};

const resolveSortOrder = (value) => {
    if (typeof value !== "string") return "DESC";
    const normalized = value.trim().toUpperCase();
    return normalized === "ASC" ? "ASC" : "DESC";
};

/* =========================================================
   HELPERS — DATE RANGE
========================================================= */

const normalizeDateRange = (start, end) => {
    if (!(start instanceof Date) || Number.isNaN(start.getTime())) {
        throw createProviderError(
            "startDate must be a valid Date.",
            "INVALID_DATE_RANGE",
            400
        );
    }

    if (!(end instanceof Date) || Number.isNaN(end.getTime())) {
        throw createProviderError(
            "endDate must be a valid Date.",
            "INVALID_DATE_RANGE",
            400
        );
    }

    if (end.getTime() < start.getTime()) {
        throw createProviderError(
            "endDate cannot be before startDate.",
            "INVALID_DATE_RANGE_ORDER",
            400
        );
    }

    const diffDays = Math.ceil(
        (end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)
    );

    if (diffDays > LIMITS.MAX_ANALYTICS_DAYS) {
        throw createProviderError(
            `Date range cannot exceed ${LIMITS.MAX_ANALYTICS_DAYS} days.`,
            "DATE_RANGE_TOO_LARGE",
            400,
            { max: LIMITS.MAX_ANALYTICS_DAYS, actual: diffDays }
        );
    }

    return { start, end, days: diffDays };
};

/* =========================================================
   HELPER — BUILD STATUS COUNT OBJECT
========================================================= */

const buildOrderStatusCounts = () => {
    const counts = { total: 0 };
    for (const status of ORDER_STATUSES) {
        const key = status
            .toLowerCase()
            .replace(/_([a-z])/g, (_, c) => c.toUpperCase());
        counts[key] = 0;
    }
    return counts;
};

const buildProductStatusCounts = () => {
    const counts = { total: 0 };
    for (const status of PRODUCT_STATUSES) {
        counts[status.toLowerCase()] = 0;
    }
    return counts;
};

/* =========================================================
   FETCH — SELLER PROFILE
========================================================= */

const getSellerProfile = async (sellerId) => {
    if (!isModelReady(Seller)) return null;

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

    if (!seller) return null;

    return typeof seller.toJSON === "function" ? seller.toJSON() : seller;
};

/* =========================================================
   FETCH — PRODUCT COUNTS
========================================================= */

const getProductCounts = async (sellerId) => {
    const counts = buildProductStatusCounts();

    if (!isModelReady(Product)) return counts;

    const rows = await Product.findAll({
        where: { sellerId },
        attributes: ["status", [fn("COUNT", col("id")), "count"]],
        group: ["status"],
        raw: true,
    });

    for (const row of rows) {
        const status = String(row.status || "").toUpperCase();
        const count = Number(row.count) || 0;

        counts.total += count;

        const key = status.toLowerCase();
        if (Object.prototype.hasOwnProperty.call(counts, key)) {
            counts[key] = count;
        }
    }

    return counts;
};

/* =========================================================
   FETCH — ORDER COUNTS + REVENUE
========================================================= */

const getOrderCountsAndRevenue = async (sellerId) => {
    const counts = buildOrderStatusCounts();

    const revenue = {
        totalRevenue: 0,
        deliveredRevenue: 0,
        cancelledRevenue: 0,
        averageOrderValue: 0,
        totalOrdersForAverage: 0,
    };

    const breakdown = [];

    if (!isModelReady(SellerOrder)) {
        return { counts, revenue, breakdown };
    }

    const rows = await SellerOrder.findAll({
        where: { sellerId },
        attributes: [
            "status",
            [fn("COUNT", col("id")), "count"],
            [fn("SUM", col("totalAmount")), "total"],
        ],
        group: ["status"],
        raw: true,
    });

    for (const row of rows) {
        const status = String(row.status || "").toUpperCase();
        const count = Number(row.count) || 0;
        const total = roundCurrency(row.total);

        counts.total += count;

        const key = status
            .toLowerCase()
            .replace(/_([a-z])/g, (_, c) => c.toUpperCase());

        if (Object.prototype.hasOwnProperty.call(counts, key)) {
            counts[key] = count;
        }

        breakdown.push({
            status,
            count,
            revenue: total,
        });

        if (REVENUE_STATUSES.includes(status)) {
            revenue.totalRevenue += total;
        }

        if (status === "DELIVERED") {
            revenue.deliveredRevenue += total;
        }

        if (NON_REVENUE_STATUSES.includes(status)) {
            revenue.cancelledRevenue += total;
        }
    }

    revenue.totalRevenue = roundCurrency(revenue.totalRevenue);
    revenue.deliveredRevenue = roundCurrency(revenue.deliveredRevenue);
    revenue.cancelledRevenue = roundCurrency(revenue.cancelledRevenue);

    /* Average over non-cancelled orders */
    const nonCancelledRow = await SellerOrder.findOne({
        where: {
            sellerId,
            status: { [Op.notIn]: NON_REVENUE_STATUSES },
        },
        attributes: [[fn("COUNT", col("id")), "count"]],
        raw: true,
    });

    const nonCancelledCount = Number(nonCancelledRow?.count) || 0;
    revenue.totalOrdersForAverage = nonCancelledCount;
    revenue.averageOrderValue =
        nonCancelledCount > 0
            ? roundCurrency(revenue.totalRevenue / nonCancelledCount)
            : 0;

    return { counts, revenue, breakdown };
};

/* =========================================================
   FETCH — RANGE REVENUE
========================================================= */

const getRangeRevenue = async (sellerId, startDate, endDate) => {
    if (!isModelReady(SellerOrder)) return 0;

    const row = await SellerOrder.findOne({
        where: {
            sellerId,
            status: { [Op.in]: REVENUE_STATUSES },
            createdAt: {
                [Op.between]: [startDate, endDate],
            },
        },
        attributes: [[fn("SUM", col("totalAmount")), "total"]],
        raw: true,
    });

    return roundCurrency(row?.total);
};

/* =========================================================
   FETCH — RECENT ORDERS
========================================================= */

const getRecentOrders = async (sellerId, options = {}) => {
    if (!isModelReady(SellerOrder)) return [];

    const limit = clampLimit(
        options.limit,
        LIMITS.RECENT_ORDERS_DEFAULT,
        LIMITS.RECENT_ORDERS_MAX,
        "limit"
    );

    const page =
        Number.isSafeInteger(options.page) && options.page > 0
            ? options.page
            : 1;

    const sortBy = resolveSortBy(
        options.sortBy,
        SORTABLE_RECENT_ORDERS,
        "createdAt"
    );

    const sortOrder = resolveSortOrder(options.sortOrder);

    const offset = (page - 1) * limit;

    const rows = await SellerOrder.findAll({
        where: { sellerId },
        order: [[sortBy, sortOrder]],
        limit,
        offset,
        attributes: [
            "id",
            "orderNumber",
            "status",
            "totalAmount",
            "currency",
            "paymentStatus",
            "createdAt",
            "updatedAt",
        ],
        raw: true,
    });

    return rows.map((row) => ({
        ...row,
        totalAmount: roundCurrency(row.totalAmount),
        currency: row.currency || "INR",
    }));
};

/* =========================================================
   FETCH — RECENT PRODUCTS
========================================================= */

const getRecentProducts = async (sellerId, options = {}) => {
    if (!isModelReady(Product)) return [];

    const limit = clampLimit(
        options.limit,
        LIMITS.RECENT_PRODUCTS_DEFAULT,
        LIMITS.RECENT_PRODUCTS_MAX,
        "limit"
    );

    const page =
        Number.isSafeInteger(options.page) && options.page > 0
            ? options.page
            : 1;

    const sortBy = resolveSortBy(
        options.sortBy,
        SORTABLE_RECENT_PRODUCTS,
        "createdAt"
    );

    const sortOrder = resolveSortOrder(options.sortOrder);

    const offset = (page - 1) * limit;

    const rows = await Product.findAll({
        where: { sellerId },
        order: [[sortBy, sortOrder]],
        limit,
        offset,
        attributes: [
            "id",
            "name",
            "sku",
            "price",
            "stockQuantity",
            "lowStockAlert",
            "status",
            "productType",
            "categoryId",
            "createdAt",
            "updatedAt",
        ],
        raw: true,
    });

    return rows.map((row) => ({
        ...row,
        price: roundCurrency(row.price),
    }));
};

/* =========================================================
   FETCH — LOW STOCK
========================================================= */

const getLowStockProducts = async (sellerId, options = {}) => {
    if (!isModelReady(Product)) {
        return { lowStock: [], outOfStock: [], outOfStockCount: 0 };
    }

    const limit = clampLimit(
        options.limit,
        LIMITS.LOW_STOCK_DEFAULT,
        LIMITS.LOW_STOCK_MAX,
        "limit"
    );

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
            where: {
                sellerId,
                status: "ACTIVE",
                stockQuantity: 0,
            },
        }),
    ]);

    return { lowStock, outOfStock, outOfStockCount };
};

/* =========================================================
   ANALYTICS — GROUP EXPRESSION
========================================================= */

const buildAnalyticsPeriodExpression = (groupBy) => {
    switch (groupBy) {
        case "week":
            return literal("DATE_FORMAT(createdAt, '%x-W%v')");

        case "month":
            return literal("DATE_FORMAT(createdAt, '%Y-%m')");

        case "day":
        default:
            return literal("DATE(createdAt)");
    }
};

/* =========================================================
   FETCH — SALES ANALYTICS
========================================================= */

const getSalesAnalytics = async (
    sellerId,
    { startDate, endDate, groupBy = "day" } = {}
) => {
    const range = normalizeDateRange(startDate, endDate);

    const normalizedGroupBy = GROUP_BY_SET.has(groupBy)
        ? groupBy
        : "day";

    if (!isModelReady(SellerOrder)) {
        return {
            groupBy: normalizedGroupBy,
            series: [],
            totals: {
                orders: 0,
                revenue: 0,
                averageOrderValue: 0,
                itemsSold: 0,
            },
        };
    }

    const dateExpr = buildAnalyticsPeriodExpression(normalizedGroupBy);

    const rows = await SellerOrder.findAll({
        where: {
            sellerId,
            createdAt: {
                [Op.between]: [range.start, range.end],
            },
            status: { [Op.notIn]: NON_REVENUE_STATUSES },
        },
        attributes: [
            [dateExpr, "period"],
            [fn("COUNT", col("id")), "orders"],
            [fn("SUM", col("totalAmount")), "revenue"],
        ],
        group: [literal("period")],
        order: [[literal("period"), "ASC"]],
        limit: LIMITS.MAX_ANALYTICS_POINTS,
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
    totals.itemsSold = 0;

    /* Items sold for the same range */
    if (isModelReady(SellerOrderItem) && isModelReady(SellerOrder)) {
        const itemRow = await SellerOrderItem.findOne({
            where: { sellerId },
            include: [
                {
                    model: SellerOrder,
                    required: true,
                    attributes: [],
                    where: {
                        sellerId,
                        createdAt: {
                            [Op.between]: [range.start, range.end],
                        },
                        status: { [Op.notIn]: NON_REVENUE_STATUSES },
                    },
                },
            ],
            attributes: [
                [fn("SUM", col("SellerOrderItem.quantity")), "total"],
            ],
            raw: true,
        });

        totals.itemsSold = toNumber(itemRow?.total);
    }

    return {
        groupBy: normalizedGroupBy,
        series,
        totals,
    };
};

/* =========================================================
   FETCH — TOP PRODUCTS
========================================================= */

const getTopProducts = async (
    sellerId,
    { startDate, endDate, limit } = {}
) => {
    const range = normalizeDateRange(startDate, endDate);

    const safeLimit = clampLimit(
        limit,
        LIMITS.TOP_PRODUCTS_DEFAULT,
        LIMITS.TOP_PRODUCTS_MAX,
        "limit"
    );

    if (!isModelReady(SellerOrderItem) || !isModelReady(SellerOrder)) {
        return [];
    }

    const rows = await SellerOrderItem.findAll({
        where: { sellerId },
        include: [
            {
                model: SellerOrder,
                required: true,
                attributes: [],
                where: {
                    sellerId,
                    createdAt: {
                        [Op.between]: [range.start, range.end],
                    },
                    status: { [Op.notIn]: NON_REVENUE_STATUSES },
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
        limit: safeLimit,
        raw: true,
    });

    const productIds = rows
        .map((row) => row.productId)
        .filter((id) => id !== undefined && id !== null);

    let productMap = new Map();

    if (productIds.length > 0 && isModelReady(Product)) {
        const products = await Product.findAll({
            where: { id: { [Op.in]: productIds }, sellerId },
            attributes: ["id", "name", "sku", "price", "status", "productType"],
            raw: true,
        });

        productMap = new Map(products.map((p) => [p.id, p]));
    }

    return rows.map((row) => {
        const product = productMap.get(row.productId);

        return {
            productId: row.productId,
            name: product?.name ?? null,
            sku: product?.sku ?? null,
            status: product?.status ?? null,
            productType: product?.productType ?? null,
            quantitySold: toNumber(row.quantitySold),
            revenue: roundCurrency(row.revenue),
        };
    });
};

/* =========================================================
   FETCH — ORDER STATUS BREAKDOWN
========================================================= */

const getOrderStatusBreakdown = async (sellerId) => {
    if (!isModelReady(SellerOrder)) return [];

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

    return rows.map((row) => ({
        status: String(row.status || "").toUpperCase(),
        count: Number(row.count) || 0,
        revenue: roundCurrency(row.revenue),
    }));
};

/* =========================================================
   FETCH — NOTIFICATIONS
========================================================= */

const getNotifications = async (sellerId, options = {}) => {
    if (!isModelReady(SellerNotification)) {
        return { notifications: [], unreadCount: 0 };
    }

    const limit = clampLimit(
        options.limit,
        LIMITS.NOTIFICATIONS_DEFAULT,
        LIMITS.NOTIFICATIONS_MAX,
        "limit"
    );

    const page =
        Number.isSafeInteger(options.page) && options.page > 0
            ? options.page
            : 1;

    const offset = (page - 1) * limit;

    const [notifications, unreadCount] = await Promise.all([
        SellerNotification.findAll({
            where: { sellerId },
            order: [["createdAt", "DESC"]],
            limit,
            offset,
            raw: true,
        }),

        SellerNotification.count({
            where: { sellerId, isRead: false },
        }),
    ]);

    return { notifications, unreadCount };
};

/* =========================================================
   FETCH — PAYOUT SUMMARY
========================================================= */

const getPayoutSummary = async (sellerId, options = {}) => {
    const empty = {
        totalPayouts: 0,
        totalAmount: 0,
        pendingAmount: 0,
        completedAmount: 0,
        recent: [],
    };

    if (!isModelReady(SellerPayout)) return empty;

    const limit = clampLimit(
        options.limit,
        LIMITS.PAYOUTS_DEFAULT,
        LIMITS.PAYOUTS_MAX,
        "limit"
    );

    const [recent, statusRows, totalPayouts] = await Promise.all([
        SellerPayout.findAll({
            where: { sellerId },
            order: [["createdAt", "DESC"]],
            limit,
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

    for (const row of statusRows) {
        const status = String(row.status || "").toUpperCase();
        const amount = roundCurrency(row.total);

        totalAmount += amount;

        if (PAYOUT_PENDING_STATUSES.includes(status)) {
            pendingAmount += amount;
        }

        if (PAYOUT_COMPLETED_STATUSES.includes(status)) {
            completedAmount += amount;
        }
    }

    return {
        totalPayouts,
        totalAmount: roundCurrency(totalAmount),
        pendingAmount: roundCurrency(pendingAmount),
        completedAmount: roundCurrency(completedAmount),
        recent: recent.map((row) => ({
            ...row,
            amount: roundCurrency(row.amount),
        })),
    };
};

/* =========================================================
   FETCH — CATEGORY DISTRIBUTION
========================================================= */

const getCategoryDistribution = async (sellerId) => {
    if (!isModelReady(Product)) return [];

    const rows = await Product.findAll({
        where: { sellerId },
        attributes: [
            "categoryId",
            [fn("COUNT", col("id")), "count"],
        ],
        group: ["categoryId"],
        raw: true,
    });

    const categoryIds = rows
        .map((row) => row.categoryId)
        .filter((id) => id !== undefined && id !== null);

    let categoryMap = new Map();

    if (categoryIds.length > 0 && isModelReady(ProductCategory)) {
        const categories = await ProductCategory.findAll({
            where: { id: { [Op.in]: categoryIds } },
            attributes: ["id", "name", "level"],
            raw: true,
        });

        categoryMap = new Map(categories.map((c) => [c.id, c]));
    }

    return rows.map((row) => {
        const category = categoryMap.get(row.categoryId);

        return {
            categoryId: row.categoryId,
            name: category?.name ?? "Uncategorized",
            level: category?.level ?? null,
            count: Number(row.count) || 0,
        };
    });
};

/* =========================================================
   AGGREGATOR — FULL SUMMARY
========================================================= */

const getDashboardSummary = async (
    sellerId,
    { startDate, endDate } = {}
) => {
    const normalizedSellerId = normalizeSellerId(sellerId);

    /* Resolve range */
    const now = new Date();
    const defaultStart = new Date(
        Date.UTC(
            now.getUTCFullYear(),
            now.getUTCMonth(),
            now.getUTCDate() - 29,
            0,
            0,
            0,
            0
        )
    );
    const defaultEnd = new Date(
        Date.UTC(
            now.getUTCFullYear(),
            now.getUTCMonth(),
            now.getUTCDate(),
            23,
            59,
            59,
            999
        )
    );

    const range = normalizeDateRange(
        startDate instanceof Date ? startDate : defaultStart,
        endDate instanceof Date ? endDate : defaultEnd
    );

    const [
        seller,
        productCounts,
        orderCountsAndRevenue,
        rangeRevenue,
        recentOrders,
        lowStockData,
        payoutSummary,
        categoryDistribution,
    ] = await Promise.all([
        getSellerProfile(normalizedSellerId),
        getProductCounts(normalizedSellerId),
        getOrderCountsAndRevenue(normalizedSellerId),
        getRangeRevenue(normalizedSellerId, range.start, range.end),
        getRecentOrders(normalizedSellerId, {
            limit: LIMITS.RECENT_ORDERS_DEFAULT,
        }),
        getLowStockProducts(normalizedSellerId, {
            limit: LIMITS.LOW_STOCK_DEFAULT,
        }),
        getPayoutSummary(normalizedSellerId, {
            limit: LIMITS.PAYOUTS_DEFAULT,
        }),
        getCategoryDistribution(normalizedSellerId),
    ]);

    const revenue = {
        totalRevenue: orderCountsAndRevenue.revenue.totalRevenue,
        rangeRevenue,
        deliveredRevenue: orderCountsAndRevenue.revenue.deliveredRevenue,
        cancelledRevenue: orderCountsAndRevenue.revenue.cancelledRevenue,
        averageOrderValue: orderCountsAndRevenue.revenue.averageOrderValue,
    };

    return {
        seller,
        dateRange: {
            startDate: range.start,
            endDate: range.end,
            days: range.days,
        },
        products: productCounts,
        orders: orderCountsAndRevenue.counts,
        revenue,
        orderStatusBreakdown: orderCountsAndRevenue.breakdown,
        recentOrders,
        lowStock: {
            count: lowStockData.lowStock.length,
            products: lowStockData.lowStock,
        },
        outOfStock: {
            count: lowStockData.outOfStockCount,
            products: lowStockData.outOfStock,
        },
        payouts: payoutSummary,
        categoryDistribution,
    };
};

/* =========================================================
   PUBLIC API
========================================================= */

const sellerDashboardStatsProvider = {
    /* Aggregators */
    getDashboardSummary,

    /* Seller */
    getSellerProfile,

    /* Products */
    getProductCounts,
    getRecentProducts,
    getLowStockProducts,
    getCategoryDistribution,

    /* Orders */
    getOrderCountsAndRevenue,
    getRangeRevenue,
    getRecentOrders,
    getOrderStatusBreakdown,

    /* Analytics */
    getSalesAnalytics,
    getTopProducts,

    /* Notifications */
    getNotifications,

    /* Payouts */
    getPayoutSummary,

    /* Utilities (exported for reuse / testing) */
    helpers: {
        normalizeSellerId,
        clampLimit,
        normalizeDateRange,
        roundCurrency,
        toNumber,
        isModelReady,
        resolveSortBy,
        resolveSortOrder,
        buildAnalyticsPeriodExpression,
        buildOrderStatusCounts,
        buildProductStatusCounts,
        createProviderError,
    },

    /* Constants */
    constants: {
        ORDER_STATUSES,
        PRODUCT_STATUSES,
        REVENUE_STATUSES,
        NON_REVENUE_STATUSES,
        PAYOUT_PENDING_STATUSES,
        PAYOUT_COMPLETED_STATUSES,
        GROUP_BY,
        SORTABLE_RECENT_ORDERS,
        SORTABLE_RECENT_PRODUCTS,
        LIMITS,
    },
};

module.exports = sellerDashboardStatsProvider;

/* =========================================================
   OPTIONAL NAMED EXPORTS
   ---------------------------------------------------------
   Useful for unit tests / targeted imports.
========================================================= */

module.exports.getDashboardSummary = getDashboardSummary;
module.exports.getSellerProfile = getSellerProfile;
module.exports.getProductCounts = getProductCounts;
module.exports.getRecentProducts = getRecentProducts;
module.exports.getLowStockProducts = getLowStockProducts;
module.exports.getCategoryDistribution = getCategoryDistribution;
module.exports.getOrderCountsAndRevenue = getOrderCountsAndRevenue;
module.exports.getRangeRevenue = getRangeRevenue;
module.exports.getRecentOrders = getRecentOrders;
module.exports.getOrderStatusBreakdown = getOrderStatusBreakdown;
module.exports.getSalesAnalytics = getSalesAnalytics;
module.exports.getTopProducts = getTopProducts;
module.exports.getNotifications = getNotifications;
module.exports.getPayoutSummary = getPayoutSummary;

/* Helpers + constants */
module.exports.normalizeSellerId = normalizeSellerId;
module.exports.clampLimit = clampLimit;
module.exports.normalizeDateRange = normalizeDateRange;
module.exports.roundCurrency = roundCurrency;
module.exports.toNumber = toNumber;
module.exports.isModelReady = isModelReady;
module.exports.resolveSortBy = resolveSortBy;
module.exports.resolveSortOrder = resolveSortOrder;
module.exports.buildAnalyticsPeriodExpression = buildAnalyticsPeriodExpression;
module.exports.buildOrderStatusCounts = buildOrderStatusCounts;
module.exports.buildProductStatusCounts = buildProductStatusCounts;
module.exports.createProviderError = createProviderError;

module.exports.ORDER_STATUSES = ORDER_STATUSES;
module.exports.PRODUCT_STATUSES = PRODUCT_STATUSES;
module.exports.REVENUE_STATUSES = REVENUE_STATUSES;
module.exports.NON_REVENUE_STATUSES = NON_REVENUE_STATUSES;
module.exports.PAYOUT_PENDING_STATUSES = PAYOUT_PENDING_STATUSES;
module.exports.PAYOUT_COMPLETED_STATUSES = PAYOUT_COMPLETED_STATUSES;
module.exports.GROUP_BY = GROUP_BY;
module.exports.SORTABLE_RECENT_ORDERS = SORTABLE_RECENT_ORDERS;
module.exports.SORTABLE_RECENT_PRODUCTS = SORTABLE_RECENT_PRODUCTS;
module.exports.LIMITS = LIMITS;

/* =========================================================
   MODEL LOADER EXPORTS (for tests / introspection)
========================================================= */

module.exports.models = Object.freeze({
    Seller,
    Product,
    ProductCategory,
    SellerOrder,
    SellerOrderItem,
    SellerNotification,
    SellerPayout,
    ProductVariant,
    ProductMedia,
});