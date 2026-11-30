"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER VALIDATORS — BARREL EXPORT
   FILE: src/validators/seller/index.js
========================================================= */

/* ── Existing validators ── */
const sellerLoginValidator            = require("./sellerLoginValidator");
const sellerLoginOtpValidator         = require("./sellerLoginOtpValidator");
const sellerLoginResendValidator      = require("./sellerLoginResendValidator");
const sellerOtpValidator             = require("./sellerOtpValidator");
const sellerRegisterValidator         = require("./sellerRegisterValidator");

/* ── Password reset validators (new) ── */
const sellerPasswordResetRequestValidator      = require("./sellerPasswordResetRequestValidator");
const sellerPasswordResetResendValidator       = require("./sellerPasswordResetResendValidator");
const sellerPasswordResetVerifyTokenValidator  = require("./sellerPasswordResetVerifyTokenValidator");
const sellerPasswordResetVerifyOtpValidator    = require("./sellerPasswordResetVerifyOtpValidator");
const sellerPasswordResetConfirmValidator      = require("./sellerPasswordResetConfirmValidator");
const sellerPasswordResetCancelValidator       = require("./sellerPasswordResetCancelValidator");

module.exports = {
    /* existing */
    sellerLoginValidator,
    sellerLoginOtpValidator,
    sellerLoginResendValidator,
    sellerOtpValidator,
    sellerRegisterValidator,

    /* password reset */
    sellerPasswordResetRequestValidator,
    sellerPasswordResetResendValidator,
    sellerPasswordResetVerifyTokenValidator,
    sellerPasswordResetVerifyOtpValidator,
    sellerPasswordResetConfirmValidator,
    sellerPasswordResetCancelValidator,
};