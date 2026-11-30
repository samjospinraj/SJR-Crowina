"use strict";

/* =========================================================
   SJR CROWNIA
   FIREBASE ADMIN CONFIGURATION

   FILE:
   src/config/firebaseAdmin.js
========================================================= */

const { initializeApp, getApps, getApp, cert } = require("firebase-admin/app");
const path = require("path");
const fs = require("fs");

let firebaseApp = null;

if (getApps().length > 0) {
    firebaseApp = getApp();
    console.log("🔥 Firebase Admin already initialized.");
} else {
    /* =====================================================
       RESOLVE PATH
       -----------------------------------------------------
       ✅ Using __dirname ensures this works even if the
       server is started from a different working directory.
       (Assumes this file is in src/config/)
    ===================================================== */
    const serviceAccountPath = path.join(__dirname, "../../firebase-service-account.json");

    // ✅ FIX: Only initialize if the file actually exists
    if (!fs.existsSync(serviceAccountPath)) {
        console.warn("\n⚠️ FIREBASE SERVICE ACCOUNT NOT FOUND.");
        console.warn("   Skipping Firebase Admin initialization.");
        console.warn(`   Expected file at: ${serviceAccountPath}`);
        console.warn("   If you need Firebase Auth, place 'firebase-service-account.json' in the root directory.\n");
    } else {
        try {
            const serviceAccount = require(serviceAccountPath);

            if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
                throw new Error("Firebase service-account JSON is missing required fields.");
            }

            /* =================================================
               ✅ FIX: FORMAT PRIVATE KEY
               -------------------------------------------------
               Handles escaped newlines (\n) if the JSON was
               passed via environment variables.
            ================================================= */
            let privateKey = serviceAccount.private_key;
            if (privateKey.includes("\\n")) {
                privateKey = privateKey.replace(/\\n/g, "\n");
            }

            firebaseApp = initializeApp({
                credential: cert({
                    projectId: serviceAccount.project_id,
                    clientEmail: serviceAccount.client_email,
                    privateKey: privateKey, // ✅ Use the formatted key
                }),
            });

            console.log("\n==============================================");
            console.log("🔥 FIREBASE ADMIN READY");
            console.log("==============================================");
            console.log(`🔥 Project: ${serviceAccount.project_id}`);
            console.log(`🔥 Client: ${serviceAccount.client_email}`);
            console.log("==============================================\n");
            
        } catch (error) {
            console.error("\n==============================================");
            console.error("❌ FIREBASE ADMIN INITIALIZATION FAILED");
            console.error("==============================================");
            console.error(error?.message || error);
            console.error("==============================================\n");
            // Don't throw, allow app to boot without Firebase
        }
    }
}

module.exports = firebaseApp;