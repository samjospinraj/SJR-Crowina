/* =========================================================
   SJR CROWNIA
   SELLER WHATSAPP OTP SERVICE
========================================================= */

/**
 * Send Seller OTP through WhatsApp.
 *
 * Development version:
 * OTP is printed in the backend console.
 *
 * Production:
 * Replace the development section with:
 * - Meta WhatsApp Cloud API
 * - Twilio WhatsApp
 * - MSG91 WhatsApp
 * - Another approved WhatsApp provider
 */
const sendSellerOtpWhatsapp = async ({ phone, otp }) => {

    /* =====================================================
       VALIDATION
    ===================================================== */

    if (!phone) {

        throw new Error("WhatsApp phone number is required.");

    }

    if (!otp) {

        throw new Error("WhatsApp OTP is required.");

    }


    /* =====================================================
       NORMALIZE PHONE
    ===================================================== */

    const normalizedPhone = String(phone).replace(/\D/g, "");

    if (!/^[6-9][0-9]{9}$/.test(normalizedPhone)) {

        throw new Error("Invalid Indian WhatsApp phone number.");

    }


    /* =====================================================
       DEVELOPMENT MODE
    ===================================================== */

    if (process.env.NODE_ENV === "development") {

        console.log("=================================================");
        console.log("🟢 SJR CROWNIA SELLER WHATSAPP OTP");
        console.log(`📱 Phone: ${normalizedPhone}`);
        console.log(`🔐 OTP: ${otp}`);
        console.log("⏱️ Valid for 5 minutes");
        console.log("=================================================");

        return {

            success: true,

            development: true,

            phone: normalizedPhone,

        };

    }


    /* =====================================================
       PRODUCTION WHATSAPP API

       Example:

       const response = await axios.post(
           process.env.WHATSAPP_API_URL,
           {
               to: normalizedPhone,
               message: `Your SJR CROWNIA seller OTP is ${otp}`,
           },
           {
               headers: {
                   Authorization: `Bearer ${process.env.WHATSAPP_API_TOKEN}`,
               },
           }
       );
    ===================================================== */

    throw new Error("WhatsApp OTP service is not configured for production.");

};


/* =========================================================
   EXPORT
========================================================= */

module.exports = sendSellerOtpWhatsapp;
