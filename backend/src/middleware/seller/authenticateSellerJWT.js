"use strict";

const jwt = require("jsonwebtoken");

/* =========================================================
   AUTHENTICATE SELLER JWT
   ---------------------------------------------------------
   Purpose:
   - Verify Seller JWT
   - Validate Bearer token
   - Validate JWT issuer + audience
   - Attach authenticated seller to req.seller
   - Attach authenticated user to req.user
   - Never trust sellerId / role from request body
========================================================= */

const authenticateSellerJWT = (req, res, next) => {
  try {
    /* =====================================================
       JWT SECRET
    ===================================================== */

    const jwtSecret = process.env.JWT_SECRET;

    if (!jwtSecret) {
      console.error(
        "[AUTH] JWT_SECRET is missing from environment variables."
      );

      return res.status(500).json({
        success: false,
        message: "Server authentication configuration error.",
      });
    }

    /* =====================================================
       AUTHORIZATION HEADER
    ===================================================== */

    const authorization = req.headers.authorization;

    if (!authorization) {
      return res.status(401).json({
        success: false,
        message: "Authorization token is required.",
      });
    }

    /* =====================================================
       BEARER TOKEN
    ===================================================== */

    if (!authorization.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Invalid authorization format.",
      });
    }

    const token = authorization
      .slice("Bearer ".length)
      .trim();

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication token is missing.",
      });
    }

    /* =====================================================
       VERIFY JWT
    ===================================================== */

    const decoded = jwt.verify(token, jwtSecret, {
      audience: "sjr-crownia-seller",
      issuer: "sjr-crownia",
    });

    /* =====================================================
       VALIDATE JWT PAYLOAD
    ===================================================== */

    if (!decoded || typeof decoded !== "object") {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication token.",
      });
    }

    if (
      decoded.sellerId === undefined ||
      decoded.sellerId === null ||
      decoded.sellerId === ""
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid seller authentication token.",
      });
    }

    if (
      decoded.role === undefined ||
      decoded.role === null ||
      decoded.role === ""
    ) {
      return res.status(401).json({
        success: false,
        message: "Seller role is missing from authentication token.",
      });
    }

    /* =====================================================
       NORMALIZE AUTH DATA
    ===================================================== */

    const sellerId = String(decoded.sellerId).trim();

    const role = String(decoded.role)
      .trim()
      .toUpperCase();

    const email =
      decoded.email !== undefined &&
      decoded.email !== null
        ? String(decoded.email).trim()
        : null;

    if (!sellerId) {
      return res.status(401).json({
        success: false,
        message: "Invalid seller ID in authentication token.",
      });
    }

    if (!role) {
      return res.status(401).json({
        success: false,
        message: "Invalid seller role in authentication token.",
      });
    }

    /* =====================================================
       ATTACH AUTHENTICATED SELLER
    ===================================================== */

    req.seller = {
      id: sellerId,
      role,
      email,
    };

    /* =====================================================
       BACKWARD-COMPATIBLE USER OBJECT
       -----------------------------------------------------
       Some controllers/services may use req.user.
    ===================================================== */

    req.user = {
      id: sellerId,
      role,
      email,
    };

    /* =====================================================
       ORIGINAL JWT PAYLOAD
       -----------------------------------------------------
       Useful if another middleware/controller needs claims.
    ===================================================== */

    req.jwt = decoded;

    /* =====================================================
       CONTINUE
    ===================================================== */

    return next();
  } catch (error) {
    /* =====================================================
       TOKEN EXPIRED
    ===================================================== */

    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        message: "Authentication token has expired.",
        code: "TOKEN_EXPIRED",
      });
    }

    /* =====================================================
       INVALID TOKEN
    ===================================================== */

    if (error.name === "JsonWebTokenError") {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication token.",
        code: "INVALID_TOKEN",
      });
    }

    /* =====================================================
       TOKEN NOT ACTIVE YET
    ===================================================== */

    if (error.name === "NotBeforeError") {
      return res.status(401).json({
        success: false,
        message: "Authentication token is not active yet.",
        code: "TOKEN_NOT_ACTIVE",
      });
    }

    /* =====================================================
       UNKNOWN AUTH ERROR
    ===================================================== */

    console.error("[AUTH] Seller JWT authentication error:", error);

    return res.status(401).json({
      success: false,
      message: "Authentication failed.",
      code: "AUTHENTICATION_FAILED",
    });
  }
};

module.exports = authenticateSellerJWT;