"use strict";

/* =========================================================
   SJR CROWNIA
   ONE-SHOT TABLE CREATION
   FILE: scripts/create-tables.js

   Creates all tables from the Sequelize models.
   Run once on a fresh DB: node scripts/create-tables.js
========================================================= */

require("dotenv").config();

const path = require("path");
const { sequelize } = require("../config/db");

async function main() {
    console.log("🔄 Connecting to MySQL...");
    await sequelize.authenticate();
    console.log("✅ MySQL connected.");

    console.log(`📦 Database: ${process.env.DB_NAME}`);

    console.log("\n🔄 Loading models...");
    require("../src/models");
    const modelNames = Object.keys(sequelize.models);
    console.log(`✅ Loaded ${modelNames.length} models:`);
    console.log("   " + modelNames.join(", "));

    console.log("\n🔄 Creating tables with sequelize.sync()...");
    console.log("   (this will create tables that don't exist)");

    await sequelize.sync({ alter: false, force: false });

    console.log("\n✅ sync() completed.");

    const [tables] = await sequelize.query(
        "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES " +
            "WHERE TABLE_SCHEMA = DATABASE()"
    );
    console.log(`\n🗄️  ${tables.length} tables now exist in the database:`);
    for (const t of tables) {
        console.log(`   📦 ${t.TABLE_NAME || t.table_name || Object.values(t)[0]}`);
    }

    await sequelize.close();
    console.log("\n✅ Done. You can now start the server: npm run dev");
}

main().catch((err) => {
    console.error("\n❌ FAILED");
    console.error("Name:", err.name);
    console.error("Message:", err.message);
    if (err.parent?.sqlMessage) {
        console.error("SQL:", err.parent.sqlMessage);
    }
    if (err.original?.sqlMessage) {
        console.error("SQL:", err.original.sqlMessage);
    }
    console.error("\nStack:");
    console.error(err.stack);
    process.exit(1);
});