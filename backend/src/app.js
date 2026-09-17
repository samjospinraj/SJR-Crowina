"use strict";

/* =========================================================
   SJR CROWNIA
   EXPRESS APPLICATION

   FILE:
   src/app.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Configure Express
   • Configure CORS
   • Configure compression
   • Configure body parsers
   • Configure session
   • Configure logging
   • Configure Seller JWT authentication
   • Configure Socket.IO compatibility
   • Register Seller OTP routes
   • Register Seller Authentication routes
   • Register protected Seller Category routes
   • Serve uploaded files
   • Debug uploaded files
   • Health checks
   • Handle 404
   • Handle application errors
========================================================= */


/* =========================================================
   PACKAGES
========================================================= */

const express = require("express");
const cors = require("cors");
const compression = require("compression");
const morgan = require("morgan");
const jwt = require("jsonwebtoken");
const path = require("path");
const fs = require("fs");


/* =========================================================
   SESSION
========================================================= */

const {
    sessionMiddleware,
} = require("./config/session");


/* =========================================================
   SELLER ROUTES
========================================================= */

const sellerOtpRoutes =
    require("./routes/seller/sellerOtpRoutes");

const sellerAuthRoutes =
    require("./routes/seller/sellerAuthRoutes");

const categoryRoutes =
    require("./routes/seller/category/categoryRoutes");


/* =========================================================
   ERROR MIDDLEWARE
========================================================= */

const errorMiddleware =
    require("./middleware/errorMiddleware");


/* =========================================================
   EXPRESS APP
========================================================= */

const app = express();


/* =========================================================
   ENVIRONMENT
========================================================= */

const isProduction =
    process.env.NODE_ENV === "production";


/* =========================================================
   TRUST PROXY
========================================================= */

if (isProduction) {

    app.set(
        "trust proxy",
        1
    );

}


/* =========================================================
   FRONTEND URL
========================================================= */

const frontendUrl =
    process.env.FRONTEND_URL ||
    "http://localhost:5173";


/* =========================================================
   CORS
========================================================= */

app.use(
    cors({

        origin: frontendUrl,

        credentials: true,

        methods: [
            "GET",
            "POST",
            "PUT",
            "PATCH",
            "DELETE",
            "OPTIONS",
        ],

        allowedHeaders: [
            "Content-Type",
            "Authorization",
            "Accept",
            "X-Requested-With",
        ],

    })
);


/* =========================================================
   COMPRESSION
========================================================= */

app.use(
    compression({

        threshold: 1024,

    })
);


/* =========================================================
   BODY PARSERS
========================================================= */

app.use(
    express.json({

        limit: "1mb",

    })
);


app.use(
    express.urlencoded({

        extended: true,

        limit: "1mb",

    })
);


/* =========================================================
   UPLOAD DIRECTORIES
=========================================================

   Project structure:

   SJR-CROWNIA/
   │
   ├── src/
   │   ├── app.js
   │   ├── uploads/
   │   │   └── categories/
   │   │
   │   └── ...
   │
========================================================= */

const uploadsDirectory =
    path.resolve(
        __dirname,
        "uploads"
    );


const categoriesUploadDirectory =
    path.resolve(
        uploadsDirectory,
        "categories"
    );


/* =========================================================
   UPLOAD DEBUG
========================================================= */

if (!isProduction) {

    console.log(
        "=================================================="
    );

    console.log(
        "[UPLOADS] Upload directory:",
        uploadsDirectory
    );

    console.log(
        "[UPLOADS] Categories directory:",
        categoriesUploadDirectory
    );

    console.log(
        "[UPLOADS] Upload directory exists:",
        fs.existsSync(
            uploadsDirectory
        )
    );

    console.log(
        "[UPLOADS] Categories directory exists:",
        fs.existsSync(
            categoriesUploadDirectory
        )
    );

    console.log(
        "=================================================="
    );

}


/* =========================================================
   SERVE UPLOADED FILES
=========================================================

   Example:

   Stored file:
   src/uploads/categories/example.webp

   Browser URL:

   http://localhost:5000/uploads/categories/example.webp

========================================================= */

app.use(
    "/uploads",
    express.static(

        uploadsDirectory,

        {

            fallthrough: true,

            maxAge:
                isProduction
                    ? "7d"
                    : 0,

            index: false,

            dotfiles: "deny",

        }

    )
);


/* =========================================================
   SESSION
========================================================= */

app.use(
    sessionMiddleware
);


/* =========================================================
   LOGGER
========================================================= */

app.use(
    morgan(
        isProduction
            ? "combined"
            : "dev"
    )
);


/* =========================================================
   SELLER JWT AUTHENTICATION
=========================================================

   IMPORTANT
   ---------------------------------------------------------
   This middleware is used at app-level for protected
   Seller routes.

   Example:

   app.use(
       "/api/seller",
       authenticateSellerJWT,
       categoryRoutes
   );

   Therefore categoryRoutes.js must NOT also call:

   router.use(authenticateSellerJWT);

========================================================= */

const authenticateSellerJWT = (
    req,
    res,
    next
) => {

    try {

        /* =================================================
           JWT SECRET
        ================================================= */

        if (
            !process.env.JWT_SECRET
        ) {

            console.error(
                "[JWT_AUTH] JWT_SECRET is not configured."
            );

            return res.status(500).json({

                success: false,

                code:
                    "JWT_CONFIGURATION_ERROR",

                message:
                    "Authentication configuration error.",

            });

        }


        /* =================================================
           AUTHORIZATION HEADER
        ================================================= */

        const authHeader =
            req.headers.authorization;


        if (
            !authHeader
        ) {

            return res.status(401).json({

                success: false,

                code:
                    "AUTHENTICATION_REQUIRED",

                message:
                    "Authentication is required.",

            });

        }


        /* =================================================
           BEARER FORMAT
        ================================================= */

        if (
            !authHeader.startsWith("Bearer ")
        ) {

            return res.status(401).json({

                success: false,

                code:
                    "INVALID_AUTHORIZATION_HEADER",

                message:
                    "Authorization header must use Bearer token format.",

            });

        }


        /* =================================================
           EXTRACT TOKEN
        ================================================= */

        const token =
            authHeader
                .slice(7)
                .trim();


        if (
            !token
        ) {

            return res.status(401).json({

                success: false,

                code:
                    "AUTHENTICATION_REQUIRED",

                message:
                    "Bearer token is required.",

            });

        }


        /* =================================================
           VERIFY JWT
        ================================================= */

        const decoded =
            jwt.verify(

                token,

                process.env.JWT_SECRET,

                {

                    audience:
                        "sjr-crownia-seller",

                    issuer:
                        "sjr-crownia",

                }

            );


        /* =================================================
           VALIDATE SELLER ID
        ================================================= */

        if (
            decoded.sellerId === undefined ||
            decoded.sellerId === null ||
            String(decoded.sellerId).trim() === ""
        ) {

            return res.status(401).json({

                success: false,

                code:
                    "INVALID_TOKEN",

                message:
                    "Seller information is missing from authentication token.",

            });

        }


        /* =================================================
           VALIDATE ROLE
        ================================================= */

        if (
            decoded.role === undefined ||
            decoded.role === null ||
            String(decoded.role).trim() === ""
        ) {

            return res.status(401).json({

                success: false,

                code:
                    "INVALID_TOKEN",

                message:
                    "User role is missing from authentication token.",

            });

        }


        /* =================================================
           NORMALIZE AUTH DATA
        ================================================= */

        const sellerId =
            String(
                decoded.sellerId
            ).trim();


        const role =
            String(
                decoded.role
            )
                .trim()
                .toUpperCase();


        const email =
            decoded.email
                ? String(
                    decoded.email
                )
                    .trim()
                    .toLowerCase()
                : undefined;


        /* =================================================
           SELLER AUTH OBJECT
        ================================================= */

        req.seller = {

            id:
                sellerId,

            role:
                role,

            email:
                email,

        };


        /* =================================================
           USER AUTH OBJECT
        =================================================

           Some existing controllers/services may use:

           req.user.id

           while Seller-specific code may use:

           req.seller.id

           Therefore both are intentionally populated.

        ================================================= */

        req.user = {

            id:
                sellerId,

            role:
                role,

            email:
                email,

        };


        /* =================================================
           ORIGINAL JWT PAYLOAD
        ================================================= */

        req.jwt =
            decoded;


        /* =================================================
           OPTIONAL DEBUG
        ================================================= */

        if (!isProduction) {

            req.authenticatedSeller = {

                id:
                    sellerId,

                role:
                    role,

            };

        }


        /* =================================================
           CONTINUE
        ================================================= */

        return next();

    } catch (error) {

        if (!isProduction) {

            console.error(
                "[JWT_AUTH_ERROR]",
                error.message
            );

        }


        /* =================================================
           TOKEN EXPIRED
        ================================================= */

        if (
            error.name ===
            "TokenExpiredError"
        ) {

            return res.status(401).json({

                success: false,

                code:
                    "TOKEN_EXPIRED",

                message:
                    "Authentication token has expired.",

            });

        }


        /* =================================================
           INVALID TOKEN
        ================================================= */

        if (
            error.name ===
            "JsonWebTokenError"
        ) {

            return res.status(401).json({

                success: false,

                code:
                    "INVALID_TOKEN",

                message:
                    "Invalid authentication token.",

            });

        }


        /* =================================================
           NOT BEFORE ERROR
        ================================================= */

        if (
            error.name ===
            "NotBeforeError"
        ) {

            return res.status(401).json({

                success: false,

                code:
                    "TOKEN_NOT_ACTIVE",

                message:
                    "Authentication token is not active yet.",

            });

        }


        /* =================================================
           OTHER AUTH ERROR
        ================================================= */

        return res.status(401).json({

            success: false,

            code:
                "AUTHENTICATION_FAILED",

            message:
                "Authentication failed.",

        });

    }

};


/* =========================================================
   HEALTH CHECK
========================================================= */

app.get(
    "/api/test",
    (req, res) => {

        return res.status(200).json({

            success: true,

            message:
                "SJR CROWNIA backend is working.",

        });

    }
);


/* =========================================================
   SESSION TEST
========================================================= */

if (!isProduction) {

    app.get(
        "/api/session-test",
        (req, res) => {

            return res.status(200).json({

                success: true,

                sessionId:
                    req.sessionID,

                session:
                    req.session,

            });

        }
    );

}


/* =========================================================
   SOCKET.IO HEALTH CHECK
=========================================================

   Socket.IO itself is initialized in the server entry
   file, not inside app.js.

   That server file should do:

   const io = new Server(server, ...);

   app.set("io", io);

========================================================= */

app.get(
    "/api/socket-test",
    (req, res) => {

        const io =
            req.app.get("io");


        return res.status(200).json({

            success: true,

            socket:
                Boolean(io),

            message:
                io
                    ? "Socket.IO is initialized."
                    : "Socket.IO is not initialized.",

        });

    }
);


/* =========================================================
   UPLOAD DEBUG ROUTE
========================================================= */

if (!isProduction) {

    app.get(
        "/api/test/uploads",
        (req, res) => {

            try {

                const uploadsExists =
                    fs.existsSync(
                        uploadsDirectory
                    );


                const categoriesExists =
                    fs.existsSync(
                        categoriesUploadDirectory
                    );


                let files = [];


                if (
                    categoriesExists
                ) {

                    files =
                        fs.readdirSync(
                            categoriesUploadDirectory,
                            {
                                withFileTypes: true,
                            }
                        )
                            .filter(
                                (entry) =>
                                    entry.isFile()
                            )
                            .map(
                                (entry) =>
                                    entry.name
                            );

                }


                return res.status(200).json({

                    success: true,

                    uploadsDirectory,

                    categoriesUploadDirectory,

                    uploadsExists,

                    categoriesExists,

                    files,

                    count:
                        files.length,

                });

            } catch (error) {

                console.error(
                    "[UPLOAD_DEBUG_ERROR]",
                    error
                );

                return res.status(500).json({

                    success: false,

                    code:
                        "UPLOAD_DEBUG_FAILED",

                    message:
                        "Unable to inspect upload directory.",

                });

            }

        }
    );

}


/* =========================================================
   SELLER JWT TEST
=========================================================

   This route is useful for testing:

   Authorization:
   Bearer <seller-jwt>

   It confirms that:

   req.seller
   req.user
   req.jwt

   are populated correctly.

========================================================= */

app.get(
    "/api/seller/auth-test",
    authenticateSellerJWT,
    (req, res) => {

        return res.status(200).json({

            success: true,

            message:
                "Seller JWT authentication is working.",

            seller: {

                id:
                    req.seller.id,

                role:
                    req.seller.role,

                email:
                    req.seller.email,

            },

        });

    }
);


/* =========================================================
   SELLER OTP ROUTES
=========================================================

   PUBLIC / AUTH FLOW

   These routes must remain BEFORE the protected
   Seller category middleware.

========================================================= */

app.use(
    "/api/seller",
    sellerOtpRoutes
);


/* =========================================================
   SELLER AUTHENTICATION ROUTES
=========================================================

   PUBLIC / LOGIN / REGISTER / VERIFY FLOW

========================================================= */

app.use(
    "/api/seller",
    sellerAuthRoutes
);


/* =========================================================
   SELLER CATEGORY ROUTES
=========================================================

   PROTECTED

   Every category request requires:

   Authorization: Bearer <JWT>

   Example:

   POST
   /api/seller/categories

   GET
   /api/seller/categories

   GET
   /api/seller/categories/root

   PUT
   /api/seller/categories/:id

   DELETE
   /api/seller/categories/:id

========================================================= */

app.use(
    "/api/seller",
    authenticateSellerJWT,
    categoryRoutes
);


/* =========================================================
   404 HANDLER
=========================================================

   IMPORTANT:

   This must come AFTER all valid routes.

========================================================= */

app.use(
    (req, res) => {

        return res.status(404).json({

            success: false,

            code:
                "ROUTE_NOT_FOUND",

            message:
                `Route not found: ${req.method} ${req.originalUrl}`,

        });

    }
);


/* =========================================================
   GLOBAL ERROR HANDLER
=========================================================

   IMPORTANT:

   This must always be the final middleware.

========================================================= */

app.use(
    errorMiddleware
);


/* =========================================================
   EXPORT
========================================================= */

module.exports = app;