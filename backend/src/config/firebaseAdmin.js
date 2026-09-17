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

   CREDENTIAL:
   ---------------------------------------------------------
   backend/firebase-service-account.json
========================================================= */

const {
    initializeApp,
    getApps,
    getApp,
    cert,
} = require("firebase-admin/app");

const path = require("path");


/* =========================================================
   FIREBASE APP
========================================================= */

let firebaseApp;


/* =========================================================
   GET EXISTING FIREBASE APP
========================================================= */

if (getApps().length > 0) {

    firebaseApp = getApp();

    console.log(
        "🔥 Firebase Admin already initialized."
    );

} else {

    /* =====================================================
       SERVICE ACCOUNT FILE
    ===================================================== */

    const serviceAccountPath =
        path.join(
            process.cwd(),
            "firebase-service-account.json"
        );


    console.log(
        "🔥 Loading Firebase service account..."
    );


    /* =====================================================
       LOAD SERVICE ACCOUNT
    ===================================================== */

    let serviceAccount;

    try {

        serviceAccount =
            require(
                serviceAccountPath
            );

    } catch (error) {

        console.error("");

        console.error(
            "=============================================="
        );

        console.error(
            "❌ FIREBASE SERVICE ACCOUNT LOAD FAILED"
        );

        console.error(
            "=============================================="
        );

        console.error(
            "Expected file:"
        );

        console.error(
            serviceAccountPath
        );

        console.error("");

        console.error(
            "Make sure this file exists:"
        );

        console.error(
            "firebase-service-account.json"
        );

        console.error("");

        console.error(
            "Do NOT put the service-account JSON inside React/Vite."
        );

        console.error(
            "=============================================="
        );

        throw error;
    }


    /* =====================================================
       VALIDATE SERVICE ACCOUNT
    ===================================================== */

    if (
        !serviceAccount ||
        typeof serviceAccount !== "object"
    ) {

        throw new Error(
            "❌ Firebase service-account JSON is empty or invalid."
        );
    }


    /* =====================================================
       REQUIRED FIELDS
    ===================================================== */

    const requiredFields = [
        "project_id",
        "client_email",
        "private_key",
    ];


    for (
        const field
        of requiredFields
    ) {

        if (
            !serviceAccount[field] ||
            typeof serviceAccount[field] !== "string"
        ) {

            throw new Error(
                `❌ Firebase service-account JSON is missing "${field}".`
            );
        }
    }


    /* =====================================================
       VALIDATE PRIVATE KEY
    ===================================================== */

    const privateKey =
        serviceAccount.private_key;


    if (
        !privateKey.includes(
            "-----BEGIN PRIVATE KEY-----"
        )
    ) {

        throw new Error(
            "❌ Firebase private_key is invalid. " +
            "The service-account JSON must contain the complete private key."
        );
    }


    if (
        !privateKey.includes(
            "-----END PRIVATE KEY-----"
        )
    ) {

        throw new Error(
            "❌ Firebase private_key is incomplete."
        );
    }


    /* =====================================================
       INITIALIZE FIREBASE ADMIN
    ===================================================== */

    try {

        firebaseApp =
            initializeApp({

                credential:
                    cert({

                        projectId:
                            serviceAccount.project_id,

                        clientEmail:
                            serviceAccount.client_email,

                        privateKey:
                            serviceAccount.private_key,

                    }),

            });


        console.log("");

        console.log(
            "=============================================="
        );

        console.log(
            "🔥 FIREBASE ADMIN READY"
        );

        console.log(
            "=============================================="
        );

        console.log(
            `🔥 Project: ${serviceAccount.project_id}`
        );

        console.log(
            `🔥 Client: ${serviceAccount.client_email}`
        );

        console.log(
            "🔥 Authentication: Firebase Admin SDK"
        );

        console.log(
            "=============================================="
        );

        console.log("");

    } catch (error) {

        console.error("");

        console.error(
            "=============================================="
        );

        console.error(
            "❌ FIREBASE ADMIN INITIALIZATION FAILED"
        );

        console.error(
            "=============================================="
        );

        console.error(
            "Code:",
            error?.code || "UNKNOWN"
        );

        console.error(
            "Message:",
            error?.message || error
        );

        console.error(
            "=============================================="
        );

        throw error;
    }
}


/* =========================================================
   EXPORT FIREBASE APP
========================================================= */

module.exports =
    firebaseApp;