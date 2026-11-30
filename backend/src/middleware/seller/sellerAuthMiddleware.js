"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER AUTHENTICATION MIDDLEWARE
   FILE: src/middleware/seller/sellerAuthMiddleware.js
========================================================= */

const jwt = require("jsonwebtoken");

/* =========================================================
   ENV
========================================================= */

let env = {};
try {
    env = require("../../config/env") || {};
} catch {
    env = {};
}

/* =========================================================
   JWT CONFIGURATION
========================================================= */

const JWT_AUDIENCE = "sjr-crownia-seller";
const JWT_ISSUER = "sjr-crownia";
const JWT_ALGORITHM = "HS256";
const JWT_CLOCK_TOLERANCE_SECONDS = 60;
const JWT_ALGORITHMS = [JWT_ALGORITHM];

/* =========================================================
   SELLER ID VALIDATION
========================================================= */

const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NUMERIC_ID_PATTERN = /^[1-9]\d{0,14}$/;

function normalizeSellerId(raw) {
    if (raw === null || raw === undefined) return null;
    if (typeof raw === "number") {
        if (!Number.isSafeInteger(raw) || raw <= 0) return null;
        return String(raw);
    }
    if (typeof raw !== "string") return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const lowered = trimmed.toLowerCase();
    if (UUID_V4_PATTERN.test(lowered)) return lowered;
    if (!/^\d+$/.test(trimmed)) return null;
    const stripped = trimmed.replace(/^0+/, "");
    if (!stripped) return null;
    if (!NUMERIC_ID_PATTERN.test(stripped)) return null;
    const n = Number(stripped);
    if (!Number.isSafeInteger(n) || n <= 0) return null;
    return String(n);
}

/* =========================================================
   SECRET RESOLUTION
========================================================= */

function resolveJwtSecret() {
    const fromEnv = env && typeof env === "object" ? env.jwtSecret : null;
    if (typeof fromEnv === "string" && fromEnv.trim()) return fromEnv.trim();
    const fromProcess = process.env.JWT_SECRET;
    if (typeof fromProcess === "string" && fromProcess.trim()) return fromProcess.trim();
    return null;
}

/* =========================================================
   HEADER HELPERS
========================================================= */

function setNoStore(res) {
    if (typeof res?.set !== "function") return;
    try {
        res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
        res.set("Pragma", "no-cache");
    } catch {
        /* ignore */
    }
}

const getBearerToken = (req) => {
    const authHeader = req.headers?.authorization;
    if (!authHeader || typeof authHeader !== "string") return null;
    const trimmed = authHeader.trim();
    if (!trimmed.startsWith("Bearer ")) return null;
    const token = trimmed.slice(7).trim();
    if (!token) return null;
    if (/\s/.test(token)) return null;
    return token;
};

/* =========================================================
   VERIFY SELLER JWT
========================================================= */

const verifySellerJwt = (token) => {
    try {
        const secret = resolveJwtSecret();
        if (!secret) {
            return {
                valid: false,
                configurationError: true,
                error: new Error("JWT_SECRET is not configured."),
            };
        }
        let decoded;
        try {
            decoded = jwt.verify(token, secret, {
                algorithms: JWT_ALGORITHMS,
                audience: JWT_AUDIENCE,
                issuer: JWT_ISSUER,
                clockTolerance: JWT_CLOCK_TOLERANCE_SECONDS,
            });
        } catch (verifyError) {
            return { valid: false, error: verifyError };
        }
        if (!decoded || typeof decoded !== "object") {
            return { valid: false, error: new Error("Invalid JWT payload.") };
        }

        const rawSellerId = decoded.sellerId ?? decoded.id ?? decoded.sub;
        const sellerId = normalizeSellerId(rawSellerId);
        if (sellerId === null) {
            return {
                valid: false,
                error: new Error("Seller ID is missing or malformed in JWT."),
            };
        }

        const rawRole = decoded.role === null || decoded.role === undefined
            ? ""
            : String(decoded.role).trim().toLowerCase();

        if (rawRole !== "seller") {
            return {
                valid: false,
                forbidden: true,
                error: new Error("Seller role is required."),
            };
        }

        const rawStatus = decoded.status === null || decoded.status === undefined
            ? ""
            : String(decoded.status).trim().toLowerCase();

        if (rawStatus && rawStatus !== "active") {
            return {
                valid: false,
                forbidden: true,
                inactive: true,
                error: new Error("Seller account is not active."),
            };
        }

        return { valid: true, token, decoded, sellerId };
    } catch (error) {
        return { valid: false, error };
    }
};

/* =========================================================
   MIDDLEWARE 1 — REQUIRED SELLER AUTH
========================================================= */

const sellerAuthMiddleware = (req, res, next) => {
    try {
        setNoStore(res);
        const token = getBearerToken(req);
        if (!token) {
            return res.status(401).json({
                success: false,
                code: "TOKEN_REQUIRED",
                message: "Seller authentication required.",
            });
        }

        const result = verifySellerJwt(token);

        if (result.configurationError) {
            console.error("❌ JWT_SECRET is not configured.");
            return res.status(500).json({
                success: false,
                code: "AUTH_CONFIG_ERROR",
                message: "Authentication service is not configured.",
            });
        }

        if (!result.valid) {
            if (result.error?.name === "TokenExpiredError") {
                return res.status(401).json({
                    success: false,
                    code: "TOKEN_EXPIRED",
                    message: "Seller authentication token has expired. Please login again.",
                    requiresLogin: true,
                    requiresOtp: true,
                });
            }
            if (result.error?.name === "NotBeforeError") {
                return res.status(401).json({
                    success: false,
                    code: "TOKEN_NOT_ACTIVE",
                    message: "Seller authentication token is not active yet.",
                    requiresLogin: true,
                    requiresOtp: true,
                });
            }
            if (result.forbidden || result.inactive) {
                return res.status(403).json({
                    success: false,
                    code: "SELLER_ACCESS_DENIED",
                    message: "Your seller account is not active.",
                });
            }
            return res.status(401).json({
                success: false,
                code: "INVALID_TOKEN",
                message: "Invalid seller authentication token.",
                requiresLogin: true,
                requiresOtp: true,
            });
        }

        /* ✅ FIX: Fallback for email if JWT has no email claim */
        const email =
            result.decoded.email ||
            result.decoded.preferred_username ||
            null;

        req.seller = {
            id: result.sellerId,
            email,
            role: "seller",
            status: "active",
        };
        req.sellerToken = result.token;
        req.isSellerAuthenticated = true;
        return next();
    } catch (error) {
        console.error("❌ Seller authentication error:", error);
        setNoStore(res);
        return res.status(401).json({
            success: false,
            code: "AUTHENTICATION_ERROR",
            message: "Unable to authenticate seller.",
        });
    }
};

/* =========================================================
   MIDDLEWARE 2 — OPTIONAL SELLER AUTH
========================================================= */

const optionalSellerAuth = (req, res, next) => {
    try {
        setNoStore(res);
        req.seller = null;
        req.sellerToken = null;
        req.isSellerAuthenticated = false;
        delete req.authError;

        const token = getBearerToken(req);
        if (!token) return next();

        const result = verifySellerJwt(token);

        if (result.configurationError) {
            console.error("❌ JWT_SECRET is not configured. Login will proceed unauthenticated.");
            req.authError = "AUTH_CONFIG_ERROR";
            return next();
        }

        if (result.valid) {
            const email =
                result.decoded.email ||
                result.decoded.preferred_username ||
                null;
            req.seller = {
                id: result.sellerId,
                email,
                role: "seller",
                status: "active",
            };
            req.sellerToken = result.token;
            req.isSellerAuthenticated = true;
            return next();
        }

        if (result.error?.name === "TokenExpiredError") req.authError = "TOKEN_EXPIRED";
        else if (result.error?.name === "NotBeforeError") req.authError = "TOKEN_NOT_ACTIVE";
        else if (result.forbidden || result.inactive) req.authError = "TOKEN_FORBIDDEN";
        else req.authError = "INVALID_TOKEN";

        req.seller = null;
        req.sellerToken = null;
        req.isSellerAuthenticated = false;
        return next();
    } catch (error) {
        console.error("❌ Optional seller authentication error:", error);
        setNoStore(res);
        req.seller = null;
        req.sellerToken = null;
        req.isSellerAuthenticated = false;
        req.authError = "INVALID_TOKEN";
        return next();
    }
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = sellerAuthMiddleware;
module.exports.sellerAuthMiddleware = sellerAuthMiddleware;
module.exports.optionalSellerAuth = optionalSellerAuth;
module.exports.getBearerToken = getBearerToken;
module.exports.verifySellerJwt = verifySellerJwt;
module.exports.normalizeSellerId = normalizeSellerId;
module.exports.JWT_AUDIENCE = JWT_AUDIENCE;
module.exports.JWT_ISSUER = JWT_ISSUER;
module.exports.JWT_ALGORITHM = JWT_ALGORITHM;
module.exports.JWT_ALGORITHMS = JWT_ALGORITHMS;
module.exports.JWT_CLOCK_TOLERANCE_SECONDS = JWT_CLOCK_TOLERANCE_SECONDS;