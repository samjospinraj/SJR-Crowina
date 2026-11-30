"use strict";

module.exports = {
    up: async () => {
        const SuperAdmin = require("../models/admin/superAdminModel");
        const created = await SuperAdmin.seedDefaultSuperAdmin();
        if (created) console.log("✅ Created super-admin:", created.email);
        else console.log("ℹ️  Super-admin already exists");
    },
    down: async (queryInterface) => {
        const email = String(process.env.SUPER_ADMIN_SEED_EMAIL || "superadmin@sjr-crownia.local").toLowerCase();
        await queryInterface.bulkDelete("super_admins", { email });
    },
};