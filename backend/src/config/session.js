"use strict";

/* =========================================================
   SJR CROWNIA
   EXPRESS SESSION CONFIGURATION

   FILE:
   src/config/session.js

   RESPONSIBILITY
   ---------------------------------------------------------
   ✅ Configure express-session
   ✅ Store sessions in MySQL through Sequelize
   ✅ Create / initialize Sessions table
   ✅ Configure session cookie
   ✅ Support localhost development
   ✅ Support production HTTPS
   ✅ Automatically remove expired sessions
   ✅ Export session middleware and store

   SESSION FLOW
   ---------------------------------------------------------
   Client
      ↓
   Express Session
      ↓
   Sequelize Session Store
      ↓
   MySQL
========================================================= */


/* =========================================================
   PACKAGES
========================================================= */

const session = require("express-session");

const SequelizeStoreFactory =
    require("connect-session-sequelize");


/* =========================================================
   CREATE SEQUELIZE SESSION STORE CLASS
========================================================= */

const SequelizeStore =
    SequelizeStoreFactory(session.Store);


/* =========================================================
   DATABASE
========================================================= */

const {
    sequelize,
} = require("./db");


/* =========================================================
   ENVIRONMENT
========================================================= */

const env = require("./env");


/* =========================================================
   VALIDATION
========================================================= */

if (!sequelize) {
    throw new Error(
        "❌ Sequelize instance is required for session store."
    );
}


if (!env.sessionSecret) {
    throw new Error(
        "❌ SESSION_SECRET is missing."
    );
}


if (
    env.nodeEnv === "production" &&
    env.sessionSecret === "change-this-session-secret"
) {
    throw new Error(
        "❌ A strong SESSION_SECRET is required in production."
    );
}


/* =========================================================
   SESSION CONSTANTS
========================================================= */

const SESSION_COOKIE_NAME =
    "sjr_crownia_session";


const SESSION_MAX_AGE =
    24 * 60 * 60 * 1000; // 24 hours


const SESSION_CHECK_INTERVAL =
    15 * 60 * 1000; // 15 minutes


const SESSION_TABLE_NAME =
    "Sessions";


/* =========================================================
   SESSION STORE
========================================================= */

const sessionStore =
    new SequelizeStore({

        /* ---------------------------------------------------
           Sequelize database connection
        --------------------------------------------------- */

        db: sequelize,


        /* ---------------------------------------------------
           MySQL table name

           IMPORTANT:
           Must match the table queried by Sequelize.
        --------------------------------------------------- */

        tableName:
            SESSION_TABLE_NAME,


        /* ---------------------------------------------------
           Automatically check expired sessions
        --------------------------------------------------- */

        checkExpirationInterval:
            SESSION_CHECK_INTERVAL,


        /* ---------------------------------------------------
           Session expiration
        --------------------------------------------------- */

        expiration:
            SESSION_MAX_AGE,


        /* ---------------------------------------------------
           Allow session touch/update
        --------------------------------------------------- */

        disableTouch:
            false,

    });


/* =========================================================
   SESSION STORE ERROR HANDLER
========================================================= */

sessionStore.on(
    "error",
    (error) => {

        console.error(
            "❌ Session store error:",
            error?.message || error
        );

    }
);


/* =========================================================
   INITIALIZE SESSION TABLE
   ---------------------------------------------------------
   This is the important part for:

   Table 'sjr_crownia.sessions' doesn't exist

   Calling sync() here creates the Sessions table if it
   does not already exist.
========================================================= */

const initializeSessionStore = async () => {

    try {

        /* -----------------------------------------------
           Make sure database connection is available
        ----------------------------------------------- */

        await sequelize.authenticate();

        console.log(
            "✅ Database connection available for sessions."
        );


        /* -----------------------------------------------
           Create Sessions table if it doesn't exist
        ----------------------------------------------- */

        await sessionStore.sync();

        console.log(
            `✅ ${SESSION_TABLE_NAME} table is ready.`
        );


        return sessionStore;

    } catch (error) {

        console.error(
            "❌ Failed to initialize session store."
        );

        console.error(
            error?.message || error
        );

        throw error;

    }

};


/* =========================================================
   COOKIE CONFIGURATION
========================================================= */

const isProduction =
    env.nodeEnv === "production";


const cookieOptions = {

    /* -----------------------------------------------------
       Prevent JavaScript access to session cookie
    ----------------------------------------------------- */

    httpOnly:
        true,


    /* -----------------------------------------------------
       HTTPS only in production
    ----------------------------------------------------- */

    secure:
        isProduction,


    /* -----------------------------------------------------
       SameSite
       
       Development:
          lax

       Production:
          none
    ----------------------------------------------------- */

    sameSite:
        isProduction
            ? "none"
            : "lax",


    /* -----------------------------------------------------
       Session lifetime
    ----------------------------------------------------- */

    maxAge:
        SESSION_MAX_AGE,


    /* -----------------------------------------------------
       Cookie available to entire application
    ----------------------------------------------------- */

    path:
        "/",

};


/* =========================================================
   SESSION MIDDLEWARE
========================================================= */

const sessionMiddleware =
    session({

        /* -------------------------------------------------
           Cookie name
        ------------------------------------------------- */

        name:
            SESSION_COOKIE_NAME,


        /* -------------------------------------------------
           Secret
        ------------------------------------------------- */

        secret:
            env.sessionSecret,


        /* -------------------------------------------------
           Do not save unchanged sessions
        ------------------------------------------------- */

        resave:
            false,


        /* -------------------------------------------------
           Do not create empty sessions
        ------------------------------------------------- */

        saveUninitialized:
            false,


        /* -------------------------------------------------
           Refresh expiration when session is used
        ------------------------------------------------- */

        rolling:
            true,


        /* -------------------------------------------------
           Sequelize / MySQL store
        ------------------------------------------------- */

        store:
            sessionStore,


        /* -------------------------------------------------
           Cookie
        ------------------------------------------------- */

        cookie:
            cookieOptions,

    });


/* =========================================================
   EXPORT
========================================================= */

module.exports = {

    /* Express middleware */
    sessionMiddleware,


    /* Sequelize session store */
    sessionStore,


    /* Initialize Sessions table */
    initializeSessionStore,


    /* Cookie configuration */
    cookieOptions,


    /* Constants */
    SESSION_COOKIE_NAME,

    SESSION_MAX_AGE,

    SESSION_CHECK_INTERVAL,

    SESSION_TABLE_NAME,

};