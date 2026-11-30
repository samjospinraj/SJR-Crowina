// src/config/db.js
"use strict";

/* =========================================================
   SJR CROWNIA
   DATABASE CONFIG (dual-purpose)

   1) sequelize-cli  → reads { development, test, production }
                        (REQUIRED — otherwise `.sequelizerc`
                        throws "does not export a development config").

   2) Runtime app    → reads { sequelize, connectDB, … }
                        (models/index.js, controllers, server).

   ⚠️ Do NOT nest env configs under `db`. sequelize-cli hard-codes
      the top-level `development` / `test` / `production` keys.
========================================================= */

require("dotenv").config();
const { Sequelize } = require("sequelize");

/* ---------------------------------------------------------
   ENV
--------------------------------------------------------- */

const DB_NAME = process.env.DB_NAME?.trim();
const DB_USER = process.env.DB_USER?.trim();
const DB_PASSWORD =
  process.env.DB_PASSWORD === undefined
    ? ""
    : String(process.env.DB_PASSWORD).trim();
const DB_HOST = process.env.DB_HOST?.trim() || "localhost";
const RAW_DB_PORT = String(process.env.DB_PORT ?? "3306").trim();
const DB_PORT = /^\d+$/.test(RAW_DB_PORT)
  ? Number.parseInt(RAW_DB_PORT, 10)
  : Number.NaN;
const DB_TIMEZONE = process.env.DB_TIMEZONE?.trim() || "+05:30";
const DB_SSL_ENABLED =
  String(process.env.DB_SSL || "").toLowerCase() === "true";

if (!DB_NAME) throw new Error("❌ DB_NAME is missing in .env");
if (!DB_USER) throw new Error("❌ DB_USER is missing in .env");
if (!Number.isInteger(DB_PORT) || DB_PORT <= 0 || DB_PORT > 65535)
  throw new Error("❌ DB_PORT is invalid in .env.");

const NODE_ENV = process.env.NODE_ENV?.trim() || "development";
const IS_PRODUCTION = NODE_ENV === "production" || NODE_ENV === "prod";

/* ---------------------------------------------------------
   SHARED DIALECT OPTIONS
--------------------------------------------------------- */

const baseDialectOptions = {
  supportBigNumbers: true,
  bigNumberStrings: true,
  dateStrings: false,
  connectTimeout: 10_000,
};

if (DB_SSL_ENABLED) {
  baseDialectOptions.ssl = { require: true, rejectUnauthorized: true };
}

/* ---------------------------------------------------------
   SHARED BASE — common to all environments
   (this is what sequelize-cli consumes per-env)
--------------------------------------------------------- */

const base = {
  host: DB_HOST,
  port: DB_PORT,
  dialect: "mysql",
  charset: "utf8mb4",
  timezone: DB_TIMEZONE,
  logging:
    String(process.env.DB_LOGGING || "").toLowerCase() === "true"
      ? (sql) => console.log("[SQL]", sql)
      : false,
  pool: {
    max: 10,
    min: 0,
    acquire: 30_000,
    idle: 10_000,
    evict: 1_000,
    validate: () => true,
  },
  define: {
    timestamps: true,
    underscored: false, // keep exact attribute names
    freezeTableName: false,
  },
  dialectOptions: baseDialectOptions,
  retry: {
    max: 3,
    match: [
      /ETIMEDOUT/,
      /EHOSTUNREACH/,
      /ECONNRESET/,
      /ECONNREFUSED/,
      /ESOCKETTIMEDOUT/,
      /EPIPE/,
      /SequelizeConnectionError/,
      /SequelizeConnectionRefusedError/,
      /SequelizeHostNotFoundError/,
      /SequelizeHostNotReachableError/,
      /SequelizeInvalidConnectionError/,
      /SequelizeConnectionTimedOutError/,
    ],
  },
  benchmark: false,
};

/* ---------------------------------------------------------
   ENV-SPECIFIC CONFIGS
   ---------------------------------------------------------
   These are the ONLY three keys sequelize-cli looks for.
   Keep them at the top level — never nested under `db`.
--------------------------------------------------------- */

const development = {
  ...base,
  username: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
};

const test = {
  ...base,
  username: DB_USER,
  password: DB_PASSWORD,
  database:
    process.env.DB_NAME_TEST?.trim() ||
    (DB_NAME ? `${DB_NAME}_test` : "sjr_crownia_test"),
};

const production = {
  ...base,
  username: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
  pool: {
    ...base.pool,
    max: 20,
    min: 2,
  },
  dialectOptions: {
    ...baseDialectOptions,
    ...(String(process.env.DB_SSL || "true").toLowerCase() === "false"
      ? {}
      : { ssl: { require: true, rejectUnauthorized: false } }),
  },
};

const configs = { development, test, production };

/* ---------------------------------------------------------
   RUNTIME SEQUELIZE INSTANCE
   ---------------------------------------------------------
   Built from the SAME active config the CLI resolves, so
   the app and `npx sequelize-cli` never drift.
--------------------------------------------------------- */

const sequelize = new Sequelize(DB_NAME, DB_USER, DB_PASSWORD, {
  host: DB_HOST,
  port: DB_PORT,
  dialect: "mysql",
  charset: "utf8mb4",
  logging:
    String(process.env.DB_LOGGING || "").toLowerCase() === "true"
      ? (sql) => console.log("[SQL]", sql)
      : false,
  pool: {
    max: 10,
    min: 0,
    acquire: 30_000,
    idle: 10_000,
    evict: 1_000,
    validate: () => true,
  },
  define: {
    timestamps: true,
    underscored: false,
    freezeTableName: false,
  },
  dialectOptions: baseDialectOptions,
  timezone: DB_TIMEZONE,
  retry: base.retry,
  benchmark: false,
});

/* ---------------------------------------------------------
   RUNTIME HELPERS (unchanged behaviour)
--------------------------------------------------------- */

const connectDB = async () => {
  try {
    console.log("🔄 Connecting to MySQL...");
    await sequelize.authenticate();
    console.log("✅ MySQL database connected successfully.");
    console.log(`📦 Database: ${DB_NAME}`);
    console.log(`🖥️ Host: ${DB_HOST}:${DB_PORT}`);
    console.log(`🌍 Environment: ${NODE_ENV}`);
    try {
      const [rows] = await sequelize.query("SELECT DATABASE() AS db");
      const actual = rows?.[0]?.db || null;
      if (actual) {
        if (actual !== DB_NAME) {
          console.warn(
            `⚠️  Connected database (${actual}) does not match DB_NAME (${DB_NAME}).`
          );
        } else {
          console.log(`🔎 Confirmed database: ${actual}`);
        }
      }
    } catch {
      /* non-fatal */
    }
    return sequelize;
  } catch (error) {
    console.error(
      "❌ MYSQL DATABASE CONNECTION FAILED",
      error?.message || error
    );
    throw error;
  }
};

const closeDB = async () => {
  try {
    if (sequelize && typeof sequelize.close === "function") {
      await sequelize.close();
      console.log("✅ MySQL database connection closed.");
    }
  } catch (error) {
    console.error(
      "❌ Failed to close MySQL connection:",
      error?.message || error
    );
  }
};

const checkDBConnection = async () => {
  try {
    await sequelize.authenticate();
    return true;
  } catch {
    return false;
  }
};

const checkDBHealth = async () => {
  const startedAt = Date.now();
  try {
    await sequelize.authenticate();
    return { ok: true, latencyMs: Date.now() - startedAt, error: null };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - startedAt,
      error: error?.message || String(error),
    };
  }
};

const getDB = () => sequelize;

let _cachedDatabaseName = null;
async function getDatabaseName() {
  if (_cachedDatabaseName) return _cachedDatabaseName;
  try {
    const [rows] = await sequelize.query("SELECT DATABASE() AS db");
    const name = rows?.[0]?.db || null;
    if (name) _cachedDatabaseName = name;
    return name;
  } catch {
    return null;
  }
}

async function describeDatabaseContext() {
  const name = await getDatabaseName();
  return {
    name,
    host: DB_HOST,
    port: DB_PORT,
    dialect: "mysql",
    isProduction: IS_PRODUCTION,
  };
}

const REQUIRED_SELLER_MODERATION_COLUMNS = Object.freeze([
  "approvedAt",
  "approvedBy",
  "rejectedAt",
  "rejectedBy",
  "rejectionReason",
  "suspendedAt",
  "suspendedBy",
  "suspensionReason",
  "reactivatedAt",
  "reactivatedBy",
  "updatedBy",
]);

async function checkSellerModerationColumns() {
  const result = {
    ok: false,
    database: null,
    present: [],
    missing: [...REQUIRED_SELLER_MODERATION_COLUMNS],
    error: null,
  };
  try {
    let databaseName = null;
    try {
      const [dbRows] = await sequelize.query("SELECT DATABASE() AS db");
      databaseName = dbRows?.[0]?.db || null;
      if (databaseName) _cachedDatabaseName = databaseName;
    } catch {
      /* non-fatal */
    }
    result.database = databaseName;
    const [rows] = await sequelize.query(
      "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sellers'"
    );
    const present = new Set(
      (rows || []).map((row) => String(row.COLUMN_NAME || "").trim())
    );
    result.present = [...REQUIRED_SELLER_MODERATION_COLUMNS].filter((col) =>
      present.has(col)
    );
    result.missing = [...REQUIRED_SELLER_MODERATION_COLUMNS].filter(
      (col) => !present.has(col)
    );
    result.ok = result.missing.length === 0;
    return result;
  } catch (error) {
    result.error = error?.message || String(error);
    return result;
  }
}

/* ---------------------------------------------------------
   EXPORTS
   ---------------------------------------------------------
   • Top-level env keys (development / test / production)
       → consumed by sequelize-cli via .sequelizerc.
   • sequelize / helpers
       → consumed by src/models/index.js, controllers, server.
--------------------------------------------------------- */

module.exports = {
  // ── sequelize-cli contract ──────────────────────────────
  ...configs,

  // ── runtime instance + helpers ──────────────────────────
  sequelize,
  Sequelize,

  connectDB,
  closeDB,
  checkDBConnection,
  checkDBHealth,
  getDB,
  getDatabaseName,
  describeDatabaseContext,

  REQUIRED_SELLER_MODERATION_COLUMNS,
  checkSellerModerationColumns,

  // ── env introspection (unchanged) ───────────────────────
  DB_NAME,
  DB_HOST,
  DB_PORT,
  DB_TIMEZONE,
  DB_SSL_ENABLED,
  NODE_ENV,
  IS_PRODUCTION,
};

/* ---------------------------------------------------------
   ESM INTEROP
   ---------------------------------------------------------
   Some bundlers respect `__esModule` and expect
   `default` to mirror `module.exports`.
--------------------------------------------------------- */
module.exports.default = module.exports;