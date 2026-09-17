const jwt = require("jsonwebtoken");

const env = require("../config/env");


/* =========================================================
   SJR CROWNIA
   SELLER JWT TOKEN UTILITY
========================================================= */


/* =========================================================
   GENERATE SELLER TOKEN
========================================================= */

const generateSellerToken = (seller) => {

    if (!seller) {

        throw new Error("Seller data is required to generate authentication token.");

    }

    if (!seller.id) {

        throw new Error("Seller ID is required to generate authentication token.");

    }

    if (!seller.email) {

        throw new Error("Seller email is required to generate authentication token.");

    }


    /* =====================================================
       FORCE SELLER ROLE

       Do not trust a role coming from frontend.
    ===================================================== */

    const role = seller.role === "seller" ? "seller" : null;

    if (!role) {

        throw new Error("Invalid seller role.");

    }


    /* =====================================================
       JWT PAYLOAD
    ===================================================== */

    const payload = {

        id: seller.id,

        role,

        email: String(seller.email).trim().toLowerCase(),

    };


    /* =====================================================
       GENERATE TOKEN
    ===================================================== */

    return jwt.sign(

        payload,

        env.jwtSecret,

        {
            expiresIn: "1d",

            issuer: "sjr-crownia",

            subject: String(seller.id),
        }

    );

};


/* =========================================================
   VERIFY SELLER TOKEN
========================================================= */

const verifySellerToken = (token) => {

    if (!token) {

        throw new Error("Seller authentication token is required.");

    }

    try {

        const decoded = jwt.verify(token, env.jwtSecret, {

            issuer: "sjr-crownia",

        });


        if (decoded.role !== "seller") {

            throw new Error("Invalid seller token role.");

        }


        return decoded;

    } catch (error) {

        if (error.message === "Invalid seller token role.") {

            throw error;

        }

        throw new Error("Invalid or expired seller authentication token.");

    }

};


/* =========================================================
   EXPORT
========================================================= */

module.exports = {

    generateSellerToken,

    verifySellerToken,

};
