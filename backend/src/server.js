"use strict";

/* =========================================================
   SJR CROWNIA
   SERVER ENTRY POINT

   FILE:
   src/server.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Load environment variables
   • Initialize Firebase Admin
   • Load Express application
   • Connect MySQL / Sequelize
   • Load Sequelize models
   • Verify required models
   • Synchronize database in development
   • Initialize Sequelize session store
   • Verify email connection
   • Verify Telegram connection
   • Start Telegram polling
   • Create HTTP server
   • Initialize Socket.IO
   • Authenticate Socket.IO connections using Seller JWT
   • Configure authenticated seller/admin rooms
   • Start HTTP + WebSocket server
   • Handle graceful shutdown
   • Handle uncaught exceptions
   • Handle unhandled promise rejections

   IMPORTANT
   ---------------------------------------------------------
   • Express middleware is configured in app.js
   • Session middleware is configured in app.js
   • Multer is configured in category upload middleware
   • Uploaded files are served by app.js
   • Socket.IO is initialized here because it needs
     the HTTP server
   • Socket.IO authentication is independent of Express
     request authentication
========================================================= */


/* =========================================================
   1. LOAD ENVIRONMENT VARIABLES
========================================================= */

require("dotenv").config();


/* =========================================================
   2. FIREBASE ADMIN
========================================================= */

require(
    "./config/firebaseAdmin"
);


/* =========================================================
   3. HTTP SERVER
========================================================= */

const http =
    require("http");


/* =========================================================
   4. SOCKET.IO
========================================================= */

const {
    Server,
} = require("socket.io");


/* =========================================================
   5. JWT
========================================================= */

const jwt =
    require("jsonwebtoken");


/* =========================================================
   6. EXPRESS APPLICATION
========================================================= */

const app =
    require("./app");


/* =========================================================
   7. DATABASE
========================================================= */

const {
    connectDB,
    sequelize,
} = require("./config/db");


/* =========================================================
   8. SESSION STORE
   ---------------------------------------------------------
   IMPORTANT:
   Do NOT call app.use(sessionMiddleware) here.

   Session middleware is already registered in app.js.

   Here we only initialize the Sequelize session store.
========================================================= */

const {
    initializeSessionStore,
} = require("./config/session");


/* =========================================================
   9. EMAIL
========================================================= */

const {
    verifyEmailConnection,
} = require("./config/email");


/* =========================================================
   10. TELEGRAM
========================================================= */

const {
    verifyTelegramConnection,
    startTelegramPolling,
    stopTelegramPolling,
} = require("./config/telegram");


/* =========================================================
   11. TELEGRAM HANDLERS
   ---------------------------------------------------------
   Register Telegram handlers before polling starts.
========================================================= */

require(
    "./services/seller/sellerTelegramBot"
);


/* =========================================================
   12. SERVER CONFIGURATION
========================================================= */

const PORT =
    Number(
        process.env.PORT
    ) || 5000;


const FRONTEND_URL =
    process.env.FRONTEND_URL ||
    "http://localhost:5173";


const NODE_ENV =
    process.env.NODE_ENV ||
    "development";


const IS_PRODUCTION =
    NODE_ENV === "production";


/* =========================================================
   13. DATABASE SYNC
   ---------------------------------------------------------
   Development:
       sequelize.sync({ alter: true })

   Production:
       migrations only
========================================================= */

const ENABLE_DATABASE_SYNC =
    !IS_PRODUCTION;


/* =========================================================
   14. SERVER STATE
========================================================= */

let server = null;

let io = null;

let isShuttingDown = false;

let telegramStarted = false;


/* =========================================================
   15. ENVIRONMENT VALIDATION
========================================================= */

const validateEnvironment = () => {

    const warnings = [];


    /* =====================================================
       NODE ENVIRONMENT
    ===================================================== */

    const allowedEnvironments = [
        "development",
        "test",
        "production",
    ];


    if (
        !allowedEnvironments.includes(
            NODE_ENV
        )
    ) {

        warnings.push(
            `NODE_ENV "${NODE_ENV}" is not a standard environment.`
        );

    }


    /* =====================================================
       FRONTEND URL
    ===================================================== */

    if (
        !process.env.FRONTEND_URL
    ) {

        warnings.push(
            "FRONTEND_URL is not configured. Using http://localhost:5173."
        );

    }


    /* =====================================================
       PORT
    ===================================================== */

    if (
        process.env.PORT
    ) {

        const parsedPort =
            Number(
                process.env.PORT
            );


        if (
            Number.isNaN(
                parsedPort
            ) ||
            parsedPort <= 0 ||
            parsedPort > 65535
        ) {

            throw new Error(
                "Invalid PORT value in .env"
            );

        }

    }


    /* =====================================================
       SESSION SECRET
    ===================================================== */

    if (
        !process.env.SESSION_SECRET
    ) {

        throw new Error(
            "SESSION_SECRET is not configured."
        );

    }


    /* =====================================================
       JWT SECRET
    ===================================================== */

    if (
        !process.env.JWT_SECRET
    ) {

        throw new Error(
            "JWT_SECRET is not configured."
        );

    }


    /* =====================================================
       TELEGRAM TOKEN
    ===================================================== */

    if (
        !process.env.TELEGRAM_BOT_TOKEN
    ) {

        warnings.push(
            "TELEGRAM_BOT_TOKEN is not configured."
        );

    }


    /* =====================================================
       SOCKET.IO
    ===================================================== */

    warnings.push(
        "Socket.IO real-time communication is enabled."
    );


    /* =====================================================
       DATABASE SYNC
    ===================================================== */

    if (
        ENABLE_DATABASE_SYNC
    ) {

        warnings.push(
            "LOCAL DEVELOPMENT: sequelize.sync({ alter: true }) is enabled."
        );

    } else {

        warnings.push(
            "PRODUCTION: Sequelize automatic sync is disabled; use migrations."
        );

    }


    /* =====================================================
       DISPLAY WARNINGS
    ===================================================== */

    if (
        warnings.length > 0
    ) {

        console.log("");

        console.log(
            "⚠️ Configuration information:"
        );


        warnings.forEach(
            (warning) => {

                console.log(
                    `   • ${warning}`
                );

            }
        );


        console.log("");

    }

};


/* =========================================================
   16. DATABASE SYNCHRONIZATION
========================================================= */

const synchronizeDatabase = async () => {

    if (
        !ENABLE_DATABASE_SYNC
    ) {

        console.log(
            "🗄️ Production mode: Sequelize automatic sync disabled."
        );

        console.log(
            "🗄️ Database structure must be managed through migrations."
        );

        return;

    }


    console.log("");

    console.log(
        "=============================================="
    );

    console.log(
        "🔄 SYNCHRONIZING SEQUELIZE DATABASE"
    );

    console.log(
        "=============================================="
    );

    console.log(
        "🛠️ Mode: DEVELOPMENT"
    );

    console.log(
        "🛠️ sync: { alter: true }"
    );

    console.log(
        "=============================================="
    );


    try {

        await sequelize.sync({
            alter: true,
        });


        console.log("");

        console.log(
            "=============================================="
        );

        console.log(
            "✅ ALL SEQUELIZE TABLES SYNCHRONIZED"
        );

        console.log(
            "=============================================="
        );


        /* =================================================
           REGISTERED MODELS
        ================================================= */

        const registeredModels =
            Object.keys(
                sequelize.models
            );


        console.log(
            "🗄️ Registered Sequelize models:"
        );


        registeredModels.forEach(
            (modelName) => {

                const model =
                    sequelize.models[
                        modelName
                    ];


                console.log(
                    `   📦 ${modelName} → ${model.tableName}`
                );

            }
        );


        console.log(
            "=============================================="
        );

    } catch (error) {

        console.error("");

        console.error(
            "=============================================="
        );

        console.error(
            "❌ SEQUELIZE DATABASE SYNCHRONIZATION FAILED"
        );

        console.error(
            "=============================================="
        );

        console.error(
            "Name:",
            error?.name || "Unknown"
        );

        console.error(
            "Message:",
            error?.message || error
        );


        if (
            error?.parent
        ) {

            console.error(
                "Original:",
                error.parent?.message ||
                error.parent
            );

        }


        if (
            error?.sql
        ) {

            console.error(
                "SQL:",
                error.sql
            );

        }


        console.error(
            "=============================================="
        );


        throw error;

    }

};


/* =========================================================
   17. VERIFY REQUIRED SEQUELIZE MODELS
========================================================= */

const verifyRequiredModels = () => {

    const requiredModels = [

        /* -------------------------------------------------
           Seller authentication
        ------------------------------------------------- */

        "Seller",

        "SellerRegistration",

        "SellerOtp",

        "SellerLoginOtp",

        "SellerLogin",


        /* -------------------------------------------------
           Category management
        ------------------------------------------------- */

        "Category",

    ];


    const registeredModels =
        Object.keys(
            sequelize.models
        );


    const missingModels =
        requiredModels.filter(
            (modelName) =>
                !registeredModels.includes(
                    modelName
                )
        );


    if (
        missingModels.length > 0
    ) {

        throw new Error(
            `Required Sequelize models are missing: ${missingModels.join(", ")}`
        );

    }


    console.log(
        "✅ Required Sequelize models verified."
    );

};


/* =========================================================
   18. CREATE HTTP SERVER
=========================================================

   IMPORTANT:

   Socket.IO must attach to the HTTP server.

   DO NOT use:

       app.listen()

   Use:

       http.createServer(app)

========================================================= */

const createHTTPServer = () => {

    server =
        http.createServer(
            app
        );


    return server;

};


/* =========================================================
   19. SOCKET.IO JWT AUTHENTICATION
=========================================================

   IMPORTANT SECURITY RULE
   ---------------------------------------------------------
   NEVER trust:

       socket.emit("seller:join", sellerId)

   for authentication.

   The seller ID must come from the verified JWT.

========================================================= */

const authenticateSocket = (
    socket,
    next
) => {

    try {

        /* =================================================
           JWT SECRET
        ================================================= */

        if (
            !process.env.JWT_SECRET
        ) {

            return next(
                new Error(
                    "Socket authentication is not configured."
                )
            );

        }


        /* =================================================
           TOKEN FROM HANDSHAKE
        ================================================= */

        let token =
            socket.handshake.auth?.token;


        /* =================================================
           OPTIONAL BEARER SUPPORT
        ================================================= */

        if (
            typeof token === "string"
        ) {

            token =
                token.trim();


            if (
                token.startsWith(
                    "Bearer "
                )
            ) {

                token =
                    token
                        .slice(7)
                        .trim();

            }

        }


        /* =================================================
           TOKEN REQUIRED
        ================================================= */

        if (
            !token
        ) {

            return next(
                new Error(
                    "Authentication required."
                )
            );

        }


        /* =================================================
           VERIFY TOKEN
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
           SELLER ID
        ================================================= */

        if (
            decoded.sellerId === undefined ||
            decoded.sellerId === null ||
            String(
                decoded.sellerId
            ).trim() === ""
        ) {

            return next(
                new Error(
                    "Invalid seller authentication."
                )
            );

        }


        /* =================================================
           ROLE
        ================================================= */

        if (
            decoded.role === undefined ||
            decoded.role === null ||
            String(
                decoded.role
            ).trim() === ""
        ) {

            return next(
                new Error(
                    "Invalid seller role."
                )
            );

        }


        /* =================================================
           NORMALIZE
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
           STORE VERIFIED AUTH DATA
        ================================================= */

        socket.seller = {

            id:
                sellerId,

            role:
                role,

            email:
                email,

        };


        socket.data.seller = {

            id:
                sellerId,

            role:
                role,

            email:
                email,

        };


        /* =================================================
           CONTINUE
        ================================================= */

        return next();

    } catch (error) {

        if (
            !IS_PRODUCTION
        ) {

            console.error(
                "[SOCKET_AUTH_ERROR]",
                error.message
            );

        }


        /* =================================================
           EXPIRED TOKEN
        ================================================= */

        if (
            error.name ===
            "TokenExpiredError"
        ) {

            return next(
                new Error(
                    "Socket authentication token has expired."
                )
            );

        }


        /* =================================================
           INVALID TOKEN
        ================================================= */

        if (
            error.name ===
            "JsonWebTokenError"
        ) {

            return next(
                new Error(
                    "Socket authentication failed."
                )
            );

        }


        /* =================================================
           OTHER ERROR
        ================================================= */

        return next(
            new Error(
                "Socket authentication failed."
            )
        );

    }

};


/* =========================================================
   20. INITIALIZE SOCKET.IO
========================================================= */

const initializeSocketIO = () => {

    if (
        !server
    ) {

        throw new Error(
            "HTTP server must be created before Socket.IO."
        );

    }


    /* =====================================================
       CREATE SOCKET.IO SERVER
    ===================================================== */

    io =
        new Server(
            server,
            {

                /* -----------------------------------------
                   CORS
                ----------------------------------------- */

                cors: {

                    origin:
                        FRONTEND_URL,

                    credentials:
                        true,

                    methods: [
                        "GET",
                        "POST",
                    ],

                },


                /* -----------------------------------------
                   TRANSPORTS
                ----------------------------------------- */

                transports: [
                    "websocket",
                    "polling",
                ],


                /* -----------------------------------------
                   HEARTBEAT
                ----------------------------------------- */

                pingInterval:
                    25000,

                pingTimeout:
                    20000,


                /* -----------------------------------------
                   MAX SOCKET MESSAGE SIZE
                ----------------------------------------- */

                maxHttpBufferSize:
                    1e6,

            }
        );


    /* =====================================================
       SOCKET AUTH MIDDLEWARE
    ===================================================== */

    io.use(
        authenticateSocket
    );


    /* =====================================================
       MAKE SOCKET.IO AVAILABLE TO EXPRESS
    ===================================================== */

    app.set(
        "io",
        io
    );


    /* =====================================================
       SOCKET CONNECTION
    ===================================================== */

    io.on(
        "connection",
        (socket) => {

            const sellerId =
                socket.seller.id;


            const role =
                socket.seller.role;


            /* =================================================
               COMMON SELLER ROOM
               -------------------------------------------------
               All authenticated sellers receive category
               realtime events.
            ================================================= */

            socket.join(
                "sellers"
            );


            /* =================================================
               PRIVATE SELLER ROOM
            ================================================= */

            const sellerRoom =
                `seller:${sellerId}`;


            socket.join(
                sellerRoom
            );


            /* =================================================
               ADMIN ROOM
               -------------------------------------------------
               Only ADMIN and SUPERADMIN.
            ================================================= */

            const isAdmin =
                role === "ADMIN" ||
                role === "SUPERADMIN";


            if (
                isAdmin
            ) {

                socket.join(
                    "admins"
                );

            }


            /* =================================================
               LOG CONNECTION
            ================================================= */

            if (
                !IS_PRODUCTION
            ) {

                console.log(
                    `[SOCKET] Connected: ${socket.id}`
                );

                console.log(
                    `[SOCKET] Seller ID: ${sellerId}`
                );

                console.log(
                    `[SOCKET] Role: ${role}`
                );

                console.log(
                    `[SOCKET] Joined room: sellers`
                );

                console.log(
                    `[SOCKET] Joined room: ${sellerRoom}`
                );


                if (
                    isAdmin
                ) {

                    console.log(
                        `[SOCKET] Joined room: admins`
                    );

                }

            }


            /* =================================================
               SELLER JOINED
               -------------------------------------------------
               Inform frontend that authentication and room
               setup completed successfully.
            ================================================= */

            socket.emit(
                "seller:joined",
                {

                    sellerId:
                        sellerId,

                    role:
                        role,

                    rooms:
                        isAdmin
                            ? [
                                "sellers",
                                sellerRoom,
                                "admins",
                            ]
                            : [
                                "sellers",
                                sellerRoom,
                            ],

                }
            );


            /* =================================================
               CLIENT PING
            ================================================= */

            socket.on(
                "client:ping",
                () => {

                    socket.emit(
                        "server:pong",
                        {

                            time:
                                Date.now(),

                        }
                    );

                }
            );


            /* =================================================
               DEBUG SOCKET INFO
               ------------------------------------------------
               Development only.

               Does NOT expose JWT.
            ================================================= */

            if (
                !IS_PRODUCTION
            ) {

                socket.on(
                    "socket:debug",
                    () => {

                        socket.emit(
                            "socket:debug",
                            {

                                socketId:
                                    socket.id,

                                sellerId:
                                    sellerId,

                                role:
                                    role,

                                connected:
                                    socket.connected,

                            }
                        );

                    }
                );

            }


            /* =================================================
               DISCONNECT
            ================================================= */

            socket.on(
                "disconnect",
                (reason) => {

                    if (
                        !IS_PRODUCTION
                    ) {

                        console.log(
                            `[SOCKET] Disconnected: ${socket.id} | ${reason}`
                        );

                    }

                }
            );

        }
    );


    /* =====================================================
       SOCKET CONNECTION ERROR
    ===================================================== */

    io.engine.on(
        "connection_error",
        (error) => {

            if (
                !IS_PRODUCTION
            ) {

                console.error(
                    "[SOCKET_CONNECTION_ERROR]",
                    error.message
                );

            }

        }
    );


    console.log(
        "✅ Socket.IO initialized successfully."
    );

    console.log(
        "🔐 Socket.IO JWT authentication enabled."
    );

    console.log(
        "👥 Authenticated seller room enabled."
    );

    console.log(
        "👑 Authenticated admin room enabled."
    );

};


/* =========================================================
   21. START SERVER
========================================================= */

const startServer = async () => {

    try {

        /* =================================================
           ENVIRONMENT
        ================================================= */

        validateEnvironment();


        /* =================================================
           MYSQL
        ================================================= */

        console.log(
            "🔄 Connecting to MySQL..."
        );


        await connectDB();


        console.log(
            "✅ MySQL database connected successfully."
        );


        /* =================================================
           LOAD SEQUELIZE MODELS
           -------------------------------------------------
           Must happen BEFORE sequelize.sync().
        ================================================= */

        require(
            "./models"
        );


        console.log(
            "✅ Sequelize models loaded successfully."
        );


        /* =================================================
           VERIFY REQUIRED MODELS
        ================================================= */

        verifyRequiredModels();


        /* =================================================
           DATABASE SYNCHRONIZATION
        ================================================= */

        await synchronizeDatabase();


        /* =================================================
           SESSION STORE
        ================================================= */

        await initializeSessionStore();


        console.log(
            "✅ Sequelize session store initialized."
        );


        /* =================================================
           EMAIL
        ================================================= */

        await verifyEmailConnection();


        console.log(
            "📧 Nodemailer SMTP verification completed."
        );


        /* =================================================
           TELEGRAM
        ================================================= */

        if (
            process.env.TELEGRAM_BOT_TOKEN
        ) {

            console.log("");

            console.log(
                "=============================================="
            );

            console.log(
                "🔄 CONNECTING TO TELEGRAM"
            );

            console.log(
                "=============================================="
            );


            const telegramBotInfo =
                await verifyTelegramConnection();


            if (
                !telegramBotInfo ||
                !telegramBotInfo.username
            ) {

                throw new Error(
                    "Telegram bot verification returned invalid bot information."
                );

            }


            console.log(
                `🤖 Telegram Bot connected successfully: @${telegramBotInfo.username}`
            );


            /* ---------------------------------------------
               START POLLING
            --------------------------------------------- */

            await startTelegramPolling();


            telegramStarted =
                true;


            console.log(
                "🤖 Telegram Bot polling started successfully."
            );

            console.log(
                "🤖 Waiting for Telegram /start <token> messages..."
            );

        } else {

            console.log(
                "⚠️ Telegram Bot disabled because TELEGRAM_BOT_TOKEN is not configured."
            );

        }


        /* =================================================
           CREATE HTTP SERVER
        ================================================= */

        createHTTPServer();


        /* =================================================
           INITIALIZE SOCKET.IO
        ================================================= */

        initializeSocketIO();


        /* =================================================
           START HTTP + SOCKET SERVER
        ================================================= */

        server.listen(
            PORT,
            () => {

                console.log("");

                console.log(
                    "=============================================="
                );

                console.log(
                    "        SJR CROWNIA BACKEND SERVER"
                );

                console.log(
                    "=============================================="
                );

                console.log(
                    `🚀 Backend running on port ${PORT}`
                );

                console.log(
                    `🌐 Backend URL: http://localhost:${PORT}`
                );

                console.log(
                    `🔌 Socket.IO URL: ws://localhost:${PORT}`
                );

                console.log(
                    `💻 Frontend URL: ${FRONTEND_URL}`
                );

                console.log(
                    `⚙️ Environment: ${NODE_ENV}`
                );

                console.log(
                    "🗄️ MySQL: CONNECTED"
                );

                console.log(
                    ENABLE_DATABASE_SYNC
                        ? "🗄️ Sequelize: SYNCHRONIZED"
                        : "🗄️ Sequelize: MIGRATIONS"
                );

                console.log(
                    "🗄️ Sequelize Sessions: READY"
                );

                console.log(
                    "📧 Nodemailer SMTP: VERIFIED"
                );

                console.log(
                    "📱 SMS OTP: FIREBASE PHONE AUTH"
                );

                console.log(
                    "📱 MSG91: REMOVED"
                );

                console.log(
                    telegramStarted
                        ? "🤖 Telegram Polling: RUNNING"
                        : "🤖 Telegram Polling: DISABLED"
                );

                console.log(
                    "🔥 Firebase Admin: READY"
                );

                console.log(
                    "📦 Seller Category Management: ENABLED"
                );

                console.log(
                    "🖼️ Category Image Uploads: ENABLED"
                );

                console.log(
                    "🔐 Seller Category JWT Protection: ENABLED"
                );

                console.log(
                    "🔌 Socket.IO: ENABLED"
                );

                console.log(
                    "🔐 Socket.IO JWT Authentication: ENABLED"
                );

                console.log(
                    "👥 Seller Rooms: ENABLED"
                );

                console.log(
                    "👑 Admin Room: ENABLED"
                );

                console.log(
                    "=============================================="
                );

                console.log("");

            }
        );


        /* =================================================
           HTTP SERVER ERROR
        ================================================= */

        server.on(
            "error",
            (error) => {

                console.error(
                    "❌ HTTP SERVER ERROR:",
                    error
                );


                if (
                    error.code ===
                    "EADDRINUSE"
                ) {

                    console.error(
                        `❌ Port ${PORT} is already in use.`
                    );

                }


                shutdownServer(
                    "HTTP_SERVER_ERROR"
                );

            }
        );


    } catch (error) {

        console.error("");

        console.error(
            "=============================================="
        );

        console.error(
            "❌ SJR CROWNIA SERVER STARTUP FAILED"
        );

        console.error(
            "=============================================="
        );

        console.error(
            "Name:",
            error?.name || "Unknown"
        );

        console.error(
            "Message:",
            error?.message || error
        );


        if (
            error?.stack
        ) {

            console.error(
                error.stack
            );

        }


        console.error(
            "=============================================="
        );

        console.error("");


        /* =================================================
           SOCKET CLEANUP
        ================================================= */

        try {

            if (
                io
            ) {

                io.close();

                io = null;

            }

        } catch (socketError) {

            console.error(
                "❌ Socket.IO cleanup failed:",
                socketError?.message ||
                socketError
            );

        }


        /* =================================================
           HTTP SERVER CLEANUP
        ================================================= */

        try {

            if (
                server &&
                server.listening
            ) {

                await new Promise(
                    (resolve) => {

                        server.close(
                            () => {

                                resolve();

                            }
                        );

                    }
                );

            }

        } catch (serverError) {

            console.error(
                "❌ HTTP server cleanup failed:",
                serverError?.message ||
                serverError
            );

        }


        /* =================================================
           TELEGRAM CLEANUP
        ================================================= */

        try {

            if (
                telegramStarted
            ) {

                await stopTelegramPolling();

                telegramStarted =
                    false;

            }

        } catch (telegramError) {

            console.error(
                "❌ Telegram cleanup failed:",
                telegramError?.message ||
                telegramError
            );

        }


        /* =================================================
           DATABASE CLEANUP
        ================================================= */

        try {

            if (
                sequelize &&
                typeof sequelize.close ===
                    "function"
            ) {

                await sequelize.close();

            }

        } catch (dbError) {

            console.error(
                "❌ Database cleanup failed:",
                dbError?.message ||
                dbError
            );

        }


        process.exit(1);

    }

};


/* =========================================================
   22. GRACEFUL SHUTDOWN
========================================================= */

const shutdownServer = async (
    signal
) => {

    if (
        isShuttingDown
    ) {

        return;

    }


    isShuttingDown =
        true;


    console.log("");

    console.log(
        `🛑 ${signal} received. Shutting down server...`
    );


    /* =====================================================
       SOCKET.IO
    ===================================================== */

    if (
        io
    ) {

        try {

            io.close();


            console.log(
                "✅ Socket.IO connections closed."
            );

        } catch (error) {

            console.error(
                "❌ Error closing Socket.IO:",
                error?.message ||
                error
            );

        }


        io =
            null;

    }


    /* =====================================================
       TELEGRAM
    ===================================================== */

    if (
        telegramStarted
    ) {

        try {

            await stopTelegramPolling();


            telegramStarted =
                false;


            console.log(
                "✅ Telegram polling stopped."
            );

        } catch (error) {

            console.error(
                "❌ Error stopping Telegram polling:",
                error?.message ||
                error
            );

        }

    }


    /* =====================================================
       HTTP SERVER
    ===================================================== */

    if (
        server
    ) {

        try {

            if (
                server.listening
            ) {

                await new Promise(
                    (resolve) => {

                        server.close(
                            (error) => {

                                if (
                                    error
                                ) {

                                    console.error(
                                        "❌ Error closing HTTP server:",
                                        error?.message ||
                                        error
                                    );

                                } else {

                                    console.log(
                                        "✅ HTTP server closed."
                                    );

                                }


                                resolve();

                            }
                        );

                    }
                );

            }

        } catch (error) {

            console.error(
                "❌ HTTP server shutdown error:",
                error?.message ||
                error
            );

        }

    }


    /* =====================================================
       DATABASE
    ===================================================== */

    try {

        if (
            sequelize &&
            typeof sequelize.close ===
                "function"
        ) {

            await sequelize.close();


            console.log(
                "✅ MySQL database connection closed."
            );

        }

    } catch (error) {

        console.error(
            "❌ Error closing MySQL connection:",
            error?.message ||
            error
        );

    }


    console.log(
        "👋 SJR CROWNIA backend stopped."
    );


    process.exit(
        0
    );

};


/* =========================================================
   23. SIGINT
========================================================= */

process.once(
    "SIGINT",
    () => {

        shutdownServer(
            "SIGINT"
        );

    }
);


/* =========================================================
   24. SIGTERM
========================================================= */

process.once(
    "SIGTERM",
    () => {

        shutdownServer(
            "SIGTERM"
        );

    }
);


/* =========================================================
   25. UNCAUGHT EXCEPTION
========================================================= */

process.on(
    "uncaughtException",
    (error) => {

        console.error("");

        console.error(
            "❌ UNCAUGHT EXCEPTION"
        );

        console.error(
            error
        );


        shutdownServer(
            "uncaughtException"
        );

    }
);


/* =========================================================
   26. UNHANDLED REJECTION
========================================================= */

process.on(
    "unhandledRejection",
    (reason) => {

        console.error("");

        console.error(
            "❌ UNHANDLED PROMISE REJECTION"
        );

        console.error(
            "❌ UNHANDLED REJECTION:"
        );

        console.error(
            reason
        );


        shutdownServer(
            "unhandledRejection"
        );

    }
);


/* =========================================================
   27. START APPLICATION
========================================================= */

startServer();


/* =========================================================
   28. OPTIONAL EXPORT
=========================================================

   Useful for testing or other modules.

   Access:

       const {
           getServer,
           getIO,
       } = require("./server");

========================================================= */

module.exports = {

    getServer: () =>
        server,

    getIO: () =>
        io,

};