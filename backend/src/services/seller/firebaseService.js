"use strict";

/* =========================================================
   SJR CROWNIA
   FIREBASE SELLER AUTH SERVICE

   FILE:
   src/services/seller/firebaseService.js

   PURPOSE:
   ---------------------------------------------------------
   Backend verification of Firebase Phone Authentication.

   FLOW:
   ---------------------------------------------------------

   React
      ↓
   Firebase Phone Authentication
      ↓
   Firebase verifies SMS OTP
      ↓
   Firebase ID Token
      ↓
   Backend verifies ID Token
      ↓
   Backend verifies Phone provider
      ↓
   Backend gets decodedToken.phone_number
      ↓
   Normalize Firebase phone
      ↓
   Normalize Seller DB phone
      ↓
   Compare canonical 10-digit numbers
      ↓
   SUCCESS

   SECURITY:
   ---------------------------------------------------------
   ❌ Backend NEVER receives Firebase SMS OTP.
   ❌ Backend NEVER verifies Firebase SMS OTP directly.
   ❌ Backend NEVER trusts phone number from frontend.
   ❌ Backend NEVER trusts seller phone from request body.
   ❌ Backend does NOT depend on phone_number_verified claim.

   ✅ Firebase verifies the SMS OTP.
   ✅ Backend verifies Firebase ID Token.
   ✅ Backend checks Firebase Phone provider.
   ✅ Backend trusts decodedToken.phone_number only
      after successful Firebase Admin verification.
   ✅ Backend compares canonical Indian phone numbers.
   ✅ Seller phone comes from Seller DB.
========================================================= */


/* =========================================================
   FIREBASE ADMIN CONFIG
========================================================= */

const firebaseAdmin =
    require("../../config/firebaseAdmin");


/* =========================================================
   FIREBASE ADMIN AUTH
========================================================= */

const {
    getAuth,
} = require("firebase-admin/auth");


/* =========================================================
   ERROR CREATOR
========================================================= */

const createFirebaseError = (
    code,
    message,
    statusCode = 401
) => {

    const error =
        new Error(message);

    error.code =
        code;

    error.statusCode =
        statusCode;

    return error;
};


/* =========================================================
   NORMALIZE PHONE DIGITS
=========================================================

   Removes:

   +
   spaces
   -
   ()
   dots
   etc.

   Examples:

   +919791306300
   919791306300
   9791306300
   +91 97913 06300

   all become:

   919791306300
   or
   9791306300

   depending on original format.
========================================================= */

const normalizePhone = (
    phone
) => {

    if (
        phone === null ||
        phone === undefined
    ) {

        return "";
    }


    return String(phone)
        .trim()
        .replace(/\D/g, "");
};


/* =========================================================
   NORMALIZE INDIAN PHONE
=========================================================

   Supported:

   9791306300
   919791306300
   +919791306300
   +91 9791306300
   91-9791306300
   00919791306300

   Returns:

   9791306300

   Returns null if invalid.
========================================================= */

const normalizeIndianPhone = (
    phone
) => {

    let digits =
        normalizePhone(phone);


    if (!digits) {

        return null;
    }


    /* -----------------------------------------------------
       Handle international dialing prefix:

       0091XXXXXXXXXX
    ----------------------------------------------------- */

    if (
        digits.startsWith("0091")
    ) {

        digits =
            digits.substring(4);
    }


    /* -----------------------------------------------------
       Handle India country code:

       91XXXXXXXXXX
    ----------------------------------------------------- */

    if (
        digits.length === 12 &&
        digits.startsWith("91")
    ) {

        const possibleMobile =
            digits.substring(2);


        if (
            /^[6-9]\d{9}$/.test(
                possibleMobile
            )
        ) {

            digits =
                possibleMobile;
        }
    }


    /* -----------------------------------------------------
       Final validation

       Indian mobile:
       10 digits
       starts with 6-9
    ----------------------------------------------------- */

    if (
        !/^[6-9]\d{9}$/.test(
            digits
        )
    ) {

        return null;
    }


    return digits;
};


/* =========================================================
   CONVERT TO FIREBASE INDIAN PHONE FORMAT
=========================================================

   Input:

   9791306300

   Output:

   +919791306300
========================================================= */

const toFirebaseIndianPhone = (
    phone
) => {

    const normalized =
        normalizeIndianPhone(
            phone
        );


    if (!normalized) {

        return null;
    }


    return `+91${normalized}`;
};


/* =========================================================
   VERIFY FIREBASE ID TOKEN
=========================================================

   IMPORTANT:

   Firebase ID Token is the only authentication proof
   accepted by backend for Firebase phone login.

   checkRevoked = true
========================================================= */

const verifyFirebaseIdToken = async (
    idToken
) => {

    /* -----------------------------------------------------
       Validate token
    ----------------------------------------------------- */

    if (
        typeof idToken !== "string" ||
        !idToken.trim()
    ) {

        throw createFirebaseError(

            "FIREBASE_ID_TOKEN_REQUIRED",

            "Firebase ID token is required.",

            400
        );
    }


    try {

        /* -------------------------------------------------
           Verify Firebase ID token
        ------------------------------------------------- */

        const decodedToken =
            await getAuth(
                firebaseAdmin
            ).verifyIdToken(
                idToken.trim(),
                true
            );


        /* -------------------------------------------------
           Validate decoded token
        ------------------------------------------------- */

        if (
            !decodedToken ||
            typeof decodedToken !== "object"
        ) {

            throw createFirebaseError(

                "FIREBASE_ID_TOKEN_INVALID",

                "Firebase ID token verification failed.",

                401
            );
        }


        /* -------------------------------------------------
           UID required
        ------------------------------------------------- */

        if (
            !decodedToken.uid
        ) {

            throw createFirebaseError(

                "FIREBASE_UID_MISSING",

                "Firebase user ID is missing.",

                401
            );
        }


        return decodedToken;

    } catch (error) {

        /* -------------------------------------------------
           Preserve our own errors
        ------------------------------------------------- */

        if (
            error?.code ===
                "FIREBASE_ID_TOKEN_REQUIRED" ||

            error?.code ===
                "FIREBASE_ID_TOKEN_INVALID" ||

            error?.code ===
                "FIREBASE_UID_MISSING"
        ) {

            throw error;
        }


        console.error(
            "[FIREBASE] ID TOKEN VERIFICATION FAILED:",
            {
                code:
                    error?.code ||
                    "UNKNOWN",

                message:
                    error?.message ||
                    "Unknown Firebase error",
            }
        );


        throw createFirebaseError(

            "FIREBASE_ID_TOKEN_INVALID",

            "Invalid, expired, revoked, or unauthorized Firebase ID token.",

            401
        );
    }
};


/* =========================================================
   GET FIREBASE PHONE NUMBER
=========================================================

   IMPORTANT:

   Firebase Admin decoded token field is:

   decodedToken.phone_number

   NOT:

   decodedToken.phoneNumber

========================================================= */

const getFirebasePhoneNumber = (
    decodedToken
) => {

    if (
        !decodedToken ||
        typeof decodedToken !== "object"
    ) {

        return null;
    }


    const phone =
        decodedToken.phone_number;


    if (
        typeof phone !== "string" ||
        !phone.trim()
    ) {

        return null;
    }


    return phone.trim();
};


/* =========================================================
   VERIFY FIREBASE PHONE PROVIDER
=========================================================

   Only:

   sign_in_provider === "phone"

   is allowed.

   We do NOT use:

   phone_number_verified

   because Firebase Phone Authentication has already
   completed the SMS OTP verification before issuing
   the Firebase ID token.
========================================================= */

const verifyFirebasePhoneProvider = (
    decodedToken
) => {

    if (
        !decodedToken ||
        typeof decodedToken !== "object"
    ) {

        throw createFirebaseError(

            "FIREBASE_ID_TOKEN_INVALID",

            "Invalid Firebase authentication token.",

            401
        );
    }


    const provider =
        decodedToken
            ?.firebase
            ?.sign_in_provider;


    console.log(
        "[FIREBASE] SIGN-IN PROVIDER:",
        provider
    );


    /* -----------------------------------------------------
       Only Firebase Phone Authentication is allowed.
    ----------------------------------------------------- */

    if (
        provider !== "phone"
    ) {

        throw createFirebaseError(

            "FIREBASE_PHONE_PROVIDER_REQUIRED",

            "Firebase Phone Authentication is required.",

            403
        );
    }


    return true;
};


/* =========================================================
   VERIFY FIREBASE UID
========================================================= */

const verifyFirebaseUid = (
    decodedToken
) => {

    if (
        !decodedToken ||
        typeof decodedToken !== "object" ||
        !decodedToken.uid
    ) {

        throw createFirebaseError(

            "FIREBASE_UID_MISSING",

            "Firebase user ID is missing.",

            401
        );
    }


    return decodedToken.uid;
};


/* =========================================================
   VERIFY FIREBASE PHONE MATCH
=========================================================

   Firebase:

   +919791306300

   Seller DB:

   9791306300

   Normalize:

   Firebase:
   9791306300

   Seller:
   9791306300

   Compare canonical 10-digit values.

   IMPORTANT:
   ---------------------------------------------------------
   The seller phone MUST come from Seller DB.

   Never use a phone number supplied by frontend.
========================================================= */

const verifyFirebasePhoneMatch = (
    decodedToken,
    sellerPhone
) => {

    /* -----------------------------------------------------
       Seller phone required
    ----------------------------------------------------- */

    if (
        sellerPhone === null ||
        sellerPhone === undefined ||
        !String(
            sellerPhone
        ).trim()
    ) {

        throw createFirebaseError(

            "SELLER_PHONE_REQUIRED",

            "Seller phone number is required.",

            400
        );
    }


    /* -----------------------------------------------------
       Get trusted Firebase phone
    ----------------------------------------------------- */

    const firebasePhone =
        getFirebasePhoneNumber(
            decodedToken
        );


    if (!firebasePhone) {

        throw createFirebaseError(

            "FIREBASE_PHONE_NOT_FOUND",

            "Firebase did not provide a phone number.",

            401
        );
    }


    /* -----------------------------------------------------
       Normalize Firebase phone
    ----------------------------------------------------- */

    const normalizedFirebasePhone =
        normalizeIndianPhone(
            firebasePhone
        );


    if (!normalizedFirebasePhone) {

        throw createFirebaseError(

            "FIREBASE_PHONE_INVALID",

            "Firebase returned an invalid Indian phone number.",

            401
        );
    }


    /* -----------------------------------------------------
       Normalize Seller DB phone
    ----------------------------------------------------- */

    const normalizedSellerPhone =
        normalizeIndianPhone(
            sellerPhone
        );


    if (!normalizedSellerPhone) {

        throw createFirebaseError(

            "SELLER_PHONE_INVALID",

            "The seller phone number is invalid.",

            400
        );
    }


    /* -----------------------------------------------------
       DEBUG LOG
       Remove after testing.
    ----------------------------------------------------- */

    console.log(
        "[FIREBASE PHONE CHECK]",
        {
            firebasePhone,

            normalizedFirebasePhone,

            sellerPhone,

            normalizedSellerPhone,

            match:
                normalizedFirebasePhone ===
                normalizedSellerPhone,
        }
    );


    /* -----------------------------------------------------
       FINAL PHONE COMPARISON
    ----------------------------------------------------- */

    if (
        normalizedFirebasePhone !==
        normalizedSellerPhone
    ) {

        throw createFirebaseError(

            "FIREBASE_PHONE_MISMATCH",

            "The Firebase verified phone number does not match the seller phone number.",

            403
        );
    }


    return true;
};


/* =========================================================
   COMPLETE FIREBASE PHONE VERIFICATION
=========================================================

   This is the MAIN function used by Seller Login.

   Verification order:

   1. Verify Firebase ID Token
   2. Verify Firebase UID
   3. Verify Phone Authentication provider
   4. Read Firebase phone_number
   5. Normalize Firebase phone
   6. Normalize Seller DB phone
   7. Compare phones
   8. Return verified result

   IMPORTANT:
   ---------------------------------------------------------
   There is NO phone_number_verified check here.

   Firebase already verified the SMS OTP before issuing
   the Firebase ID token.
========================================================= */

const verifyFirebasePhone = async ({
    firebaseIdToken,
    registrationPhone,
}) => {

    /* -----------------------------------------------------
       Validate seller phone
    ----------------------------------------------------- */

    if (
        registrationPhone === null ||
        registrationPhone === undefined ||
        !String(
            registrationPhone
        ).trim()
    ) {

        throw createFirebaseError(

            "SELLER_PHONE_REQUIRED",

            "Seller phone number is required.",

            400
        );
    }


    /* -----------------------------------------------------
       1. Verify Firebase ID Token
    ----------------------------------------------------- */

    const decodedToken =
        await verifyFirebaseIdToken(
            firebaseIdToken
        );


    /* -----------------------------------------------------
       2. Verify Firebase UID
    ----------------------------------------------------- */

    const uid =
        verifyFirebaseUid(
            decodedToken
        );


    /* -----------------------------------------------------
       3. Verify Firebase Phone Provider
    ----------------------------------------------------- */

    verifyFirebasePhoneProvider(
        decodedToken
    );


    /* -----------------------------------------------------
       IMPORTANT:

       DO NOT call:

       verifyFirebasePhoneVerified()

       There is intentionally NO check for:

       decodedToken.phone_number_verified

       because your Firebase ID token already proves
       successful Firebase Phone Authentication through:

       firebase.sign_in_provider === "phone"

    ----------------------------------------------------- */


    /* -----------------------------------------------------
       4. Get Firebase phone
    ----------------------------------------------------- */

    const firebasePhone =
        getFirebasePhoneNumber(
            decodedToken
        );


    if (!firebasePhone) {

        throw createFirebaseError(

            "FIREBASE_PHONE_NOT_FOUND",

            "Firebase did not provide a phone number.",

            401
        );
    }


    /* -----------------------------------------------------
       5. Compare Firebase phone with Seller DB phone
    ----------------------------------------------------- */

    verifyFirebasePhoneMatch(

        decodedToken,

        registrationPhone
    );


    /* -----------------------------------------------------
       6. Normalize trusted Firebase phone
    ----------------------------------------------------- */

    const normalizedPhone =
        normalizeIndianPhone(
            firebasePhone
        );


    if (!normalizedPhone) {

        throw createFirebaseError(

            "FIREBASE_PHONE_INVALID",

            "Firebase returned an invalid Indian phone number.",

            401
        );
    }


    /* -----------------------------------------------------
       7. Canonical Firebase E.164 phone
    ----------------------------------------------------- */

    const canonicalFirebasePhone =
        toFirebaseIndianPhone(
            firebasePhone
        );


    if (!canonicalFirebasePhone) {

        throw createFirebaseError(

            "FIREBASE_PHONE_INVALID",

            "Firebase returned an invalid Indian phone number.",

            401
        );
    }


    /* -----------------------------------------------------
       8. Provider
    ----------------------------------------------------- */

    const signInProvider =
        decodedToken
            ?.firebase
            ?.sign_in_provider;


    /* -----------------------------------------------------
       9. SUCCESS
    ----------------------------------------------------- */

    console.log(
        "[FIREBASE] SELLER PHONE VERIFIED:",
        {
            uid,

            sellerPhone:
                normalizeIndianPhone(
                    registrationPhone
                ),

            firebasePhone:
                canonicalFirebasePhone,

            provider:
                signInProvider,
        }
    );


    return {

        verified:
            true,

        uid,

        /*
         * Canonical 10-digit phone
         *
         * Example:
         * 9791306300
         */
        phone:
            normalizedPhone,

        /*
         * Firebase E.164 phone
         *
         * Example:
         * +919791306300
         */
        firebasePhone:
            canonicalFirebasePhone,

        /*
         * Compatibility alias
         */
        phoneNumber:
            canonicalFirebasePhone,

        /*
         * Application-level result.
         *
         * This means:
         *
         * Firebase token valid
         * +
         * Phone provider valid
         * +
         * Firebase phone matches Seller DB phone
         */
        phoneVerified:
            true,

        signInProvider,

    };
};


/* =========================================================
   VERIFY FIREBASE PHONE FOR SELLER
=========================================================

   Convenience wrapper.

   Usage:

   verifyFirebaseSellerPhone({
       firebaseIdToken,
       sellerPhone
   });

========================================================= */

const verifyFirebaseSellerPhone = async ({
    firebaseIdToken,
    sellerPhone,
}) => {

    return verifyFirebasePhone({

        firebaseIdToken,

        registrationPhone:
            sellerPhone,

    });
};


/* =========================================================
   EXPORTS
========================================================= */

module.exports = {

    /* -----------------------------------------------------
       Token
    ----------------------------------------------------- */

    verifyFirebaseIdToken,


    /* -----------------------------------------------------
       Firebase data
    ----------------------------------------------------- */

    getFirebasePhoneNumber,


    /* -----------------------------------------------------
       Provider
    ----------------------------------------------------- */

    verifyFirebasePhoneProvider,


    /* -----------------------------------------------------
       UID
    ----------------------------------------------------- */

    verifyFirebaseUid,


    /* -----------------------------------------------------
       Phone verification
    ----------------------------------------------------- */

    verifyFirebasePhoneMatch,

    verifyFirebasePhone,

    verifyFirebaseSellerPhone,


    /* -----------------------------------------------------
       Phone utilities
    ----------------------------------------------------- */

    normalizePhone,

    normalizeIndianPhone,

    toFirebaseIndianPhone,

};