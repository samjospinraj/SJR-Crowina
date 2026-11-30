"use strict";

/**
 * =========================================================
 * SJR CROWNIA
 * MSG91 SMS SERVICE
 * =========================================================
 *
 * PURPOSE:
 * ---------------------------------------------------------
 * Send seller OTP through MSG91 SMS.
 *
 * ENDPOINT:
 * ---------------------------------------------------------
 * POST /api/v5/flow
 *
 * =========================================================
 */

const msg91Config = require("../../../config/msg91");

const REQUEST_TIMEOUT_MS = 15000;

/* =========================================================
   NORMALIZE INDIAN MOBILE
========================================================= */

const normalizeIndianMobile = (mobile) => {
  if (!mobile) {
    throw new Error("Mobile number is required.");
  }

  let value = String(mobile).trim();

  value = value.replace(/[\s\-()]/g, "");

  if (value.startsWith("+")) {
    value = value.substring(1);
  }

  if (/^[6-9]\d{9}$/.test(value)) {
    value = `91${value}`;
  }

  if (/^91[6-9]\d{9}$/.test(value)) {
    return value;
  }

  throw new Error(
    "Invalid Indian mobile number."
  );
};

/* =========================================================
   VALIDATE CONFIGURATION
========================================================= */

const validateConfig = () => {
  if (!msg91Config.authKey) {
    throw new Error(
      "MSG91_AUTH_KEY is not configured."
    );
  }

  if (!msg91Config.senderId) {
    throw new Error(
      "MSG91_SENDER_ID is not configured."
    );
  }

  if (!msg91Config.flowId) {
    throw new Error(
      "MSG91_FLOW_ID is not configured."
    );
  }
};

/* =========================================================
   SEND SMS OTP
========================================================= */

const sendOtpSms = async ({
  mobile,
  otp,
}) => {
  validateConfig();

  if (!otp) {
    throw new Error(
      "OTP is required."
    );
  }

  const normalizedMobile =
    normalizeIndianMobile(mobile);

  const url =
    `${msg91Config.baseUrl}/flow`;

  const payload = {
    flow_id: msg91Config.flowId,

    sender: msg91Config.senderId,

    recipients: [
      {
        mobiles: normalizedMobile,
        otp: String(otp),
      },
    ],
  };

  console.log(
    `📱 MSG91: Sending OTP to ${normalizedMobile}`
  );

  let response;

  try {
    response = await fetch(url, {
      method: "POST",

      headers: {
        accept: "application/json",
        authkey: msg91Config.authKey,
        "content-type": "application/json",
      },

      body: JSON.stringify(payload),

      signal:
        AbortSignal.timeout(
          REQUEST_TIMEOUT_MS
        ),
    });
  } catch (error) {
    console.error(
      "❌ MSG91 network error:",
      error.message
    );

    const networkError =
      new Error(
        "Unable to connect to MSG91 SMS service."
      );

    networkError.code =
      "MSG91_NETWORK_ERROR";

    networkError.originalError =
      error;

    throw networkError;
  }

  let responseText;

  try {
    responseText =
      await response.text();
  } catch (error) {
    throw new Error(
      "Unable to read MSG91 response."
    );
  }

  let data = {};

  try {
    data =
      responseText
        ? JSON.parse(responseText)
        : {};
  } catch {
    data = {
      rawResponse:
        responseText,
    };
  }

  console.log(
    "📨 MSG91 Response:",
    JSON.stringify(data)
  );

  /* =======================================================
     HTTP ERROR
  ======================================================= */

  if (!response.ok) {
    const error =
      new Error(
        data?.message ||
        data?.error ||
        data?.msg ||
        `MSG91 request failed with HTTP ${response.status}.`
      );

    error.code =
      "MSG91_SMS_SEND_FAILED";

    error.statusCode =
      response.status;

    error.response =
      data;

    throw error;
  }

  /* =======================================================
     MSG91 ERROR RESPONSE
  ======================================================= */

  if (
    String(data?.type || "")
      .toLowerCase() === "error"
  ) {
    const error =
      new Error(
        data?.message ||
        data?.msg ||
        "MSG91 rejected the SMS request."
      );

    error.code =
      "MSG91_SMS_SEND_FAILED";

    error.response =
      data;

    throw error;
  }

  /* =======================================================
     SUCCESS
  ======================================================= */

  return {
    success: true,

    provider: "msg91",

    mobile: normalizedMobile,

    messageId:
      data?.message ||
      data?.request_id ||
      data?.requestId ||
      null,

    response: data,
  };
};

/* =========================================================
   CONFIG STATUS
========================================================= */

const getConfigStatus = () => {
  return {
    configured: Boolean(
      msg91Config.authKey &&
      msg91Config.senderId &&
      msg91Config.flowId
    ),

    authKeyConfigured:
      Boolean(
        msg91Config.authKey
      ),

    senderIdConfigured:
      Boolean(
        msg91Config.senderId
      ),

    flowIdConfigured:
      Boolean(
        msg91Config.flowId
      ),

    senderId:
      msg91Config.senderId,

    baseUrl:
      msg91Config.baseUrl,
  };
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = {
  sendOtpSms,
  normalizeIndianMobile,
  getConfigStatus,
};