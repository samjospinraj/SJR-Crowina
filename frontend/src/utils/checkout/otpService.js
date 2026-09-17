/*
=========================================================
CHECKOUT OTP SERVICE
=========================================================

DEMO VERSION

Supported methods:
    email
    sms
    whatsapp
    telegram

Demo OTP:
    123456

Production flow:

React
   ↓
Node / Express
   ↓
OTP Provider
   ↓
Email / SMS / WhatsApp / Telegram

IMPORTANT:
This frontend version is ONLY for development/demo.

Never store real OTP secrets/API keys in React.
=========================================================
*/


/*
=========================================================
DEMO SETTINGS
=========================================================
*/

const DEMO_OTP = "123456";

const OTP_EXPIRY_TIME =
    5 * 60 * 1000; // 5 minutes


/*
=========================================================
LOCAL STORAGE KEYS
=========================================================
*/

const OTP_KEY =
    "sjr_crownia_checkout_otp";

const OTP_METHOD_KEY =
    "sjr_crownia_checkout_otp_method";

const OTP_IDENTIFIER_KEY =
    "sjr_crownia_checkout_otp_identifier";

const OTP_CREATED_KEY =
    "sjr_crownia_checkout_otp_created_at";

const OTP_VERIFIED_KEY =
    "sjr_crownia_checkout_otp_verified";


/*
=========================================================
SUPPORTED METHODS
=========================================================
*/

const SUPPORTED_METHODS = [
    "email",
    "sms",
    "whatsapp",
    "telegram",
];


/*
=========================================================
METHOD LABEL
=========================================================
*/

export const getMethodLabel = (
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


/*
=========================================================
SAFE LOCAL STORAGE
=========================================================
*/

const setStorage = (
    key,
    value
) => {

    try {

        if (
            typeof window === "undefined" ||
            !window.localStorage
        ) {
            return false;
        }

        window.localStorage.setItem(
            key,
            String(value)
        );

        return true;

    } catch (error) {

        console.error(
            "OTP storage write error:",
            error
        );

        return false;
    }
};


const getStorage = (
    key
) => {

    try {

        if (
            typeof window === "undefined" ||
            !window.localStorage
        ) {
            return null;
        }

        return window.localStorage.getItem(
            key
        );

    } catch (error) {

        console.error(
            "OTP storage read error:",
            error
        );

        return null;
    }
};


const removeStorage = (
    key
) => {

    try {

        if (
            typeof window === "undefined" ||
            !window.localStorage
        ) {
            return;
        }

        window.localStorage.removeItem(
            key
        );

    } catch (error) {

        console.error(
            "OTP storage remove error:",
            error
        );
    }
};


/*
=========================================================
NORMALIZE IDENTIFIER
=========================================================
*/

export const normalizeIdentifier = (
    method,
    identifier = ""
) => {

    if (
        identifier === null ||
        identifier === undefined
    ) {
        return "";
    }

    const value =
        String(identifier).trim();


    /*
    =====================================================
    EMAIL
    =====================================================
    */

    if (
        method === "email"
    ) {

        return value.toLowerCase();
    }


    /*
    =====================================================
    SMS / WHATSAPP
    =====================================================
    */

    if (
        method === "sms" ||
        method === "whatsapp"
    ) {

        return value.replace(
            /\D/g,
            ""
        );
    }


    /*
    =====================================================
    TELEGRAM
    =====================================================
    */

    if (
        method === "telegram"
    ) {

        return value
            .replace(/^@/, "")
            .replace(/\s/g, "")
            .trim()
            .toLowerCase();
    }


    return value;
};


/*
=========================================================
VALIDATE METHOD
=========================================================
*/

export const validateMethod = (
    method
) => {

    return SUPPORTED_METHODS.includes(
        method
    );
};


/*
=========================================================
VALIDATE EMAIL
=========================================================
*/

const validateEmail = (
    email
) => {

    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
        .test(email);
};


/*
=========================================================
VALIDATE PHONE
=========================================================
*/

const validatePhone = (
    phone
) => {

    if (!phone) {
        return false;
    }

    return (
        /^\d+$/.test(phone) &&
        phone.length >= 10 &&
        phone.length <= 15
    );
};


/*
=========================================================
VALIDATE TELEGRAM
=========================================================
*/

const validateTelegram = (
    telegram
) => {

    if (!telegram) {
        return false;
    }

    /*
    Telegram username:
        username123
        sjr_user

    5 - 32 characters
    */

    const usernamePattern =
        /^[A-Za-z0-9_]{5,32}$/;


    /*
    Telegram numeric ID
    */

    const numericIdPattern =
        /^\d{5,20}$/;


    return (
        usernamePattern.test(
            telegram
        ) ||
        numericIdPattern.test(
            telegram
        )
    );
};


/*
=========================================================
VALIDATE IDENTIFIER
=========================================================
*/

export const validateIdentifier = (
    method,
    identifier
) => {

    /*
    =====================================================
    METHOD
    =====================================================
    */

    if (
        !validateMethod(method)
    ) {

        return {
            valid: false,
            message:
                "Invalid verification method.",
        };
    }


    /*
    =====================================================
    NORMALIZE
    =====================================================
    */

    const normalized =
        normalizeIdentifier(
            method,
            identifier
        );


    /*
    =====================================================
    EMPTY
    =====================================================
    */

    if (!normalized) {

        return {
            valid: false,
            message:
                `Please provide your ${getMethodLabel(
                    method
                )} information.`,
        };
    }


    /*
    =====================================================
    EMAIL
    =====================================================
    */

    if (
        method === "email"
    ) {

        if (
            !validateEmail(
                normalized
            )
        ) {

            return {
                valid: false,
                message:
                    "Please enter a valid email address.",
            };
        }
    }


    /*
    =====================================================
    SMS / WHATSAPP
    =====================================================
    */

    if (
        method === "sms" ||
        method === "whatsapp"
    ) {

        if (
            !validatePhone(
                normalized
            )
        ) {

            return {
                valid: false,
                message:
                    method === "whatsapp"
                        ? "Please enter a valid WhatsApp number."
                        : "Please enter a valid phone number.",
            };
        }
    }


    /*
    =====================================================
    TELEGRAM
    =====================================================
    */

    if (
        method === "telegram"
    ) {

        if (
            !validateTelegram(
                normalized
            )
        ) {

            return {
                valid: false,
                message:
                    "Please enter a valid Telegram username or ID.",
            };
        }
    }


    /*
    =====================================================
    SUCCESS
    =====================================================
    */

    return {
        valid: true,
        message: "",
        identifier: normalized,
    };
};


/*
=========================================================
GET SELECTED IDENTIFIER
=========================================================
*/

const getSelectedIdentifier = ({
    method,
    identifier = "",
    email = "",
    phone = "",
    whatsapp = "",
    telegramId = "",
}) => {

    /*
    If identifier is already supplied,
    use it first.
    */

    if (
        String(identifier).trim()
    ) {
        return identifier;
    }


    switch (method) {

        case "email":
            return email;

        case "sms":
            return phone;

        case "whatsapp":
            return (
                whatsapp ||
                phone
            );

        case "telegram":
            return telegramId;

        default:
            return "";
    }
};


/*
=========================================================
SEND VERIFICATION CODE
=========================================================
*/

export const sendVerificationCode =
    async ({
        method,
        email = "",
        phone = "",
        whatsapp = "",
        telegramId = "",
        identifier = "",
    } = {}) => {

        try {

            /*
            =================================================
            VALIDATE METHOD
            =================================================
            */

            if (
                !validateMethod(method)
            ) {

                return {
                    success: false,
                    message:
                        "Invalid verification method.",
                };
            }


            /*
            =================================================
            GET IDENTIFIER
            =================================================
            */

            const selectedIdentifier =
                getSelectedIdentifier({
                    method,
                    identifier,
                    email,
                    phone,
                    whatsapp,
                    telegramId,
                });


            /*
            =================================================
            VALIDATE IDENTIFIER
            =================================================
            */

            const validation =
                validateIdentifier(
                    method,
                    selectedIdentifier
                );


            if (
                !validation.valid
            ) {

                return {
                    success: false,
                    message:
                        validation.message,
                };
            }


            /*
            =================================================
            NORMALIZED IDENTIFIER
            =================================================
            */

            const normalizedIdentifier =
                validation.identifier;


            /*
            =================================================
            CREATE DEMO OTP
            =================================================

            PRODUCTION:
            Generate OTP on backend.
            =================================================
            */

            const otp =
                DEMO_OTP;


            const createdAt =
                Date.now();


            /*
            =================================================
            CLEAR PREVIOUS OTP
            =================================================
            */

            clearOtpData();


            /*
            =================================================
            SAVE OTP
            =================================================
            */

            const otpSaved =
                setStorage(
                    OTP_KEY,
                    otp
                );

            const methodSaved =
                setStorage(
                    OTP_METHOD_KEY,
                    method
                );

            const identifierSaved =
                setStorage(
                    OTP_IDENTIFIER_KEY,
                    normalizedIdentifier
                );

            const createdSaved =
                setStorage(
                    OTP_CREATED_KEY,
                    createdAt
                );

            const verifiedSaved =
                setStorage(
                    OTP_VERIFIED_KEY,
                    "false"
                );


            /*
            =================================================
            CHECK STORAGE
            =================================================
            */

            if (
                !otpSaved ||
                !methodSaved ||
                !identifierSaved ||
                !createdSaved ||
                !verifiedSaved
            ) {

                clearOtpData();

                return {
                    success: false,
                    message:
                        "Unable to create OTP session.",
                };
            }


            /*
            =================================================
            DEMO CONSOLE
            =================================================
            */

            console.log(
                "================================="
            );

            console.log(
                "SJR CROWNIA CHECKOUT OTP"
            );

            console.log(
                "================================="
            );

            console.log(
                "Method:",
                getMethodLabel(method)
            );

            console.log(
                "Identifier:",
                normalizedIdentifier
            );

            console.log(
                "Demo OTP:",
                otp
            );

            console.log(
                "Expires in: 5 minutes"
            );

            console.log(
                "================================="
            );


            /*
            =================================================
            SUCCESS
            =================================================
            */

            return {

                success: true,

                message:
                    `OTP sent through ${getMethodLabel(
                        method
                    )}.`,

                method,

                identifier:
                    normalizedIdentifier,

                /*
                DEMO ONLY
                */

                demoOtp: otp,

                expiresIn:
                    OTP_EXPIRY_TIME,

                expiresInSeconds:
                    OTP_EXPIRY_TIME / 1000,
            };

        } catch (error) {

            console.error(
                "Send OTP error:",
                error
            );

            return {
                success: false,
                message:
                    "Unable to send verification code. Please try again.",
            };
        }
    };


/*
=========================================================
VERIFY VERIFICATION CODE
=========================================================
*/

export const verifyVerificationCode =
    async ({
        method,
        identifier,
        otp,
    } = {}) => {

        try {

            /*
            =================================================
            VALIDATE METHOD
            =================================================
            */

            if (
                !validateMethod(method)
            ) {

                return {
                    success: false,
                    message:
                        "Invalid verification method.",
                };
            }


            /*
            =================================================
            VALIDATE OTP EMPTY
            =================================================
            */

            if (
                otp === null ||
                otp === undefined ||
                String(otp).trim() === ""
            ) {

                return {
                    success: false,
                    message:
                        "Please enter the verification code.",
                };
            }


            /*
            =================================================
            NORMALIZE OTP
            =================================================
            */

            const enteredOtp =
                String(otp).trim();


            /*
            =================================================
            OTP FORMAT
            =================================================
            */

            if (
                !/^\d{6}$/.test(
                    enteredOtp
                )
            ) {

                return {
                    success: false,
                    message:
                        "OTP must contain exactly 6 digits.",
                };
            }


            /*
            =================================================
            GET SAVED DATA
            =================================================
            */

            const savedOtp =
                getStorage(
                    OTP_KEY
                );

            const savedMethod =
                getStorage(
                    OTP_METHOD_KEY
                );

            const savedIdentifier =
                getStorage(
                    OTP_IDENTIFIER_KEY
                );

            const createdAt =
                Number(
                    getStorage(
                        OTP_CREATED_KEY
                    )
                );


            /*
            =================================================
            OTP EXISTS
            =================================================
            */

            if (!savedOtp) {

                return {
                    success: false,
                    message:
                        "Verification code not found. Please request a new OTP.",
                };
            }


            /*
            =================================================
            METHOD MATCH
            =================================================
            */

            if (
                savedMethod !== method
            ) {

                return {
                    success: false,
                    message:
                        "Verification method has changed. Please request a new OTP.",
                };
            }


            /*
            =================================================
            NORMALIZE IDENTIFIER
            =================================================
            */

            const normalizedIdentifier =
                normalizeIdentifier(
                    method,
                    identifier
                );


            /*
            =================================================
            IDENTIFIER EMPTY
            =================================================
            */

            if (
                !normalizedIdentifier
            ) {

                return {
                    success: false,
                    message:
                        "Verification information is required.",
                };
            }


            /*
            =================================================
            IDENTIFIER MATCH
            =================================================
            */

            if (
                savedIdentifier !==
                normalizedIdentifier
            ) {

                return {
                    success: false,
                    message:
                        "Verification information has changed. Please request a new OTP.",
                };
            }


            /*
            =================================================
            CREATED TIME
            =================================================
            */

            if (
                !createdAt
            ) {

                clearOtpData();

                return {
                    success: false,
                    message:
                        "OTP session expired. Please request a new OTP.",
                };
            }


            /*
            =================================================
            CHECK EXPIRY
            =================================================
            */

            const otpAge =
                Date.now() -
                createdAt;


            if (
                otpAge >=
                OTP_EXPIRY_TIME
            ) {

                clearOtpData();

                return {
                    success: false,
                    message:
                        "OTP has expired. Please request a new OTP.",
                };
            }


            /*
            =================================================
            OTP MATCH
            =================================================
            */

            if (
                enteredOtp !==
                savedOtp
            ) {

                return {
                    success: false,
                    message:
                        "Invalid OTP. Please check the code and try again.",
                };
            }


            /*
            =================================================
            MARK VERIFIED
            =================================================
            */

            setStorage(
                OTP_VERIFIED_KEY,
                "true"
            );


            /*
            =================================================
            SUCCESS
            =================================================
            */

            return {

                success: true,

                message:
                    "OTP verified successfully.",

                method,

                identifier:
                    normalizedIdentifier,

                verified: true,

                verifiedAt:
                    new Date().toISOString(),
            };

        } catch (error) {

            console.error(
                "Verify OTP error:",
                error
            );

            return {
                success: false,
                message:
                    "OTP verification failed. Please try again.",
            };
        }
    };


/*
=========================================================
CHECK OTP VERIFIED
=========================================================
*/

export const isOtpVerified = () => {

    return (
        getStorage(
            OTP_VERIFIED_KEY
        ) === "true"
    );
};


/*
=========================================================
GET OTP DETAILS
=========================================================
*/

export const getOtpDetails = () => {

    const createdAt =
        Number(
            getStorage(
                OTP_CREATED_KEY
            )
        ) || 0;


    const remainingTime =
        createdAt
            ? Math.max(
                0,
                OTP_EXPIRY_TIME -
                (Date.now() - createdAt)
            )
            : 0;


    return {

        method:
            getStorage(
                OTP_METHOD_KEY
            ) || "",

        identifier:
            getStorage(
                OTP_IDENTIFIER_KEY
            ) || "",

        createdAt,

        verified:
            getStorage(
                OTP_VERIFIED_KEY
            ) === "true",

        remainingTime,

        remainingSeconds:
            Math.ceil(
                remainingTime / 1000
            ),
    };
};


/*
=========================================================
GET REMAINING OTP TIME
=========================================================
*/

export const getOtpRemainingTime = () => {

    const createdAt =
        Number(
            getStorage(
                OTP_CREATED_KEY
            )
        ) || 0;


    if (!createdAt) {
        return 0;
    }


    const elapsed =
        Date.now() -
        createdAt;


    const remaining =
        OTP_EXPIRY_TIME -
        elapsed;


    return Math.max(
        0,
        remaining
    );
};


/*
=========================================================
GET REMAINING OTP SECONDS
=========================================================
*/

export const getOtpRemainingSeconds = () => {

    return Math.ceil(
        getOtpRemainingTime() /
        1000
    );
};


/*
=========================================================
CLEAR OTP DATA
=========================================================
*/

export const clearOtpData = () => {

    removeStorage(
        OTP_KEY
    );

    removeStorage(
        OTP_METHOD_KEY
    );

    removeStorage(
        OTP_IDENTIFIER_KEY
    );

    removeStorage(
        OTP_CREATED_KEY
    );

    removeStorage(
        OTP_VERIFIED_KEY
    );
};


/*
=========================================================
RESEND VERIFICATION CODE
=========================================================
*/

export const resendVerificationCode =
    async ({
        method,
        identifier,
    } = {}) => {

        return sendVerificationCode({
            method,
            identifier,
        });
    };


/*
=========================================================
GET DEMO OTP
=========================================================

ONLY DEVELOPMENT.

Never expose this in production.
=========================================================
*/

export const getDemoOtp = () => {

    return DEMO_OTP;
};