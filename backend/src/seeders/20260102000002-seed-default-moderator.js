"use strict";

module.exports = {
    up: async () => {
        const Moderator = require("../models/admin/moderatorModel");
        const created = await Moderator.seedDefaultModerator();
        if (created) console.log("✅ Created moderator:", created.email);
        else console.log("ℹ️  Moderator already exists");
    },
    down: async (queryInterface) => {
        const email = String(process.env.MODERATOR_SEED_EMAIL || "moderator@sjr-crownia.local").toLowerCase();
        await queryInterface.bulkDelete("moderators", { email });
    },
};