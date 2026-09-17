
"use strict";

/* =========================================================
   SJR CROWNIA
   FIREBASE CLIENT CONFIGURATION

   FILE:
   src/config/firebase.js

   PURPOSE:
   ---------------------------------------------------------
   Firebase Web SDK initialization for:

   - Firebase Phone Authentication
   - Firebase SMS OTP
   - reCAPTCHA verification

   IMPORTANT:
   ---------------------------------------------------------
   NEVER put Firebase Admin SDK credentials here.

   DO NOT put:
   - FIREBASE_PRIVATE_KEY
   - FIREBASE_CLIENT_EMAIL
   - Service account JSON
   - Firebase Admin credentials

   This file uses ONLY VITE_FIREBASE_* public web config.
========================================================= */

import {
  getApp,
  getApps,
  initializeApp,
} from "firebase/app";

import {
  getAuth,
} from "firebase/auth";


/* =========================================================
   FIREBASE WEB CONFIG
========================================================= */

const firebaseConfig = {

  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY,

  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,

  projectId:
    import.meta.env.VITE_FIREBASE_PROJECT_ID,

  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,

  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,

  appId:
    import.meta.env.VITE_FIREBASE_APP_ID,

};


/* =========================================================
   REQUIRED CONFIG VALIDATION
   ---------------------------------------------------------
   Helps detect missing VITE_FIREBASE_* variables early.
========================================================= */

const requiredFirebaseConfig = [

  [
    "VITE_FIREBASE_API_KEY",
    firebaseConfig.apiKey,
  ],

  [
    "VITE_FIREBASE_AUTH_DOMAIN",
    firebaseConfig.authDomain,
  ],

  [
    "VITE_FIREBASE_PROJECT_ID",
    firebaseConfig.projectId,
  ],

  [
    "VITE_FIREBASE_MESSAGING_SENDER_ID",
    firebaseConfig.messagingSenderId,
  ],

  [
    "VITE_FIREBASE_APP_ID",
    firebaseConfig.appId,
  ],

];


const missingFirebaseConfig =
  requiredFirebaseConfig
    .filter(
      ([
        _name,
        value,
      ]) => !value
    )
    .map(
      ([
        name,
      ]) => name
    );


if (
  missingFirebaseConfig.length > 0
) {

  console.error(
    "❌ Missing Firebase environment variables:",
    missingFirebaseConfig
  );

}


/* =========================================================
   INITIALIZE FIREBASE APP
   ---------------------------------------------------------
   getApps() prevents duplicate Firebase initialization
   during Vite HMR / development reloads.
========================================================= */

const app =
  getApps().length > 0
    ? getApp()
    : initializeApp(
        firebaseConfig
      );


/* =========================================================
   FIREBASE AUTH
   ---------------------------------------------------------
   Used by:

   SellerLoginOtp.jsx

   - RecaptchaVerifier
   - signInWithPhoneNumber
   - Firebase Phone Authentication
========================================================= */

export const firebaseAuth =
  getAuth(app);


/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default app;