"use strict";

/* =========================================================
   SJR CROWNIA
   COMPLETE SERVER ENTRY POINT
   FILE: src/server.js

   ✅ SOCKET.IO
   ---------------------------------------------------------
   Authentication is performed during the Socket.IO handshake.
   Category updates are emitted by the REST controllers through
   their setIO(io) hooks; no separate admin socket command
   handlers are part of this application.
========================================================= */

/* =========================================================
   1. ENVIRONMENT
========================================================= */
require("dotenv").config();

/* =========================================================
   2. FIREBASE ADMIN
========================================================= */
try {
    require("./config/firebaseAdmin");
} catch (error) {
    console.warn("⚠️ Firebase Admin could not be loaded. Skipping.");
}

/* =========================================================
   3. CORE MODULES
========================================================= */
const http = require("http");
const path = require("path");
const jwt = require("jsonwebtoken");

/* =========================================================
   4. SOCKET.IO
========================================================= */
const { Server } = require("socket.io");

/* =========================================================
   5. EXPRESS APPLICATION
========================================================= */
const app = require("./app");

/* =========================================================
   6. DATABASE
========================================================= */
const {
    connectDB,
    closeDB,
    sequelize,
    checkSellerModerationColumns,
} = require("./config/db");

/* =========================================================
   7. SESSION STORE
========================================================= */
const {
    initializeSessionStore,
    sessionMiddleware,
} = require("./config/session");

/* =========================================================
   8. EMAIL
========================================================= */
const { verifyEmailConnection } = require("./config/email");

/* =========================================================
   9. TELEGRAM
========================================================= */
const {
    verifyTelegramConnection,
    startTelegramPolling,
    stopTelegramPolling,
    getTelegramBot,
} = require("./config/telegram");

/* =========================================================
   10. TELEGRAM HANDLERS
========================================================= */
require("./services/seller/sellerTelegramBot");

/* =========================================================
   11. PRODUCT UNIT SEED
========================================================= */
const {
    seedProductUnits,
    DEFAULT_UNITS: SEEDED_UNIT_DEFINITIONS,
} = require("./seeders/seller/productUnitSeeder");

/* =========================================================
   11b. ADMIN DASHBOARD STATS PROVIDER
========================================================= */
const {
    registerAdminDashboardStats,
} = require("./bootstrap/adminDashboardStatsProvider");

/* =========================================================
   11c. SELLER DASHBOARD STATS PROVIDER
========================================================= */
const {
    registerSellerDashboardStats,
} = require("./bootstrap/sellerDashboardStatsProvider");

/* =========================================================
   11d. ADMIN DASHBOARD CONTROLLER
========================================================= */
const adminDashboardController = require(
    "./controllers/admin/adminDashboardController"
);

/* =========================================================
   12. SERVER CONFIGURATION
========================================================= */
const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || "0.0.0.0";
const NODE_ENV = process.env.NODE_ENV || "development";
const IS_PRODUCTION = NODE_ENV === "production";
const IS_TEST = NODE_ENV === "test";

const SOCKET_MAX_CONNECTIONS =
    Number(process.env.SOCKET_MAX_CONNECTIONS) > 0
        ? Number(process.env.SOCKET_MAX_CONNECTIONS)
        : 0;

const DEFER_EXTERNAL_CHECKS =
    String(process.env.DEFER_EXTERNAL_CHECKS || "").toLowerCase() === "true" ||
    (!IS_PRODUCTION && String(process.env.DEFER_EXTERNAL_CHECKS || "").toLowerCase() !== "false");

const READINESS = {
    mfaVerifier: false,
    sellerModerationSchema: false,
    passwordResetSchema: false,
    passwordHistorySchema: false,
    requiredTables: false,
    smtp: false,
    telegram: false,
    socketIO: false,
    listening: false,
    readyAt: null,
};

/* =========================================================
   13. FRONTEND ORIGINS
========================================================= */
const RAW_FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";
const FRONTEND_ORIGINS = String(RAW_FRONTEND_URL)
    .split(",")
    .map((value) => value.trim().replace(/\/+$/, "").toLowerCase())
    .filter(Boolean);
const FRONTEND_URL = FRONTEND_ORIGINS[0] || "http://localhost:5173";

/* =========================================================
   13b. PRIVATE NETWORK ORIGIN DETECTION
========================================================= */
const IPV4_LITERAL = /^\d{1,3}(\.\d{1,3}){3}$/;

function isPrivateNetworkOrigin(origin) {
    if (!origin) return false;
    try {
        const { hostname } = new URL(origin);
        const host = hostname.toLowerCase();
        if (host === "localhost" || host === "127.0.0.1" || host === "::1") return true;
        if (IPV4_LITERAL.test(host)) {
            if (host.startsWith("10.") || host.startsWith("192.168.") || host.startsWith("169.254.")) return true;
            if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
            return false;
        }
        if (/^f[cd][0-9a-f]{0,2}:/i.test(host) || /^fe[89ab][0-9a-f]?:/i.test(host)) return true;
        return false;
    } catch {
        return false;
    }
}

let lastSocketCorsBlockLog = 0;
function logBlockedSocketOrigin(origin) {
    const now = Date.now();
    if (now - lastSocketCorsBlockLog < 1000) return;
    lastSocketCorsBlockLog = now;
    const safe = String(origin || "").replace(/[\r\n\t]/g, " ").slice(0, 200);
    console.warn(`[SOCKET_CORS] Blocked origin: ${safe}`);
}

function resolveSocketOrigin(origin, callback) {
    if (!origin) return callback(null, true);
    const normalized = String(origin).trim().replace(/\/+$/, "").toLowerCase();
    if (FRONTEND_ORIGINS.includes(normalized)) return callback(null, true);
    if (!IS_PRODUCTION && isPrivateNetworkOrigin(normalized)) return callback(null, true);
    logBlockedSocketOrigin(normalized);
    return callback(null, false);
}

/* =========================================================
   14. DATABASE SCHEMA POLICY & STATE
========================================================= */
const DB_SYNC_REQUESTED =
    String(process.env.DB_SYNC || "").toLowerCase() !== "false" &&
    process.env.DB_SYNC !== undefined;
const DB_SYNC_ALTER_REQUESTED =
    String(process.env.DB_SYNC_ALTER || "").toLowerCase() === "true";

const SELLER_MODERATION_COLUMNS_READY = {
    checked: false, database: null, present: [], missing: [], error: null, ready: false,
};

const PASSWORD_RESET_SCHEMA_READY = {
    checked: false, database: null, present: [], missing: [], error: null, ready: false,
};

const PASSWORD_HISTORY_SCHEMA_READY = {
    checked: false, database: null, present: [], missing: [], error: null, ready: false,
};

function getEffectiveDbName() {
    if (typeof process.env.DB_NAME === "string" && process.env.DB_NAME.trim()) {
        return process.env.DB_NAME.trim();
    }
    try {
        const name = sequelize?.config?.database;
        if (typeof name === "string" && name.trim()) return name.trim();
    } catch { /* ignore */ }
    return null;
}

/* =========================================================
   15. SERVER STATE
========================================================= */
let server = null;
let io = null;
let isShuttingDown = false;
let telegramStarted = false;
let unitSeedResult = null;
let adminSeedResult = null;
let moderatorSeedResult = null;
let superAdminSeedResult = null;
let adminDashboardStatsRegistered = false;
let sellerDashboardStatsRegistered = false;
let activeSocketConnections = 0;

const LIVE_SOCKETS = new Map(); // key → socket.id

/* =========================================================
   16. REQUIRED MODELS
========================================================= */
const REQUIRED_MODELS = [
    "Admin", "AdminAuditLog",
    "Moderator", "ModeratorAuditLog",
    "SuperAdmin", "SuperAdminAuditLog",
    "Seller", "SellerRegistration", "SellerOtp",
    "SellerLoginOtp", "SellerLogin",
    "SellerPasswordReset", "SellerPasswordHistory",
    "SellerProfile", "Category", "Product",
    "ProductUnit", "ProductMedia", "ProductVariant",
    "ProductSpecification", "ProductDetail",
    "ProductUsageStep", "ProductNutrition",
    "ProductShipping", "ProductOffer",
    "ProductCoupon", "ProductReward",
    "ProductReturnPolicy", "ProductWarranty",
    "ProductCompliance",
];

const REQUIRED_TABLES = [
    "sellers", "admins", "moderators", "super_admins",
    "seller_registrations", "seller_otps", "seller_login_otps",
    "seller_logins", "seller_profiles",
    "seller_password_resets", "seller_password_histories",
    "categories", "products", "product_units", "product_media",
    "product_variants", "product_specifications", "product_details",
    "product_usage_steps", "product_nutritions", "product_shippings",
    "product_offers", "product_coupons", "product_rewards",
    "product_return_policies", "product_warranties", "product_compliances",
];

const REQUIRED_PASSWORD_RESET_COLUMNS = [
    "id", "sellerId", "email", "tokenHash", "otpHash", "channel",
    "telegramChatId", "requestedAt", "resendAllowedAt", "expiresAt",
    "attempts", "maxAttempts", "lockedUntil", "verifiedViaToken",
    "status", "verifiedAt", "usedAt", "cancelledAt", "cancelledBy",
    "passwordHistoryId", "ipAddress", "userAgent",
];

const REQUIRED_PASSWORD_HISTORY_COLUMNS = [
    "id", "sellerId", "passwordHash", "changedBy", "reason",
    "resetId", "ipAddress",
];

/* =========================================================
   17. ENVIRONMENT VALIDATION
========================================================= */
const validateEnvironment = () => {
    const errors = [];
    const warnings = [];

    if (!process.env.SESSION_SECRET) errors.push("SESSION_SECRET is not configured.");
    if (!process.env.JWT_SECRET) errors.push("JWT_SECRET is not configured.");

    if (!process.env.ADMIN_JWT_SECRET && !process.env.JWT_SECRET) {
        errors.push("ADMIN_JWT_SECRET (or JWT_SECRET) is not configured.");
    } else if (!process.env.ADMIN_JWT_SECRET) {
        warnings.push("ADMIN_JWT_SECRET is not set; admin auth falls back to JWT_SECRET.");
    }

    if (!process.env.MODERATOR_JWT_SECRET && !process.env.JWT_SECRET) {
        errors.push("MODERATOR_JWT_SECRET (or JWT_SECRET) is not configured.");
    } else if (!process.env.MODERATOR_JWT_SECRET) {
        warnings.push("MODERATOR_JWT_SECRET is not set; moderator auth falls back to JWT_SECRET.");
    }

    if (!process.env.SUPER_ADMIN_JWT_SECRET && !process.env.JWT_SECRET) {
        errors.push("SUPER_ADMIN_JWT_SECRET (or JWT_SECRET) is not configured.");
    } else if (!process.env.SUPER_ADMIN_JWT_SECRET) {
        warnings.push("SUPER_ADMIN_JWT_SECRET is not set; super-admin auth falls back to JWT_SECRET.");
    }

    const minSecret = { ADMIN_JWT_SECRET: 16, MODERATOR_JWT_SECRET: 16, SUPER_ADMIN_JWT_SECRET: 32 };
    for (const [name, min] of Object.entries(minSecret)) {
        const v = process.env[name];
        if (typeof v === "string" && v.trim().length > 0 && v.trim().length < min) {
            errors.push(`${name} is too short (min ${min} characters).`);
        }
    }

    {
        const effective = (process.env.SUPER_ADMIN_JWT_SECRET || process.env.JWT_SECRET || "").trim();
        if (effective && effective.length < 32) {
            errors.push(
                "Effective SUPER_ADMIN_JWT_SECRET (SUPER_ADMIN_JWT_SECRET or fallback JWT_SECRET) must be at least 32 characters."
            );
        }
    }

    try { require.resolve("otplib"); } catch { errors.push("otplib is not installed. Run: npm install otplib"); }

    {
        const raw = process.env.SUPER_ADMIN_MFA_KEY;
        if (!raw || typeof raw !== "string" || raw.trim().length === 0) {
            if (IS_PRODUCTION) errors.push("SUPER_ADMIN_MFA_KEY is not configured (expected 64 hex chars = 32 bytes).");
            else warnings.push("SUPER_ADMIN_MFA_KEY is not configured — super-admin MFA endpoints will return SUPER_ADMIN_MFA_NOT_CONFIGURED until it is set.");
        } else if (!/^[0-9a-fA-F]{64}$/.test(raw.trim())) {
            errors.push("SUPER_ADMIN_MFA_KEY must be exactly 64 hex characters (32 bytes).");
        }
    }

    if (process.env.PORT) {
        const parsedPort = Number(process.env.PORT);
        if (!Number.isInteger(parsedPort) || parsedPort <= 0 || parsedPort > 65535) {
            errors.push("Invalid PORT value.");
        }
    }

    if (!process.env.DB_NAME && !process.env.DATABASE_URL) warnings.push("DB_NAME is not configured — database checks may fail.");
    if (!process.env.FRONTEND_URL) warnings.push("FRONTEND_URL is not configured. Using localhost.");
    if (!process.env.TELEGRAM_BOT_TOKEN) warnings.push("TELEGRAM_BOT_TOKEN is not configured.");

    if (DB_SYNC_REQUESTED) warnings.push("DB_SYNC is set but ignored — schema is managed only by Sequelize migrations.");
    if (DB_SYNC_ALTER_REQUESTED) warnings.push("DB_SYNC_ALTER is set but ignored — never use sync({ alter: true }) on MySQL.");

    if (!IS_PRODUCTION) warnings.push("Apply schema changes with: npx sequelize-cli db:migrate");

    if (errors.length > 0) throw new Error(`Environment configuration failed:\n- ${errors.join("\n- ")}`);
    if (warnings.length > 0) {
        console.log("\n⚠️ Configuration:");
        warnings.forEach((warning) => console.log(`   • ${warning}`));
        console.log("");
    }
};

/* =========================================================
   18. VERIFY REQUIRED MODELS
========================================================= */
const verifyRequiredModels = () => {
    const registeredModels = Object.keys(sequelize.models);
    const missingModels = REQUIRED_MODELS.filter((modelName) => !registeredModels.includes(modelName));
    if (missingModels.length > 0) {
        throw new Error(`Required Sequelize models are missing: ${missingModels.join(", ")}. Add them to src/models/index.js.`);
    }
    console.log(`✅ Sequelize models verified: ${REQUIRED_MODELS.length}`);
};

/* =========================================================
   19. VERIFY MODEL INSTANCES
========================================================= */
const verifyModelInstances = () => {
    const registeredModels = Object.values(sequelize.models);
    for (const model of registeredModels) {
        if (model.sequelize !== sequelize) {
            throw new Error(`Model "${model.name}" is using a different Sequelize instance.`);
        }
    }
    console.log("✅ Sequelize model instances verified.");
};

/* =========================================================
   20. DATABASE TABLE CHECK (READ-ONLY, FAIL-FAST)
========================================================= */
const checkDatabaseTables = async () => {
    try {
        const expected = REQUIRED_TABLES;
        const dbName = getEffectiveDbName();
        if (!dbName) throw new Error("Cannot determine the database name. Set DB_NAME=<database> in .env.");

        const [rows] = await sequelize.query(
            `SELECT table_name AS table_name FROM information_schema.tables WHERE table_schema = ? AND table_name IN (?)`,
            { replacements: [dbName, expected] }
        );

        const present = new Set((rows || []).map((r) => String(r.table_name || r.TABLE_NAME || "").toLowerCase()));
        const missing = expected.filter((t) => !present.has(t));
        READINESS.requiredTables = missing.length === 0;

        if (missing.length === 0) return;

        const detail = `Missing tables: ${missing.join(", ")}. Run: npx sequelize-cli db:migrate`;

        if (IS_PRODUCTION) throw new Error(`❌ Database schema is incomplete. ${detail}`);

        const allowAutoSync = String(process.env.DB_AUTO_SYNC_DEV || "").toLowerCase() === "true";
        if (!allowAutoSync) {
            throw new Error(
                `❌ Database schema is incomplete. ${detail}\n` +
                `   (Set DB_AUTO_SYNC_DEV=true to allow sync() on a FRESH dev database — NOT recommended.)`
            );
        }

        console.log("\n⚠️  DB_AUTO_SYNC_DEV=true — running sync() for DEVELOPMENT...");
        const missingSet = new Set(missing.map((t) => t.toLowerCase()));
        const modelsToSync = Object.values(sequelize.models).filter((m) => missingSet.has(String(m.tableName || "").toLowerCase()));
        for (const model of modelsToSync) {
            await model.sync({ indexes: false });
            console.log(`   ✅ synced ${model.tableName}`);
        }
        const [reRows] = await sequelize.query(
            `SELECT table_name AS table_name FROM information_schema.tables WHERE table_schema = ? AND table_name IN (?)`,
            { replacements: [dbName, expected] }
        );
        const rePresent = new Set((reRows || []).map((r) => String(r.table_name || r.TABLE_NAME || "").toLowerCase()));
        const stillMissing = expected.filter((t) => !rePresent.has(t));
        READINESS.requiredTables = stillMissing.length === 0;
    } catch (error) {
        console.error("❌ Database table check failed:", error.message);
        throw error;
    }
};

/* =========================================================
   21. SELLER MODERATION SCHEMA CHECK
========================================================= */
const verifySellerModerationSchema = async () => {
    console.log("\n==============================================");
    console.log("🔎 CHECKING SELLERS MODERATION COLUMNS");
    console.log("==============================================");

    let result;
    try {
        result = await checkSellerModerationColumns();
    } catch (error) {
        result = {
            ok: false, database: null, present: [],
            missing: [
                "approvedAt", "approvedBy", "rejectedAt", "rejectedBy", "rejectionReason",
                "suspendedAt", "suspendedBy", "suspensionReason",
                "reactivatedAt", "reactivatedBy", "updatedBy",
            ],
            error: error?.message || String(error),
        };
    }

    SELLER_MODERATION_COLUMNS_READY.checked = true;
    SELLER_MODERATION_COLUMNS_READY.database = result.database || null;
    SELLER_MODERATION_COLUMNS_READY.present = Array.isArray(result.present) ? result.present : [];
    SELLER_MODERATION_COLUMNS_READY.missing = Array.isArray(result.missing) ? result.missing : [];
    SELLER_MODERATION_COLUMNS_READY.error = result.error || null;
    SELLER_MODERATION_COLUMNS_READY.ready = result.ok === true && SELLER_MODERATION_COLUMNS_READY.missing.length === 0;
    READINESS.sellerModerationSchema = SELLER_MODERATION_COLUMNS_READY.ready;

    if (SELLER_MODERATION_COLUMNS_READY.ready) {
        console.log("✅ Sellers moderation columns present.");
        if (SELLER_MODERATION_COLUMNS_READY.database) console.log(`   (database: ${SELLER_MODERATION_COLUMNS_READY.database})`);
        console.log("==============================================");
        return;
    }

    console.error("⚠️ SELLERS MODERATION SCHEMA INCOMPLETE");
    if (SELLER_MODERATION_COLUMNS_READY.database) {
        console.error(`   Inspected database: ${SELLER_MODERATION_COLUMNS_READY.database}`);
        console.error(`   Compare with DB_NAME in .env. If they differ, the migration ran on a DIFFERENT database.`);
    }
    if (SELLER_MODERATION_COLUMNS_READY.missing.length > 0) {
        console.error("   Missing columns:");
        SELLER_MODERATION_COLUMNS_READY.missing.forEach((col) => console.error(`     - ${col}`));
    }
    if (SELLER_MODERATION_COLUMNS_READY.error) console.error(`   Underlying error: ${SELLER_MODERATION_COLUMNS_READY.error}`);
    console.error("   Fix: npx sequelize-cli db:migrate  (against the database named above)");

    if (IS_PRODUCTION) {
        console.error("   Refusing to start in production with an incomplete schema.");
        console.log("==============================================");
        throw new Error("Seller moderation schema is incomplete. Run db:migrate against the connected database before starting in production.");
    }
    console.error("   Continuing in dev — every seller write will 500 with SELLER_SCHEMA_MISMATCH until the migration runs.");
    console.log("==============================================");
};

/* =========================================================
   21b. PASSWORD RESET + HISTORY SCHEMA CHECK
========================================================= */
const verifyPasswordResetSchema = async () => {
    const dbName = getEffectiveDbName();

    console.log("\n==============================================");
    console.log("🔎 CHECKING SELLER PASSWORD RESET COLUMNS");
    console.log("==============================================");

    try {
        if (!dbName) throw new Error("Cannot determine the database name. Set DB_NAME=<database> in .env.");

        const [rows] = await sequelize.query(
            `SELECT COLUMN_NAME AS column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'seller_password_resets'`,
            { replacements: [dbName] }
        );
        const present = new Set((rows || []).map((r) => String(r.column_name || r.COLUMN_NAME || "")));
        const missing = REQUIRED_PASSWORD_RESET_COLUMNS.filter((col) => !present.has(col));

        PASSWORD_RESET_SCHEMA_READY.checked = true;
        PASSWORD_RESET_SCHEMA_READY.database = dbName;
        PASSWORD_RESET_SCHEMA_READY.present = Array.from(present);
        PASSWORD_RESET_SCHEMA_READY.missing = missing;
        PASSWORD_RESET_SCHEMA_READY.error = null;
        PASSWORD_RESET_SCHEMA_READY.ready = missing.length === 0;
        READINESS.passwordResetSchema = PASSWORD_RESET_SCHEMA_READY.ready;

        if (missing.length === 0) {
            console.log("✅ seller_password_resets schema is complete.");
        } else {
            console.error("⚠️  seller_password_resets SCHEMA INCOMPLETE");
            console.error(`   Inspected database: ${dbName}`);
            console.error(`   Missing columns: ${missing.join(", ")}`);
            console.error("   Fix: npx sequelize-cli db:migrate");
            if (IS_PRODUCTION) throw new Error("seller_password_resets schema is incomplete. Refusing to start in production.");
            console.error("   Continuing in dev — POST /api/seller/password-reset/reset will 500 until the migration runs.");
        }
    } catch (error) {
        PASSWORD_RESET_SCHEMA_READY.checked = true;
        PASSWORD_RESET_SCHEMA_READY.error = error?.message || String(error);
        PASSWORD_RESET_SCHEMA_READY.ready = false;
        READINESS.passwordResetSchema = false;
        console.error("❌ Password reset schema check FAILED:", error?.message || error);
        if (IS_PRODUCTION) throw error;
    }

    console.log("\n==============================================");
    console.log("🔎 CHECKING SELLER PASSWORD HISTORY COLUMNS");
    console.log("==============================================");

    try {
        if (!dbName) throw new Error("Cannot determine the database name. Set DB_NAME=<database> in .env.");

        const [rows] = await sequelize.query(
            `SELECT COLUMN_NAME AS column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = 'seller_password_histories'`,
            { replacements: [dbName] }
        );
        const present = new Set((rows || []).map((r) => String(r.column_name || r.COLUMN_NAME || "")));
        const missing = REQUIRED_PASSWORD_HISTORY_COLUMNS.filter((col) => !present.has(col));

        PASSWORD_HISTORY_SCHEMA_READY.checked = true;
        PASSWORD_HISTORY_SCHEMA_READY.database = dbName;
        PASSWORD_HISTORY_SCHEMA_READY.present = Array.from(present);
        PASSWORD_HISTORY_SCHEMA_READY.missing = missing;
        PASSWORD_HISTORY_SCHEMA_READY.error = null;
        PASSWORD_HISTORY_SCHEMA_READY.ready = missing.length === 0;
        READINESS.passwordHistorySchema = PASSWORD_HISTORY_SCHEMA_READY.ready;

        if (missing.length === 0) {
            console.log("✅ seller_password_histories schema is complete.");
        } else {
            console.error("⚠️  seller_password_histories SCHEMA INCOMPLETE");
            console.error(`   Inspected database: ${dbName}`);
            console.error(`   Missing columns: ${missing.join(", ")}`);
            console.error("   Fix: npx sequelize-cli db:migrate");
            if (IS_PRODUCTION) throw new Error("seller_password_histories schema is incomplete. Refusing to start in production.");
            console.error("   Continuing in dev — the audit-trail write after resetPassword() will 500 until the migration runs.");
        }
    } catch (error) {
        PASSWORD_HISTORY_SCHEMA_READY.checked = true;
        PASSWORD_HISTORY_SCHEMA_READY.error = error?.message || String(error);
        PASSWORD_HISTORY_SCHEMA_READY.ready = false;
        READINESS.passwordHistorySchema = false;
        console.error("❌ Password history schema check FAILED:", error?.message || error);
        if (IS_PRODUCTION) throw error;
    }
    console.log("==============================================");
};

/* =========================================================
   22. SEED PRODUCT UNIT MASTER
========================================================= */
const seedUnits = async () => {
    console.log("\n==============================================");
    console.log("🔄 SEEDING PRODUCT UNIT MASTER");
    console.log("==============================================");

    try {
        unitSeedResult = await seedProductUnits();
        console.log("==============================================");
        console.log("✅ PRODUCT UNIT MASTER SEEDED");
        console.log("==============================================");
        console.log(`📦 Total defined    : ${SEEDED_UNIT_DEFINITIONS.length}`);
        console.log(`➕ Created          : ${unitSeedResult.created}`);
        console.log(`♻️  Reactivated      : ${unitSeedResult.reactivated}`);
        console.log(`🔁 Already existing : ${unitSeedResult.existing}`);
        console.log("==============================================");
    } catch (error) {
        console.error("\n==============================================");
        console.error("❌ PRODUCT UNIT MASTER SEED FAILED");
        console.error("==============================================");
        console.error("Name:", error?.name || "Unknown");
        console.error("Message:", error?.message || error);
        console.error("==============================================");

        const sqlMessage = typeof error?.parent?.sqlMessage === "string" ? error.parent.sqlMessage : "";
        const isMissingTable = error?.name === "SequelizeDatabaseError" && sqlMessage.includes("doesn't exist");
        if (isMissingTable) {
            console.error("⚠️  product_units table does not exist — skipping seed.");
            console.error("   Create it with: npx sequelize-cli db:migrate");
            console.error("   Then restart the backend to run the seed.");
            console.error("==============================================");
            return;
        }
        throw error;
    }
};

/* =========================================================
   23. SEED DEFAULT ADMIN
========================================================= */
const seedDefaultAdmin = async () => {
    console.log("\n==============================================");
    console.log("🔄 SEEDING DEFAULT ADMIN");
    console.log("==============================================");

    try {
        const Admin = require("./models/admin/adminModel");
        if (!Admin || typeof Admin.seedDefaultSuperAdmin !== "function") {
            throw new Error("Admin model is missing seedDefaultSuperAdmin().");
        }
        const created = await Admin.seedDefaultSuperAdmin();
        adminSeedResult = created;
        const seedEmail = process.env.ADMIN_SEED_EMAIL || "admin@sjr-crownia.local";

        if (created) {
            console.log(`✅ Created admin: ${created.email} (userId ${created.userId})`);
            console.log("⚠️  Change the password immediately after first login.");
        } else {
            console.log(`♻️  Admin already exists: ${seedEmail}`);
        }
        console.log("==============================================");
    } catch (error) {
        console.error("\n==============================================");
        console.error("❌ DEFAULT ADMIN SEED FAILED");
        console.error("==============================================");
        console.error("Name:", error?.name || "Unknown");
        console.error("Message:", error?.message || error);
        console.error("==============================================");

        const sqlMessage = typeof error?.parent?.sqlMessage === "string" ? error.parent.sqlMessage : "";
        const isMissingTable = error?.name === "SequelizeDatabaseError" && sqlMessage.includes("doesn't exist");
        if (isMissingTable) {
            console.error("⚠️  admins table does not exist — skipping seed.");
            console.error("   Create it with: npx sequelize-cli db:migrate");
            console.error("==============================================");
            return;
        }
        throw error;
    }
};

/* =========================================================
   23b. SEED DEFAULT MODERATOR
========================================================= */
const seedDefaultModerator = async () => {
    console.log("\n==============================================");
    console.log("🔄 SEEDING DEFAULT MODERATOR");
    console.log("==============================================");

    try {
        const Moderator = require("./models/admin/moderatorModel");
        if (!Moderator || typeof Moderator.seedDefaultModerator !== "function") {
            throw new Error("Moderator model is missing seedDefaultModerator().");
        }
        const created = await Moderator.seedDefaultModerator();
        moderatorSeedResult = created;
        const seedEmail = process.env.MODERATOR_SEED_EMAIL || "moderator@sjr-crownia.local";

        if (created) {
            console.log(`✅ Created moderator: ${created.email} (userId ${created.userId})`);
            console.log("⚠️  Change the password immediately after first login.");
        } else {
            console.log(`♻️  Moderator already exists: ${seedEmail}`);
        }
        console.log("==============================================");
    } catch (error) {
        console.error("\n==============================================");
        console.error("❌ DEFAULT MODERATOR SEED FAILED");
        console.error("==============================================");
        console.error("Name:", error?.name || "Unknown");
        console.error("Message:", error?.message || error);
        console.error("==============================================");

        const sqlMessage = typeof error?.parent?.sqlMessage === "string" ? error.parent.sqlMessage : "";
        const isMissingTable = error?.name === "SequelizeDatabaseError" && sqlMessage.includes("doesn't exist");
        if (isMissingTable) {
            console.error("⚠️  moderators table does not exist — skipping seed.");
            console.error("   Create it with: npx sequelize-cli db:migrate");
            console.error("==============================================");
            return;
        }
        throw error;
    }
};

/* =========================================================
   23c. SEED DEFAULT SUPER ADMIN
========================================================= */
const seedDefaultSuperAdmin = async () => {
    console.log("\n==============================================");
    console.log("🔄 SEEDING DEFAULT SUPER ADMIN");
    console.log("==============================================");

    try {
        const SuperAdmin = require("./models/admin/superAdminModel");
        if (!SuperAdmin || typeof SuperAdmin.seedDefaultSuperAdmin !== "function") {
            throw new Error("SuperAdmin model is missing seedDefaultSuperAdmin().");
        }
        const created = await SuperAdmin.seedDefaultSuperAdmin();
        superAdminSeedResult = created;
        const seedEmail = process.env.SUPER_ADMIN_SEED_EMAIL || "superadmin@sjr-crownia.local";

        if (created) {
            console.log(`✅ Created super-admin: ${created.email} (userId ${created.userId})`);
            console.log("⚠️  MFA is not yet configured. Complete MFA setup before relying on this account.");
            console.log(
                "   Flow: POST /api/super-admin/auth/login (no totp_code) → mfa_pending_token → " +
                "POST /api/super-admin/auth/mfa/enroll → scan otpauth_url → " +
                "POST /api/super-admin/auth/mfa/confirm"
            );
        } else {
            console.log(`♻️  Super-admin already exists: ${seedEmail}`);
        }
        console.log("==============================================");
    } catch (error) {
        console.error("\n==============================================");
        console.error("❌ DEFAULT SUPER ADMIN SEED FAILED");
        console.error("==============================================");
        console.error("Name:", error?.name || "Unknown");
        console.error("Message:", error?.message || error);
        console.error("==============================================");

        const sqlMessage = typeof error?.parent?.sqlMessage === "string" ? error.parent.sqlMessage : "";
        const isMissingTable = error?.name === "SequelizeDatabaseError" && sqlMessage.includes("doesn't exist");
        if (isMissingTable) {
            console.error("⚠️  super_admins table does not exist — skipping seed.");
            console.error("   Create it with: npx sequelize-cli db:migrate");
            console.error("==============================================");
            return;
        }
        throw error;
    }
};

/* =========================================================
   24. REGISTER ADMIN DASHBOARD STATS PROVIDER
========================================================= */
const setupAdminDashboardStats = () => {
    console.log("\n==============================================");
    console.log("🔄 REGISTERING ADMIN DASHBOARD STATS PROVIDER");
    console.log("==============================================");

    try {
        const registered = registerAdminDashboardStats();
        const attachedProvider =
            typeof adminDashboardController.__getStatsProvider === "function"
                ? adminDashboardController.__getStatsProvider()
                : null;
        const providerAttached = typeof attachedProvider === "function";

        if (!registered || !providerAttached) {
            console.error(`❌ Provider not attached. register() returned: ${registered}, controller has provider: ${providerAttached}`);
            throw new Error("Admin dashboard stats provider could not be attached to the controller.");
        }

        adminDashboardStatsRegistered = true;
        console.log("✅ Admin dashboard stats provider registered.");
        console.log(`   controller: ${path.relative(process.cwd(), require.resolve("./controllers/admin/adminDashboardController"))}`);
        console.log(`   provider  : ${typeof attachedProvider} (attached)`);
        console.log("==============================================");
    } catch (error) {
        console.error("\n==============================================");
        console.error("❌ ADMIN DASHBOARD STATS REGISTRATION FAILED");
        console.error("==============================================");
        console.error("Name:", error?.name || "Unknown");
        console.error("Message:", error?.message || error);
        console.error("==============================================");
        throw error;
    }
};

/* =========================================================
   25. REGISTER SELLER DASHBOARD STATS PROVIDER
========================================================= */
const setupSellerDashboardStats = () => {
    console.log("\n==============================================");
    console.log("🔄 REGISTERING SELLER DASHBOARD STATS PROVIDER");
    console.log("==============================================");

    try {
        const result = registerSellerDashboardStats();
        sellerDashboardStatsRegistered = true;
        console.log(`✅ Seller dashboard stats provider registered (via ${result?.via || "unknown"}).`);
        console.log("==============================================");
    } catch (error) {
        console.error("\n==============================================");
        console.error("❌ SELLER DASHBOARD STATS REGISTRATION FAILED");
        console.error("==============================================");
        console.error("Name:", error?.name || "Unknown");
        console.error("Message:", error?.message || error);
        console.error("==============================================");
        throw error;
    }
};

/* =========================================================
   26. CREATE HTTP SERVER
========================================================= */
const createHTTPServer = () => {
    if (server) return server;
    server = http.createServer(app);
    return server;
};

/* =========================================================
   27. SOCKET IDENTITY HELPERS
========================================================= */
const SENSITIVE_SELLER_FIELDS = Object.freeze([
    "password", "passwordHash", "otp", "otpHash",
    "resetToken", "resetTokenHash", "refreshToken", "refreshTokenHash",
]);
const SOCKET_EXCLUDED_SELLER_FIELDS = Object.freeze([
    ...SENSITIVE_SELLER_FIELDS,
    "approvedAt", "approvedBy", "rejectedAt", "rejectedBy", "rejectionReason",
    "suspendedAt", "suspendedBy", "suspensionReason",
    "reactivatedAt", "reactivatedBy", "updatedBy",
]);

class SocketAuthError extends Error {
    constructor(code, message) {
        super(message || code);
        this.name = "SocketAuthError";
        this.code = code;
    }
}

const getSellerDisplayData = async (sellerId) => {
    const Seller = sequelize.models.Seller;
    if (!Seller) throw new SocketAuthError("SERVER_MISCONFIGURED", "Seller model is not registered.");

    const seller = await Seller.findByPk(sellerId, { attributes: { exclude: SOCKET_EXCLUDED_SELLER_FIELDS } });
    if (!seller) throw new SocketAuthError("SELLER_NOT_FOUND", "Seller account not found.");

    const data = seller.get ? seller.get({ plain: true }) : seller;

    if (data.isActive === false) throw new SocketAuthError("ACCOUNT_DISABLED", "Seller account is disabled.");
    const status = data.status !== undefined && data.status !== null ? String(data.status).toLowerCase() : "";
    if (status && status !== "active") throw new SocketAuthError("ACCOUNT_DISABLED", "Seller account is disabled.");

    const firstName = data.firstName ? String(data.firstName).trim() : "";
    const lastName = data.lastName ? String(data.lastName).trim() : "";
    const storeName = data.storeName ? String(data.storeName).trim() : "";
    const combinedName = `${firstName} ${lastName}`.trim();
    const sellerName = combinedName || storeName || `Seller ${sellerId}`;

    return {
        id: String(data.id),
        name: sellerName,
        email: data.email ? String(data.email).trim().toLowerCase() : undefined,
        storeName: storeName || undefined,
    };
};

/* =========================================================
   28. SOCKET.IO JWT AUTHENTICATION
========================================================= */
const JWT_ALGORITHM = "HS256";
const SOCKET_CLOCK_TOLERANCE_SECONDS = 60;
const NUMERIC_ID_STRING = /^\d+$/;

/**
 * Extract a positive safe-integer from a JWT claim, accepting
 * either number or numeric-string. Returns null if absent.
 */
function extractNumericClaim(decoded, ...keys) {
    for (const key of keys) {
        const v = decoded?.[key];
        if (typeof v === "number" && Number.isSafeInteger(v) && v > 0) return v;
        if (typeof v === "string" && NUMERIC_ID_STRING.test(v.trim())) {
            const n = Number(v.trim());
            if (Number.isSafeInteger(n) && n > 0) return n;
        }
    }
    return null;
}

function tryVerifySellerToken(token) {
    const secret = process.env.JWT_SECRET;
    if (!secret) return null;
    try {
        const decoded = jwt.verify(token, secret, {
            algorithms: [JWT_ALGORITHM],
            audience: "sjr-crownia-seller",
            issuer: "sjr-crownia",
            clockTolerance: SOCKET_CLOCK_TOLERANCE_SECONDS,
        });
        if (decoded?.sellerId === undefined || decoded?.sellerId === null || String(decoded.sellerId).trim() === "") return null;
        return {
            kind: "seller",
            sellerId: String(decoded.sellerId).trim(),
            role: decoded?.role ? String(decoded.role).trim().toUpperCase() : "SELLER",
            email: decoded.email ? String(decoded.email).trim().toLowerCase() : undefined,
        };
    } catch (_) {
        return null;
    }
}

function tryVerifyAdminToken(token) {
    const secret = process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET;
    if (!secret) return null;
    try {
        const decoded = jwt.verify(token, secret, {
            algorithms: [JWT_ALGORITHM],
            audience: "sjr-crownia-admin-api",
            issuer: "sjr-crownia-admin",
            clockTolerance: SOCKET_CLOCK_TOLERANCE_SECONDS,
        });
        if (decoded?.kind !== "admin") return null;
        if (typeof decoded.sub !== "string" || decoded.sub.length === 0) return null;

        // Preserve the numeric account id for admin actor metadata.
        const userId = extractNumericClaim(decoded, "userId", "id");

        return {
            kind: "admin",
            adminUuid: decoded.sub,
            userId,
            role: decoded.role ? String(decoded.role).trim().toUpperCase() : "ADMIN",
            email: decoded.email ? String(decoded.email).trim().toLowerCase() : undefined,
        };
    } catch (_) {
        return null;
    }
}

function tryVerifyModeratorToken(token) {
    const secret = process.env.MODERATOR_JWT_SECRET || process.env.JWT_SECRET;
    if (!secret) return null;
    try {
        const decoded = jwt.verify(token, secret, {
            algorithms: [JWT_ALGORITHM],
            audience: "sjr-crownia-moderator-api",
            issuer: "sjr-crownia-moderator",
            clockTolerance: SOCKET_CLOCK_TOLERANCE_SECONDS,
        });
        if (decoded?.kind !== "moderator") return null;
        if (typeof decoded.sub !== "string" || decoded.sub.length === 0) return null;
        return {
            kind: "moderator",
            moderatorUuid: decoded.sub,
            role: "MODERATOR",
            email: decoded.email ? String(decoded.email).trim().toLowerCase() : undefined,
            permissions: Array.isArray(decoded.permissions) ? decoded.permissions : [],
            assignedCategoryIds: Array.isArray(decoded.assignedCategoryIds) ? decoded.assignedCategoryIds : null,
        };
    } catch (_) {
        return null;
    }
}

function tryVerifySuperAdminToken(token) {
    const secret = process.env.SUPER_ADMIN_JWT_SECRET || process.env.JWT_SECRET;
    if (!secret) return null;
    try {
        const decoded = jwt.verify(token, secret, {
            algorithms: [JWT_ALGORITHM],
            audience: "sjr-crownia-super-admin-api",
            issuer: "sjr-crownia-super-admin",
            clockTolerance: SOCKET_CLOCK_TOLERANCE_SECONDS,
        });
        if (decoded?.kind !== "super_admin") return null;
        if (typeof decoded.sub !== "string" || decoded.sub.length === 0) return null;

        // 🆕 Extract numeric userId.
        const userId = extractNumericClaim(decoded, "userId", "id");

        return {
            kind: "super_admin",
            superAdminUuid: decoded.sub,
            userId,
            role: "SUPER_ADMIN",
            email: decoded.email ? String(decoded.email).trim().toLowerCase() : undefined,
        };
    } catch (_) {
        return null;
    }
}

function tryVerifyModeratorSession(socket) {
    try {
        const mod = socket?.request?.session?.moderator;
        if (!mod || typeof mod !== "object") return null;
        const rawUserId = mod.userId ?? mod.id;
        if (rawUserId === undefined || rawUserId === null) return null;
        const moderatorUuid = String(rawUserId).trim();
        if (!moderatorUuid) return null;
        return {
            kind: "moderator",
            moderatorUuid,
            role: "MODERATOR",
            email: typeof mod.email === "string" && mod.email ? mod.email.trim().toLowerCase() : undefined,
            permissions: Array.isArray(mod.permissions) ? mod.permissions : [],
            assignedCategoryIds: Array.isArray(mod.assignedCategoryIds) ? mod.assignedCategoryIds : null,
        };
    } catch {
        return null;
    }
}

function peekClaimHints(token) {
    try {
        const parts = token.split(".");
        if (parts.length !== 3) return null;
        const payloadB64 = parts[1];
        const padded = payloadB64 + "=".repeat((4 - (payloadB64.length % 4)) % 4);
        const decoded = JSON.parse(Buffer.from(padded.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
        return {
            iss: typeof decoded?.iss === "string" ? decoded.iss : null,
            kind: typeof decoded?.kind === "string" ? decoded.kind : null,
            hasSellerId: decoded?.sellerId !== undefined,
        };
    } catch {
        return null;
    }
}

function routeVerifier(token) {
    const hints = peekClaimHints(token);
    if (!hints) return [tryVerifySellerToken, tryVerifyAdminToken, tryVerifyModeratorToken, tryVerifySuperAdminToken];
    if (hints.kind === "admin" || hints.iss === "sjr-crownia-admin") return [tryVerifyAdminToken];
    if (hints.kind === "moderator" || hints.iss === "sjr-crownia-moderator") return [tryVerifyModeratorToken];
    if (hints.kind === "super_admin" || hints.iss === "sjr-crownia-super-admin") return [tryVerifySuperAdminToken];
    if (hints.hasSellerId || hints.iss === "sjr-crownia") return [tryVerifySellerToken];
    return [tryVerifySellerToken, tryVerifyAdminToken, tryVerifyModeratorToken, tryVerifySuperAdminToken];
}

/**
 * Look up the numeric admin id from the DB by UUID when the
 * JWT did not include one.
 */
async function resolveAdminNumericIdFromDb(uuid, modelName) {
    try {
        const Model = sequelize.models[modelName];
        if (!Model) return null;
        const row = await Model.findOne({ where: { uuid }, attributes: ["id"] });
        if (!row) return null;
        const rawId = row.id;
        if (typeof rawId === "number" && Number.isSafeInteger(rawId) && rawId > 0) return rawId;
        if (typeof rawId === "string" && NUMERIC_ID_STRING.test(rawId.trim())) {
            const n = Number(rawId.trim());
            if (Number.isSafeInteger(n) && n > 0) return n;
        }
        return null;
    } catch (err) {
        if (!IS_PRODUCTION) {
            console.warn(`[SOCKET_AUTH] DB lookup for ${modelName}.id failed:`, err?.message || err);
        }
        return null;
    }
}

const authenticateSocket = async (socket, next) => {
    try {
        let token = socket.handshake.auth?.token;
        if (typeof token === "string") {
            token = token.trim();
            const bearerMatch = token.match(/^Bearer\s+(.+)$/i);
            if (bearerMatch) token = bearerMatch[1].trim();
        }

        if (!token) {
            const moderator = tryVerifyModeratorSession(socket);
            if (moderator) {
                socket.identity = {
                    kind: "moderator",
                    id: moderator.moderatorUuid,
                    uuid: moderator.moderatorUuid,
                    name: "Moderator",
                    email: moderator.email,
                    role: moderator.role,
                    permissions: moderator.permissions,
                    assignedCategoryIds: moderator.assignedCategoryIds,
                };
                socket.moderator = socket.identity;
                socket.data.identity = socket.identity;
                socket.data.moderator = socket.identity;
                socket.data.actor = {
                    role: "moderator",
                    id: moderator.moderatorUuid,
                    email: moderator.email,
                    moderatorPermissions: moderator.permissions,
                };
                return next();
            }
            const err = new SocketAuthError("TOKEN_MISSING", "Authentication required.");
            err.data = { code: "TOKEN_MISSING" };
            return next(err);
        }

        const verifiers = routeVerifier(token);

        if (verifiers.includes(tryVerifySellerToken)) {
            const seller = tryVerifySellerToken(token);
            if (seller) {
                const sellerData = await getSellerDisplayData(seller.sellerId);
                socket.identity = {
                    kind: "seller",
                    id: sellerData.id,
                    name: sellerData.name,
                    email: sellerData.email || seller.email,
                    storeName: sellerData.storeName,
                    role: seller.role,
                };
                socket.seller = socket.identity;
                socket.data.identity = socket.identity;
                socket.data.seller = socket.identity;
                socket.data.actor = { role: "seller", id: sellerData.id, email: sellerData.email || seller.email };
                return next();
            }
        }

        if (verifiers.includes(tryVerifyAdminToken)) {
            const admin = tryVerifyAdminToken(token);
            if (admin) {
                /* 🆕 If JWT lacked numeric userId, look it up once. */
                let userId = admin.userId;
                if (!userId) {
                    userId = await resolveAdminNumericIdFromDb(admin.adminUuid, "Admin");
                }

                socket.identity = {
                    kind: "admin",
                    id: admin.adminUuid,
                    uuid: admin.adminUuid,
                    userId, // may be null if lookup failed — log warns below
                    name: "Admin",
                    email: admin.email,
                    role: admin.role,
                };
                socket.admin = socket.identity;
                socket.data.identity = socket.identity;
                socket.data.admin = {
                    id: admin.adminUuid,
                    uuid: admin.adminUuid,
                    userId,
                    email: admin.email,
                    role: admin.role,
                };
                socket.data.authRole = admin.role;
                socket.data.isAdmin = true;
                socket.data.isSuperAdmin = false;
                socket.data.actor = {
                    role: "admin",
                    id: admin.adminUuid,
                    email: admin.email,
                    adminRole: admin.role,
                };
                return next();
            }
        }

        if (verifiers.includes(tryVerifyModeratorToken)) {
            const moderator = tryVerifyModeratorToken(token);
            if (moderator) {
                socket.identity = {
                    kind: "moderator",
                    id: moderator.moderatorUuid,
                    uuid: moderator.moderatorUuid,
                    name: "Moderator",
                    email: moderator.email,
                    role: moderator.role,
                    permissions: moderator.permissions,
                    assignedCategoryIds: moderator.assignedCategoryIds,
                };
                socket.moderator = socket.identity;
                socket.data.identity = socket.identity;
                socket.data.moderator = socket.identity;
                socket.data.actor = {
                    role: "moderator",
                    id: moderator.moderatorUuid,
                    email: moderator.email,
                    moderatorPermissions: moderator.permissions,
                };
                return next();
            }
        }

        if (verifiers.includes(tryVerifySuperAdminToken)) {
            const superAdmin = tryVerifySuperAdminToken(token);
            if (superAdmin) {
                /* 🆕 Same numeric userId resolution as admin. */
                let userId = superAdmin.userId;
                if (!userId) {
                    userId = await resolveAdminNumericIdFromDb(superAdmin.superAdminUuid, "SuperAdmin");
                }

                socket.identity = {
                    kind: "super_admin",
                    id: superAdmin.superAdminUuid,
                    uuid: superAdmin.superAdminUuid,
                    userId,
                    name: "Super Admin",
                    email: superAdmin.email,
                    role: superAdmin.role,
                };
                socket.superAdmin = socket.identity;
                socket.data.identity = socket.identity;
                socket.data.superAdmin = socket.identity;
                socket.data.admin = {
                    id: superAdmin.superAdminUuid,
                    uuid: superAdmin.superAdminUuid,
                    userId,
                    email: superAdmin.email,
                    role: "SUPER_ADMIN",
                };
                socket.data.authRole = "SUPER_ADMIN";
                socket.data.isAdmin = true;
                socket.data.isSuperAdmin = true;
                socket.data.actor = {
                    role: "super_admin",
                    id: superAdmin.superAdminUuid,
                    email: superAdmin.email,
                    adminRole: "SUPER_ADMIN",
                };
                return next();
            }
        }

        const err = new SocketAuthError("TOKEN_INVALID", "Socket authentication failed.");
        err.data = { code: "TOKEN_INVALID" };
        if (!IS_PRODUCTION) {
            console.error("[SOCKET_AUTH_ERROR] Token failed all routed verifiers.");
        }
        return next(err);
    } catch (error) {
        if (error instanceof SocketAuthError) {
            error.data = { code: error.code };
            return next(error);
        }
        if (!IS_PRODUCTION) console.error("[SOCKET_AUTH_ERROR]", error?.message || error);
        const err = new SocketAuthError("SERVER_ERROR", "Socket authentication failed.");
        err.data = { code: "SERVER_ERROR" };
        return next(err);
    }
};

/* =========================================================
   29. INITIALIZE SOCKET.IO
========================================================= */
let lastSocketErrorLog = 0;
function logSocketError(error) {
    const now = Date.now();
    if (now - lastSocketErrorLog < 1000) return;
    lastSocketErrorLog = now;
    console.error("[SOCKET_CONNECTION_ERROR]", error?.message || error);
}

const SOCKET_PACKET_LIMIT_PER_SEC = Number(process.env.SOCKET_PACKET_LIMIT_PER_SEC) || 50;

const SOCKET_ROLE_ROOMS = Object.freeze({
    seller: "role:seller",
    admin: "role:admin",
    moderator: "role:moderator",
    super_admin: "role:super_admin",
});

const SOCKET_LEGACY_ROOMS = Object.freeze({
    seller: "sellers",
    admin: "admins",
    moderator: "moderators",
    super_admin: "super_admins",
});

const SOCKET_TOPIC_ROOMS = Object.freeze({
    categories: "admin:categories",
});

const kindToRole = (kind) => {
    switch (kind) {
        case "seller": return "SELLER";
        case "admin": return "ADMIN";
        case "moderator": return "MODERATOR";
        case "super_admin": return "SUPER_ADMIN";
        default: return "UNKNOWN";
    }
};

const identityKey = (identity) => `${identity.kind || "unknown"}:${identity.id || "unknown"}`;

function joinIdentityRooms(socket, identity) {
    const kind = identity.kind;
    const id = identity.id;

    if (kind === "seller") {
        socket.join(SOCKET_LEGACY_ROOMS.seller);
        socket.join(SOCKET_ROLE_ROOMS.seller);
        socket.join(SOCKET_TOPIC_ROOMS.categories);
        if (id) socket.join(`seller:${id}`);
        return;
    }
    if (kind === "admin") {
        socket.join(SOCKET_LEGACY_ROOMS.admin);
        socket.join(SOCKET_ROLE_ROOMS.admin);
        socket.join(SOCKET_TOPIC_ROOMS.categories);
        if (id) socket.join(`admin:${id}`);
        return;
    }
    if (kind === "moderator") {
        socket.join(SOCKET_LEGACY_ROOMS.moderator);
        socket.join(SOCKET_ROLE_ROOMS.moderator);
        socket.join(SOCKET_TOPIC_ROOMS.categories);
        if (id) socket.join(`moderator:${id}`);
        return;
    }
    if (kind === "super_admin") {
        socket.join(SOCKET_LEGACY_ROOMS.super_admin);
        socket.join(SOCKET_ROLE_ROOMS.super_admin);
        socket.join(SOCKET_LEGACY_ROOMS.admin);
        socket.join(SOCKET_ROLE_ROOMS.admin);
        socket.join(SOCKET_TOPIC_ROOMS.categories);
        if (id) socket.join(`super_admin:${id}`);
        return;
    }
}

function logConnectedBanner(socket, identity, rooms) {
    if (IS_PRODUCTION) return;
    console.log("\n==============================================");
    console.log(`🔌 SOCKET ${String(identity.kind).toUpperCase()} CONNECTED`);
    console.log("==============================================");
    console.log(`Socket ID  : ${socket.id}`);
    console.log(`Identity ID: ${identity.id}`);
    console.log(`Name       : ${identity.name}`);
    console.log(`Email      : ${identity.email || "N/A"}`);
    console.log(`Role       : ${identity.role}`);
    console.log(`Kind       : ${identity.kind}`);
    console.log(`Peer IP    : ${socket.handshake.address || "N/A"}`);
    console.log(`Rooms      : ${rooms.join(", ")}`);
    console.log("==============================================\n");
}

function logDisconnectedBanner(socket, identity, reason) {
    if (IS_PRODUCTION) return;
    console.log("\n==============================================");
    console.log("🔌 SOCKET DISCONNECTED");
    console.log("==============================================");
    console.log(`Socket ID  : ${socket.id}`);
    console.log(`Identity ID: ${identity.id}`);
    console.log(`Name       : ${identity.name}`);
    console.log(`Role       : ${identity.role}`);
    console.log(`Kind       : ${identity.kind}`);
    console.log(`Reason     : ${reason}`);
    console.log("==============================================\n");
}

/**
 * 🆕 Always-on structured log for admin / super-admin connects.
 * Fires even in production so ops teams can audit staff socket
 * activity without enabling the verbose dev banner.
 */
function logAdminSocketConnected(socket, identity) {
    const tag =
        identity.kind === "super_admin"
            ? "SOCKET_SUPER_ADMIN_CONNECTED"
            : "SOCKET_ADMIN_CONNECTED";
    const numericId = socket.data?.admin?.userId ?? null;
    const rooms = Array.from(socket.rooms).filter((r) => r !== socket.id);
    // eslint-disable-next-line no-console
    console.log(
        `[${tag}] socket=${socket.id} uuid=${identity.uuid || identity.id} userId=${numericId ?? "n/a"} role=${identity.role} email=${identity.email || "n/a"} ip=${socket.handshake.address || "n/a"} rooms=[${rooms.join(",")}]`
    );
    if (numericId === null && !IS_PRODUCTION) {
        console.warn(
            `[${tag}] WARNING: numeric userId could not be resolved. ` +
            `Admin WRITE events (create/update/delete/lock/…) will 401 with ADMIN_NOT_AUTHENTICATED. ` +
            `Include \`userId\` (or \`id\`) as a numeric claim in the admin/super-admin JWT, ` +
            `or ensure the ${identity.kind === "super_admin" ? "SuperAdmin" : "Admin"} row has a numeric \`id\`.`
        );
    }
}

function logAdminSocketDisconnected(socket, identity, reason) {
    const tag =
        identity.kind === "super_admin"
            ? "SOCKET_SUPER_ADMIN_DISCONNECTED"
            : "SOCKET_ADMIN_DISCONNECTED";
    const numericId = socket.data?.admin?.userId ?? null;
    // eslint-disable-next-line no-console
    console.log(
        `[${tag}] socket=${socket.id} uuid=${identity.uuid || identity.id} userId=${numericId ?? "n/a"} reason=${reason || "unknown"}`
    );
}

function wireControllerIO(ioInstance) {
    const targets = [
        "./controllers/admin/adminCategoryController",
        "./controllers/super_admin/category/superAdminCategoryController",
    ];
    for (const rel of targets) {
        try {
            const mod = require(rel);
            if (mod && typeof mod.setIO === "function") mod.setIO(ioInstance);
        } catch (err) {
            if (!IS_PRODUCTION) {
                console.warn(`[SOCKET_WIRING] Could not wire ${rel}: ${err?.message || err}`);
            }
        }
    }
}

const initializeSocketIO = () => {
    if (!server) throw new Error("HTTP server must be created before Socket.IO.");
    if (io) return io;

    const { buildSocketCorsOptions, setSocketIO } = require("./config/socket");

    io = new Server(server, {
        cors: buildSocketCorsOptions(),
        transports: ["websocket", "polling"],
        pingInterval: 25000,
        pingTimeout: 20000,
        maxHttpBufferSize: 1e6,
        perMessageDeflate: false,
    });

    try { setSocketIO(io); } catch { /* non-fatal */ }

    try {
        if (typeof sessionMiddleware !== "function") {
            throw new Error("sessionMiddleware is not exported by src/config/session.js");
        }
        io.engine.use(sessionMiddleware);
    } catch (err) {
        throw new Error(
            "[initializeSocketIO] sessionMiddleware could not be attached. " +
                "Ensure initializeSessionStore() ran BEFORE initializeSocketIO(). " +
                `Underlying: ${err?.message || err}`
        );
    }

    try { server._io = io; } catch { /* some servers are sealed */ }

    io.engine.on("connection", (rawSocket) => {
        activeSocketConnections += 1;
        rawSocket.on("close", () => {
            activeSocketConnections = Math.max(0, activeSocketConnections - 1);
        });
        if (SOCKET_MAX_CONNECTIONS > 0 && activeSocketConnections > SOCKET_MAX_CONNECTIONS) {
            try { rawSocket.close(); } catch { /* noop */ }
        }
    });

    io.use(authenticateSocket);

    app.set("io", io);
    wireControllerIO(io);

    io.on("connection", (socket) => {
        const identity = socket.identity || {};
        if (!identity.kind || !identity.id) {
            try { socket.disconnect(true); } catch { /* noop */ }
            return;
        }

        if (!identity.role) identity.role = kindToRole(identity.kind);

        /* ---- Duplicate-identity eviction ---- */
        const key = identityKey(identity);
        const previousSocketId = LIVE_SOCKETS.get(key);
        if (previousSocketId && previousSocketId !== socket.id) {
            const previous = io.sockets.sockets.get(previousSocketId);
            if (previous) {
                try {
                    previous.emit("identity:replaced", {
                        reason: "replaced_by_new_connection",
                        newSocketId: socket.id,
                    });
                    previous.disconnect(true);
                } catch { /* noop */ }
            }
        }
        LIVE_SOCKETS.set(key, socket.id);

        /* ---- Per-second packet rate limit ---- */
        let packetBucket = 0;
        const bucketReset = setInterval(() => { packetBucket = 0; }, 1000);
        if (typeof bucketReset.unref === "function") bucketReset.unref();
        socket.conn.on("packet", () => {
            packetBucket += 1;
            if (packetBucket > SOCKET_PACKET_LIMIT_PER_SEC) {
                try { socket.disconnect(true); } catch { /* noop */ }
            }
        });

        /* ---- Join canonical rooms ---- */
        joinIdentityRooms(socket, identity);
        const rooms = Array.from(socket.rooms);

        socket.data.connection = {
            connectedAt: new Date(),
            identityId: identity.id,
            identityName: identity.name,
            role: identity.role,
            kind: identity.kind,
            peerIp: socket.handshake.address || null,
        };

        /* ---- Connection logging ---- */
        if (identity.kind === "admin" || identity.kind === "super_admin") {
            // Always-on structured line (even in production).
            logAdminSocketConnected(socket, identity);
        }
        logConnectedBanner(socket, identity, rooms);

        /* ---- Legacy + unified ack ---- */
        if (identity.kind === "seller") {
            socket.emit("seller:joined", {
                success: true,
                socketId: socket.id,
                sellerId: identity.id,
                sellerName: identity.name,
                email: identity.email,
                role: identity.role,
                kind: identity.kind,
                rooms,
            });
        }

        socket.emit("identity:joined", {
            success: true,
            socketId: socket.id,
            id: identity.id,
            name: identity.name,
            email: identity.email,
            role: identity.role,
            kind: identity.kind,
            rooms,
        });

        /* ---- Ping/pong rate-limited ---- */
        let pingTimestamps = [];
        const PING_WINDOW_MS = 10_000;
        const PING_MAX = 10;

        socket.on("client:ping", () => {
            const now = Date.now();
            pingTimestamps = pingTimestamps.filter((t) => now - t < PING_WINDOW_MS);
            if (pingTimestamps.length >= PING_MAX) return;
            pingTimestamps.push(now);
            socket.emit("server:pong", { time: now, id: identity.id, kind: identity.kind });
        });

        /* ---- Dev debug ---- */
        if (!IS_PRODUCTION) {
            socket.on("socket:debug", () => {
                socket.emit("socket:debug", {
                    socketId: socket.id,
                    identityId: identity.id,
                    identityName: identity.name,
                    role: identity.role,
                    kind: identity.kind,
                    connected: socket.connected,
                    rooms: Array.from(socket.rooms),
                });
            });
        }

        /* ---- Disconnect ---- */
        socket.on("disconnect", (reason) => {
            clearInterval(bucketReset);
            if (LIVE_SOCKETS.get(key) === socket.id) LIVE_SOCKETS.delete(key);

            if (identity.kind === "admin" || identity.kind === "super_admin") {
                logAdminSocketDisconnected(socket, identity, reason);
            }
            logDisconnectedBanner(socket, identity, reason);
        });
    });

    io.engine.on("connection_error", logSocketError);

    READINESS.socketIO = true;
    console.log("✅ Socket.IO initialized.");
    return io;
};

/* =========================================================
   30. INITIALIZE TELEGRAM
========================================================= */
const initializeTelegram = async () => {
    if (!process.env.TELEGRAM_BOT_TOKEN) {
        console.log("⚠️ Telegram polling disabled.");
        return;
    }

    console.log("\n==============================================");
    console.log("🔄 INITIALIZING TELEGRAM");
    console.log("==============================================");

    let botInfo = null;
    try {
        botInfo = await verifyTelegramConnection();
    } catch (error) {
        const strict = String(process.env.TELEGRAM_STRICT || "").toLowerCase() === "true";
        console.error("❌ Telegram verification failed:", error?.message || error);
        if (strict) throw error;
        console.log("⚠️ Continuing without Telegram (set TELEGRAM_STRICT=true to fail hard).");
        return;
    }

    if (!botInfo?.username) {
        const strict = String(process.env.TELEGRAM_STRICT || "").toLowerCase() === "true";
        const err = new Error("Telegram bot verification failed.");
        if (strict) throw err;
        console.error("❌", err.message);
        console.log("⚠️ Continuing without Telegram (set TELEGRAM_STRICT=true to fail hard).");
        return;
    }

    console.log(`🤖 Telegram connected: @${botInfo.username}`);

    const allowWebhookDelete =
        String(process.env.TELEGRAM_ALLOW_WEBHOOK_DELETE || "").toLowerCase() === "true" ||
        (!IS_PRODUCTION && String(process.env.TELEGRAM_STRICT || "").toLowerCase() === "true");

    let webhookDeleted = false;
    try {
        const bot = getTelegramBot();
        const webhookInfo = await bot.getWebHookInfo();

        if (webhookInfo?.url) {
            if (!allowWebhookDelete) {
                console.error(`⚠️ STALE WEBHOOK DETECTED: ${webhookInfo.url}`);
                console.error("   Refusing to delete it without TELEGRAM_ALLOW_WEBHOOK_DELETE=true.");
                console.error("   Polling will NOT work while a webhook is configured.");
                return;
            }
            console.log(`⚠️ STALE WEBHOOK DETECTED: ${webhookInfo.url}`);
            console.log("   Deleting webhook so polling can receive updates...");
            const deleted = await bot.deleteWebHook({ drop_pending_updates: false });
            console.log(`✅ Webhook deleted: ${deleted}`);
            webhookDeleted = true;
            await new Promise((r) => setTimeout(r, 500));
        } else {
            console.log("✅ No webhook configured (polling is safe).");
        }
    } catch (webhookErr) {
        console.warn("⚠️ Could not inspect/delete webhook:", webhookErr?.message || webhookErr);
        console.warn("   Polling will still start, but /start may not arrive.");
    }

    try {
        await startTelegramPolling();
        telegramStarted = true;
        READINESS.telegram = true;
        console.log("🤖 Telegram polling started.");
    } catch (error) {
        const strict = String(process.env.TELEGRAM_STRICT || "").toLowerCase() === "true";
        console.error("❌ Telegram polling failed to start:", error?.message || error);
        if (webhookDeleted) {
            console.error("❌ CRITICAL: webhook was deleted but polling failed.");
            console.error("   The bot is now DEAD — no webhook, no polling.");
            console.error("   Fix the polling error and restart the server.");
        }
        if (strict) throw error;
    }

    console.log("==============================================\n");
};

/* =========================================================
   31. LISTEN SERVER
========================================================= */
const listenServer = () => {
    return new Promise((resolve, reject) => {
        if (!server) return reject(new Error("HTTP server has not been created."));
        const handleError = (error) => {
            server.removeListener("error", handleError);
            if (error?.code === "EADDRINUSE") {
                return reject(new Error(`Port ${PORT} is already in use. Stop the process using it or change PORT.`));
            }
            reject(error);
        };
        server.once("error", handleError);
        server.listen(PORT, HOST, () => {
            server.removeListener("error", handleError);
            READINESS.listening = true;
            READINESS.readyAt = new Date().toISOString();
            resolve();
        });
    });
};

/* =========================================================
   32. CLEANUP RESOURCES
========================================================= */
const SHUTDOWN_TIMEOUT_MS = 10000;
const cleanupResources = async () => {
    if (io) {
        try { io.close(); console.log("✅ Socket.IO closed."); }
        catch (error) { console.error("❌ Socket.IO cleanup failed:", error?.message || error); }
        io = null;
    }
    LIVE_SOCKETS.clear();
    if (telegramStarted) {
        try { await stopTelegramPolling(); telegramStarted = false; console.log("✅ Telegram polling stopped."); }
        catch (error) { console.error("❌ Telegram cleanup failed:", error?.message || error); }
    }
    if (server && server.listening) {
        try {
            await new Promise((resolve) => {
                const timer = setTimeout(() => {
                    if (typeof server.closeAllConnections === "function") server.closeAllConnections();
                    resolve();
                }, SHUTDOWN_TIMEOUT_MS);
                if (typeof timer.unref === "function") timer.unref();
                server.close(() => { clearTimeout(timer); resolve(); });
            });
            console.log("✅ HTTP server closed.");
        } catch (error) {
            console.error("❌ HTTP server cleanup failed:", error?.message || error);
        }
    }
    server = null;

    await new Promise((r) => setTimeout(r, 100));

    try { await closeDB(); }
    catch (error) { console.error("❌ Database cleanup failed:", error?.message || error); }
};

/* =========================================================
   32b. DB POOL WARM-UP
========================================================= */
const warmDatabasePool = async (parallel = 5) => {
    const n = Math.max(1, Math.min(20, Number(parallel) || 5));
    const startedAt = Date.now();
    try {
        await Promise.all(Array.from({ length: n }, () => sequelize.query("SELECT 1")));
        console.log(`✅ DB pool warmed (${n} connections, ${Date.now() - startedAt} ms).`);
    } catch (error) {
        console.warn("⚠️ DB pool warm-up failed (non-fatal):", error?.message || error);
    }
};

/* =========================================================
   32c. DEFERRED EXTERNAL CHECKS
========================================================= */
const runDeferredExternalChecks = async () => {
    try {
        await verifyEmailConnection();
        READINESS.smtp = true;
        console.log("📧 SMTP connection verified (deferred).");
    } catch (smtpErr) {
        console.error("⚠️ Deferred SMTP verification failed:", smtpErr?.message || smtpErr);
    }
    try { await initializeTelegram(); }
    catch (tgErr) { console.error("⚠️ Deferred Telegram init failed:", tgErr?.message || tgErr); }
};

/* =========================================================
   33. START SERVER
========================================================= */
const startServer = async () => {
    const bootStartedAt = Date.now();
    try {
        validateEnvironment();

        console.log("🔄 Connecting to MySQL...");
        await connectDB();
        console.log("✅ MySQL connected.");

        require("./models");
        require("./services/productSocketEvents").attachProductModelHooks(sequelize);
        console.log("✅ Sequelize models loaded.");

        verifyRequiredModels();
        verifyModelInstances();

        const phase1aStarted = Date.now();
        await checkDatabaseTables();
        await verifySellerModerationSchema();
        await verifyPasswordResetSchema();
        console.log(`⚡ Phase 1a (schema checks) completed in ${Date.now() - phase1aStarted} ms.`);

        const phase1bStarted = Date.now();
        await seedUnits();
        console.log(`⚡ Phase 1b (unit seed) completed in ${Date.now() - phase1bStarted} ms.`);

        const phase2Started = Date.now();
        await seedDefaultAdmin();
        await seedDefaultModerator();
        await seedDefaultSuperAdmin();
        console.log(`⚡ Phase 2 (identity seeds) completed in ${Date.now() - phase2Started} ms.`);

        const phase3Started = Date.now();
        setupAdminDashboardStats();
        setupSellerDashboardStats();
        await Promise.all([initializeSessionStore(), warmDatabasePool(5)]);
        console.log(`⚡ Phase 3 (session + pool) completed in ${Date.now() - phase3Started} ms.`);

        const smtpStrict = String(process.env.SMTP_STRICT || "").toLowerCase() === "true";
        if (!DEFER_EXTERNAL_CHECKS) {
            try {
                await verifyEmailConnection();
                READINESS.smtp = true;
                console.log("📧 SMTP connection verified.");
            } catch (smtpErr) {
                if (smtpStrict || IS_PRODUCTION) throw smtpErr;
                console.error("⚠️ SMTP verification failed (dev only — set SMTP_STRICT=true to fail hard):", smtpErr?.message || smtpErr);
            }
            await initializeTelegram();
        } else {
            console.log("⏭ SMTP + Telegram deferred until after listen().");
        }

        createHTTPServer();

        if (IS_PRODUCTION && !SELLER_MODERATION_COLUMNS_READY.ready) {
            throw new Error("Refusing to start Socket.IO in production with an incomplete seller moderation schema.");
        }

        initializeSocketIO();
        await listenServer();

        let mfaReady = false;
        try {
            const svc = require("./services/super_admin/superAdminAuthService");
            mfaReady = svc.isMfaVerifierConfigured() === true;
        } catch (diagErr) {
            console.error("[BOOT] Could not inspect super-admin auth service:", diagErr?.message || diagErr);
        }
        READINESS.mfaVerifier = mfaReady;
        if (!mfaReady) {
            const msg =
                "Super-admin MFA verifier is NOT configured. " +
                "Set SUPER_ADMIN_MFA_KEY (64 hex chars), install otplib, " +
                "and ensure app.js calls configureSuperAdminMfa(). " +
                "Every /auth/mfa/* request will return SUPER_ADMIN_MFA_NOT_CONFIGURED until fixed.";
            if (IS_PRODUCTION) throw new Error(msg);
            else console.warn(`⚠️  ${msg}`);
        }

        if (DEFER_EXTERNAL_CHECKS) {
            setImmediate(() => {
                void runDeferredExternalChecks().catch((err) => {
                    console.error("❌ Deferred external checks failed:", err?.message || err);
                });
            });
        }

        const finalProviderCheck =
            typeof adminDashboardController.__getStatsProvider === "function"
                ? adminDashboardController.__getStatsProvider()
                : null;
        const providerAttachedAtEnd = typeof finalProviderCheck === "function";

        const seedLabel = (r, email) => {
            if (r && r.email) return `CREATED ${r.email}`;
            if (r === null && email) return `EXISTS  ${email}`;
            return "NOT SEEDED";
        };

        const bootDurationMs = Date.now() - bootStartedAt;

        console.log("\n==============================================");
        console.log("        SJR CROWNIA BACKEND READY");
        console.log("==============================================");
        console.log(`🚀 HTTP       : http://${HOST}:${PORT}`);
        console.log(`🔌 Socket.IO  : ws://${HOST}:${PORT}`);
        console.log(`🌐 Frontend   : ${FRONTEND_ORIGINS.join(", ")}`);
        console.log(`⚙️ Environment: ${NODE_ENV}`);
        console.log(`⏱️ Boot time  : ${bootDurationMs} ms`);
        console.log("🗄️ MySQL      : CONNECTED");
        console.log("🗄️ DB Sync    : DISABLED (migrations only)");
        console.log("🗄️ Sessions   : READY");
        console.log(unitSeedResult
            ? `📦 Units      : SEEDED (${SEEDED_UNIT_DEFINITIONS.length} defined, ${unitSeedResult.created} created, ${unitSeedResult.reactivated} reactivated)`
            : "📦 Units      : NOT SEEDED");
        console.log(`👤 Admin seed : ${seedLabel(adminSeedResult, process.env.ADMIN_SEED_EMAIL || "admin@sjr-crownia.local")}`);
        console.log(`👤 Moderator  : ${seedLabel(moderatorSeedResult, process.env.MODERATOR_SEED_EMAIL || "moderator@sjr-crownia.local")}`);
        console.log(`👤 SuperAdmin : ${seedLabel(superAdminSeedResult, process.env.SUPER_ADMIN_SEED_EMAIL || "superadmin@sjr-crownia.local")}`);
        console.log(adminDashboardStatsRegistered && providerAttachedAtEnd
            ? "📊 Dashboard  : STATS REGISTERED ✅"
            : "📊 Dashboard  : PLACEHOLDER ⚠️");
        console.log(sellerDashboardStatsRegistered
            ? "📊 Seller Dash: STATS REGISTERED ✅"
            : "📊 Seller Dash: PLACEHOLDER ⚠️");
        console.log(SELLER_MODERATION_COLUMNS_READY.ready
            ? `🛡️ Moderation : SCHEMA READY ✅${SELLER_MODERATION_COLUMNS_READY.database ? ` (db: ${SELLER_MODERATION_COLUMNS_READY.database})` : ""}`
            : `🛡️ Moderation : SCHEMA INCOMPLETE ⚠️${SELLER_MODERATION_COLUMNS_READY.database ? ` (inspected db: ${SELLER_MODERATION_COLUMNS_READY.database})` : ""}`);
        console.log(PASSWORD_RESET_SCHEMA_READY.ready
            ? `🔑 PwdReset   : SCHEMA READY ✅${PASSWORD_RESET_SCHEMA_READY.database ? ` (db: ${PASSWORD_RESET_SCHEMA_READY.database})` : ""}`
            : `🔑 PwdReset   : SCHEMA INCOMPLETE ⚠️${PASSWORD_RESET_SCHEMA_READY.error ? ` (${PASSWORD_RESET_SCHEMA_READY.error})` : ""}`);
        console.log(PASSWORD_HISTORY_SCHEMA_READY.ready
            ? `🔑 PwdHist    : SCHEMA READY ✅${PASSWORD_HISTORY_SCHEMA_READY.database ? ` (db: ${PASSWORD_HISTORY_SCHEMA_READY.database})` : ""}`
            : `🔑 PwdHist    : SCHEMA INCOMPLETE ⚠️${PASSWORD_HISTORY_SCHEMA_READY.error ? ` (${PASSWORD_HISTORY_SCHEMA_READY.error})` : ""}`);
        console.log(READINESS.requiredTables
            ? "🗄️ Tables     : ALL REQUIRED TABLES PRESENT ✅"
            : "🗄️ Tables     : SOME TABLES MISSING ⚠️");
        console.log(READINESS.smtp
            ? "📧 SMTP       : VERIFIED"
            : DEFER_EXTERNAL_CHECKS ? "📧 SMTP       : PENDING (deferred)" : "📧 SMTP       : NOT VERIFIED ⚠️");
        console.log("🔥 Firebase   : READY");
        console.log(process.env.TELEGRAM_BOT_TOKEN && telegramStarted
            ? "🤖 Telegram   : RUNNING"
            : DEFER_EXTERNAL_CHECKS && process.env.TELEGRAM_BOT_TOKEN
                ? "🤖 Telegram   : PENDING (deferred)"
                : "🤖 Telegram   : DISABLED");
        console.log(mfaReady
            ? "🔐 SuperAdmin MFA : VERIFIER CONFIGURED ✅"
            : "🔐 SuperAdmin MFA : NOT CONFIGURED ⚠️");
        console.log("📦 Category   : ENABLED");
        console.log("📦 Products   : ENABLED");
        console.log("🖼️ Uploads    : ENABLED");
        console.log("🔐 JWT        : ENABLED");
        console.log("🔌 Socket JWT : ENABLED (seller + admin + moderator + super-admin + moderator-session)");
        console.log("👥 Seller Rooms: ENABLED");
        console.log("👑 Admin Room : ENABLED");
        console.log("🎛️  Moderator  : ENABLED");
        console.log("👑 SuperAdmin : ENABLED");
        console.log("🗂️  Category Room: admin:categories ✅");
        console.log("==============================================\n");

        return { server, io };
    } catch (error) {
        console.error("\n==============================================");
        console.error("❌ SJR CROWNIA STARTUP FAILED");
        console.error("==============================================");
        console.error("Name:", error?.name || "Unknown");
        console.error("Message:", error?.message || error);
        if (error?.stack && !IS_PRODUCTION) console.error(error.stack);
        console.error("==============================================");
        await cleanupResources();
        throw error;
    }
};

/* =========================================================
   34. GRACEFUL SHUTDOWN
========================================================= */
const shutdownServer = async (signal, exitCode = 0) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`\n🛑 ${signal} received.`);
    console.log("🛑 Graceful shutdown started...");

    const forceExit = setTimeout(() => {
        console.error("❌ Graceful shutdown timed out — forcing exit.");
        process.exit(exitCode === 0 ? 1 : exitCode);
    }, 15000);
    if (typeof forceExit.unref === "function") forceExit.unref();

    try { await cleanupResources(); }
    catch (cleanupErr) { console.error("❌ Cleanup error:", cleanupErr?.message || cleanupErr); }

    clearTimeout(forceExit);
    console.log("👋 SJR CROWNIA backend stopped.");
    process.exit(exitCode);
};

/* =========================================================
   35. SIGNAL HANDLERS
========================================================= */
process.once("SIGINT", () => { void shutdownServer("SIGINT", 0); });
process.once("SIGTERM", () => { void shutdownServer("SIGTERM", 0); });

process.once("SIGUSR2", () => {
    try { if (io) io.close(); } catch { /* noop */ }
    process.kill(process.pid, "SIGUSR2");
});

process.on("uncaughtException", (error) => {
    console.error("\n❌ UNCAUGHT EXCEPTION");
    console.error(error);
    if (isShuttingDown) {
        try { process.exit(1); } catch { /* noop */ }
        return;
    }
    void shutdownServer("uncaughtException", 1);
});

process.on("unhandledRejection", (reason) => {
    console.error("\n❌ UNHANDLED PROMISE REJECTION");
    console.error(reason);
    if (IS_TEST) throw reason instanceof Error ? reason : new Error(String(reason));
    setTimeout(() => process.exit(1), 15000).unref?.();
    if (isShuttingDown) {
        try { process.exit(1); } catch { /* noop */ }
        return;
    }
    void shutdownServer("unhandledRejection", 1);
});

/* =========================================================
   36. ENTRY POINT GUARD
========================================================= */
const START_ON_IMPORT = String(process.env.START_ON_IMPORT || "").toLowerCase() === "true";
const IS_ENTRY_POINT = typeof require !== "undefined" && require.main === module;

if (IS_ENTRY_POINT || START_ON_IMPORT) {
    void startServer().catch((error) => {
        console.error("❌ Fatal startup error:", error?.message || error);
        process.exit(1);
    });
}

/* =========================================================
   37. EXPORT
========================================================= */
module.exports = {
    getServer: () => server,
    getIO: () => io,
    startServer,
    shutdownServer,
    SELLER_MODERATION_COLUMNS_READY,
    PASSWORD_RESET_SCHEMA_READY,
    PASSWORD_HISTORY_SCHEMA_READY,
    getSellerModerationState: () => ({ ...SELLER_MODERATION_COLUMNS_READY }),
    getPasswordResetState: () => ({ ...PASSWORD_RESET_SCHEMA_READY }),
    getPasswordHistoryState: () => ({ ...PASSWORD_HISTORY_SCHEMA_READY }),
    getReadinessState: () => ({ ...READINESS }),
    isReady: () =>
        READINESS.listening &&
        READINESS.requiredTables &&
        READINESS.passwordResetSchema &&
        READINESS.passwordHistorySchema &&
        READINESS.sellerModerationSchema &&
        READINESS.mfaVerifier,
    _getEffectiveDbName: getEffectiveDbName,
    _peekClaimHints: peekClaimHints,
    _routeVerifier: routeVerifier,
    _getLiveSockets: () => new Map(LIVE_SOCKETS),
    getAdminHandlersState: () => ({
        adminAuthSocket: false,
        adminCategorySocket: false,
    }),
};