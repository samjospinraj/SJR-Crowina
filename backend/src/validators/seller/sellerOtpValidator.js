"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER OTP VALIDATORS

   FILE:
   src/validators/seller/sellerOtpValidator.js

   ENDPOINTS:
   ---------------------------------------------------------
   POST /api/seller/send-otp
   POST /api/seller/verify-otp
   POST /api/seller/verify-firebase-phone

   VERIFICATION METHODS:
   ---------------------------------------------------------
   1. email
   2. telegram
   3. sms

   IMPORTANT:
   ---------------------------------------------------------
   EMAIL / TELEGRAM
       ↓
   Backend OTP
       ↓
   /verify-otp

   SMS
       ↓
   Firebase Phone Authentication
       ↓
   Firebase ID Token
       ↓
   /verify-firebase-phone

   SECURITY:
   ---------------------------------------------------------
   ❌ Never store plain OTP
   ❌ Never accept otpHash from client
   ❌ Never validate Firebase private key from client
   ❌ Never receive Firebase service-account credentials
   ❌ Never use Firebase OTP inside /verify-otp
   ========================================================= */

const {
    body,
} = require("express-validator");


/* =========================================================
   ALLOWED VERIFICATION METHODS
========================================================= */

const allowedVerificationMethods = [
    "email",
    "telegram",
    "sms",
];


/* =========================================================
   SEND OTP VALIDATOR

   Registration Form
          ↓
      Send OTP
          ↓
   Email / Telegram / SMS

   NOTE:
   ---------------------------------------------------------
   For SMS:
   This validator only validates registration data.

   Firebase sends the actual SMS OTP from frontend.
========================================================= */

const sellerSendOtpValidator = [

    /* =====================================================
       FIRST NAME *
    ===================================================== */

    body("firstName")

        .exists()
        .withMessage(
            "First name is required."
        )

        .bail()

        .isString()
        .withMessage(
            "First name must be a string."
        )

        .bail()

        .trim()

        .notEmpty()
        .withMessage(
            "First name is required."
        )

        .bail()

        .isLength({
            min: 2,
            max: 50,
        })
        .withMessage(
            "First name must be between 2 and 50 characters."
        )

        .bail()

        .matches(
            /^[A-Za-z\s]+$/
        )
        .withMessage(
            "First name can contain only letters and spaces."
        ),


    /* =====================================================
       LAST NAME *
    ===================================================== */

    body("lastName")

        .exists()
        .withMessage(
            "Last name is required."
        )

        .bail()

        .isString()
        .withMessage(
            "Last name must be a string."
        )

        .bail()

        .trim()

        .notEmpty()
        .withMessage(
            "Last name is required."
        )

        .bail()

        .isLength({
            min: 2,
            max: 50,
        })
        .withMessage(
            "Last name must be between 2 and 50 characters."
        )

        .bail()

        .matches(
            /^[A-Za-z\s]+$/
        )
        .withMessage(
            "Last name can contain only letters and spaces."
        ),


    /* =====================================================
       STORE NAME *
    ===================================================== */

    body("storeName")

        .exists()
        .withMessage(
            "Store name is required."
        )

        .bail()

        .isString()
        .withMessage(
            "Store name must be a string."
        )

        .bail()

        .trim()

        .notEmpty()
        .withMessage(
            "Store name is required."
        )

        .bail()

        .isLength({
            min: 2,
            max: 100,
        })
        .withMessage(
            "Store name must be between 2 and 100 characters."
        )

        .bail()

        .customSanitizer((value) => {
            return String(value)
                .trim()
                .replace(/\s+/g, " ");
        }),


    /* =====================================================
       EMAIL *
    ===================================================== */

    body("email")

        .exists()
        .withMessage(
            "Email is required."
        )

        .bail()

        .isString()
        .withMessage(
            "Email must be a string."
        )

        .bail()

        .trim()

        .notEmpty()
        .withMessage(
            "Email is required."
        )

        .bail()

        .isLength({
            min: 5,
            max: 254,
        })
        .withMessage(
            "Email must be between 5 and 254 characters."
        )

        .bail()

        .isEmail()
        .withMessage(
            "Please enter a valid email address."
        )

        .normalizeEmail(),


    /* =====================================================
       PHONE *

       Used for:
       -----------------------------------------------------
       SMS verification
       Telegram registration contact
       Account contact
    ===================================================== */

    body("phone")

        .exists()
        .withMessage(
            "Phone number is required."
        )

        .bail()

        .isString()
        .withMessage(
            "Phone number must be a string."
        )

        .bail()

        .trim()

        .notEmpty()
        .withMessage(
            "Phone number is required."
        )

        .bail()

        .customSanitizer((value) => {
            return String(value)
                .replace(/\D/g, "");
        })

        .matches(
            /^[6-9][0-9]{9}$/
        )
        .withMessage(
            "Please enter a valid Indian mobile number."
        ),


    /* =====================================================
       VERIFICATION METHOD *

       Supported:
       -----------------------------------------------------
       email
       telegram
       sms

       WhatsApp intentionally removed.
    ===================================================== */

    body("verificationMethod")

        .exists()
        .withMessage(
            "Verification method is required."
        )

        .bail()

        .isString()
        .withMessage(
            "Verification method must be a string."
        )

        .bail()

        .trim()

        .notEmpty()
        .withMessage(
            "Verification method is required."
        )

        .bail()

        .toLowerCase()

        .isIn(
            allowedVerificationMethods
        )
        .withMessage(
            "Verification method must be email, sms, or telegram."
        ),


    /* =====================================================
       TELEGRAM CHAT ID

       Required ONLY when:
       -----------------------------------------------------
       verificationMethod = telegram

       NOT required for:
       -----------------------------------------------------
       email
       sms
    ===================================================== */

    body("telegramChatId")

        .optional({
            nullable: true,
            checkFalsy: true,
        })

        .isString()
        .withMessage(
            "Telegram chat ID must be a string."
        )

        .bail()

        .trim()

        .custom((value, { req }) => {

            const method =
                String(
                    req.body.verificationMethod || ""
                )
                    .trim()
                    .toLowerCase();


            /* ---------------------------------------------
               EMAIL
            --------------------------------------------- */

            if (method === "email") {
                return true;
            }


            /* ---------------------------------------------
               SMS
            --------------------------------------------- */

            if (method === "sms") {
                return true;
            }


            /* ---------------------------------------------
               TELEGRAM
            --------------------------------------------- */

            if (method === "telegram") {

                if (!value) {

                    throw new Error(
                        "Telegram chat ID is required for Telegram verification."
                    );

                }

                if (
                    !/^-?[0-9]+$/.test(value)
                ) {

                    throw new Error(
                        "Invalid Telegram chat ID."
                    );

                }

                return true;
            }


            return true;

        }),


    /* =====================================================
       PASSWORD *

       IMPORTANT:
       -----------------------------------------------------
       DO NOT USE .trim()

       Password must remain exactly as entered.
    ===================================================== */

    body("password")

        .exists()
        .withMessage(
            "Password is required."
        )

        .bail()

        .isString()
        .withMessage(
            "Password must be a string."
        )

        .bail()

        .notEmpty()
        .withMessage(
            "Password is required."
        )

        .bail()

        .isLength({
            min: 8,
            max: 128,
        })
        .withMessage(
            "Password must be between 8 and 128 characters."
        )

        .bail()

        .matches(
            /[A-Z]/
        )
        .withMessage(
            "Password must contain at least one uppercase letter."
        )

        .bail()

        .matches(
            /[a-z]/
        )
        .withMessage(
            "Password must contain at least one lowercase letter."
        )

        .bail()

        .matches(
            /[0-9]/
        )
        .withMessage(
            "Password must contain at least one number."
        )

        .bail()

        .matches(
            /[^A-Za-z0-9]/
        )
        .withMessage(
            "Password must contain at least one special character."
        ),


    /* =====================================================
       CONFIRM PASSWORD *
    ===================================================== */

    body("confirmPassword")

        .exists()
        .withMessage(
            "Confirm password is required."
        )

        .bail()

        .isString()
        .withMessage(
            "Confirm password must be a string."
        )

        .bail()

        .notEmpty()
        .withMessage(
            "Confirm password is required."
        )

        .bail()

        .custom((value, { req }) => {

            if (
                value !== req.body.password
            ) {

                throw new Error(
                    "Passwords do not match."
                );

            }

            return true;

        }),

];


/* =========================================================
   VERIFY OTP VALIDATOR

   Used ONLY for:

   ---------------------------------------------------------
   Email
   Telegram
   ---------------------------------------------------------

   NOT used for Firebase SMS.

   Firebase SMS uses:

   Firebase OTP
        ↓
   Firebase ID Token
        ↓
   /verify-firebase-phone
========================================================= */

const sellerVerifyOtpValidator = [

    /* =====================================================
       EMAIL *
    ===================================================== */

    body("email")

        .exists()
        .withMessage(
            "Email is required."
        )

        .bail()

        .isString()
        .withMessage(
            "Email must be a string."
        )

        .bail()

        .trim()

        .notEmpty()
        .withMessage(
            "Email is required."
        )

        .bail()

        .isLength({
            min: 5,
            max: 254,
        })
        .withMessage(
            "Email must be between 5 and 254 characters."
        )

        .bail()

        .isEmail()
        .withMessage(
            "Please enter a valid email address."
        )

        .normalizeEmail(),


    /* =====================================================
       PHONE *
    ===================================================== */

    body("phone")

        .exists()
        .withMessage(
            "Phone number is required."
        )

        .bail()

        .isString()
        .withMessage(
            "Phone number must be a string."
        )

        .bail()

        .trim()

        .notEmpty()
        .withMessage(
            "Phone number is required."
        )

        .bail()

        .customSanitizer((value) => {

            return String(value)
                .replace(/\D/g, "");

        })

        .matches(
            /^[6-9][0-9]{9}$/
        )
        .withMessage(
            "Please enter a valid Indian mobile number."
        ),


    /* =====================================================
       OTP *

       Exactly 6 digits.
    ===================================================== */

    body("otp")

        .exists()
        .withMessage(
            "OTP is required."
        )

        .bail()

        .isString()
        .withMessage(
            "OTP must be a string."
        )

        .bail()

        .trim()

        .notEmpty()
        .withMessage(
            "OTP is required."
        )

        .bail()

        .matches(
            /^[0-9]{6}$/
        )
        .withMessage(
            "OTP must contain exactly 6 digits."
        ),


    /* =====================================================
       VERIFICATION METHOD *
    ===================================================== */

    body("verificationMethod")

        .exists()
        .withMessage(
            "Verification method is required."
        )

        .bail()

        .isString()
        .withMessage(
            "Verification method must be a string."
        )

        .bail()

        .trim()

        .notEmpty()
        .withMessage(
            "Verification method is required."
        )

        .bail()

        .toLowerCase()

        .isIn(
            allowedVerificationMethods
        )
        .withMessage(
            "Verification method must be email, sms, or telegram."
        ),


    /* =====================================================
       TELEGRAM CHAT ID

       Required ONLY for Telegram.
    ===================================================== */

    body("telegramChatId")

        .optional({
            nullable: true,
            checkFalsy: true,
        })

        .isString()
        .withMessage(
            "Telegram chat ID must be a string."
        )

        .bail()

        .trim()

        .custom((value, { req }) => {

            const method =
                String(
                    req.body.verificationMethod || ""
                )
                    .trim()
                    .toLowerCase();


            if (
                method === "email"
            ) {
                return true;
            }


            if (
                method === "sms"
            ) {
                return true;
            }


            if (
                method === "telegram"
            ) {

                if (!value) {

                    throw new Error(
                        "Telegram chat ID is required for Telegram verification."
                    );

                }


                if (
                    !/^-?[0-9]+$/.test(value)
                ) {

                    throw new Error(
                        "Invalid Telegram chat ID."
                    );

                }


                return true;

            }


            return true;

        }),

];


/* =========================================================
   FIREBASE PHONE VERIFICATION VALIDATOR

   Endpoint:
   ---------------------------------------------------------
   POST /api/seller/verify-firebase-phone

   Request:

   {
       "registrationId": "...",
       "firebaseIdToken": "..."
   }

   IMPORTANT:
   ---------------------------------------------------------
   The frontend sends the Firebase ID token.

   The backend verifies the token using:

   Firebase Admin SDK

   The backend then checks:

   Firebase phone number
          ↓
   SellerRegistration.phone
          ↓
   MATCH
          ↓
   Phone verified

   NEVER send:
   ---------------------------------------------------------
   ❌ Firebase service account JSON
   ❌ Firebase private key
   ❌ Firebase API secret
   ❌ Raw Firebase OTP
========================================================= */

const sellerFirebasePhoneVerifyValidator = [

    /* =====================================================
       REGISTRATION ID *
    ===================================================== */

    body("registrationId")

        .exists()
        .withMessage(
            "Registration ID is required."
        )

        .bail()

        .isString()
        .withMessage(
            "Registration ID must be a string."
        )

        .bail()

        .trim()

        .notEmpty()
        .withMessage(
            "Registration ID is required."
        )

        .bail()

        .isLength({
            min: 1,
            max: 100,
        })
        .withMessage(
            "Invalid registration ID."
        ),


    /* =====================================================
       FIREBASE ID TOKEN *
    ===================================================== */

    body("firebaseIdToken")

        .exists()
        .withMessage(
            "Firebase ID token is required."
        )

        .bail()

        .isString()
        .withMessage(
            "Firebase ID token must be a string."
        )

        .bail()

        .trim()

        .notEmpty()
        .withMessage(
            "Firebase ID token is required."
        )

        .bail()

        .isLength({
            min: 100,
            max: 10000,
        })
        .withMessage(
            "Invalid Firebase ID token."
        ),

];


/* =========================================================
   EXPORT
========================================================= */

module.exports = {

    sellerSendOtpValidator,

    sellerVerifyOtpValidator,

    sellerFirebasePhoneVerifyValidator,

    allowedVerificationMethods,

};