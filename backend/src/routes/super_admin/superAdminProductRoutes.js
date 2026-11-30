"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN PRODUCT ROUTES

   FILE:
   src/routes/super_admin/superAdminProductRoutes.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • GET    /products              — READ, super admin
   • GET    /products/:id          — READ, super admin
   • POST   /products/:id/approve  — MOD, super admin
   • POST   /products/:id/reject   — MOD, super admin
   • POST   /products/:id/feature  — MOD, super admin
   • POST   /products/:id/unfeature— MOD, super admin
   • DELETE /products/:id          — DELETE, super admin
========================================================= */

const express = require("express");

const adminProductController = require("../../controllers/admin/adminProductController");
const authenticateSuperAdminJWT = require("../../middleware/super_admin/authenticateSuperAdminJWT");

const {
    requireJsonBody,
    validateProductIdParam,
    validateRejectProductBody,
    validateEmptyBody,
    validateListQuery,
    makeRateLimiter,
} = require("../../middleware/admin/validateAdminProductInput");

const router = express.Router();

/* =========================================================
   RATE LIMITERS
========================================================= */

const moderationRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 120,
    key: "super_admin_product_moderation",
});

const deleteRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 60,
    key: "super_admin_product_delete",
});

const readRateLimiter = makeRateLimiter({
    windowMs: 60 * 1000,
    max: 600,
    key: "super_admin_product_read",
});

const productBodyLimit = express.json({ limit: "32kb" });

function noStore(_req, res, next) {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
    next();
}

/* =========================================================
   AUTHENTICATION
========================================================= */
router.use(authenticateSuperAdminJWT);

/* =========================================================
   ROUTES
========================================================= */

// GET /products
router.get(
    "/",
    noStore,
    readRateLimiter,
    validateListQuery,
    adminProductController.list
);

router.get(
    "/products",
    noStore,
    readRateLimiter,
    validateListQuery,
    adminProductController.list
);

// GET /products/:id
router.get(
    "/:id",
    noStore,
    readRateLimiter,
    validateProductIdParam,
    adminProductController.getOne
);

router.get(
    "/products/:id",
    noStore,
    readRateLimiter,
    validateProductIdParam,
    adminProductController.getOne
);

// POST /products/:id/approve
router.post(
    "/:id/approve",
    noStore,
    productBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    validateProductIdParam,
    validateEmptyBody,
    adminProductController.approve
);

router.post(
    "/products/:id/approve",
    noStore,
    productBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    validateProductIdParam,
    validateEmptyBody,
    adminProductController.approve
);

// POST /products/:id/reject
router.post(
    "/:id/reject",
    noStore,
    productBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    validateProductIdParam,
    validateRejectProductBody,
    adminProductController.reject
);

router.post(
    "/products/:id/reject",
    noStore,
    productBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    validateProductIdParam,
    validateRejectProductBody,
    adminProductController.reject
);

// POST /products/:id/feature
router.post(
    "/:id/feature",
    noStore,
    productBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    validateProductIdParam,
    validateEmptyBody,
    adminProductController.feature
);

router.post(
    "/products/:id/feature",
    noStore,
    productBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    validateProductIdParam,
    validateEmptyBody,
    adminProductController.feature
);

// POST /products/:id/unfeature
router.post(
    "/:id/unfeature",
    noStore,
    productBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    validateProductIdParam,
    validateEmptyBody,
    adminProductController.unfeature
);

router.post(
    "/products/:id/unfeature",
    noStore,
    productBodyLimit,
    requireJsonBody,
    moderationRateLimiter,
    validateProductIdParam,
    validateEmptyBody,
    adminProductController.unfeature
);

// DELETE /products/:id
router.delete(
    "/:id",
    noStore,
    productBodyLimit,
    deleteRateLimiter,
    validateProductIdParam,
    validateEmptyBody,
    adminProductController.remove
);

router.delete(
    "/products/:id",
    noStore,
    productBodyLimit,
    deleteRateLimiter,
    validateProductIdParam,
    validateEmptyBody,
    adminProductController.remove
);

module.exports = router;
