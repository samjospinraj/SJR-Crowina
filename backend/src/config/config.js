"use strict";

/* =========================================================
   SJR CROWNIA
   SEQUELIZE CLI CONFIG

   FILE:
   config/config.js

   PURPOSE
   ---------------------------------------------------------
   Used ONLY by `npx sequelize-cli ...`
     • db:migrate
     • db:migrate:status
     • db:migrate:undo
     • db:seed:all
     • db:seed:undo:all

   The running app does NOT load this file — it uses
   src/config/db.js. Both read the same .env so they stay
   in lockstep. If you change DB_NAME, both see it.

   WHAT CHANGED IN THIS REVISION
   ---------------------------------------------------------
   ✅ FIX: explicit `migrationStorage` / `seederStorage`
      (default `SequelizeMeta` / `SequelizeData`).
   ✅ FIX: explicit `migrationStorageTableName` /
      `seederStorageTableName` left at defaults — do NOT
      override these; a mismatch re-runs migrations.
   ✅ FIX: `DB_SSL_REJECT_UNAUTHORIZED` env (default true).
      Set to `false` for self-signed staging certs.
   ✅ FIX: optional `DB_SSL_CA` — path to a PEM file
      (needed for RDS / Aurora / DocumentDB-style setups).
   ✅ FIX: `throw` instead of `process.exit(1)` when
      production password is missing. The CLI renders the
      error properly; `process.exit` also killed
      `db:migrate:status` on read-only inspection.
   ✅ FIX: `charset` set in both top-level and
      `dialectOptions` (Sequelize reads it from either
      depending on version / path).
   ✅ FIX: `retry` block for transient RDS resets.
   ✅ FIX: `benchmark` follows `DB_LOGGING`.
   ✅ FIX: `operatorsAliases: false` (future-proof).
   ✅ FIX: `pool.acquire` bumped to 60 s (long ALTERs).
   ✅ FIX: exported `_shared` so manual migration scripts
      (scripts/migrate-manual.js) reuse the same options.
   ✅ FIX: `.env` located relative to this file, so the
      CLI works from any CWD (already present — kept).
   ✅ FIX: `test` reuses dev DB unless DB_NAME_TEST set
      (already present — kept).

   ⚠️  PATH OWNERSHIP
   ---------------------------------------------------------
   This file does NOT set `migrations-path` etc. — the CLI
   reads those from `.sequelizerc` at the project root.
   Make sure your `.sequelizerc` points at:

       migrations-path : src/migrations
       seeders-path    : src/seeders
       models-path     : src/models

   If `.sequelizerc` is missing or points elsewhere, you
   will see:

       "No migrations were executed, database schema
        was already up to date."

   while the real tables do not exist. That symptom is
   caused by the CLI looking at an empty directory — not
   by anything in this config file.

   NOTE ON COLUMN CASING
   ---------------------------------------------------------
   `define.underscored: false` matches every model in
   src/models/*.js (camelCase columns: `firstName`,
   `passwordHash`, `createdAt`, …). Do NOT flip this here.
   If you ever set it to `true`, regenerate every
   migration in `src/migrations/` — the two must agree.
========================================================= */

const path = require("path");
const fs = require("fs");

/* ---------------------------------------------------------
   Load .env from the repo root regardless of CWD.
   --------------------------------------------------------- */
require("dotenv").config({
  path: path.resolve(__dirname, "..", "..", ".env"),
});

/* =========================================================
   ENV
========================================================= */

const NODE_ENV = (process.env.NODE_ENV || "development").trim();

const DB_NAME = (process.env.DB_NAME || "sjr_crownia").trim();
const DB_USER = (process.env.DB_USER || "root").trim();
const DB_PASSWORD =
  process.env.DB_PASSWORD === undefined
    ? ""
    : String(process.env.DB_PASSWORD).trim();

const DB_HOST = (process.env.DB_HOST || "localhost").trim();
const DB_PORT = Number(process.env.DB_PORT) || 3306;
const DB_TIMEZONE = (process.env.DB_TIMEZONE || "+05:30").trim();

const DB_SSL = String(process.env.DB_SSL || "").toLowerCase() === "true";
const DB_SSL_REJECT_UNAUTHORIZED =
  String(process.env.DB_SSL_REJECT_UNAUTHORIZED || "true").toLowerCase() !==
  "false";
const DB_SSL_CA_PATH = (process.env.DB_SSL_CA || "").trim();

const DB_LOGGING =
  String(process.env.DB_LOGGING || "").toLowerCase() === "true";

const DB_POOL_MAX = Number(process.env.DB_POOL_MAX) || 5;
const DB_POOL_ACQUIRE = Number(process.env.DB_POOL_ACQUIRE) || 60000;

/* Test DB is opt-in. If DB_NAME_TEST is not set, we reuse
   the dev database — avoids the classic
   "sjr_crownia_test doesn't exist" footgun. */
const DB_NAME_TEST = (process.env.DB_NAME_TEST || DB_NAME).trim();

/* =========================================================
   VALIDATION (CLI-specific)
========================================================= */

if (NODE_ENV === "production" && !DB_PASSWORD) {
  throw new Error(
    "CLI CONFIG ERROR: DB_PASSWORD is missing in production.\n" +
      "Migrations cannot be run against production without a password."
  );
}

if (!DB_NAME) {
  throw new Error("CLI CONFIG ERROR: DB_NAME is empty.");
}

if (DB_SSL && DB_SSL_CA_PATH && !fs.existsSync(DB_SSL_CA_PATH)) {
  throw new Error(
    `CLI CONFIG ERROR: DB_SSL_CA file does not exist at "${DB_SSL_CA_PATH}".`
  );
}

/* =========================================================
   DIALECT OPTIONS
   ---------------------------------------------------------
   Mirrors src/config/db.js. If you add a flag there, add
   it here too.
========================================================= */

const dialectOptions = {
  supportBigNumbers: true,
  bigNumberStrings: true,
  dateStrings: false,
  connectTimeout: 10000,
  charset: "utf8mb4",
  /* decimalNumbers: true, // uncomment if you want DECIMAL as JS number */
};

if (DB_SSL) {
  dialectOptions.ssl = {
    require: true,
    rejectUnauthorized: DB_SSL_REJECT_UNAUTHORIZED,
  };

  if (DB_SSL_CA_PATH) {
    dialectOptions.ssl.ca = fs.readFileSync(DB_SSL_CA_PATH, "utf8");
  }
}

/* =========================================================
   SHARED CONNECTION OPTIONS
========================================================= */

const shared = {
  username: DB_USER,
  password: DB_PASSWORD,
  host: DB_HOST,
  port: DB_PORT,
  dialect: "mysql",

  /* Documented top-level location for MySQL charset. */
  charset: "utf8mb4",
  collate: "utf8mb4_unicode_ci",

  timezone: DB_TIMEZONE,

  define: {
    timestamps: true,
    /* Must match src/models/*.js. See header note. */
    underscored: false,
  },

  /* Migrations run one statement at a time — small pool. */
  pool: {
    max: DB_POOL_MAX,
    min: 0,
    acquire: DB_POOL_ACQUIRE,
    idle: 10000,
  },

  /* Retry transient resets (RDS / network blips). */
  retry: {
    max: 3,
  },

  logging: DB_LOGGING
    ? (sql) => {
        // eslint-disable-next-line no-console
        console.log("[SQL]", sql);
      }
    : false,

  benchmark: DB_LOGGING,

  /* Future-proof; Sequelize 6 ignores it but older
     plugins still read it. */
  operatorsAliases: false,

  dialectOptions,
};

/* =========================================================
   MIGRATION / SEEDER STORAGE
   ---------------------------------------------------------
   Keep these at their defaults. Overriding them is the #1
   cause of "my migration ran but SequelizeMeta doesn't
   know" — because the previous run wrote to a different
   table name.
========================================================= */

const migrationStorage = "sequelize"; // → SequelizeMeta
const seederStorage = "sequelize"; // → SequelizeData

/* =========================================================
   EXPORT
========================================================= */

module.exports = {
  development: {
    ...shared,
    database: DB_NAME,
    migrationStorage,
    seederStorage,
  },

  test: {
    ...shared,
    database: DB_NAME_TEST,
    migrationStorage,
    seederStorage,
  },

  production: {
    ...shared,
    database: DB_NAME,
    migrationStorage,
    seederStorage,
  },

  /* ---------------------------------------------------------
     Exported for scripts/migrate-manual.js and any ad-hoc
     Node script that wants the same connection options.
     Not read by the CLI.
     --------------------------------------------------------- */
  _shared: shared,
  _migrationStorage: migrationStorage,
  _seederStorage: seederStorage,
};