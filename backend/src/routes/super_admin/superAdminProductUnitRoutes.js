"use strict";

const express = require("express");
const authenticateSuperAdminJWT = require(
  "../../middleware/super_admin/authenticateSuperAdminJWT"
);
const requireSuperAdminRole = require(
  "../../validators/super_admin/auth/requireSuperAdminRole"
);
const productUnitRoutes = require("../seller/product/productUnitRoutes");

const router = express.Router();

router.use(authenticateSuperAdminJWT);
router.use(requireSuperAdminRole());
router.use("/product-units", productUnitRoutes);

module.exports = router;
