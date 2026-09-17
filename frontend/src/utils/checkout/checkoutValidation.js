/*
=====================================================
CHECKOUT VALIDATION
=====================================================

Used by:

CheckoutGuestModal
OtpVerification
DeliveryAddress
Checkout

Supported verification methods:

    email
    sms
    whatsapp
    telegram
=====================================================
*/


/* =====================================================
   COMMON HELPERS
===================================================== */

const isString = (value) => {
    return typeof value === "string";
};


export const cleanString = (value) => {

    if (!isString(value)) {
        return "";
    }

    return value.trim();
};


/* =====================================================
   NAME
===================================================== */

export const isValidName = (
    name = ""
) => {

    const value =
        cleanString(name);

    if (!value) {
        return false;
    }

    if (
        value.length < 2 ||
        value.length > 80
    ) {
        return false;
    }

    /*
    Letters
    Spaces
    Apostrophe
    Hyphen
    */

    const namePattern =
        /^[A-Za-zÀ-ÖØ-öø-ÿ' -]+$/;

    return namePattern.test(value);
};


/* =====================================================
   EMAIL
===================================================== */

export const isValidEmail = (
    email = ""
) => {

    const value =
        cleanString(email)
            .toLowerCase();

    if (!value) {
        return false;
    }

    if (value.length > 100) {
        return false;
    }

    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
        .test(value);
};


/* =====================================================
   PHONE NORMALIZATION
===================================================== */

export const getCleanPhone = (
    phone = ""
) => {

    if (!isString(phone)) {
        return "";
    }

    let cleaned =
        phone.replace(/\D/g, "");

    /*
    -------------------------------------------------
    Indian +91 handling
    -------------------------------------------------

    919876543210
           ↓
    9876543210
    */

    if (
        cleaned.length === 12 &&
        cleaned.startsWith("91")
    ) {

        cleaned =
            cleaned.substring(2);
    }

    return cleaned;
};


/* =====================================================
   PHONE VALIDATION
===================================================== */

export const isValidPhone = (
    phone = ""
) => {

    const cleaned =
        getCleanPhone(phone);

    if (!cleaned) {
        return false;
    }

    /*
    -------------------------------------------------
    Indian mobile number
    -------------------------------------------------
    */

    if (
        cleaned.length === 10
    ) {

        return /^[6-9]\d{9}$/
            .test(cleaned);
    }

    /*
    -------------------------------------------------
    International number
    -------------------------------------------------
    */

    return (
        cleaned.length >= 10 &&
        cleaned.length <= 15 &&
        /^\d+$/.test(cleaned)
    );
};


/* =====================================================
   TELEGRAM
===================================================== */

export const normalizeTelegram = (
    telegram = ""
) => {

    if (!isString(telegram)) {
        return "";
    }

    return telegram
        .trim()
        .replace(/^@/, "")
        .toLowerCase();
};


export const isValidTelegram = (
    telegram = ""
) => {

    const value =
        normalizeTelegram(telegram);

    if (!value) {
        return false;
    }

    /*
    Telegram username
    */

    const usernamePattern =
        /^[a-zA-Z0-9_]{5,32}$/;

    /*
    Telegram numeric ID
    */

    const idPattern =
        /^\d{5,20}$/;

    return (
        usernamePattern.test(value) ||
        idPattern.test(value)
    );
};


/* =====================================================
   PINCODE
===================================================== */

export const normalizePincode = (
    pincode = ""
) => {

    return String(
        pincode || ""
    )
        .replace(/\D/g, "")
        .slice(0, 6);
};


export const isValidPincode = (
    pincode = ""
) => {

    const value =
        normalizePincode(pincode);

    return /^\d{6}$/.test(value);
};


/* =====================================================
   CITY
===================================================== */

export const isValidCity = (
    city = ""
) => {

    const value =
        cleanString(city);

    if (!value) {
        return false;
    }

    if (
        value.length < 2 ||
        value.length > 50
    ) {
        return false;
    }

    return /^[A-Za-zÀ-ÖØ-öø-ÿ' -]+$/
        .test(value);
};


/* =====================================================
   STATE
===================================================== */

export const isValidState = (
    state = ""
) => {

    const value =
        cleanString(state);

    if (!value) {
        return false;
    }

    if (
        value.length < 2 ||
        value.length > 50
    ) {
        return false;
    }

    return /^[A-Za-zÀ-ÖØ-öø-ÿ' -]+$/
        .test(value);
};


/* =====================================================
   VERIFICATION METHODS
===================================================== */

export const VERIFICATION_METHODS = [
    "email",
    "sms",
    "whatsapp",
    "telegram",
];


export const isValidVerificationMethod = (
    method
) => {

    return VERIFICATION_METHODS.includes(
        method
    );
};


/* =====================================================
   VERIFICATION METHOD LABEL
===================================================== */

export const getVerificationMethodLabel = (
    method = ""
) => {

    const labels = {

        email: "Email",

        sms: "SMS",

        whatsapp: "WhatsApp",

        telegram: "Telegram",

    };

    return (
        labels[method] ||
        "Verification method"
    );
};


/* =====================================================
   VERIFICATION IDENTIFIER NORMALIZATION
===================================================== */

export const normalizeVerificationIdentifier = (
    method,
    identifier = ""
) => {

    if (!isString(identifier)) {
        return "";
    }

    const value =
        identifier.trim();

    switch (method) {

        case "email":

            return value.toLowerCase();

        case "sms":

        case "whatsapp":

            return getCleanPhone(value);

        case "telegram":

            return normalizeTelegram(value);

        default:

            return value;
    }
};


/* =====================================================
   VERIFICATION IDENTIFIER VALIDATION
===================================================== */

export const validateVerificationIdentifier = (
    method,
    identifier
) => {

    /*
    -------------------------------------------------
    METHOD
    -------------------------------------------------
    */

    if (
        !isValidVerificationMethod(method)
    ) {

        return {

            valid: false,

            message:
                "Please select a valid verification method.",

        };
    }


    /*
    -------------------------------------------------
    NORMALIZE
    -------------------------------------------------
    */

    const normalized =
        normalizeVerificationIdentifier(
            method,
            identifier
        );


    /*
    -------------------------------------------------
    EMPTY
    -------------------------------------------------
    */

    if (!normalized) {

        const messages = {

            email:
                "Please enter your email address.",

            sms:
                "Please enter your phone number.",

            whatsapp:
                "Please enter your WhatsApp number.",

            telegram:
                "Please enter your Telegram username or ID.",

        };

        return {

            valid: false,

            message:
                messages[method] ||
                "Please enter your verification information.",

        };
    }


    /*
    -------------------------------------------------
    EMAIL
    -------------------------------------------------
    */

    if (
        method === "email" &&
        !isValidEmail(normalized)
    ) {

        return {

            valid: false,

            message:
                "Please enter a valid email address.",

        };
    }


    /*
    -------------------------------------------------
    SMS
    -------------------------------------------------
    */

    if (
        method === "sms" &&
        !isValidPhone(normalized)
    ) {

        return {

            valid: false,

            message:
                "Please enter a valid phone number.",

        };
    }


    /*
    -------------------------------------------------
    WHATSAPP
    -------------------------------------------------
    */

    if (
        method === "whatsapp" &&
        !isValidPhone(normalized)
    ) {

        return {

            valid: false,

            message:
                "Please enter a valid WhatsApp number.",

        };
    }


    /*
    -------------------------------------------------
    TELEGRAM
    -------------------------------------------------
    */

    if (
        method === "telegram" &&
        !isValidTelegram(normalized)
    ) {

        return {

            valid: false,

            message:
                "Please enter a valid Telegram username or ID.",

        };
    }


    /*
    -------------------------------------------------
    SUCCESS
    -------------------------------------------------
    */

    return {

        valid: true,

        message: "",

        identifier:
            normalized,

    };
};


/* =====================================================
   GUEST CUSTOMER VALIDATION
===================================================== */

export const validateGuestCustomer = (
    data = {}
) => {

    /*
    =================================================
    NAME
    =================================================
    */

    const name =
        cleanString(data.name);

    if (!name) {

        return {

            valid: false,

            field: "name",

            message:
                "Please enter your name.",

        };
    }

    if (!isValidName(name)) {

        return {

            valid: false,

            field: "name",

            message:
                "Please enter a valid name.",

        };
    }


    /*
    =================================================
    EMAIL
    =================================================
    */

    const email =
        cleanString(data.email)
            .toLowerCase();

    if (!email) {

        return {

            valid: false,

            field: "email",

            message:
                "Please enter your email.",

        };
    }

    if (!isValidEmail(email)) {

        return {

            valid: false,

            field: "email",

            message:
                "Please enter a valid email.",

        };
    }


    /*
    =================================================
    PHONE
    =================================================
    */

    const phone =
        cleanString(data.phone);

    if (!phone) {

        return {

            valid: false,

            field: "phone",

            message:
                "Please enter your phone number.",

        };
    }

    if (!isValidPhone(phone)) {

        return {

            valid: false,

            field: "phone",

            message:
                "Please enter a valid phone number.",

        };
    }


    /*
    =================================================
    WHATSAPP
    OPTIONAL
    =================================================
    */

    const whatsapp =
        cleanString(data.whatsapp);

    if (
        whatsapp &&
        !isValidPhone(whatsapp)
    ) {

        return {

            valid: false,

            field: "whatsapp",

            message:
                "Please enter a valid WhatsApp number.",

        };
    }


    /*
    =================================================
    TELEGRAM
    OPTIONAL
    =================================================
    */

    const telegramId =
        cleanString(data.telegramId);

    if (
        telegramId &&
        !isValidTelegram(telegramId)
    ) {

        return {

            valid: false,

            field: "telegramId",

            message:
                "Please enter a valid Telegram username or ID.",

        };
    }


    /*
    =================================================
    VERIFICATION METHOD
    =================================================

    Important:

    CheckoutGuestModal first calls:

        requireVerification: false

    before sending OTP.

    Therefore verification is only checked
    when verification data is actually supplied.
    =================================================
    */

    if (
        data.verificationMethod
    ) {

        const identifier =
            data.verifiedIdentifier ||
            data.identifier ||
            getIdentifierFromCustomerData(
                data
            );

        const verification =
            validateVerificationIdentifier(
                data.verificationMethod,
                identifier
            );

        if (!verification.valid) {

            return {

                ...verification,

                field: "verification",

            };
        }
    }


    /*
    =================================================
    OTP VERIFICATION
    =================================================
    */

    if (
        data.requireVerification !== false &&
        data.verified !== true
    ) {

        return {

            valid: false,

            field: "verification",

            message:
                "Please verify your contact information before continuing.",

        };
    }


    /*
    =================================================
    SUCCESS
    =================================================
    */

    return {

        valid: true,

        message: "",

    };
};


/* =====================================================
   GET IDENTIFIER FROM CUSTOMER DATA
===================================================== */

const getIdentifierFromCustomerData = (
    data = {}
) => {

    switch (
        data.verificationMethod
    ) {

        case "email":

            return data.email || "";

        case "sms":

            return data.phone || "";

        case "whatsapp":

            return (
                data.whatsapp ||
                data.phone ||
                ""
            );

        case "telegram":

            return data.telegramId || "";

        default:

            return "";
    }
};


/* =====================================================
   DELIVERY ADDRESS VALIDATION
===================================================== */

export const validateDeliveryAddress = (
    data = {}
) => {

    /*
    -------------------------------------------------
    ADDRESS
    -------------------------------------------------
    */

    const address =
        cleanString(data.address);

    if (!address) {

        return {

            valid: false,

            field: "address",

            message:
                "Please enter your delivery address.",

        };
    }

    if (address.length < 5) {

        return {

            valid: false,

            field: "address",

            message:
                "Please enter a more complete delivery address.",

        };
    }

    if (address.length > 250) {

        return {

            valid: false,

            field: "address",

            message:
                "Delivery address cannot exceed 250 characters.",

        };
    }


    /*
    -------------------------------------------------
    APARTMENT
    -------------------------------------------------
    */

    const apartment =
        cleanString(data.apartment);

    if (apartment.length > 100) {

        return {

            valid: false,

            field: "apartment",

            message:
                "Apartment / Building cannot exceed 100 characters.",

        };
    }


    /*
    -------------------------------------------------
    CITY
    -------------------------------------------------
    */

    const city =
        cleanString(data.city);

    if (!city) {

        return {

            valid: false,

            field: "city",

            message:
                "Please enter your city.",

        };
    }

    if (!isValidCity(city)) {

        return {

            valid: false,

            field: "city",

            message:
                "Please enter a valid city.",

        };
    }


    /*
    -------------------------------------------------
    STATE
    -------------------------------------------------
    */

    const state =
        cleanString(data.state);

    if (!state) {

        return {

            valid: false,

            field: "state",

            message:
                "Please enter your state.",

        };
    }

    if (!isValidState(state)) {

        return {

            valid: false,

            field: "state",

            message:
                "Please enter a valid state.",

        };
    }


    /*
    -------------------------------------------------
    PINCODE
    -------------------------------------------------
    */

    const pincode =
        normalizePincode(
            data.pincode
        );

    if (!pincode) {

        return {

            valid: false,

            field: "pincode",

            message:
                "Please enter your pincode.",

        };
    }

    if (!isValidPincode(pincode)) {

        return {

            valid: false,

            field: "pincode",

            message:
                "Pincode must contain exactly 6 digits.",

        };
    }


    /*
    -------------------------------------------------
    LANDMARK
    OPTIONAL
    -------------------------------------------------
    */

    const landmark =
        cleanString(data.landmark);

    if (landmark.length > 100) {

        return {

            valid: false,

            field: "landmark",

            message:
                "Landmark cannot exceed 100 characters.",

        };
    }


    /*
    -------------------------------------------------
    ADDRESS TYPE
    -------------------------------------------------
    */

    const addressType =
        data.addressType || "home";

    if (
        ![
            "home",
            "work",
        ].includes(addressType)
    ) {

        return {

            valid: false,

            field: "addressType",

            message:
                "Please select a valid address type.",

        };
    }


    /*
    -------------------------------------------------
    SUCCESS
    -------------------------------------------------
    */

    return {

        valid: true,

        message: "",

    };
};


/* =====================================================
   NORMALIZE GUEST CUSTOMER
===================================================== */

export const normalizeGuestCustomer = (
    data = {}
) => {

    const verificationMethod =
        data.verificationMethod || "";

    const rawIdentifier =
        data.verifiedIdentifier ||
        data.identifier ||
        getIdentifierFromCustomerData(
            data
        );

    const normalizedIdentifier =
        verificationMethod
            ? normalizeVerificationIdentifier(
                verificationMethod,
                rawIdentifier
            )
            : "";

    return {

        type: "guest",

        id:
            data.id ||
            `guest_${Date.now()}`,

        name:
            cleanString(data.name),

        email:
            cleanString(data.email)
                .toLowerCase(),

        phone:
            getCleanPhone(data.phone),

        whatsapp:
            getCleanPhone(data.whatsapp),

        telegramId:
            normalizeTelegram(
                data.telegramId
            ),

        verificationMethod,

        verifiedIdentifier:
            normalizedIdentifier,

        verified:
            data.verified === true,

        verifiedAt:
            data.verifiedAt || null,

    };
};


/* =====================================================
   NORMALIZE DELIVERY ADDRESS
===================================================== */

export const normalizeDeliveryAddress = (
    data = {}
) => {

    return {

        id:
            data.id ||
            data._id ||
            `address_${Date.now()}`,

        address:
            cleanString(data.address),

        apartment:
            cleanString(data.apartment),

        city:
            cleanString(data.city),

        state:
            cleanString(data.state),

        pincode:
            normalizePincode(
                data.pincode
            ),

        landmark:
            cleanString(data.landmark),

        addressType:
            data.addressType === "work"
                ? "work"
                : "home",

    };
};


/* =====================================================
   NORMALIZE PHONE
===================================================== */

export const normalizePhone = (
    phone = ""
) => {

    return getCleanPhone(phone);
};


/* =====================================================
   CHECK GUEST COMPLETE
===================================================== */

export const isGuestCustomerComplete = (
    data = {}
) => {

    const result =
        validateGuestCustomer({
            ...data,

            requireVerification:
                data.requireVerification ??
                true,
        });

    return result.valid;
};


/* =====================================================
   CHECK GUEST VERIFIED
===================================================== */

export const isGuestVerified = (
    data = {}
) => {

    return (
        data?.verified === true &&
        Boolean(
            data?.verifiedIdentifier
        ) &&
        Boolean(
            data?.verificationMethod
        )
    );
};


/* =====================================================
   CREATE CONFIRMED GUEST
===================================================== */

export const createConfirmedGuestCustomer = (
    data = {}
) => {

    const normalized =
        normalizeGuestCustomer(
            data
        );

    return {

        ...normalized,

        confirmed: true,

        confirmedAt:
            new Date().toISOString(),

    };
};


/* =====================================================
   LOGGED-IN CUSTOMER NORMALIZATION
===================================================== */

export const normalizeUserCustomer = (
    user = {}
) => {

    return {

        type: "user",

        userId:
            user.id ||
            user._id ||
            null,

        name:
            cleanString(user.name),

        email:
            cleanString(user.email)
                .toLowerCase(),

        phone:
            getCleanPhone(user.phone),

        whatsapp:
            getCleanPhone(user.whatsapp),

        telegramId:
            normalizeTelegram(
                user.telegramId
            ),

    };
};


/* =====================================================
   DEFAULT EXPORT
===================================================== */

export default {

    cleanString,

    isValidName,

    isValidEmail,

    getCleanPhone,

    isValidPhone,

    normalizeTelegram,

    isValidTelegram,

    normalizePincode,

    isValidPincode,

    isValidCity,

    isValidState,

    VERIFICATION_METHODS,

    isValidVerificationMethod,

    getVerificationMethodLabel,

    normalizeVerificationIdentifier,

    validateVerificationIdentifier,

    validateGuestCustomer,

    validateDeliveryAddress,

    normalizeGuestCustomer,

    normalizeDeliveryAddress,

    normalizePhone,

    isGuestCustomerComplete,

    isGuestVerified,

    createConfirmedGuestCustomer,

    normalizeUserCustomer,

};