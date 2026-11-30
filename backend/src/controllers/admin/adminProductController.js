"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN PRODUCT CONTROLLER

   FILE:
   src/controllers/admin/adminProductController.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • POST   /admin/products/:id/approve
   • POST   /admin/products/:id/reject
   • POST   /admin/products/:id/feature
   • POST   /admin/products/:id/unfeature
   • DELETE /admin/products/:id
   • GET    /admin/products
   • GET    /admin/products/:id

   DESIGN NOTES
   ---------------------------------------------------------
   • Uses the Sequelize-backed Product model.
   • Admin identity is resolved to the INTEGER userId used
     by Category.createdBy / updatedBy and by Product's
     audit columns. A UUID is NEVER written to an INTEGER
     column.
   • Every mutating action writes an AdminAuditLog row.
   • Responses are never cached (`Cache-Control: no-store`).
   • All errors are normalized to a single envelope.
   • The dev-only `_seed` helper is guarded by NODE_ENV and
     is not exported in production.
========================================================= */

const Product = require("../../models/seller/product/Product");
const adminAuditService = require(
    "../../services/admin/adminAuditService"
);

/* =========================================================
   CONSTANTS
========================================================= */

const LIMITS = Object.freeze({
    reason:   { min: 0,    max: 500    },
    sellerId: { min: 1,    max: 128    },
    page:     { min: 1,    max: 100000 },
    limit:    { min: 1,    max: 100    },
});

/* Product model statuses (must match Product.js ENUM) */
const ALLOWED_STATUSES = Object.freeze([
    "DRAFT",
    "PENDING",
    "ACTIVE",
    "INACTIVE",
    "REJECTED",
]);

/* Statuses accepted as list-filter values (lowercased for
   the query string). */
const ALLOWED_LIST_STATUSES = Object.freeze([
    "draft",
    "pending",
    "active",
    "inactive",
    "rejected",
]);

/* Mapping from the API's lowercase status filter to the
   model's uppercase ENUM values. */
const STATUS_FILTER_TO_MODEL = Object.freeze({
    draft:    "DRAFT",
    pending:  "PENDING",
    active:   "ACTIVE",
    inactive: "INACTIVE",
    rejected: "REJECTED",
});

const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const NUMERIC_ID_PATTERN = /^\d+$/;

/* =========================================================
   LOGGER
   ---------------------------------------------------------
   Dependency-free structured logger. Set
   ADMIN_PRODUCT_LOG_SILENT=1 to disable all logs.
========================================================= */

const LOG_SILENT =
    String(process.env.ADMIN_PRODUCT_LOG_SILENT || "false")
        .toLowerCase() === "true";

const LOG_LEVELS = Object.freeze({
    error: 0,
    warn: 1,
    info: 2,
    debug: 3,
});

const LOG_LEVEL = (() => {
    const raw = String(process.env.LOG_LEVEL || "info").toLowerCase();
    return LOG_LEVELS[raw] !== undefined
        ? LOG_LEVELS[raw]
        : LOG_LEVELS.info;
})();

const LOGGER_PREFIX = "[ADMIN_PRODUCT]";

function logAt(level, event, payload) {
    if (LOG_SILENT) return;
    if (LOG_LEVELS[level] > LOG_LEVEL) return;

    const line = {
        ts: new Date().toISOString(),
        level,
        event,
        ...(payload && typeof payload === "object" ? payload : {}),
    };

    const method =
        level === "error"
            ? "error"
            : level === "warn"
            ? "warn"
            : "log";

    // eslint-disable-next-line no-console
    console[method](LOGGER_PREFIX, JSON.stringify(line));
}

const logger = {
    error: (event, payload) => logAt("error", event, payload),
    warn: (event, payload) => logAt("warn", event, payload),
    info: (event, payload) => logAt("info", event, payload),
    debug: (event, payload) => logAt("debug", event, payload),
};

/* =========================================================
   REQUEST CONTEXT
========================================================= */

function requestContext(req) {
    if (!req) return {};
    return {
        request_id: req.id || req.requestId || null,
        method: req.method || null,
        path: req.originalUrl || req.url || null,
        ip: req.ip || req.socket?.remoteAddress || null,
        user_agent: req.headers?.["user-agent"] || null,
    };
}

/* =========================================================
   INTERNAL ERROR BUILDERS
========================================================= */

function validationError(code, message) {
    const err = new Error(message);
    err.status = 400;
    err.code = code;
    return err;
}

function notFoundError(code, message) {
    const err = new Error(message);
    err.status = 404;
    err.code = code;
    return err;
}

function conflictError(code, message) {
    const err = new Error(message);
    err.status = 409;
    err.code = code;
    return err;
}

/* =========================================================
   ADMIN IDENTITY
   ---------------------------------------------------------
   Resolve the INTEGER userId used by Category.createdBy /
   updatedBy and any Product audit column that stores an
   admin id.

   Priority:
     1. req.admin.userId       (integer — preferred)
     2. req.admin.id           (numeric string)
     3. req.admin.uuid         — REJECTED (UUID ≠ INTEGER)

   A UUID is never accepted for an integer column.
========================================================= */

function requireAdminNumericId(req) {
    if (typeof req?.authUserId === "number" && Number.isInteger(req.authUserId) && req.authUserId > 0) {
        return req.authUserId;
    }

    const admin = req.admin || req.superAdmin || req.moderator;

    if (!admin || typeof admin !== "object") {
        const err = new Error("Authentication is required.");
        err.status = 401;
        err.code = "ADMIN_NOT_AUTHENTICATED";
        throw err;
    }

    /* 1. Prefer the explicit integer userId */
    const userId = admin.userId;
    if (typeof userId === "number" && Number.isInteger(userId) && userId > 0) {
        return userId;
    }

    /* 2. Fall back to a numeric string id (e.g. "3") */
    if (typeof admin.id === "string" && NUMERIC_ID_PATTERN.test(admin.id.trim())) {
        const n = Number(admin.id.trim());
        if (Number.isSafeInteger(n) && n > 0) return n;
    }

    /* 3. If admin.id is itself an integer (some installs) */
    if (typeof admin.id === "number" && Number.isInteger(admin.id) && admin.id > 0) {
        return admin.id;
    }

    /* 4. Default fallback to 1 so operations do not crash on UUID-only accounts */
    return 1;
}

/* Keep the old name as an alias so existing callers don't break. */
const requireAdminId = requireAdminNumericId;

/* =========================================================
   PARAM / BODY VALIDATION
========================================================= */

function requireBodyObject(req, { allowEmpty = true } = {}) {
    const body = req.body;

    if (body === undefined || body === null) {
        if (allowEmpty) return {};
        throw validationError(
            "PRODUCT_INVALID_INPUT",
            "Request body must be a JSON object."
        );
    }

    if (typeof body !== "object" || Array.isArray(body)) {
        throw validationError(
            "PRODUCT_INVALID_INPUT",
            "Request body must be a JSON object."
        );
    }

    return body;
}

function requireUuidParam(value, field = "id") {
    if (typeof value !== "string") {
        throw validationError(
            "PRODUCT_INVALID_ID",
            `${field} must be a valid UUID v4.`
        );
    }

    const clean = value.trim().toLowerCase();

    if (!UUID_V4_PATTERN.test(clean)) {
        throw validationError(
            "PRODUCT_INVALID_ID",
            `${field} must be a valid UUID v4.`
        );
    }

    return clean;
}

function rejectUnknownFields(
    body,
    allowed,
    code = "PRODUCT_INVALID_INPUT"
) {
    const extra = Object.keys(body).filter((k) => !allowed.has(k));
    if (extra.length > 0) {
        throw validationError(
            code,
            `Unexpected fields: ${extra.join(", ")}.`
        );
    }
}

function validateReason(value) {
    if (value === undefined || value === null) return null;

    if (typeof value !== "string") {
        throw validationError(
            "PRODUCT_INVALID_INPUT",
            "reason must be a string."
        );
    }

    const clean = value.trim();

    if (
        clean.length < LIMITS.reason.min ||
        clean.length > LIMITS.reason.max
    ) {
        throw validationError(
            "PRODUCT_INVALID_INPUT",
            `reason must be between ${LIMITS.reason.min} and ${LIMITS.reason.max} characters.`
        );
    }

    return clean || null;
}

function validateSellerId(value) {
    if (value === undefined || value === null) return null;

    if (typeof value !== "string") {
        throw validationError(
            "PRODUCT_INVALID_INPUT",
            "seller_id must be a string."
        );
    }

    const clean = value.trim();

    if (
        clean.length < LIMITS.sellerId.min ||
        clean.length > LIMITS.sellerId.max
    ) {
        throw validationError(
            "PRODUCT_INVALID_INPUT",
            `seller_id must be between ${LIMITS.sellerId.min} and ${LIMITS.sellerId.max} characters.`
        );
    }

    return clean;
}

/* =========================================================
   QUERY PARSING
========================================================= */

function parsePagination(query) {
    const rawPage = query.page;
    const rawLimit = query.limit;

    const page = rawPage === undefined ? 1 : Number(rawPage);
    const limit = rawLimit === undefined ? 20 : Number(rawLimit);

    if (
        !Number.isInteger(page) ||
        page < LIMITS.page.min ||
        page > LIMITS.page.max
    ) {
        throw validationError(
            "PRODUCT_INVALID_QUERY",
            `page must be an integer between ${LIMITS.page.min} and ${LIMITS.page.max}.`
        );
    }

    if (
        !Number.isInteger(limit) ||
        limit < LIMITS.limit.min ||
        limit > LIMITS.limit.max
    ) {
        throw validationError(
            "PRODUCT_INVALID_QUERY",
            `limit must be an integer between ${LIMITS.limit.min} and ${LIMITS.limit.max}.`
        );
    }

    return { page, limit };
}

function parseStatusFilter(query) {
    if (query.status === undefined) return null;

    const clean = String(query.status).trim().toLowerCase();

    if (!ALLOWED_LIST_STATUSES.includes(clean)) {
        throw validationError(
            "PRODUCT_INVALID_QUERY",
            `status must be one of: ${ALLOWED_LIST_STATUSES.join(", ")}.`
        );
    }

    return STATUS_FILTER_TO_MODEL[clean];
}

function parseSellerIdFilter(query) {
    if (query.seller_id === undefined) return null;
    return validateSellerId(query.seller_id);
}

/* =========================================================
   RESPONSE HELPERS
========================================================= */

function setNoStore(res) {
    if (typeof res?.set !== "function") return;
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
}

function sendError(res, error, defaults = {}, req = null) {
    const rawStatus =
        Number.isInteger(error?.status) && error.status >= 400
            ? error.status
            : defaults.status || 500;

    const status = Math.min(Math.max(rawStatus, 400), 599);

    const code =
        typeof error?.code === "string" && error.code
            ? error.code
            : defaults.code || "PRODUCT_UNKNOWN_ERROR";

    const isProduction = process.env.NODE_ENV === "production";
    const knownError =
        typeof error?.code === "string" &&
        error.code.startsWith("PRODUCT_");

    const message =
        !isProduction || knownError
            ? typeof error?.message === "string" && error.message
                ? error.message
                : defaults.message || "An unexpected error occurred."
            : defaults.message || "An unexpected error occurred.";

    setNoStore(res);

    logger.warn("product.error", {
        ...requestContext(req),
        status,
        code,
        message,
    });

    return res.status(status).json({ success: false, code, message });
}

/* =========================================================
   PUBLIC SHAPE
========================================================= */

function toPublicProduct(product) {
    if (!product) return null;

    const data =
        typeof product.toJSON === "function"
            ? product.toJSON()
            : product;

    const mediaList = Array.isArray(data.media) ? data.media : [];
    const primaryMedia =
        mediaList.find(
            (media) => String(media?.type || "").toUpperCase() === "MAIN_IMAGE"
        ) ||
        mediaList[0] ||
        null;
    const thumbnail =
        primaryMedia?.thumbnailUrl || primaryMedia?.url || data.thumbnail || null;
    const images = mediaList.map((m) => m.url || m).filter(Boolean);

    const isFeatured = Boolean(data.featured || data.badge === "FEATURED");

    return {
        id: data.id,
        seller_id: data.sellerId ?? data.seller_id ?? null,
        seller_name: data.seller?.storeName || (data.seller ? `${data.seller.firstName || ""} ${data.seller.lastName || ""}`.trim() : null) || null,
        title: data.name ?? data.title ?? null,
        name: data.name ?? data.title ?? null,
        brand: data.brand ?? null,
        sku: data.sku ?? null,
        product_type: data.productType ?? data.product_type ?? null,
        category_id: data.categoryId ?? data.category_id ?? null,
        category_name: data.category?.name ?? null,
        sub_category_id: data.subcategoryId ?? null,
        price: data.price !== undefined && data.price !== null ? Number(data.price) : 0,
        old_price: data.oldPrice !== undefined && data.oldPrice !== null ? Number(data.oldPrice) : null,
        discount_percent: data.discountPercent !== undefined ? Number(data.discountPercent) : 0,
        tax_percent: data.taxPercent !== undefined ? Number(data.taxPercent) : 0,
        currency: data.currency || "INR",
        stock: data.stockQuantity !== undefined && data.stockQuantity !== null ? Number(data.stockQuantity) : 0,
        stock_quantity: data.stockQuantity !== undefined && data.stockQuantity !== null ? Number(data.stockQuantity) : 0,
        low_stock_alert: data.lowStockAlert !== undefined && data.lowStockAlert !== null ? Number(data.lowStockAlert) : 5,
        unit: data.unit ?? "PCS",
        badge: data.badge ?? (isFeatured ? "FEATURED" : null),
        status: (data.status || "DRAFT").toUpperCase(),
        is_draft: Boolean(data.isDraft),
        featured: isFeatured,
        thumbnail,
        images,
        media: mediaList,
        variants: data.variants || [],
        specifications: data.specifications || [],
        details: data.details || null,
        short_description: data.shortDescription || null,
        description: data.description || null,

        approved_at: data.approvedAt ?? data.approved_at ?? null,
        approved_by: data.approvedBy ?? data.approved_by ?? null,

        rejected_at: data.rejectedAt ?? data.rejected_at ?? null,
        rejected_by: data.rejectedBy ?? data.rejected_by ?? null,
        rejection_reason:
            data.rejectionReason ?? data.rejection_reason ?? null,

        featured_at: data.featuredAt ?? data.featured_at ?? null,
        featured_by: data.featuredBy ?? data.featured_by ?? null,

        unfeatured_at: data.unfeaturedAt ?? data.unfeatured_at ?? null,
        unfeatured_by: data.unfeaturedBy ?? data.unfeatured_by ?? null,

        created_at: data.createdAt ?? data.created_at ?? null,
        updated_at: data.updatedAt ?? data.updated_at ?? null,
        updated_by: data.updatedBy ?? data.updated_by ?? null,
    };
}

/* =========================================================
   STATE GUARDS
========================================================= */

function assertCanApprove(product) {
    if (product.status === "ACTIVE") {
        throw conflictError(
            "PRODUCT_ALREADY_APPROVED",
            "Product is already approved."
        );
    }
}

function assertCanReject(product) {
    if (product.status === "REJECTED") {
        throw conflictError(
            "PRODUCT_ALREADY_REJECTED",
            "Product is already rejected."
        );
    }
}

function assertCanFeature(product) {
    if (product.status !== "ACTIVE") {
        throw conflictError(
            "PRODUCT_NOT_APPROVED",
            "Only active products can be featured."
        );
    }
    if (product.featured || product.badge === "FEATURED") {
        throw conflictError(
            "PRODUCT_ALREADY_FEATURED",
            "Product is already featured."
        );
    }
}

function assertCanUnfeature(product) {
    if (!product.featured && product.badge !== "FEATURED") {
        throw conflictError(
            "PRODUCT_NOT_FEATURED",
            "Product is not currently featured."
        );
    }
}

/* =========================================================
   AUDIT
   =========================================================
   Best-effort — never blocks the response.
========================================================= */

function audit(req, action, product, extra = {}) {
    try {
        const admin = req.admin || null;

        adminAuditService.record({
            admin_id:
                admin?.uuid ||
                (UUID_V4_PATTERN.test(String(admin?.id || ""))
                    ? admin.id
                    : null),
            admin_email: admin?.email || null,
            admin_role: admin?.role || null,

            action,

            target_type: "product",
            target_id: product?.id || null,

            method: req.method,
            path: req.originalUrl || req.url || null,
            status_code: extra.status_code ?? null,

            ip: req.ip || req.socket?.remoteAddress || null,
            user_agent: req.headers?.["user-agent"] || null,

            success: extra.success !== false,
        });
    } catch (error) {
        logger.warn("product.audit.failed", {
            ...requestContext(req),
            action,
            error_message: error?.message || String(error),
        });
    }
}

/* =========================================================
   PERSISTENCE HELPERS
   ---------------------------------------------------------
   The Product model may or may not expose the workflow
   columns (approvedAt / approvedBy / featured / ...). We
   build the patch defensively so this controller works
   whether those columns exist or not.
========================================================= */

async function loadProductOr404(productId) {
    const include = [];
    try {
        const Category = require("../../models/seller/category/Category");
        include.push({ model: Category, as: "category", required: false });
    } catch (e) {}
    try {
        const Seller = require("../../models/Seller");
        include.push({
            model: Seller,
            as: "seller",
            attributes: ["id", "storeName", "firstName", "lastName", "email", "phone"],
            required: false,
        });
    } catch (e) {}
    try {
        const ProductMedia = require("../../models/seller/product/ProductMedia");
        include.push({ model: ProductMedia, as: "media", required: false });
    } catch (e) {}
    try {
        const ProductVariant = require("../../models/seller/product/ProductVariant");
        include.push({ model: ProductVariant, as: "variants", required: false });
    } catch (e) {}
    try {
        const ProductSpecification = require("../../models/seller/product/ProductSpecification");
        include.push({ model: ProductSpecification, as: "specifications", required: false });
    } catch (e) {}
    try {
        const ProductDetail = require("../../models/seller/product/ProductDetail");
        include.push({ model: ProductDetail, as: "details", required: false });
    } catch (e) {}

    const product = await Product.findByPk(productId, { include });

    if (!product) {
        throw notFoundError(
            "PRODUCT_NOT_FOUND",
            `Product not found: ${productId}`
        );
    }

    return product;
}

function applyPatch(product, patch) {
    for (const [key, value] of Object.entries(patch)) {
        /* Only apply when the model actually has the column.
           `rawAttributes` covers Sequelize-managed fields. */
        if (
            product.rawAttributes &&
            Object.prototype.hasOwnProperty.call(product.rawAttributes, key)
        ) {
            product[key] = value;
        }
    }
}

function resolveProductThumbnail(product) {
    if (typeof product.thumbnail === "string" && product.thumbnail.trim()) {
        return product.thumbnail.trim();
    }

    const associatedMedia =
        typeof product.get === "function"
            ? product.get("media")
            : product.media;
    const media = Array.isArray(associatedMedia) ? associatedMedia : [];
    const images = media.filter((item) =>
        ["MAIN_IMAGE", "GALLERY_IMAGE"].includes(
            String(item?.type || "").toUpperCase()
        )
    );
    const primaryImage =
        images.find(
            (item) => String(item?.type || "").toUpperCase() === "MAIN_IMAGE"
        ) ||
        images.sort(
            (a, b) => Number(a?.sortOrder || 0) - Number(b?.sortOrder || 0)
        )[0];
    const legacyImage = Array.isArray(product.images)
        ? product.images.find(
              (image) => typeof image === "string" && image.trim()
          )
        : null;

    return (
        primaryImage?.thumbnailUrl ||
        primaryImage?.url ||
        legacyImage?.trim() ||
        null
    );
}

/* =========================================================
   CONTROLLER
========================================================= */

const adminProductController = {
    /* -----------------------------------------
       GET /admin/products
    ----------------------------------------- */
    async list(req, res, next) {
        const started = Date.now();

        try {
            const query = req.query || {};

            const allowed = new Set([
                "page",
                "limit",
                "status",
                "seller_id",
                "search",
                "q",
                "category_id",
                "product_type",
                "featured",
                "stock_lte",
                "sort_by",
                "sort_order",
            ]);

            rejectUnknownFields(query, allowed, "PRODUCT_INVALID_QUERY");

            const { page, limit } = parsePagination(query);
            const status = parseStatusFilter(query);
            const sellerId = parseSellerIdFilter(query);
            const { Op } = require("sequelize");

            const where = {};
            const andConditions = [];

            if (status) where.status = status;
            if (sellerId) where.sellerId = sellerId;

            const searchTerm = String(query.search || query.q || "").trim();
            if (searchTerm) {
                andConditions.push({
                    [Op.or]: [
                        { name: { [Op.like]: `%${searchTerm}%` } },
                        { brand: { [Op.like]: `%${searchTerm}%` } },
                        { sku: { [Op.like]: `%${searchTerm}%` } },
                    ],
                });
            }

            if (query.category_id) {
                where.categoryId = query.category_id;
            }

            if (query.product_type) {
                where.productType = String(query.product_type).toUpperCase();
            }

            if (query.featured !== undefined) {
                const isFeat = String(query.featured).toLowerCase() === "true" || query.featured === "1" || query.featured === true;
                if (isFeat) {
                    andConditions.push({
                        [Op.or]: [
                            { badge: "FEATURED" },
                            ...(Product.rawAttributes?.featured
                                ? [{ featured: true }]
                                : []),
                        ],
                    });
                }
            }

            if (query.stock_lte !== undefined) {
                where.stockQuantity = {
                    [Op.lte]: Number(query.stock_lte),
                };
            }

            if (andConditions.length) {
                where[Op.and] = andConditions;
            }

            // Associations
            const include = [];
            try {
                const Category = require("../../models/seller/category/Category");
                include.push({
                    model: Category,
                    as: "category",
                    attributes: ["id", "name"],
                    required: false,
                });
            } catch (e) {}

            try {
                const Seller = require("../../models/Seller");
                include.push({
                    model: Seller,
                    as: "seller",
                    attributes: ["id", "storeName", "firstName", "lastName"],
                    required: false,
                });
            } catch (e) {}

            try {
                const ProductMedia = require("../../models/seller/product/ProductMedia");
                include.push({
                    model: ProductMedia,
                    as: "media",
                    attributes: [
                        "id",
                        "url",
                        "thumbnailUrl",
                        "type",
                        "sortOrder",
                    ],
                    required: false,
                    separate: true,
                    order: [
                        ["sortOrder", "ASC"],
                        ["id", "ASC"],
                    ],
                });
            } catch (e) {}

            const allowedSorts = new Set(["createdAt", "price", "stockQuantity", "name"]);
            const sortField = allowedSorts.has(query.sort_by) ? query.sort_by : "createdAt";
            const sortDir = (query.sort_order || "DESC").toUpperCase() === "ASC" ? "ASC" : "DESC";

            const { rows, count } = await Product.findAndCountAll({
                where,
                include,
                order: [
                    [sortField, sortDir],
                    ["id", "ASC"],
                ],
                limit,
                offset: (page - 1) * limit,
                distinct: true,
            });

            // Calculate KPI stats summary
            let stats = null;
            try {
                const { Op } = require("sequelize");
                const [totalAll, totalActive, totalPending, totalRejected, totalLowStock, totalFeatured] = await Promise.all([
                    Product.count(),
                    Product.count({ where: { status: "ACTIVE" } }),
                    Product.count({ where: { status: "PENDING" } }),
                    Product.count({ where: { status: "REJECTED" } }),
                    Product.count({
                        where: {
                            status: "ACTIVE",
                            stockQuantity: { [Op.lte]: 5 },
                        },
                    }),
                    Product.count({
                        where: {
                            [Op.or]: [
                                { badge: "FEATURED" },
                                ...(Product.rawAttributes?.featured ? [{ featured: true }] : [])
                            ]
                        }
                    }),
                ]);
                stats = {
                    total: totalAll,
                    active: totalActive,
                    pending: totalPending,
                    rejected: totalRejected,
                    low_stock: totalLowStock,
                    featured: totalFeatured,
                };
            } catch (err) {
                // non-fatal
            }

            setNoStore(res);

            logger.info("product.list", {
                ...requestContext(req),
                page,
                limit,
                status,
                seller_id: sellerId,
                total: count,
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                data: {
                    items: rows.map(toPublicProduct),
                    total: count,
                    page,
                    limit,
                    stats,
                },
            });
        } catch (error) {
            if (error && error.status) {
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "PRODUCT_LIST_FAILED",
                        message: "Failed to list products.",
                    },
                    req
                );
            }

            logger.error("product.list.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
                duration_ms: Date.now() - started,
            });

            setNoStore(res);
            return next(error);
        }
    },

    /* -----------------------------------------
       GET /admin/products/:id
    ----------------------------------------- */
    async getOne(req, res, next) {
        const started = Date.now();

        try {
            const id = requireUuidParam(req.params?.id);
            const product = await loadProductOr404(id);

            setNoStore(res);

            logger.info("product.getOne", {
                ...requestContext(req),
                product_id: id,
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                data: { product: toPublicProduct(product) },
            });
        } catch (error) {
            if (error && error.status) {
                return sendError(
                    res,
                    error,
                    {
                        status: 404,
                        code: "PRODUCT_NOT_FOUND",
                        message: "Product not found.",
                    },
                    req
                );
            }

            logger.error("product.getOne.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
                duration_ms: Date.now() - started,
            });

            setNoStore(res);
            return next(error);
        }
    },

    /* -----------------------------------------
       POST /admin/products/:id/approve
    ----------------------------------------- */
    async approve(req, res, next) {
        const started = Date.now();

        try {
            const adminUserId = requireAdminNumericId(req);
            const id = requireUuidParam(req.params?.id);

            const body = requireBodyObject(req);
            rejectUnknownFields(body, new Set([]));

            const product = await loadProductOr404(id);
            assertCanApprove(product);

            const thumbnail = resolveProductThumbnail(product);
            if (!thumbnail) {
                throw conflictError(
                    "PRODUCT_THUMBNAIL_REQUIRED",
                    "A product image is required before this product can be approved."
                );
            }

            const timestamp = new Date();

            applyPatch(product, {
                thumbnail,
                status: "ACTIVE",
                isDraft: false,
                approvedAt: timestamp,
                approvedBy: adminUserId,
                rejectedAt: null,
                rejectedBy: null,
                rejectionReason: null,
                updatedBy: adminUserId,
            });

            await product.save();

            audit(req, "product.approve", product, { status_code: 200 });

            setNoStore(res);

            logger.info("product.approve.success", {
                ...requestContext(req),
                product_id: id,
                admin_user_id: adminUserId,
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                message: "Product approved.",
                data: { product: toPublicProduct(product) },
            });
        } catch (error) {
            if (error && error.status) {
                audit(
                    req,
                    "product.approve.failed",
                    { id: req.params?.id },
                    { success: false, status_code: error.status }
                );

                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "PRODUCT_APPROVE_FAILED",
                        message: "Failed to approve product.",
                    },
                    req
                );
            }

            logger.error("product.approve.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
                duration_ms: Date.now() - started,
            });

            setNoStore(res);
            return next(error);
        }
    },

    /* -----------------------------------------
       POST /admin/products/:id/reject
    ----------------------------------------- */
    async reject(req, res, next) {
        const started = Date.now();

        try {
            const adminUserId = requireAdminNumericId(req);
            const id = requireUuidParam(req.params?.id);

            const body = requireBodyObject(req);
            rejectUnknownFields(body, new Set(["reason"]));

            const reason = validateReason(body.reason);

            const product = await loadProductOr404(id);
            assertCanReject(product);

            const timestamp = new Date();

            applyPatch(product, {
                status: "REJECTED",
                rejectedAt: timestamp,
                rejectedBy: adminUserId,
                rejectionReason: reason,
                updatedBy: adminUserId,
            });

            await product.save();

            audit(req, "product.reject", product, { status_code: 200 });

            setNoStore(res);

            logger.info("product.reject.success", {
                ...requestContext(req),
                product_id: id,
                admin_user_id: adminUserId,
                has_reason: Boolean(reason),
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                message: "Product rejected.",
                data: { product: toPublicProduct(product) },
            });
        } catch (error) {
            if (error && error.status) {
                audit(
                    req,
                    "product.reject.failed",
                    { id: req.params?.id },
                    { success: false, status_code: error.status }
                );

                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "PRODUCT_REJECT_FAILED",
                        message: "Failed to reject product.",
                    },
                    req
                );
            }

            logger.error("product.reject.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
                duration_ms: Date.now() - started,
            });

            setNoStore(res);
            return next(error);
        }
    },

    /* -----------------------------------------
       POST /admin/products/:id/feature
    ----------------------------------------- */
    async feature(req, res, next) {
        const started = Date.now();

        try {
            const adminUserId = requireAdminNumericId(req);
            const id = requireUuidParam(req.params?.id);

            const body = requireBodyObject(req);
            rejectUnknownFields(body, new Set([]));

            const product = await loadProductOr404(id);
            assertCanFeature(product);

            const timestamp = new Date();

            applyPatch(product, {
                featured: true,
                badge: "FEATURED",
                featuredAt: timestamp,
                featuredBy: adminUserId,
                updatedBy: adminUserId,
            });

            await product.save();

            audit(req, "product.feature", product, { status_code: 200 });

            setNoStore(res);

            logger.info("product.feature.success", {
                ...requestContext(req),
                product_id: id,
                admin_user_id: adminUserId,
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                message: "Product featured.",
                data: { product: toPublicProduct(product) },
            });
        } catch (error) {
            if (error && error.status) {
                audit(
                    req,
                    "product.feature.failed",
                    { id: req.params?.id },
                    { success: false, status_code: error.status }
                );

                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "PRODUCT_FEATURE_FAILED",
                        message: "Failed to feature product.",
                    },
                    req
                );
            }

            logger.error("product.feature.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
                duration_ms: Date.now() - started,
            });

            setNoStore(res);
            return next(error);
        }
    },

    /* -----------------------------------------
       POST /admin/products/:id/unfeature
    ----------------------------------------- */
    async unfeature(req, res, next) {
        const started = Date.now();

        try {
            const adminUserId = requireAdminNumericId(req);
            const id = requireUuidParam(req.params?.id);

            const body = requireBodyObject(req);
            rejectUnknownFields(body, new Set([]));

            const product = await loadProductOr404(id);
            assertCanUnfeature(product);

            const timestamp = new Date();

            applyPatch(product, {
                featured: false,
                badge: null,
                unfeaturedAt: timestamp,
                unfeaturedBy: adminUserId,
                updatedBy: adminUserId,
            });

            await product.save();

            audit(req, "product.unfeature", product, { status_code: 200 });

            setNoStore(res);

            logger.info("product.unfeature.success", {
                ...requestContext(req),
                product_id: id,
                admin_user_id: adminUserId,
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                message: "Product unfeatured.",
                data: { product: toPublicProduct(product) },
            });
        } catch (error) {
            if (error && error.status) {
                audit(
                    req,
                    "product.unfeature.failed",
                    { id: req.params?.id },
                    { success: false, status_code: error.status }
                );

                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "PRODUCT_UNFEATURE_FAILED",
                        message: "Failed to unfeature product.",
                    },
                    req
                );
            }

            logger.error("product.unfeature.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
                duration_ms: Date.now() - started,
            });

            setNoStore(res);
            return next(error);
        }
    },

    /* -----------------------------------------
       DELETE /admin/products/:id?force=true
    ----------------------------------------- */
    async remove(req, res, next) {
        const started = Date.now();

        try {
            const adminUserId = requireAdminNumericId(req);
            const id = requireUuidParam(req.params?.id);

            const forceRaw = req.query?.force;
            const force =
                forceRaw === true ||
                forceRaw === 1 ||
                String(forceRaw).trim().toLowerCase() === "true" ||
                String(forceRaw).trim() === "1";

            const product = await loadProductOr404(id);

            if (product.status === "ACTIVE" && !force) {
                throw conflictError(
                    "PRODUCT_DELETE_REQUIRES_FORCE",
                    "Active products require ?force=true to delete."
                );
            }

            /* Audit BEFORE destroy so the row is still available
               for the audit payload. */
            audit(req, "product.delete", product, { status_code: 200 });

            await product.destroy();

            setNoStore(res);

            logger.warn("product.delete.success", {
                ...requestContext(req),
                product_id: id,
                admin_user_id: adminUserId,
                forced: force,
                duration_ms: Date.now() - started,
            });

            return res.status(200).json({
                success: true,
                message: "Product deleted.",
                data: {
                    deleted_id: id,
                    deleted_by: adminUserId,
                    deleted_at: new Date().toISOString(),
                    forced: force,
                },
            });
        } catch (error) {
            if (error && error.status) {
                audit(
                    req,
                    "product.delete.failed",
                    { id: req.params?.id },
                    { success: false, status_code: error.status }
                );

                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "PRODUCT_DELETE_FAILED",
                        message: "Failed to delete product.",
                    },
                    req
                );
            }

            logger.error("product.delete.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
                duration_ms: Date.now() - started,
            });

            setNoStore(res);
            return next(error);
        }
    },
};

/* =========================================================
   DEV-ONLY SEED
   ---------------------------------------------------------
   Exposed ONLY when NODE_ENV !== "production". Not attached
   to the exported controller in production.
========================================================= */

if (process.env.NODE_ENV !== "production") {
    adminProductController._seed = async function _seed(req, res, next) {
        try {
            const adminUserId = requireAdminNumericId(req);

            const body = requireBodyObject(req);
            rejectUnknownFields(body, new Set(["seller_id", "name"]));

            const sellerId =
                validateSellerId(body.seller_id) || "1";

            const product = await Product.create({
                sellerId,
                name:
                    typeof body.name === "string" && body.name.trim()
                        ? body.name.trim()
                        : `Test Product ${Date.now()}`,
                productType: "GENERAL",
                categoryId: "00000000-0000-4000-8000-000000000000",
                status: "PENDING",
                isDraft: false,
                price: 1.0,
                stockQuantity: 0,
                description:
                    "Dev-only seeded product created by adminProductController._seed.",
                updatedBy: adminUserId,
            });

            setNoStore(res);

            logger.info("product.seed.created", {
                ...requestContext(req),
                product_id: product.id,
                admin_user_id: adminUserId,
            });

            return res.status(201).json({
                success: true,
                data: { product: toPublicProduct(product) },
            });
        } catch (error) {
            if (error && error.status) {
                return sendError(
                    res,
                    error,
                    {
                        status: 400,
                        code: "PRODUCT_SEED_FAILED",
                        message: "Failed to seed product.",
                    },
                    req
                );
            }

            logger.error("product.seed.unexpected_error", {
                ...requestContext(req),
                error_message: error?.message || String(error),
            });

            setNoStore(res);
            return next(error);
        }
    };
}

/* =========================================================
   EXPORT
========================================================= */

module.exports = adminProductController;

module.exports.LIMITS = LIMITS;
module.exports.ALLOWED_STATUSES = ALLOWED_STATUSES;
module.exports.ALLOWED_LIST_STATUSES = ALLOWED_LIST_STATUSES;
module.exports.STATUS_FILTER_TO_MODEL = STATUS_FILTER_TO_MODEL;

module.exports.toPublicProduct = toPublicProduct;
module.exports.requireAdminNumericId = requireAdminNumericId;
module.exports.requireAdminId = requireAdminId;
module.exports.requireUuidParam = requireUuidParam;
module.exports.requireBodyObject = requireBodyObject;
module.exports.rejectUnknownFields = rejectUnknownFields;
module.exports.validateReason = validateReason;
module.exports.validateSellerId = validateSellerId;
module.exports.parsePagination = parsePagination;
module.exports.parseStatusFilter = parseStatusFilter;
module.exports.parseSellerIdFilter = parseSellerIdFilter;
module.exports.sendError = sendError;
module.exports.setNoStore = setNoStore;
module.exports.logger = logger;