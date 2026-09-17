"use strict";

/**
 * =========================================================
 * SJR CROWNIA
 * TWILIO CONFIGURATION
 * =========================================================
 */

const TWILIO_ACCOUNT_SID =
  process.env.TWILIO_ACCOUNT_SID?.trim();

const TWILIO_AUTH_TOKEN =
  process.env.TWILIO_AUTH_TOKEN?.trim();

const TWILIO_PHONE_NUMBER =
  process.env.TWILIO_PHONE_NUMBER?.trim();

if (!TWILIO_ACCOUNT_SID) {
  console.warn(
    "⚠️ TWILIO_ACCOUNT_SID is not configured."
  );
}

if (!TWILIO_AUTH_TOKEN) {
  console.warn(
    "⚠️ TWILIO_AUTH_TOKEN is not configured."
  );
}

if (!TWILIO_PHONE_NUMBER) {
  console.warn(
    "⚠️ TWILIO_PHONE_NUMBER is not configured."
  );
}

module.exports = {
  accountSid: TWILIO_ACCOUNT_SID,

  authToken: TWILIO_AUTH_TOKEN,

  phoneNumber: TWILIO_PHONE_NUMBER,

  otpExpiryMinutes: 10,

  resendCooldownSeconds: 60,

  maxAttempts: 5,

  lockMinutes: 5,
};