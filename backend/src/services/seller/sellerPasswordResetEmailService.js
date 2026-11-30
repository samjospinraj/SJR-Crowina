"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PASSWORD RESET EMAIL SERVICE

   FILE:
   src/services/seller/sellerPasswordResetEmailService.js

   Sends two distinct emails:
     • Reset LINK email (primary flow — token in URL)
     • Reset OTP email (fallback / hybrid flow)
========================================================= */

const { transporter } = require("../../config/email");
const env = require("../../config/env");

/* =========================================================
   SMTP CONFIG
========================================================= */

const SMTP_USER = String(env.mail.username || "").trim();
const SMTP_PASS = String(env.mail.password || "").trim();

const EXPECTED_OTP_LENGTH = env.otp.length || 6;

/* =========================================================
   SANITIZE HEADER (SMTP header injection guard)
========================================================= */

const sanitizeHeader = (value) => {
    if (value === undefined || value === null) return "";
    return String(value).replace(/[\r\n]/g, " ").trim();
};

const fromName = sanitizeHeader(env.mail.fromName || "SJR CROWNIA");
const fromEmail = sanitizeHeader(env.mail.from || SMTP_USER);
const fromAddress = `"${fromName}" <${fromEmail}>`;

/* =========================================================
   VALIDATORS
========================================================= */

const validateEmail = (email) => {
    const normalized = String(email || "").trim().toLowerCase();
    if (!normalized) throw new Error("Seller email is required.");
    if (normalized.length > 254) throw new Error("Seller email is too long.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
        throw new Error("Invalid seller email address.");
    }
    return normalized;
};

const validateOtp = (otp) => {
    const normalized = String(otp || "").trim();
    const regex = new RegExp(`^\\d{${EXPECTED_OTP_LENGTH}}$`);
    if (!regex.test(normalized)) {
        throw new Error(`OTP must contain exactly ${EXPECTED_OTP_LENGTH} digits.`);
    }
    return normalized;
};

const validateResetUrl = (url) => {
    const normalized = String(url || "").trim();
    if (!normalized) throw new Error("Reset URL is required.");
    if (!/^https?:\/\//i.test(normalized)) {
        throw new Error("Reset URL must be an absolute http(s) URL.");
    }
    return normalized;
};

/* =========================================================
   SAFE NAME
========================================================= */

const safeName = (firstName) => {
    const value = String(firstName || "Seller").trim().replace(/[<>]/g, "");
    return value || "Seller";
};

/* =========================================================
   EXPIRY HELPER
========================================================= */

const safeExpiry = (minutes, fallbackMinutes) => {
    const n = Number(minutes);
    if (Number.isFinite(n) && n > 0) return Math.floor(n);
    return Number(fallbackMinutes) > 0 ? Math.floor(fallbackMinutes) : 30;
};

/* =========================================================
   SEND RESET LINK EMAIL
========================================================= */

const sendSellerPasswordResetLinkEmail = async ({
    email,
    firstName,
    resetUrl,
    expiresInMinutes = 30,
    ipAddress = null,
    requestedAt = new Date(),
}) => {
    const normalizedEmail = validateEmail(email);
    const normalizedUrl = validateResetUrl(resetUrl);
    const safeFirstName = safeName(firstName);
    const expiryMinutes = safeExpiry(expiresInMinutes, 30);
    const when = new Date(requestedAt);
    const whenText = Number.isNaN(when.getTime()) ? "just now" : when.toUTCString();

    if (!SMTP_USER || !SMTP_PASS) {
        throw new Error("Email service is not configured.");
    }

    const subject = "SJR CROWNIA - Reset Your Seller Password";

    const text = `
Hello ${safeFirstName},

We received a request to reset the password for your SJR CROWNIA seller account.

Open this link to choose a new password:

${normalizedUrl}

This link will expire in ${expiryMinutes} minutes.

Request details:
  Time : ${whenText}
  IP   : ${ipAddress || "unknown"}

If you did not request this reset, ignore this email — your password will NOT change.

Regards,
SJR CROWNIA
Seller Support
`;

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>SJR CROWNIA Reset Password</title>
</head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="padding:30px 10px;background:#f5f5f5;">
<tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;">
<tr>
<td style="background:#071d49;padding:28px 20px;text-align:center;">
<h1 style="margin:0;color:#d4af37;font-size:28px;">SJR CROWNIA</h1>
<p style="margin:8px 0 0;color:#ffffff;font-size:14px;">Seller Password Reset</p>
</td>
</tr>
<tr>
<td style="padding:35px 30px;color:#17233c;">
<h2 style="margin:0 0 18px;color:#071d49;">Hello ${safeFirstName},</h2>
<p style="font-size:16px;line-height:1.6;">We received a request to reset the password for your <strong>SJR CROWNIA</strong> seller account.</p>
<p style="font-size:16px;line-height:1.6;">Click the button below to choose a new password.</p>
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;">
<tr><td align="center">
<a href="${normalizedUrl}" style="display:inline-block;background:#071d49;color:#ffffff;text-decoration:none;padding:14px 34px;border-radius:8px;font-size:16px;font-weight:bold;">Reset My Password</a>
</td></tr>
</table>
<p style="font-size:14px;color:#666666;">Or copy this link into your browser:</p>
<p style="font-size:13px;color:#071d49;word-break:break-all;">${normalizedUrl}</p>
<p style="margin-top:22px;font-size:14px;color:#666666;">⏱ This link expires in <strong>${expiryMinutes} minutes</strong>.</p>
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:20px;background:#f8f6ef;border-radius:8px;">
<tr><td style="padding:14px;font-size:13px;color:#666666;">
<strong>Request details</strong><br>
Time: ${whenText}<br>
IP: ${ipAddress || "unknown"}
</td></tr>
</table>
<p style="font-size:14px;color:#666666;margin-top:22px;">If you did not request this reset, ignore this email — your password will NOT change.</p>
</td>
</tr>
<tr>
<td style="background:#f8f6ef;padding:20px;text-align:center;color:#666666;font-size:13px;">
© ${new Date().getFullYear()} SJR CROWNIA<br>Seller Support
</td>
</tr>
</table>
</td></tr>
</table>
</body>
</html>
`;

    try {
        const info = await transporter.sendMail({
            from: fromAddress,
            to: normalizedEmail,
            subject,
            text,
            html,
        });
        console.log(`✅ Seller password reset link email sent to ${normalizedEmail}`);
        return { success: true, messageId: info.messageId, email: normalizedEmail };
    } catch (error) {
        console.error("❌ Seller password reset link email failed:", error.message);
        throw new Error("Unable to send seller password reset email.");
    }
};

/* =========================================================
   SEND RESET OTP EMAIL (hybrid / fallback)
========================================================= */

const sendSellerPasswordResetOtpEmail = async ({
    email,
    firstName,
    otp,
    expiresInMinutes = 10,
}) => {
    const normalizedEmail = validateEmail(email);
    const normalizedOtp = validateOtp(otp);
    const safeFirstName = safeName(firstName);
    const expiryMinutes = safeExpiry(expiresInMinutes, 10);

    if (!SMTP_USER || !SMTP_PASS) {
        throw new Error("Email service is not configured.");
    }

    const subject = "SJR CROWNIA - Seller Password Reset OTP";

    const text = `
Hello ${safeFirstName},

Use the following OTP to reset your SJR CROWNIA seller password:

${normalizedOtp}

This OTP will expire in ${expiryMinutes} minutes.

Never share this OTP with anyone.

If you did not request a password reset, please secure your account immediately.

Regards,
SJR CROWNIA
Seller Support
`;

    const html = `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>SJR CROWNIA Reset OTP</title></head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="padding:30px 10px;background:#f5f5f5;">
<tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;">
<tr><td style="background:#071d49;padding:28px 20px;text-align:center;">
<h1 style="margin:0;color:#d4af37;font-size:28px;">SJR CROWNIA</h1>
<p style="margin:8px 0 0;color:#ffffff;font-size:14px;">Seller Password Reset OTP</p>
</td></tr>
<tr><td style="padding:35px 30px;color:#17233c;">
<h2 style="margin:0 0 18px;color:#071d49;">Hello ${safeFirstName},</h2>
<p style="font-size:16px;line-height:1.6;">Use the following OTP to reset your SJR CROWNIA seller password.</p>
<table width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td align="center" style="padding:20px;background:#f8f6ef;border:2px dashed #d4af37;border-radius:10px;">
<div style="font-size:36px;font-weight:bold;letter-spacing:8px;color:#071d49;">${normalizedOtp}</div>
</td></tr>
</table>
<p style="margin-top:22px;font-size:14px;color:#666666;">⏱ This OTP expires in <strong>${expiryMinutes} minutes</strong>.</p>
<p style="font-size:14px;color:#666666;">🔐 Never share this OTP with anyone.</p>
<p style="font-size:14px;color:#666666;">If you did not request a password reset, please secure your account immediately.</p>
</td></tr>
<tr><td style="background:#f8f6ef;padding:20px;text-align:center;color:#666666;font-size:13px;">
© ${new Date().getFullYear()} SJR CROWNIA<br>Seller Support
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;

    try {
        const info = await transporter.sendMail({
            from: fromAddress,
            to: normalizedEmail,
            subject,
            text,
            html,
        });
        console.log(`✅ Seller password reset OTP sent to ${normalizedEmail}`);
        return { success: true, messageId: info.messageId, email: normalizedEmail };
    } catch (error) {
        console.error("❌ Seller password reset OTP email failed:", error.message);
        throw new Error("Unable to send seller password reset OTP email.");
    }
};

/* =========================================================
   EXPORT
========================================================= */

module.exports = {
    sendSellerPasswordResetLinkEmail,
    sendSellerPasswordResetOtpEmail,
};