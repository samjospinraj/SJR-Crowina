"use strict";

/* =========================================================
   SJR CROWNIA
   OTP GENERATOR UTILITY

   Uses crypto.randomInt (CSPRNG) instead of Math.random(),
   which is not safe for security-sensitive values like OTPs.
========================================================= */

const crypto = require("crypto");

const generateOtp = () => {
    // Returns a uniformly distributed 6-digit numeric string,
    // e.g. "004821" (leading zeros preserved).
    return String(crypto.randomInt(0, 1000000)).padStart(6, "0");
};

module.exports = {
    generateOtp,
};