"use strict";

/* =========================================================
   SJR CROWNIA
   NODEMAILER / GMAIL SMTP CONFIGURATION

   FILE:
   src/config/email.js

   RESPONSIBILITY
   ---------------------------------------------------------
   ✅ Create Nodemailer SMTP transporter
   ✅ Validate SMTP configuration
   ✅ Verify SMTP connection
   ✅ Send emails
   ✅ Support Gmail SMTP / custom SMTP
========================================================= */

/* =========================================================
   PACKAGES
   ========================================================= */

const nodemailer = require("nodemailer");
const env = require("./env"); // ✅ Use centralized env config

/* =========================================================
   SMTP CONFIGURATION
   ========================================================= */

const SMTP_SERVICE = env.mail.service || "gmail";
const SMTP_HOST = env.mail.host || "smtp.gmail.com";
const SMTP_PORT = Number(env.mail.port) || 587;
const SMTP_SECURE = env.mail.secure === true;
const SMTP_USER = env.mail.username;
const SMTP_PASS = env.mail.password;

// Format the "From" address: "SJR CROWNIA" <email@gmail.com>
const SMTP_FROM = env.mail.from;
const SMTP_FROM_NAME = env.mail.fromName;
const FROM_HEADER = SMTP_FROM_NAME 
    ? `"${SMTP_FROM_NAME}" <${SMTP_FROM}>` 
    : SMTP_FROM;

/* =========================================================
   VALIDATE SMTP PORT
   ========================================================= */

if (
    Number.isNaN(SMTP_PORT) ||
    SMTP_PORT <= 0 ||
    SMTP_PORT > 65535
) {
    throw new Error("❌ SMTP_PORT is invalid in .env");
}

/* =========================================================
   ✅ FIX: CREATE SMTP TRANSPORTER
   ---------------------------------------------------------
   Nodemailer throws an error if both `service` and `host`
   are provided. We prioritize `service` if it exists, but
   allow custom hosts if service is explicitly disabled.
========================================================= */

const transportOptions = {
    auth: {
        user: SMTP_USER,
        pass: SMTP_PASS,
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000,
};

// If a service is defined (e.g., "gmail"), use it.
// Otherwise, fallback to host/port/secure for custom SMTP.
if (SMTP_SERVICE) {
    transportOptions.service = SMTP_SERVICE;
} else {
    transportOptions.host = SMTP_HOST;
    transportOptions.port = SMTP_PORT;
    transportOptions.secure = SMTP_SECURE;
}

const transporter = nodemailer.createTransport(transportOptions);

/* =========================================================
   VERIFY SMTP CONNECTION
   ========================================================= */

const verifyEmailConnection = async () => {
    /* CHECK SMTP USER */
    if (!SMTP_USER) {
        throw new Error("SMTP_USER is missing in .env");
    }

    /* CHECK SMTP PASSWORD */
    if (!SMTP_PASS) {
        throw new Error("SMTP_PASS is missing in .env");
    }

    try {
        /* VERIFY SMTP SERVER */
        await transporter.verify();

        console.log("✅ Nodemailer SMTP connected successfully.");
        console.log(`📧 SMTP User: ${SMTP_USER}`);
        console.log(`📡 SMTP Server: ${SMTP_HOST}:${SMTP_PORT}`);
        
        return true;

    } catch (error) {
        console.error("\n==============================================");
        console.error("❌ NODEMAILER SMTP CONNECTION FAILED");
        console.error("==============================================");
        console.error(`📧 SMTP User: ${SMTP_USER}`);
        console.error(`📡 SMTP Server: ${SMTP_HOST}:${SMTP_PORT}`);
        console.error("Reason:", error?.message || error);
        console.error("==============================================\n");

        /* IMPORTANT: Throw the error so server.js does NOT
           start when SMTP is broken. */
        throw error;
    }
};

/* =========================================================
   SEND EMAIL
   ========================================================= */

const sendEmail = async ({
    to,
    subject,
    text,
    html,
}) => {
    /* VALIDATE RECIPIENT */
    if (!to) {
        throw new Error("Email recipient (to) is required.");
    }

    /* VALIDATE SUBJECT */
    if (!subject) {
        throw new Error("Email subject is required.");
    }

    /* EMAIL CONTENT */
    const mailOptions = {
        from: FROM_HEADER, // ✅ Uses "SJR CROWNIA" <email>
        to,
        subject,
        text: text || "",
        html: html || undefined,
    };

    try {
        const info = await transporter.sendMail(mailOptions);

        console.log(`📧 Email sent successfully to ${to}`);
        console.log(`📨 Message ID: ${info.messageId}`);

        return info;

    } catch (error) {
        console.error("❌ Email sending failed.");
        console.error("Recipient:", to);
        console.error("Reason:", error?.message || error);
        throw error;
    }
};

/* =========================================================
   SEND OTP EMAIL
   ---------------------------------------------------------
   Generic helper for seller registration/login OTP.
========================================================= */

const sendOtpEmail = async ({
    to,
    otp,
    purpose = "verification",
    expiresInMinutes = 10,
}) => {
    if (!to) {
        throw new Error("OTP email recipient is required.");
    }

    if (!otp) {
        throw new Error("OTP is required.");
    }

    const subject =
        purpose === "login"
            ? "SJR CROWNIA - Seller Login OTP"
            : "SJR CROWNIA - Seller Verification OTP";

    const text = [
        "SJR CROWNIA",
        "",
        `Your OTP is: ${otp}`,
        "",
        `This OTP will expire in ${expiresInMinutes} minutes.`,
        "",
        "Do not share this OTP with anyone.",
    ].join("\n");

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SJR CROWNIA OTP</title>
</head>
<body>
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 30px; background: #f5f5f5;">
        <div style="background: #ffffff; padding: 30px; border-radius: 10px; text-align: center;">
            <h1>SJR CROWNIA</h1>
            <h2>Verification Code</h2>
            <p>Your one-time password is:</p>
            <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; margin: 25px 0;">
                ${otp}
            </div>
            <p>
                This OTP will expire in
                <strong>${expiresInMinutes} minutes</strong>.
            </p>
            <p>Do not share this OTP with anyone.</p>
        </div>
    </div>
</body>
</html>
`;

    return sendEmail({
        to,
        subject,
        text,
        html,
    });
};

/* =========================================================
   EXPORT
   ========================================================= */

module.exports = {
    transporter,
    verifyEmailConnection,
    sendEmail,
    sendOtpEmail,
};