"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN DASHBOARD STATS PROVIDER

   FILE:
   src/bootstrap/adminDashboardStatsProvider.js
========================================================= */

const { Op } = require("sequelize");

const dashboardController = require(
    "../controllers/admin/adminDashboardController"
);

/* ---------------------------------------------------------
   ACCESS sequelize so we can resolve models from the SAME
   registry the rest of the app uses. This eliminates the
   "two instances of the model" class of bugs.
--------------------------------------------------------- */

function getSequelize() {
    try {
        // eslint-disable-next-line global-require
        const db = require("../config/db");
        return db?.sequelize || null;
    } catch {
        return null;
    }
}

function findModelByNames(names) {
    const sequelize = getSequelize();
    if (!sequelize?.models) return null;

    /* Exact match first. */
    for (const name of names) {
        if (sequelize.models[name]?.count) return sequelize.models[name];
    }

    /* Case-insensitive fallback. */
    const lowerNames = names.map((n) => n.toLowerCase());
    for (const [key, model] of Object.entries(sequelize.models)) {
        if (lowerNames.includes(key.toLowerCase()) && model?.count) {
            return model;
        }
    }

    return null;
}

function resolveSellerModel() {
    return findModelByNames([
        "Seller",
        "Sellers",
        "seller",
    ]);
}

function resolveProductModel() {
    return findModelByNames([
        "Product",
        "Products",
        "product",
    ]);
}

function resolveOrderModel() {
    return findModelByNames([
        "Order",
        "Orders",
        "order",
    ]);
}

/* =========================================================
   SCHEMA DETECTION
========================================================= */

function hasColumn(model, column) {
    return Boolean(
        model?.rawAttributes &&
            Object.prototype.hasOwnProperty.call(model.rawAttributes, column)
    );
}

function columnTypeName(model, column) {
    try {
        const attr = model?.rawAttributes?.[column];
        if (!attr || !attr.type) return "unknown";
        const key = attr.type.key || attr.type.constructor?.name || "";
        return String(key).toLowerCase();
    } catch {
        return "unknown";
    }
}

function truthyPredicate(model, column) {
    const type = columnTypeName(model, column);
    if (type.includes("bool")) return { [column]: true };
    return { [column]: { [Op.eq]: 1 } };
}

/* =========================================================
   REGISTRATION
========================================================= */

let registered = false;

function registerAdminDashboardStats() {
    if (registered) return true;

    const Seller = resolveSellerModel();
    const Product = resolveProductModel();
    const Order = resolveOrderModel();

    /* ---------------------------------------------------
       FAIL LOUDLY: if we can't resolve the two primary
       models, return false so the boot process can report
       the failure instead of silently serving zeros.
    --------------------------------------------------- */
    if (!Seller) {
        // eslint-disable-next-line no-console
        console.error(
            "[adminDashboardStatsProvider] ❌ Seller model not found in " +
                "sequelize.models. Available: " +
                Object.keys(getSequelize()?.models || {}).join(", ")
        );
        return false;
    }

    if (!Product) {
        // eslint-disable-next-line no-console
        console.error(
            "[adminDashboardStatsProvider] ❌ Product model not found in " +
                "sequelize.models. Available: " +
                Object.keys(getSequelize()?.models || {}).join(", ")
        );
        return false;
    }

    /* ---------- schema detection ---------- */

    const sellerHasApprovedAt = hasColumn(Seller, "approvedAt");
    const sellerHasRejectedAt = hasColumn(Seller, "rejectedAt");
    const sellerHasStatus = hasColumn(Seller, "status");

    const productHasStatus = hasColumn(Product, "status");
    const productHasFeatured = hasColumn(Product, "featured");

    const orderHasStatus = hasColumn(Order, "status");
    const orderHasTotalAmount = hasColumn(Order, "totalAmount");
    const orderHasCreatedAt = hasColumn(Order, "createdAt");

    /* ---------- provider ---------- */

    dashboardController.__setStatsProvider(async () => {
        /* ============ SELLERS ============ */
        let sellerTotal = 0;
        let sellerPending = 0;
        let sellerApproved = 0;
        let sellerRejected = 0;
        let sellerSuspended = 0;

        try {
            sellerTotal = await Seller.count();

            if (sellerHasStatus) {
                sellerSuspended = await Seller.count({
                    where: { status: "suspended" },
                });

                if (sellerHasApprovedAt) {
                    const [p, a] = await Promise.all([
                        Seller.count({
                            where: { status: "active", approvedAt: null },
                        }),
                        Seller.count({
                            where: {
                                status: "active",
                                approvedAt: { [Op.ne]: null },
                            },
                        }),
                    ]);
                    sellerPending = p;
                    sellerApproved = a;
                } else {
                    sellerPending = await Seller.count({
                        where: { status: "active" },
                    });
                    sellerApproved = 0;
                }

                if (sellerHasRejectedAt) {
                    sellerRejected = await Seller.count({
                        where: {
                            [Op.or]: [
                                { status: { [Op.in]: ["inactive", "blocked"] } },
                                { rejectedAt: { [Op.ne]: null } },
                            ],
                        },
                    });
                } else {
                    sellerRejected = await Seller.count({
                        where: { status: { [Op.in]: ["inactive", "blocked"] } },
                    });
                }
            } else {
                sellerPending = sellerTotal;
            }
        } catch (err) {
            // eslint-disable-next-line no-console
            console.warn(
                "[adminDashboardStatsProvider] seller counts failed:",
                err?.message || err
            );
        }

        /* ============ PRODUCTS ============ */
        let productTotal = 0;
        let productPending = 0;
        let productApproved = 0;
        let productRejected = 0;
        let productFeatured = 0;

        try {
            productTotal = await Product.count();

            if (productHasStatus) {
                [productPending, productApproved, productRejected] =
                    await Promise.all([
                        Product.count({ where: { status: "PENDING" } }),
                        Product.count({ where: { status: "ACTIVE" } }),
                        Product.count({ where: { status: "REJECTED" } }),
                    ]);
            }

            if (productHasFeatured) {
                const featuredWhere = productHasStatus
                    ? {
                          status: "ACTIVE",
                          ...truthyPredicate(Product, "featured"),
                      }
                    : truthyPredicate(Product, "featured");

                productFeatured = await Product.count({
                    where: featuredWhere,
                });
            }
        } catch (err) {
            // eslint-disable-next-line no-console
            console.warn(
                "[adminDashboardStatsProvider] product counts failed:",
                err?.message || err
            );
        }

        /* ============ ORDERS + REVENUE ============ */
        let orderTotal = 0;
        let orderToday = 0;
        let orderPending = 0;
        let orderCompleted = 0;
        let revenueTotal = 0;
        let revenueToday = 0;

        if (Order) {
            try {
                const startOfToday = new Date();
                startOfToday.setHours(0, 0, 0, 0);

                const tasks = [];

                tasks.push(Order.count().then((v) => (orderTotal = v || 0)));

                if (orderHasCreatedAt) {
                    tasks.push(
                        Order.count({
                            where: { createdAt: { [Op.gte]: startOfToday } },
                        }).then((v) => (orderToday = v || 0))
                    );
                }

                if (orderHasStatus) {
                    tasks.push(
                        Order.count({ where: { status: "pending" } }).then(
                            (v) => (orderPending = v || 0)
                        )
                    );
                    tasks.push(
                        Order.count({ where: { status: "completed" } }).then(
                            (v) => (orderCompleted = v || 0)
                        )
                    );
                }

                if (orderHasTotalAmount) {
                    tasks.push(
                        Order.sum("totalAmount").then(
                            (v) => (revenueTotal = Number(v) || 0)
                        )
                    );

                    if (orderHasCreatedAt) {
                        tasks.push(
                            Order.sum("totalAmount", {
                                where: {
                                    createdAt: { [Op.gte]: startOfToday },
                                },
                            }).then((v) => (revenueToday = Number(v) || 0))
                        );
                    }
                }

                await Promise.all(tasks);
            } catch (err) {
                // eslint-disable-next-line no-console
                console.warn(
                    "[adminDashboardStatsProvider] order counts failed:",
                    err?.message || err
                );
            }
        }

        /* ============ RESULT ============ */
        return {
            sellers: {
                total: sellerTotal,
                pending: sellerPending,
                approved: sellerApproved,
                rejected: sellerRejected,
                suspended: sellerSuspended,
            },
            products: {
                total: productTotal,
                pending: productPending,
                approved: productApproved,
                rejected: productRejected,
                featured: productFeatured,
            },
            orders: {
                total: orderTotal,
                today: orderToday,
                pending: orderPending,
                completed: orderCompleted,
            },
            revenue: {
                total: revenueTotal,
                today: revenueToday,
                currency: "INR",
            },
        };
    });

    registered = true;
    return true;
}

/* =========================================================
   INTROSPECTION
========================================================= */

function isRegistered() {
    return registered;
}

function _resetRegistration() {
    registered = false;
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    registerAdminDashboardStats,
    isRegistered,
    hasColumn,
    columnTypeName,
    truthyPredicate,
    _resetRegistration,
};