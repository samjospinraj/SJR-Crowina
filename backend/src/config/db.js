
"use strict";

/* =========================================================
   SJR CROWNIA
   MYSQL DATABASE CONFIGURATION

   FILE:
   src/config/db.js

   RESPONSIBILITY
   ---------------------------------------------------------
   ✅ Create Sequelize instance
   ✅ Validate database environment variables
   ✅ Authenticate MySQL connection
   ✅ Provide Sequelize instance to models
   ✅ Provide database connection function
   ✅ Support graceful database shutdown

   IMPORTANT
   ---------------------------------------------------------
   ❌ DO NOT use sequelize.sync({ alter: true })
   ❌ DO NOT use sequelize.sync() in production
   ❌ DO NOT automatically modify existing table structures

   DATABASE STRUCTURE
   ---------------------------------------------------------
   Use Sequelize migrations:

      npx sequelize-cli db:migrate

   Rollback:

      npx sequelize-cli db:migrate:undo

   Status:

      npx sequelize-cli db:migrate:status
========================================================= */


/* =========================================================
   LOAD ENVIRONMENT VARIABLES
========================================================= */

require("dotenv").config();


/* =========================================================
   SEQUELIZE
========================================================= */

const {
    Sequelize,
} = require("sequelize");


/* =========================================================
   DATABASE ENVIRONMENT VARIABLES
========================================================= */

const DB_NAME =
    process.env.DB_NAME;

const DB_USER =
    process.env.DB_USER;

const DB_PASSWORD =
    process.env.DB_PASSWORD || "";

const DB_HOST =
    process.env.DB_HOST || "localhost";

const DB_PORT =
    Number(process.env.DB_PORT) || 3306;


/* =========================================================
   ENVIRONMENT VALIDATION
========================================================= */

if (!DB_NAME) {

    throw new Error(
        "❌ DB_NAME is missing in .env"
    );

}


if (!DB_USER) {

    throw new Error(
        "❌ DB_USER is missing in .env"
    );

}


if (
    Number.isNaN(DB_PORT) ||
    DB_PORT <= 0 ||
    DB_PORT > 65535
) {

    throw new Error(
        "❌ DB_PORT is invalid in .env"
    );

}


/* =========================================================
   SEQUELIZE INSTANCE
========================================================= */

const sequelize =
    new Sequelize(

        DB_NAME,

        DB_USER,

        DB_PASSWORD,

        {

            /* =============================================
               CONNECTION
            ============================================= */

            host:
                DB_HOST,

            port:
                DB_PORT,

            dialect:
                "mysql",


            /* =============================================
               LOGGING
            ============================================= */

            logging:
                false,


            /* =============================================
               CONNECTION POOL
            ============================================= */

            pool: {

                max:
                    10,

                min:
                    0,

                acquire:
                    30000,

                idle:
                    10000,

                evict:
                    1000,

            },


            /* =============================================
               MODEL DEFAULTS
            ============================================= */

            define: {

                timestamps:
                    true,

                underscored:
                    false,

            },


            /* =============================================
               MYSQL OPTIONS
            ============================================= */

            dialectOptions: {

                charset:
                    "utf8mb4",

            },


            /* =============================================
               TIMEZONE
               ------------------------------------------------
               Keep this aligned with your application.
            ============================================= */

            timezone:
                "+05:30",

        }

    );


/* =========================================================
   CONNECT DATABASE
========================================================= */

const connectDB =
    async () => {

        try {

            console.log(
                "🔄 Connecting to MySQL..."
            );


            /* =============================================
               AUTHENTICATE CONNECTION
            ============================================= */

            await sequelize.authenticate();


            console.log(
                "✅ MySQL database connected successfully."
            );

            console.log(
                `📦 Database: ${DB_NAME}`
            );

            console.log(
                `🖥️ Host: ${DB_HOST}:${DB_PORT}`
            );


            /* =============================================
               IMPORTANT
               ------------------------------------------------
               DO NOT call sequelize.sync() here.

               Database tables must be created/changed
               through Sequelize migrations.
            ============================================= */

        } catch (error) {

            console.error("");

            console.error(
                "=============================================="
            );

            console.error(
                "❌ MYSQL DATABASE CONNECTION FAILED"
            );

            console.error(
                "=============================================="
            );

            console.error(
                "Database:",
                DB_NAME
            );

            console.error(
                "Host:",
                `${DB_HOST}:${DB_PORT}`
            );

            console.error(
                "User:",
                DB_USER
            );

            console.error(
                "Reason:",
                error?.message || error
            );

            console.error(
                "=============================================="
            );

            console.error("");

            throw error;

        }

    };


/* =========================================================
   CLOSE DATABASE
   ---------------------------------------------------------
   Used by server.js during graceful shutdown.
========================================================= */

const closeDB =
    async () => {

        try {

            if (
                sequelize &&
                typeof sequelize.close === "function"
            ) {

                await sequelize.close();

                console.log(
                    "✅ MySQL database connection closed."
                );

            }

        } catch (error) {

            console.error(
                "❌ Failed to close MySQL connection:",
                error?.message || error
            );

            throw error;

        }

    };


/* =========================================================
   DATABASE HEALTH CHECK
   ---------------------------------------------------------
   Optional helper for future use.
========================================================= */

const checkDBConnection =
    async () => {

        try {

            await sequelize.authenticate();

            return true;

        } catch (error) {

            console.error(
                "❌ MySQL health check failed:",
                error?.message || error
            );

            return false;

        }

    };


/* =========================================================
   EXPORT
========================================================= */

module.exports = {

    sequelize,

    connectDB,

    closeDB,

    checkDBConnection,

};
