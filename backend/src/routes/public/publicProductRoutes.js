"use strict";

const express = require("express");
const controller = require("../../controllers/public/publicProductController");

const router = express.Router();

router.get("/", controller.list);
router.get("/:productId", controller.getOne);

module.exports = router;
