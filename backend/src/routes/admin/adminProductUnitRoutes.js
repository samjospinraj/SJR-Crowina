"use strict";

const express = require("express");
const requireAdminRole = require("../../validators/admin/auth/requireAdminRole");
const productUnitRoutes = require("../seller/product/productUnitRoutes");

const router = express.Router();

router.use("/product-units", requireAdminRole("admin", "super_admin"), productUnitRoutes);

module.exports = router;
