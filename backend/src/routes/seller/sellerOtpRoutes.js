"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER OTP ROUTES
   FILE: src/routes/seller/sellerOtpRoutes.js
========================================================= */

const express = require("express");
const router = express.Router();

/* =========================================================
   CONTROLLERS
   ========================================================= */

const {
    sendSellerOtp,
    verifySellerOtp,
    resendSellerOtp,
    checkSellerTelegramLinkStatus,
    verifySellerFirebasePhone,
} = require("../../controllers/seller/sellerOtpController");

/* =========================================================
   VALIDATORS
   ========================================================= */

const {
    sellerSendOtpValidator,
    sellerVerifyOtpValidator,
    sellerFirebasePhoneVerifyValidator,
} = require("../../validators/seller/sellerOtpValidator");

/* =========================================================
   MIDDLEWARE
   ========================================================= */

const validationMiddleware = require("../../middleware/validationMiddleware");

/* ✅ FIX: Correct path — middleware is in `seller/` subdir */
const {
    sellerOtpVerifyLimiter,
    sellerOtpSendLimiter,
    sellerTelegramStatusLimiter,
} = require("../../middleware/seller/sellerAuthRateLimiters");

/* ✅ FIX: Fallback if admin middleware doesn't exist */
let requireJsonBody;
try {
    ({ requireJsonBody } = require("../../middleware/admin/validateAdminAuthInput.js"));
} catch {
    requireJsonBody = (req, res, next) => {
        if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
            return next();
        }
        const ct = String(req.headers["content-type"] || "").toLowerCase();
        if (!ct.startsWith("application/json")) {
            return res.status(415).json({
                success: false,
                code: "UNSUPPORTED_MEDIA_TYPE",
                message: "Content-Type must be application/json.",
            });
        }
        return next();
    };
}

/* =========================================================
   ROUTE-LEVEL BODY PARSER (8 KB)
   ========================================================= */

const otpBodyParser = express.json({ limit: "8kb" });

/* =========================================================
   HELPERS
   ========================================================= */

function noStore(_req, res, next) {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
    next();
}

function methodNotAllowed(allowedMethods) {
    const allow = allowedMethods.join(", ");
    return function methodNotAllowedHandler(_req, res) {
        res.set("Allow", allow);
        res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
        res.set("Pragma", "no-cache");
        return res.status(405).json({
            success: false,
            code: "METHOD_NOT_ALLOWED",
            message: `Method not allowed. Allowed: ${allow}.`,
        });
    };
}

function preflight(allowedMethods) {
    const allow = allowedMethods.join(", ");
    return function preflightHandler(_req, res) {
        res.set("Allow", allow);
        res.set("Access-Control-Allow-Methods", allow);
        res.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Request-Id");
        res.set("Access-Control-Expose-Headers", "X-Request-Id");
        res.set("Access-Control-Max-Age", "600");
        res.set("Vary", "Origin, Access-Control-Request-Method, Access-Control-Request-Headers");
        return res.sendStatus(204);
    };
}

/* =========================================================
   POST /send-otp
   ========================================================= */

router.post(
    "/send-otp",
    noStore,
    otpBodyParser,
    requireJsonBody,
    sellerOtpSendLimiter,
    sellerSendOtpValidator,
    validationMiddleware,
    sendSellerOtp
);

/* =========================================================
   GET /telegram-link-status
   ========================================================= */

router.get(
    "/telegram-link-status",
    noStore,
    sellerTelegramStatusLimiter,
    checkSellerTelegramLinkStatus
);

router.head(
    "/telegram-link-status",
    noStore,
    sellerTelegramStatusLimiter,
    checkSellerTelegramLinkStatus
);

/* =========================================================
   POST /resend-otp
   ========================================================= */

router.post(
    "/resend-otp",
    noStore,
    otpBodyParser,
    requireJsonBody,
    sellerOtpSendLimiter,
    resendSellerOtp
);

/* =========================================================
   POST /verify-otp
   ========================================================= */

router.post(
    "/verify-otp",
    noStore,
    otpBodyParser,
    requireJsonBody,
    sellerOtpVerifyLimiter,
    sellerVerifyOtpValidator,
    validationMiddleware,
    verifySellerOtp
);

router.head(
    "/verify-otp",
    noStore,
    sellerOtpVerifyLimiter,
    sellerVerifyOtpValidator,
    validationMiddleware,
    verifySellerOtp
);

/* =========================================================
   POST /verify-firebase-phone
   ========================================================= */

router.post(
    "/verify-firebase-phone",
    noStore,
    otpBodyParser,
    requireJsonBody,
    sellerOtpVerifyLimiter,
    sellerFirebasePhoneVerifyValidator,
    validationMiddleware,
    verifySellerFirebasePhone
);

router.head(
    "/verify-firebase-phone",
    noStore,
    sellerOtpVerifyLimiter,
    sellerFirebasePhoneVerifyValidator,
    validationMiddleware,
    verifySellerFirebasePhone
);

/* =========================================================
   OPTIONS PREFLIGHT
   ========================================================= */

router.options("/send-otp", preflight(["POST", "OPTIONS"]));
router.options("/telegram-link-status", preflight(["GET", "HEAD", "OPTIONS"]));
router.options("/resend-otp", preflight(["POST", "OPTIONS"]));
router.options("/verify-otp", preflight(["POST", "HEAD", "OPTIONS"]));
router.options("/verify-firebase-phone", preflight(["POST", "HEAD", "OPTIONS"]));

/* =========================================================
   405 FALLBACKS
   ========================================================= */

router.all("/send-otp", methodNotAllowed(["POST", "OPTIONS"]));
router.all("/telegram-link-status", methodNotAllowed(["GET", "HEAD", "OPTIONS"]));
router.all("/resend-otp", methodNotAllowed(["POST", "OPTIONS"]));
router.all("/verify-otp", methodNotAllowed(["POST", "HEAD", "OPTIONS"]));
router.all("/verify-firebase-phone", methodNotAllowed(["POST", "HEAD", "OPTIONS"]));

/* =========================================================
   EXPORT
   ========================================================= */

module.exports = router;

module.exports.ROUTE_MANIFEST = Object.freeze(
    [
        { method: "POST", path: "/send-otp", protected: false },
        { method: "GET", path: "/telegram-link-status", protected: false },
        { method: "HEAD", path: "/telegram-link-status", protected: false },
        { method: "POST", path: "/resend-otp", protected: false },
        { method: "POST", path: "/verify-otp", protected: false },
        { method: "HEAD", path: "/verify-otp", protected: false },
        { method: "POST", path: "/verify-firebase-phone", protected: false },
        { method: "HEAD", path: "/verify-firebase-phone", protected: false },
        { method: "OPTIONS", path: "/send-otp", protected: false },
        { method: "OPTIONS", path: "/telegram-link-status", protected: false },
        { method: "OPTIONS", path: "/resend-otp", protected: false },
        { method: "OPTIONS", path: "/verify-otp", protected: false },
        { method: "OPTIONS", path: "/verify-firebase-phone", protected: false },
    ].map(Object.freeze)
);