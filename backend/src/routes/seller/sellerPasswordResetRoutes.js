"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PASSWORD RESET ROUTES
   FILE: src/routes/seller/sellerPasswordResetRoutes.js

   PUBLIC ENDPOINTS (no JWT):
   ---------------------------------------------------------
   POST /request              → start a reset (link or OTP)
   POST /resend               → resend the same reset
   GET  /verify               → validate link token
   POST /verify-otp           → validate Telegram OTP
   POST /reset                → set new password
   GET  /status/:resetId      → safe status lookup
   POST /cancel               → cancel a reset
========================================================= */

const express = require("express");
const router = express.Router();

/* =========================================================
   CONTROLLERS
========================================================= */

const {
    requestSellerPasswordReset,
    resendSellerPasswordReset,
    verifySellerPasswordResetToken,
    verifySellerPasswordResetOtp,
    resetSellerPassword,
    getSellerPasswordResetStatus,
    cancelSellerPasswordReset,
} = require("../../controllers/seller/sellerPasswordResetController");

/* =========================================================
   VALIDATORS
========================================================= */

const {
    sellerPasswordResetRequestValidator,
    sellerPasswordResetResendValidator,
    sellerPasswordResetVerifyTokenValidator,
    sellerPasswordResetVerifyOtpValidator,
    sellerPasswordResetConfirmValidator,
    sellerPasswordResetCancelValidator,
} = require("../../validators/seller");

/* =========================================================
   MIDDLEWARE
========================================================= */

const validationMiddleware = require("../../middleware/validationMiddleware");

/* =========================================================
   RATE LIMITERS
   ---------------------------------------------------------
   Prefer the shared rate limiter module. Fall back to a
   pass-through if the module is missing or does not export
   the password-reset limiters yet, so this file can never
   crash at require-time.
========================================================= */

let sellerPasswordResetRequestLimiter;
let sellerPasswordResetVerifyLimiter;
let sellerPasswordResetResetLimiter;

try {
    const limiterMod = require("../../middleware/seller/sellerAuthRateLimiters");

    sellerPasswordResetRequestLimiter =
        limiterMod.sellerPasswordResetRequestLimiter ||
        limiterMod.sellerOtpSendLimiter ||
        ((_req, _res, next) => next());

    sellerPasswordResetVerifyLimiter =
        limiterMod.sellerPasswordResetVerifyLimiter ||
        limiterMod.sellerOtpVerifyLimiter ||
        ((_req, _res, next) => next());

    sellerPasswordResetResetLimiter =
        limiterMod.sellerPasswordResetResetLimiter ||
        limiterMod.sellerOtpVerifyLimiter ||
        ((_req, _res, next) => next());
} catch {
    const passThrough = (_req, _res, next) => next();
    sellerPasswordResetRequestLimiter = passThrough;
    sellerPasswordResetVerifyLimiter = passThrough;
    sellerPasswordResetResetLimiter = passThrough;
}

/* =========================================================
   requireJsonBody (with fallback)
========================================================= */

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

const resetBodyParser = express.json({ limit: "8kb" });

/* =========================================================
   ✅ BOOT-TIME GUARD
   ---------------------------------------------------------
   Fails fast with a SPECIFIC message naming the missing
   export, instead of the opaque
     "argument handler must be a function"
   that Express throws when a router.<verb> call receives
   `undefined`.

   Every entry below MUST be a function (or, for validators,
   an array of functions). If any is not, the app refuses to
   boot and names exactly what to fix.
========================================================= */

function assertFunction(name, value) {
    if (typeof value !== "function") {
        throw new Error(
            `[sellerPasswordResetRoutes] "${name}" is not a function ` +
            `(received: ${value === undefined ? "undefined" : typeof value}). ` +
            `Check the exports of the importing module.`
        );
    }
}

function assertValidator(name, value) {
    if (!Array.isArray(value) || value.length === 0) {
        throw new Error(
            `[sellerPasswordResetRoutes] "${name}" is not a non-empty middleware array ` +
            `(received: ${value === undefined ? "undefined" : Array.isArray(value) ? "empty array" : typeof value}). ` +
            `Check the exports of src/validators/seller/index.js.`
        );
    }
    for (let i = 0; i < value.length; i += 1) {
        if (typeof value[i] !== "function") {
            throw new Error(
                `[sellerPasswordResetRoutes] "${name}[${i}]" is not a function.`
            );
        }
    }
}

/* ---- Controllers ---- */
assertFunction("requestSellerPasswordReset",     requestSellerPasswordReset);
assertFunction("resendSellerPasswordReset",      resendSellerPasswordReset);
assertFunction("verifySellerPasswordResetToken", verifySellerPasswordResetToken);
assertFunction("verifySellerPasswordResetOtp",   verifySellerPasswordResetOtp);
assertFunction("resetSellerPassword",            resetSellerPassword);
assertFunction("getSellerPasswordResetStatus",   getSellerPasswordResetStatus);
assertFunction("cancelSellerPasswordReset",      cancelSellerPasswordReset);

/* ---- Validators ---- */
assertValidator("sellerPasswordResetRequestValidator",     sellerPasswordResetRequestValidator);
assertValidator("sellerPasswordResetResendValidator",      sellerPasswordResetResendValidator);
assertValidator("sellerPasswordResetVerifyTokenValidator", sellerPasswordResetVerifyTokenValidator);
assertValidator("sellerPasswordResetVerifyOtpValidator",   sellerPasswordResetVerifyOtpValidator);
assertValidator("sellerPasswordResetConfirmValidator",     sellerPasswordResetConfirmValidator);
assertValidator("sellerPasswordResetCancelValidator",      sellerPasswordResetCancelValidator);

/* ---- Shared middleware ---- */
assertFunction("validationMiddleware",       validationMiddleware);
assertFunction("requireJsonBody",            requireJsonBody);
assertFunction("resetBodyParser",            resetBodyParser);

/* ---- Rate limiters (must be functions — never undefined) ---- */
assertFunction("sellerPasswordResetRequestLimiter", sellerPasswordResetRequestLimiter);
assertFunction("sellerPasswordResetVerifyLimiter",  sellerPasswordResetVerifyLimiter);
assertFunction("sellerPasswordResetResetLimiter",   sellerPasswordResetResetLimiter);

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
   POST /request
========================================================= */

router.post(
    "/request",
    noStore,
    resetBodyParser,
    requireJsonBody,
    sellerPasswordResetRequestLimiter,
    sellerPasswordResetRequestValidator,
    validationMiddleware,
    requestSellerPasswordReset
);

/* =========================================================
   POST /resend
========================================================= */

router.post(
    "/resend",
    noStore,
    resetBodyParser,
    requireJsonBody,
    sellerPasswordResetRequestLimiter,
    sellerPasswordResetResendValidator,
    validationMiddleware,
    resendSellerPasswordReset
);

/* =========================================================
   GET /verify?token=...
========================================================= */

router.get(
    "/verify",
    noStore,
    sellerPasswordResetVerifyLimiter,
    sellerPasswordResetVerifyTokenValidator,
    validationMiddleware,
    verifySellerPasswordResetToken
);

router.head(
    "/verify",
    noStore,
    sellerPasswordResetVerifyLimiter,
    sellerPasswordResetVerifyTokenValidator,
    validationMiddleware,
    verifySellerPasswordResetToken
);

/* =========================================================
   POST /verify-otp
========================================================= */

router.post(
    "/verify-otp",
    noStore,
    resetBodyParser,
    requireJsonBody,
    sellerPasswordResetVerifyLimiter,
    sellerPasswordResetVerifyOtpValidator,
    validationMiddleware,
    verifySellerPasswordResetOtp
);

router.head(
    "/verify-otp",
    noStore,
    sellerPasswordResetVerifyLimiter,
    sellerPasswordResetVerifyOtpValidator,
    validationMiddleware,
    verifySellerPasswordResetOtp
);

/* =========================================================
   POST /reset
========================================================= */

router.post(
    "/reset",
    noStore,
    resetBodyParser,
    requireJsonBody,
    sellerPasswordResetResetLimiter,
    sellerPasswordResetConfirmValidator,
    validationMiddleware,
    resetSellerPassword
);

/* =========================================================
   GET /status/:resetId
========================================================= */

router.get(
    "/status/:resetId",
    noStore,
    sellerPasswordResetVerifyLimiter,
    getSellerPasswordResetStatus
);

router.head(
    "/status/:resetId",
    noStore,
    sellerPasswordResetVerifyLimiter,
    getSellerPasswordResetStatus
);

/* =========================================================
   POST /cancel
========================================================= */

router.post(
    "/cancel",
    noStore,
    resetBodyParser,
    requireJsonBody,
    sellerPasswordResetVerifyLimiter,
    sellerPasswordResetCancelValidator,
    validationMiddleware,
    cancelSellerPasswordReset
);

/* =========================================================
   OPTIONS PREFLIGHT
========================================================= */

router.options("/request",      preflight(["POST", "OPTIONS"]));
router.options("/resend",       preflight(["POST", "OPTIONS"]));
router.options("/verify",       preflight(["GET", "HEAD", "OPTIONS"]));
router.options("/verify-otp",   preflight(["POST", "HEAD", "OPTIONS"]));
router.options("/reset",        preflight(["POST", "OPTIONS"]));
router.options("/status/:resetId", preflight(["GET", "HEAD", "OPTIONS"]));
router.options("/cancel",       preflight(["POST", "OPTIONS"]));

/* =========================================================
   405 FALLBACKS
========================================================= */

router.all("/request",      methodNotAllowed(["POST", "OPTIONS"]));
router.all("/resend",       methodNotAllowed(["POST", "OPTIONS"]));
router.all("/verify",       methodNotAllowed(["GET", "HEAD", "OPTIONS"]));
router.all("/verify-otp",   methodNotAllowed(["POST", "HEAD", "OPTIONS"]));
router.all("/reset",        methodNotAllowed(["POST", "OPTIONS"]));
router.all("/status/:resetId", methodNotAllowed(["GET", "HEAD", "OPTIONS"]));
router.all("/cancel",       methodNotAllowed(["POST", "OPTIONS"]));

/* =========================================================
   EXPORT
========================================================= */

module.exports = router;

module.exports.ROUTE_MANIFEST = Object.freeze(
    [
        { method: "POST", path: "/request",        protected: false },
        { method: "POST", path: "/resend",         protected: false },
        { method: "GET",  path: "/verify",         protected: false },
        { method: "HEAD", path: "/verify",         protected: false },
        { method: "POST", path: "/verify-otp",     protected: false },
        { method: "HEAD", path: "/verify-otp",     protected: false },
        { method: "POST", path: "/reset",          protected: false },
        { method: "GET",  path: "/status/:resetId", protected: false },
        { method: "HEAD", path: "/status/:resetId", protected: false },
        { method: "POST", path: "/cancel",         protected: false },
        { method: "OPTIONS", path: "/request",        protected: false },
        { method: "OPTIONS", path: "/resend",         protected: false },
        { method: "OPTIONS", path: "/verify",         protected: false },
        { method: "OPTIONS", path: "/verify-otp",     protected: false },
        { method: "OPTIONS", path: "/reset",          protected: false },
        { method: "OPTIONS", path: "/status/:resetId", protected: false },
        { method: "OPTIONS", path: "/cancel",         protected: false },
    ].map(Object.freeze)
);