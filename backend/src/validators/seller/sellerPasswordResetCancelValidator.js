"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PASSWORD RESET — CANCEL VALIDATOR
   FILE: src/validators/seller/sellerPasswordResetCancelValidator.js
========================================================= */

const { body } = require("express-validator");

const sellerPasswordResetCancelValidator = [
    body("resetId")
        .exists({ checkFalsy: true })
        .withMessage("Reset ID is required.")
        .bail()
        .trim()
        .isInt({ min: 1 })
        .withMessage("Reset ID must be a positive integer.")
        .bail()
        .toInt(),

    body("reason")
        .optional({ nullable: true, checkFalsy: true })
        .isString()
        .withMessage("Reason must be a string.")
        .bail()
        .trim()
        .isLength({ max: 500 })
        .withMessage("Reason cannot exceed 500 characters."),
];

module.exports = sellerPasswordResetCancelValidator;