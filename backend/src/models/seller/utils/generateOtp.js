const crypto = require("crypto");


/* =========================================================
   SJR CROWNIA
   OTP GENERATOR
========================================================= */

/**
 * Generate a secure 6-digit OTP.
 * Example: 483921
 */
const generateOtp = () => {

    const otp = crypto.randomInt(100000, 1000000);

    return String(otp);

};


/* =========================================================
   EXPORT
========================================================= */

module.exports = generateOtp;
