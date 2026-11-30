"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER AUTH ROUTES
   FILE: src/routes/seller/sellerAuthRoutes.js
========================================================= */

const express = require("express");
const router = express.Router();

/* =========================================================
   CONTROLLERS
   ========================================================= */

const {
    registerSeller,
    loginSeller,
    verifySellerLoginOtp,
    resendSellerLoginOtp,
    logoutSeller,
} = require("../../controllers/seller/sellerAuthController");

/* =========================================================
   VALIDATORS
   ========================================================= */

const sellerRegisterValidator = require("../../validators/seller/sellerRegisterValidator");
const sellerLoginValidator = require("../../validators/seller/sellerLoginValidator");
const sellerLoginOtpValidator = require("../../validators/seller/sellerLoginOtpValidator");

/* ✅ FIX: Import the resend validator.
 *    Fallback to a minimal inline validator if the file
 *    is not yet created. */
let sellerLoginResendValidator;
try {
    const resendMod = require("../../validators/seller/sellerLoginResendValidator");
    sellerLoginResendValidator =
        typeof resendMod === "function"
            ? resendMod
            : resendMod.sellerLoginResendValidator || resendMod.sellerIdValidator;
} catch {
    const { body } = require("express-validator");
    sellerLoginResendValidator = [
        body("sellerId")
            .trim()
            .notEmpty().withMessage("Seller ID is required.").bail()
            .isInt({ min: 1 }).withMessage("Seller ID must be a positive integer.").bail()
            .toInt(),
    ];
}

/* =========================================================
   MIDDLEWARE
   ========================================================= */

const validationMiddleware = require("../../middleware/validationMiddleware");

/* ✅ FIX: Correct path — middleware is in `seller/` subdir */
const {
    sellerAuthMiddleware,
    optionalSellerAuth,
} = require("../../middleware/seller/sellerAuthMiddleware");

/* ✅ FIX: Correct path — rate limiters file is pluralized */
const {
    sellerLoginLimiter,
    sellerOtpVerifyLimiter,
    sellerOtpSendLimiter,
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

const authBodyParser = express.json({ limit: "8kb" });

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
   POST /register
   ========================================================= */

router.post(
    "/register",
    noStore,
    authBodyParser,
    requireJsonBody,
    sellerRegisterValidator,
    validationMiddleware,
    registerSeller
);

/* =========================================================
   POST /login
   ========================================================= */

router.post(
    "/login",
    noStore,
    authBodyParser,
    requireJsonBody,
    sellerLoginLimiter,
    optionalSellerAuth,
    sellerLoginValidator,
    validationMiddleware,
    loginSeller
);

/* =========================================================
   POST /login/verify-otp
   ========================================================= */

router.post(
    "/login/verify-otp",
    noStore,
    authBodyParser,
    requireJsonBody,
    sellerOtpVerifyLimiter,
    sellerLoginOtpValidator,
    validationMiddleware,
    verifySellerLoginOtp
);

router.head(
    "/login/verify-otp",
    noStore,
    sellerOtpVerifyLimiter,
    sellerLoginOtpValidator,
    validationMiddleware,
    verifySellerLoginOtp
);

/* =========================================================
   POST /login/resend-otp
   ========================================================= */

router.post(
    "/login/resend-otp",
    noStore,
    authBodyParser,
    requireJsonBody,
    sellerOtpSendLimiter,
    sellerLoginResendValidator,
    validationMiddleware,
    resendSellerLoginOtp
);

/* =========================================================
   POST /logout
   ========================================================= */

router.post(
    "/logout",
    noStore,
    sellerAuthMiddleware,
    logoutSeller
);

/* =========================================================
   OPTIONS PREFLIGHT
   ========================================================= */

router.options("/register", preflight(["POST", "OPTIONS"]));
router.options("/login", preflight(["POST", "OPTIONS"]));
router.options("/login/verify-otp", preflight(["POST", "HEAD", "OPTIONS"]));
router.options("/login/resend-otp", preflight(["POST", "OPTIONS"]));
router.options("/logout", preflight(["POST", "OPTIONS"]));

/* =========================================================
   405 FALLBACKS
   ========================================================= */

router.all("/register", methodNotAllowed(["POST", "OPTIONS"]));
router.all("/login", methodNotAllowed(["POST", "OPTIONS"]));
router.all("/login/verify-otp", methodNotAllowed(["POST", "HEAD", "OPTIONS"]));
router.all("/login/resend-otp", methodNotAllowed(["POST", "OPTIONS"]));
router.all("/logout", methodNotAllowed(["POST", "OPTIONS"]));

/* =========================================================
   EXPORT
   ========================================================= */

module.exports = router;

module.exports.ROUTE_MANIFEST = Object.freeze(
    [
        { method: "POST", path: "/register", protected: false },
        { method: "POST", path: "/login", protected: false, optionalAuth: true },
        { method: "POST", path: "/login/verify-otp", protected: false },
        { method: "HEAD", path: "/login/verify-otp", protected: false },
        { method: "POST", path: "/login/resend-otp", protected: false },
        { method: "POST", path: "/logout", protected: true },
        { method: "OPTIONS", path: "/register", protected: false },
        { method: "OPTIONS", path: "/login", protected: false },
        { method: "OPTIONS", path: "/login/verify-otp", protected: false },
        { method: "OPTIONS", path: "/login/resend-otp", protected: false },
        { method: "OPTIONS", path: "/logout", protected: false },
    ].map(Object.freeze)
);