"use strict";

/* =========================================================
   SJR CROWNIA
   FIREBASE ADMIN CONFIGURATION

   FILE:
   src/config/firebaseAdmin.js

   PURPOSE:
   ---------------------------------------------------------
   • Initialize Firebase Admin SDK
   • Provide Firebase Admin App
   • Used for Firebase Phone Authentication
   • Used to verify Firebase ID tokens

   IMPORTANT:
   ---------------------------------------------------------
   ❌ Do NOT put Firebase Web API key here.
   ❌ Do NOT put Firebase Admin private key in React/Vite.
   ❌ Do NOT create Firebase Admin app multiple times.
   ❌ Do NOT manually modify the private key.
========================================================= */

const { initializeApp, getApps, getApp, cert } = require("firebase-admin/app");
const path = require("path");
const fs = require("fs");

/* =========================================================
   FIREBASE APP INSTANCE
========================================================= */

let firebaseApp = null;

/* =========================================================
   CHECK EXISTING FIREBASE APP
========================================================= */

if (getApps().length > 0) {
    firebaseApp = getApp();
    console.log("🔥 Firebase Admin already initialized.");
} else {
    /* =====================================================
       SERVICE ACCOUNT FILE PATH
       -----------------------------------------------------
       Using __dirname ensures this works even if PM2 or
       Docker launches the app from a different directory.
    ===================================================== */
    const serviceAccountPath = path.join(__dirname, "../../firebase-service-account.json");

    /* =====================================================
       CHECK IF FILE EXISTS
    ===================================================== */
    if (!fs.existsSync(serviceAccountPath)) {
        console.warn("\n⚠️ FIREBASE SERVICE ACCOUNT NOT FOUND.");
        console.warn("   Skipping Firebase Admin initialization.");
        console.warn(`   Expected path: ${serviceAccountPath}`);
        console.warn("   If you need Firebase Auth, place the JSON file there.\n");
    } else {
        console.log("🔥 Loading Firebase service account...");

        /* =================================================
           LOAD SERVICE ACCOUNT
        ================================================= */
        let serviceAccount;

        try {
            serviceAccount = require(serviceAccountPath);
        } catch (error) {
            console.error("\n==============================================");
            console.error("❌ FIREBASE SERVICE ACCOUNT LOAD FAILED");
            console.error("==============================================");
            console.error(`Expected file: ${serviceAccountPath}`);
            console.error("Make sure the JSON is valid and not corrupted.");
            console.error("==============================================\n");
            throw error;
        }

        /* =================================================
           VALIDATE SERVICE ACCOUNT
        ================================================= */
        if (!serviceAccount || typeof serviceAccount !== "object") {
            throw new Error("❌ Firebase service-account JSON is empty or invalid.");
        }

        /* =================================================
           REQUIRED FIELDS
        ================================================= */
        const requiredFields = ["project_id", "client_email", "private_key"];

        for (const field of requiredFields) {
            if (!serviceAccount[field] || typeof serviceAccount[field] !== "string") {
                throw new Error(`❌ Firebase service-account JSON is missing "${field}".`);
            }
        }

        /* =================================================
           VALIDATE & FORMAT PRIVATE KEY
           -------------------------------------------------
           ✅ FIX: This handles both JSON files (which have
           real newlines) and .env variables (which have \n).
        ================================================= */
        let privateKey = serviceAccount.private_key;

        // Replace escaped newlines with real newlines
        if (privateKey.includes("\\n")) {
            privateKey = privateKey.replace(/\\n/g, "\n");
        }

        if (!privateKey.includes("-----BEGIN PRIVATE KEY-----")) {
            throw new Error(
                "❌ Firebase private_key is invalid. " +
                "The service-account JSON must contain the complete private key."
            );
        }

        if (!privateKey.includes("-----END PRIVATE KEY-----")) {
            throw new Error("❌ Firebase private_key is incomplete.");
        }

        /* =================================================
           INITIALIZE FIREBASE ADMIN
        ================================================= */
        try {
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
            console.log("🔥 Authentication: Firebase Admin SDK");
            console.log("==============================================\n");

        } catch (error) {
            console.error("\n==============================================");
            console.error("❌ FIREBASE ADMIN INITIALIZATION FAILED");
            console.error("==============================================");
            console.error("Code:", error?.code || "UNKNOWN");
            console.error("Message:", error?.message || error);
            console.error("==============================================\n");
            
            // We throw here because if the file exists but fails, it's a real error.
            throw error;
        }
    }
}

/* =========================================================
   EXPORT FIREBASE APP
========================================================= */

module.exports = firebaseApp;