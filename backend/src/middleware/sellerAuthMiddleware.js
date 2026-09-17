"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER AUTHENTICATION MIDDLEWARE

   PURPOSE
   ---------------------------------------------------------
   This file provides TWO middlewares:

   1. sellerAuthMiddleware
      --------------------------------
      Protect seller-only routes.

      Valid JWT
          ↓
      Allow request

      Invalid / expired JWT
          ↓
      Reject request


   2. optionalSellerAuth
      --------------------------------
      Used mainly for the LOGIN endpoint.

      Valid JWT
          ↓
      Seller already logged in
          ↓
      NO OTP

      No JWT / expired JWT / invalid JWT
          ↓
      Continue to normal login
          ↓
      Password verification
          ↓
      OTP verification
          ↓
      New JWT


   EXPECTED HEADER
   ---------------------------------------------------------
   Authorization: Bearer <JWT_TOKEN>
========================================================= */

const jwt =
    require("jsonwebtoken");

const env =
    require("../config/env");


/* =========================================================
   JWT CONFIGURATION
========================================================= */

const JWT_AUDIENCE =
    "sjr-crownia-seller";

const JWT_ISSUER =
    "sjr-crownia";


/* =========================================================
   HELPER
   ---------------------------------------------------------
   Extract Bearer token from request.
========================================================= */

const getBearerToken = (req) => {

    const authHeader =
        req.headers.authorization;


    /* =====================================================
       NO AUTHORIZATION HEADER
    ===================================================== */

    if (!authHeader) {

        return null;

    }


    /* =====================================================
       AUTHORIZATION MUST BE STRING
    ===================================================== */

    if (
        typeof authHeader !== "string"
    ) {

        return null;

    }


    /* =====================================================
       CHECK BEARER FORMAT
    ===================================================== */

    if (
        !authHeader.startsWith("Bearer ")
    ) {

        return null;

    }


    /* =====================================================
       EXTRACT TOKEN
    ===================================================== */

    const token =
        authHeader
            .slice(7)
            .trim();


    if (!token) {

        return null;

    }


    return token;

};


/* =========================================================
   HELPER
   ---------------------------------------------------------
   Verify seller JWT.

   Returns:

       {
           valid: true,
           decoded: {...},
           token: "..."
       }

   OR

       {
           valid: false,
           error: ...
       }
========================================================= */

const verifySellerJwt = (token) => {

    try {

        /* =================================================
           JWT SECRET CHECK
        ================================================= */

        if (!env.jwtSecret) {

            return {

                valid: false,

                configurationError: true,

                error:
                    new Error(
                        "JWT_SECRET is not configured."
                    ),

            };

        }


        /* =================================================
           VERIFY TOKEN
        ================================================= */

        const decoded =
            jwt.verify(
                token,
                env.jwtSecret,
                {
                    audience:
                        JWT_AUDIENCE,

                    issuer:
                        JWT_ISSUER,
                }
            );


        /* =================================================
           DECODED DATA CHECK
        ================================================= */

        if (
            !decoded ||
            typeof decoded !== "object"
        ) {

            return {

                valid: false,

                error:
                    new Error(
                        "Invalid JWT payload."
                    ),

            };

        }


        /* =================================================
           SELLER ID CHECK

           BUG FIX:

           sellerAuthController.js signs the JWT with:

               jwt.sign({ sellerId: seller.id, role, email }, ...)

           This file previously checked `decoded.id`, which
           does not exist on tokens issued by this codebase.
           That meant EVERY valid token was rejected with
           "Seller ID is missing from JWT" and no protected
           route could ever be reached.

           We now read `decoded.sellerId` first, falling back
           to `decoded.id` (in case older tokens were minted
           with that shape) and finally to the standard `sub`
           claim, which is also set at signing time.
        ================================================= */

        const sellerId =
            decoded.sellerId ??
            decoded.id ??
            decoded.sub;


        if (!sellerId) {

            return {

                valid: false,

                error:
                    new Error(
                        "Seller ID is missing from JWT."
                    ),

            };

        }


        /* =================================================
           SELLER ROLE CHECK
        ================================================= */

        if (
            decoded.role !== "seller"
        ) {

            return {

                valid: false,

                forbidden: true,

                error:
                    new Error(
                        "Seller role is required."
                    ),

            };

        }


        /* =================================================
           SELLER STATUS CHECK

           Old JWTs without status are still accepted.

           If status exists, it must be:

               active
        ================================================= */

        if (
            decoded.status &&
            decoded.status !== "active"
        ) {

            return {

                valid: false,

                forbidden: true,

                inactive: true,

                error:
                    new Error(
                        "Seller account is not active."
                    ),

            };

        }


        /* =================================================
           SUCCESS
        ================================================= */

        return {

            valid: true,

            token,

            decoded,

            sellerId,

        };

    } catch (error) {

        return {

            valid: false,

            error,

        };

    }

};


/* =========================================================
   MIDDLEWARE 1
   ---------------------------------------------------------
   PROTECTED SELLER ROUTES

   Example:

       GET /api/seller/profile
       GET /api/seller/dashboard
       POST /api/seller/products

   These routes REQUIRE a valid JWT.
========================================================= */

const sellerAuthMiddleware = (
    req,
    res,
    next
) => {

    try {

        /* =================================================
           GET TOKEN
        ================================================= */

        const token =
            getBearerToken(req);


        if (!token) {

            return res.status(401).json({

                success: false,

                code:
                    "TOKEN_REQUIRED",

                message:
                    "Seller authentication required.",

            });

        }


        /* =================================================
           VERIFY JWT
        ================================================= */

        const result =
            verifySellerJwt(token);


        /* =================================================
           JWT CONFIGURATION ERROR
        ================================================= */

        if (
            result.configurationError
        ) {

            console.error(
                "❌ JWT_SECRET is not configured."
            );


            return res.status(500).json({

                success: false,

                code:
                    "AUTH_CONFIG_ERROR",

                message:
                    "Authentication service is not configured.",

            });

        }


        /* =================================================
           INVALID / EXPIRED TOKEN
        ================================================= */

        if (
            !result.valid
        ) {

            /* =============================================
               ACCOUNT BLOCKED / INACTIVE
            ============================================= */

            if (
                result.forbidden ||
                result.inactive
            ) {

                return res.status(403).json({

                    success: false,

                    code:
                        "SELLER_ACCESS_DENIED",

                    message:
                        "Your seller account is not active.",

                });

            }


            /* =============================================
               TOKEN EXPIRED
            ============================================= */

            if (
                result.error?.name ===
                "TokenExpiredError"
            ) {

                return res.status(401).json({

                    success: false,

                    code:
                        "TOKEN_EXPIRED",

                    message:
                        "Seller authentication token has expired. Please login again.",

                    requiresLogin:
                        true,

                    requiresOtp:
                        true,

                });

            }


            /* =============================================
               INVALID TOKEN
            ============================================= */

            return res.status(401).json({

                success: false,

                code:
                    "INVALID_TOKEN",

                message:
                    "Invalid seller authentication token.",

                requiresLogin:
                    true,

                requiresOtp:
                    true,

            });

        }


        /* =================================================
           ATTACH SELLER TO REQUEST
        ================================================= */

        req.seller = {

            id:
                result.sellerId,

            email:
                result.decoded.email ||
                null,

            role:
                result.decoded.role,

            status:
                result.decoded.status ||
                "active",

        };


        /* =================================================
           ALSO ATTACH TOKEN
        ================================================= */

        req.sellerToken =
            result.token;


        /* =================================================
           AUTHENTICATED FLAG
        ================================================= */

        req.isSellerAuthenticated =
            true;


        /* =================================================
           CONTINUE
        ================================================= */

        return next();

    } catch (error) {

        console.error(
            "❌ Seller authentication error:",
            error
        );


        return res.status(401).json({

            success: false,

            code:
                "AUTHENTICATION_ERROR",

            message:
                "Unable to authenticate seller.",

        });

    }

};


/* =========================================================
   MIDDLEWARE 2
   ---------------------------------------------------------
   OPTIONAL SELLER AUTHENTICATION

   THIS IS FOR LOGIN.

   Important:

   It does NOT reject missing/invalid tokens.

   Instead it sets:

       req.seller = seller

   when a valid token exists.

   Otherwise:

       req.seller = null

   Then loginSeller decides whether OTP is required.
========================================================= */

const optionalSellerAuth = (
    req,
    res,
    next
) => {

    try {

        /* =================================================
           DEFAULT STATE

           Assume NOT authenticated.
        ================================================= */

        req.seller =
            null;

        req.sellerToken =
            null;

        req.isSellerAuthenticated =
            false;


        /* =================================================
           GET TOKEN
        ================================================= */

        const token =
            getBearerToken(req);


        /* =================================================
           NO TOKEN

           This is completely normal for login.

           Continue to:

               email
               password
               OTP
        ================================================= */

        if (!token) {

            return next();

        }


        /* =================================================
           JWT SECRET CHECK
        ================================================= */

        if (!env.jwtSecret) {

            console.error(
                "❌ JWT_SECRET is not configured."
            );


            return res.status(500).json({

                success: false,

                code:
                    "AUTH_CONFIG_ERROR",

                message:
                    "Authentication service is not configured.",

            });

        }


        /* =================================================
           VERIFY TOKEN
        ================================================= */

        const result =
            verifySellerJwt(token);


        /* =================================================
           VALID TOKEN
        ================================================= */

        if (
            result.valid
        ) {

            /* =============================================
               SELLER IS ALREADY LOGGED IN
            ============================================= */

            req.seller = {

                id:
                    result.sellerId,

                email:
                    result.decoded.email ||
                    null,

                role:
                    result.decoded.role,

                status:
                    result.decoded.status ||
                    "active",

            };


            req.sellerToken =
                result.token;


            req.isSellerAuthenticated =
                true;


            /* =============================================
               IMPORTANT

               DO NOT SEND OTP.

               DO NOT continue with password login.

               loginSeller will detect:

                   req.isSellerAuthenticated === true
            ============================================= */

            return next();

        }


        /* =================================================
           INVALID TOKEN
        =================================================

           Treat invalid/expired token as unauthenticated.

           This allows the user to login again.

           The login controller will then require:

               Email
                   ↓
               Password
                   ↓
               OTP
        ================================================= */

        if (
            result.error?.name ===
            "TokenExpiredError"
        ) {

            req.authError =
                "TOKEN_EXPIRED";

        } else {

            req.authError =
                "INVALID_TOKEN";

        }


        req.seller =
            null;

        req.sellerToken =
            null;

        req.isSellerAuthenticated =
            false;


        return next();

    } catch (error) {

        console.error(
            "❌ Optional seller authentication error:",
            error
        );


        /* =================================================
           IMPORTANT

           Do not crash login because an old token is bad.

           Treat it as logged out.
        ================================================= */

        req.seller =
            null;

        req.sellerToken =
            null;

        req.isSellerAuthenticated =
            false;

        req.authError =
            "INVALID_TOKEN";


        return next();

    }

};


/* =========================================================
   EXPORT
========================================================= */

module.exports =
    sellerAuthMiddleware;


module.exports.sellerAuthMiddleware =
    sellerAuthMiddleware;


module.exports.optionalSellerAuth =
    optionalSellerAuth;