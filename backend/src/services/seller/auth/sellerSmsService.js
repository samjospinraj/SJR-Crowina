const env = require("../../../config/env");


/* =========================================================
   SJR CROWNIA
   SELLER SMS SERVICE

   Purpose:
   - Send seller registration OTP through SMS
   - Currently development/mock implementation
   - Replace the sendSms() function when SMS provider
     is integrated

   Supported providers can include:
   - Twilio
   - MSG91
   - AWS SNS
   - 2Factor
========================================================= */


/* =========================================================
   SEND SMS OTP
========================================================= */

const sendSellerOtpSms = async ({ phone, otp }) => {

    /* =====================================================
       VALIDATE PHONE
    ===================================================== */

    if (!phone) {

        throw new Error("Recipient phone number is required.");

    }


    /* =====================================================
       NORMALIZE PHONE
    ===================================================== */

    const normalizedPhone = String(phone).replace(/\D/g, "");


    /* =====================================================
       VALIDATE INDIAN MOBILE NUMBER
    ===================================================== */

    if (!/^[6-9][0-9]{9}$/.test(normalizedPhone)) {

        throw new Error("Invalid Indian mobile number.");

    }


    /* =====================================================
       VALIDATE OTP
    ===================================================== */

    if (!otp) {

        throw new Error("OTP is required.");

    }

    const normalizedOtp = String(otp).trim();

    if (!/^[0-9]{6}$/.test(normalizedOtp)) {

        throw new Error("OTP must contain exactly 6 digits.");

    }


    /* =====================================================
       DEVELOPMENT MODE
    ===================================================== */

    if (env.nodeEnv === "development") {

        console.log("==========================================");
        console.log("📱 SJR CROWNIA SELLER SMS OTP");
        console.log(`Phone: ${normalizedPhone}`);
        console.log(`OTP: ${normalizedOtp}`);
        console.log(`Expires: ${env.otp.expiryMinutes} minutes`);
        console.log("==========================================");

        return {

            success: true,

            development: true,

            phone: normalizedPhone,

        };

    }


    /* =====================================================
       PRODUCTION SMS

       IMPORTANT:
       Do not put SMS provider API keys here directly.

       Example:

       await smsProvider.send({
           to: normalizedPhone,
           message: `Your SJR CROWNIA verification OTP is ${normalizedOtp}`
       });
    ===================================================== */

    throw new Error("SMS service is not configured for production.");

};


/* =========================================================
   EXPORT
========================================================= */

module.exports = {

    sendSellerOtpSms,

};