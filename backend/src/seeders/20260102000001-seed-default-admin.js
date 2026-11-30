"use strict";

module.exports = {
    up: async () => {
        const Admin = require("../models/admin/adminModel");
        const created = await Admin.seedDefaultSuperAdmin();
        if (created) console.log("✅ Created admin:", created.email);
        else console.log("ℹ️  Admin already exists");
    },
    down: async (queryInterface) => {
        const email = String(process.env.ADMIN_SEED_EMAIL || "admin@sjr-crownia.local").toLowerCase();
        await queryInterface.bulkDelete("admins", { email });
    },
};