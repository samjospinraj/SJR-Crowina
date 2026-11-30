"use strict";

/* =========================================================
   SJR CROWNIA
   EXPRESS SESSION CONFIGURATION

   FILE:
   src/config/session.js
========================================================= */

/* =========================================================
   PACKAGES
   ========================================================= */

const session = require("express-session");
const SequelizeStoreFactory = require("connect-session-sequelize");

/* =========================================================
   CREATE SEQUELIZE SESSION STORE CLASS
   ========================================================= */

const SequelizeStore = SequelizeStoreFactory(session.Store);

/* =========================================================
   DATABASE & ENV
   ========================================================= */

const { sequelize } = require("./db");
const env = require("./env");

/* =========================================================
   VALIDATION
   ========================================================= */

if (!sequelize) {
    throw new Error("❌ Sequelize instance is required for session store.");
}

if (!env.sessionSecret) {
    throw new Error("❌ SESSION_SECRET is missing.");
}

if (env.nodeEnv === "production" && env.sessionSecret === "change-this-session-secret") {
    throw new Error("❌ A strong SESSION_SECRET is required in production.");
}

/* =========================================================
   SESSION CONSTANTS
   ========================================================= */

const SESSION_COOKIE_NAME = "sjr_crownia_session";
const SESSION_MAX_AGE = 24 * 60 * 60 * 1000; // 24 hours
const SESSION_CHECK_INTERVAL = 15 * 60 * 1000; // 15 minutes
const SESSION_TABLE_NAME = "Sessions";

const isProduction = env.nodeEnv === "production";

/* =========================================================
   SESSION STORE
   ========================================================= */

const sessionStore = new SequelizeStore({
    db: sequelize,
    tableName: SESSION_TABLE_NAME,
    checkExpirationInterval: SESSION_CHECK_INTERVAL,
    expiration: SESSION_MAX_AGE,
    disableTouch: false,
});

/* =========================================================
   SESSION STORE ERROR HANDLER
   ========================================================= */

sessionStore.on("error", (error) => {
    console.error("❌ Session store error:", error?.message || error);
});

/* =========================================================
   INITIALIZE SESSION TABLE
   ---------------------------------------------------------
   ✅ FIX: Explicitly pass { alter: false } to prevent
   MySQL crashes if the table schema changes.
========================================================= */

const initializeSessionStore = async () => {
    try {
        await sequelize.authenticate();
        console.log("✅ Database connection available for sessions.");

        // ✅ FIX: Explicitly avoid altering the table
        await sessionStore.sync({ alter: false });

        console.log(`✅ ${SESSION_TABLE_NAME} table is ready.`);
        return sessionStore;

    } catch (error) {
        console.error("❌ Failed to initialize session store.");
        console.error(error?.message || error);
        throw error;
    }
};

/* =========================================================
   COOKIE CONFIGURATION
   ---------------------------------------------------------
   ✅ FIX: Added support for cookie.domain to enable
   cross-subdomain WebSocket authentication in production.
========================================================= */

const cookieOptions = {
    httpOnly: true,
    secure: isProduction, // Requires HTTPS in production
    
    // ✅ FIX: Allow cross-origin cookies for WebSockets
    sameSite: isProduction ? "none" : "lax",
    
    // ✅ FIX: If API is on api.domain.com and frontend is
    // on app.domain.com, set COOKIE_DOMAIN=.domain.com in .env
    domain: process.env.COOKIE_DOMAIN || undefined,

    maxAge: SESSION_MAX_AGE,
    path: "/",
};

/* =========================================================
   SESSION MIDDLEWARE
   ========================================================= */

const sessionMiddleware = session({
    name: SESSION_COOKIE_NAME,
    secret: env.sessionSecret,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    store: sessionStore,
    cookie: cookieOptions,
});

/* =========================================================
   EXPORT
   ========================================================= */

module.exports = {
    sessionMiddleware,
    sessionStore,
    initializeSessionStore,
    cookieOptions,
    SESSION_COOKIE_NAME,
    SESSION_MAX_AGE,
    SESSION_CHECK_INTERVAL,
    SESSION_TABLE_NAME,
};