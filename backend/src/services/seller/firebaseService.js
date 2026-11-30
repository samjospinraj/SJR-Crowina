"use strict";

/* =========================================================
   SJR CROWNIA
   FIREBASE SELLER AUTH SERVICE

   FILE:
   src/services/seller/firebaseService.js
========================================================= */

/* =========================================================
   FIREBASE ADMIN
========================================================= */

const firebaseAdmin = require("../../config/firebaseAdmin");
const { getAuth } = require("firebase-admin/auth");

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_ID_TOKEN_LENGTH = 10 * 1024; // 10 KB — Firebase tokens are ~800–2000 chars
const IS_PRODUCTION = process.env.NODE_ENV === "production";

/* =========================================================
   ERROR CREATOR
========================================================= */

const createFirebaseError = (code, message, statusCode = 401) => {
    const error = new Error(message);
    error.code = code;
    error.statusCode = statusCode;
    return error;
};

/* =========================================================
   ENSURE FIREBASE IS READY
   ---------------------------------------------------------
   ✅ FIX: Validate that firebaseAdmin is a real initialized
   Firebase App (has .name and .options), not just truthy.
========================================================= */

const ensureFirebaseReady = () => {
    if (
        !firebaseAdmin ||
        typeof firebaseAdmin !== "object" ||
        typeof firebaseAdmin.name !== "string" ||
        !firebaseAdmin.options
    ) {
        throw createFirebaseError(
            "FIREBASE_NOT_CONFIGURED",
            "Firebase Admin is not configured. Phone verification is unavailable.",
            503
        );
    }
};

/* =========================================================
   NORMALIZE PHONE DIGITS
========================================================= */

const normalizePhone = (phone) => {
    if (phone === null || phone === undefined) return "";
    return String(phone).trim().replace(/\D/g, "");
};

/* =========================================================
   NORMALIZE INDIAN PHONE
========================================================= */

const normalizeIndianPhone = (phone) => {
    let digits = normalizePhone(phone);
    if (!digits) return null;

    /* 0091XXXXXXXXXX → XXXXXXXXXX */
    if (digits.startsWith("0091")) {
        digits = digits.substring(4);
    }

    /* 91XXXXXXXXXX → XXXXXXXXXX (must start with 6-9) */
    if (digits.length === 12 && digits.startsWith("91")) {
        const possibleMobile = digits.substring(2);
        if (/^[6-9]\d{9}$/.test(possibleMobile)) {
            digits = possibleMobile;
        }
    }

    /* Final validation */
    if (!/^[6-9]\d{9}$/.test(digits)) {
        return null;
    }
    return digits;
};

/* =========================================================
   TO FIREBASE INDIAN PHONE FORMAT
========================================================= */

const toFirebaseIndianPhone = (phone) => {
    const normalized = normalizeIndianPhone(phone);
    if (!normalized) return null;
    return `+91${normalized}`;
};

/* =========================================================
   MAP FIREBASE ERROR CODES
   ---------------------------------------------------------
   ✅ FIX: Added mappings for credential / API-key /
   internal errors so callers get correct status codes.
========================================================= */

const mapFirebaseError = (firebaseError) => {
    const code = firebaseError?.code || "";

    switch (code) {
        case "auth/id-token-expired":
            return createFirebaseError(
                "FIREBASE_ID_TOKEN_EXPIRED",
                "Firebase ID token has expired. Please re-authenticate.",
                401
            );

        case "auth/id-token-revoked":
            return createFirebaseError(
                "FIREBASE_ID_TOKEN_REVOKED",
                "Firebase ID token has been revoked. Please re-authenticate.",
                401
            );

        case "auth/argument-error":
        case "auth/invalid-id-token":
        case "auth/invalid-credential":
            return createFirebaseError(
                "FIREBASE_ID_TOKEN_INVALID",
                "Firebase ID token is malformed or invalid.",
                400
            );

        case "auth/user-disabled":
            return createFirebaseError(
                "FIREBASE_USER_DISABLED",
                "Firebase user has been disabled.",
                403
            );

        case "auth/user-not-found":
            return createFirebaseError(
                "FIREBASE_USER_NOT_FOUND",
                "Firebase user does not exist.",
                401
            );

        case "auth/network-request-failed":
            return createFirebaseError(
                "FIREBASE_NETWORK_ERROR",
                "Unable to reach Firebase servers. Please try again.",
                502
            );

        case "auth/project-not-found":
        case "auth/invalid-api-key":
        case "auth/invalid-app-credential":
            return createFirebaseError(
                "FIREBASE_CONFIG_ERROR",
                "Firebase project configuration is invalid.",
                500
            );

        case "auth/internal-error":
            return createFirebaseError(
                "FIREBASE_INTERNAL_ERROR",
                "Firebase internal error. Please try again.",
                500
            );

        default:
            return createFirebaseError(
                "FIREBASE_ID_TOKEN_INVALID",
                "Invalid, expired, revoked, or unauthorized Firebase ID token.",
                401
            );
    }
};

/* =========================================================
   VERIFY FIREBASE ID TOKEN
========================================================= */

/**
 * @param {string} idToken
 * @param {boolean} [checkRevoked=true] - Verify token not revoked (network call).
 * @returns {Promise<object>} decoded token
 */
const verifyFirebaseIdToken = async (idToken, checkRevoked = true) => {
    /* Validate token */
    if (typeof idToken !== "string" || !idToken.trim()) {
        throw createFirebaseError(
            "FIREBASE_ID_TOKEN_REQUIRED",
            "Firebase ID token is required.",
            400
        );
    }

    /* ✅ FIX: Reject absurdly large tokens */
    if (idToken.length > MAX_ID_TOKEN_LENGTH) {
        throw createFirebaseError(
            "FIREBASE_ID_TOKEN_INVALID",
            "Firebase ID token is too large.",
            400
        );
    }

    /* ✅ FIX: Ensure Firebase is actually configured */
    ensureFirebaseReady();

    try {
        const decodedToken = await getAuth(firebaseAdmin).verifyIdToken(
            idToken.trim(),
            checkRevoked
        );

        if (!decodedToken || typeof decodedToken !== "object") {
            throw createFirebaseError(
                "FIREBASE_ID_TOKEN_INVALID",
                "Firebase ID token verification failed.",
                401
            );
        }

        if (!decodedToken.uid) {
            throw createFirebaseError(
                "FIREBASE_UID_MISSING",
                "Firebase user ID is missing.",
                401
            );
        }

        return decodedToken;

    } catch (error) {
        /* Preserve our own errors */
        if (error?.code && String(error.code).startsWith("FIREBASE_")) {
            throw error;
        }

        console.error("[FIREBASE] ID TOKEN VERIFICATION FAILED:", {
            code: error?.code || "UNKNOWN",
            message: error?.message || "Unknown Firebase error",
        });

        throw mapFirebaseError(error);
    }
};

/* =========================================================
   GET FIREBASE PHONE NUMBER
   ---------------------------------------------------------
   ✅ FIX: Validate that it looks like an E.164 number.
========================================================= */

const getFirebasePhoneNumber = (decodedToken) => {
    if (!decodedToken || typeof decodedToken !== "object") return null;

    const phone = decodedToken.phone_number;
    if (typeof phone !== "string" || !phone.trim()) return null;

    const trimmed = phone.trim();

    /* Must look like +<digits> */
    if (!/^\+[1-9]\d{6,14}$/.test(trimmed)) return null;

    return trimmed;
};

/* =========================================================
   VERIFY FIREBASE PHONE PROVIDER
========================================================= */

const verifyFirebasePhoneProvider = (decodedToken) => {
    if (!decodedToken || typeof decodedToken !== "object") {
        throw createFirebaseError(
            "FIREBASE_ID_TOKEN_INVALID",
            "Invalid Firebase authentication token.",
            401
        );
    }

    const provider = decodedToken?.firebase?.sign_in_provider;

    /* ✅ FIX: Only log outside production */
    if (!IS_PRODUCTION) {
        console.log("[FIREBASE] SIGN-IN PROVIDER:", provider);
    }

    if (provider !== "phone") {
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

const verifyFirebaseUid = (decodedToken) => {
    if (!decodedToken || typeof decodedToken !== "object" || !decodedToken.uid) {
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
========================================================= */

/**
 * Compares the Firebase-verified phone against the seller-supplied phone.
 * Both are normalized to a 10-digit Indian mobile before comparison.
 */
const verifyFirebasePhoneMatch = (decodedToken, sellerPhone) => {
    /* Seller phone required */
    if (
        sellerPhone === null ||
        sellerPhone === undefined ||
        !String(sellerPhone).trim()
    ) {
        throw createFirebaseError(
            "SELLER_PHONE_REQUIRED",
            "Seller phone number is required.",
            400
        );
    }

    /* Get trusted Firebase phone */
    const firebasePhone = getFirebasePhoneNumber(decodedToken);
    if (!firebasePhone) {
        throw createFirebaseError(
            "FIREBASE_PHONE_NOT_FOUND",
            "Firebase did not provide a valid phone number.",
            401
        );
    }

    /* Normalize Firebase phone */
    const normalizedFirebasePhone = normalizeIndianPhone(firebasePhone);
    if (!normalizedFirebasePhone) {
        throw createFirebaseError(
            "FIREBASE_PHONE_INVALID",
            "Firebase returned an invalid Indian phone number.",
            401
        );
    }

    /* Normalize Seller DB phone */
    const normalizedSellerPhone = normalizeIndianPhone(sellerPhone);
    if (!normalizedSellerPhone) {
        throw createFirebaseError(
            "SELLER_PHONE_INVALID",
            "The seller phone number is invalid.",
            400
        );
    }

    /* Debug log (non-prod only) */
    if (!IS_PRODUCTION) {
        console.log("[FIREBASE PHONE CHECK]", {
            firebasePhone,
            normalizedFirebasePhone,
            sellerPhone,
            normalizedSellerPhone,
            match: normalizedFirebasePhone === normalizedSellerPhone,
        });
    }

    /* Final comparison */
    if (normalizedFirebasePhone !== normalizedSellerPhone) {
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
========================================================= */

/**
 * Full pipeline: verify ID token → check provider → check phone match.
 *
 * @param {object} params
 * @param {string} params.firebaseIdToken - ID token from the client after SMS confirmation
 * @param {string} params.registrationPhone - Phone the seller registered with
 * @param {boolean} [params.checkRevoked=true] - Whether to hit Firebase to check revocation
 * @returns {Promise<object>}
 */
const verifyFirebasePhone = async ({
    firebaseIdToken,
    registrationPhone,
    checkRevoked = true,
}) => {
    /* Validate seller phone */
    if (
        registrationPhone === null ||
        registrationPhone === undefined ||
        !String(registrationPhone).trim()
    ) {
        throw createFirebaseError(
            "SELLER_PHONE_REQUIRED",
            "Seller phone number is required.",
            400
        );
    }

    /* 1. Verify Firebase ID Token */
    const decodedToken = await verifyFirebaseIdToken(firebaseIdToken, checkRevoked);

    /* 2. Verify Firebase UID */
    const uid = verifyFirebaseUid(decodedToken);

    /* 3. Verify Firebase Phone Provider */
    verifyFirebasePhoneProvider(decodedToken);

    /* 4. Get Firebase phone */
    const firebasePhone = getFirebasePhoneNumber(decodedToken);
    if (!firebasePhone) {
        throw createFirebaseError(
            "FIREBASE_PHONE_NOT_FOUND",
            "Firebase did not provide a valid phone number.",
            401
        );
    }

    /* 5. Compare Firebase phone with Seller DB phone */
    verifyFirebasePhoneMatch(decodedToken, registrationPhone);

    /* 6. Normalize trusted Firebase phone */
    const normalizedPhone = normalizeIndianPhone(firebasePhone);
    if (!normalizedPhone) {
        throw createFirebaseError(
            "FIREBASE_PHONE_INVALID",
            "Firebase returned an invalid Indian phone number.",
            401
        );
    }

    /* 7. Canonical Firebase E.164 phone */
    const canonicalFirebasePhone = toFirebaseIndianPhone(firebasePhone);
    if (!canonicalFirebasePhone) {
        throw createFirebaseError(
            "FIREBASE_PHONE_INVALID",
            "Firebase returned an invalid Indian phone number.",
            401
        );
    }

    /* 8. Provider */
    const signInProvider = decodedToken?.firebase?.sign_in_provider;

    /* 9. Success (non-prod log only) */
    if (!IS_PRODUCTION) {
        console.log("[FIREBASE] SELLER PHONE VERIFIED:", {
            uid,
            sellerPhone: normalizeIndianPhone(registrationPhone),
            firebasePhone: canonicalFirebasePhone,
            provider: signInProvider,
        });
    }

    return {
        verified: true,
        uid,
        /* 10-digit Indian mobile, e.g. "9876543210" */
        phone: normalizedPhone,
        /* Canonical E.164, e.g. "+919876543210" */
        firebasePhone: canonicalFirebasePhone,
        phoneNumber: canonicalFirebasePhone,
        e164Phone: canonicalFirebasePhone,
        phoneVerified: true,
        signInProvider,
    };
};

/* =========================================================
   VERIFY FIREBASE PHONE FOR SELLER
========================================================= */

const verifyFirebaseSellerPhone = async ({
    firebaseIdToken,
    sellerPhone,
    checkRevoked = true,
}) => {
    return verifyFirebasePhone({
        firebaseIdToken,
        registrationPhone: sellerPhone,
        checkRevoked,
    });
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    /* Token */
    verifyFirebaseIdToken,

    /* Firebase data */
    getFirebasePhoneNumber,

    /* Provider */
    verifyFirebasePhoneProvider,

    /* UID */
    verifyFirebaseUid,

    /* Phone verification */
    verifyFirebasePhoneMatch,
    verifyFirebasePhone,
    verifyFirebaseSellerPhone,

    /* Phone utilities */
    normalizePhone,
    normalizeIndianPhone,
    toFirebaseIndianPhone,
};