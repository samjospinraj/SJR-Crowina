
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
   PACKAGE
========================================================= */

const nodemailer =
    require("nodemailer");


/* =========================================================
   SMTP CONFIGURATION
========================================================= */

const SMTP_SERVICE =
    process.env.SMTP_SERVICE || "gmail";


const SMTP_HOST =
    process.env.SMTP_HOST || "smtp.gmail.com";


const SMTP_PORT =
    Number(process.env.SMTP_PORT) || 587;


const SMTP_SECURE =
    String(
        process.env.SMTP_SECURE || "false"
    ).toLowerCase() === "true";


const SMTP_USER =
    process.env.SMTP_USER;


const SMTP_PASS =
    process.env.SMTP_PASS;


/* =========================================================
   VALIDATE SMTP PORT
========================================================= */

if (
    Number.isNaN(SMTP_PORT) ||
    SMTP_PORT <= 0 ||
    SMTP_PORT > 65535
) {

    throw new Error(
        "❌ SMTP_PORT is invalid in .env"
    );

}


/* =========================================================
   CREATE SMTP TRANSPORTER
========================================================= */

const transporter =
    nodemailer.createTransport({

        /* =============================================
           SERVICE
           ---------------------------------------------
           Gmail is used by default.

           If SMTP_SERVICE is configured, Nodemailer
           will use that service.
        ============================================= */

        service:
            SMTP_SERVICE,


        /* =============================================
           HOST
        ============================================= */

        host:
            SMTP_HOST,


        /* =============================================
           PORT
           ---------------------------------------------
           Gmail:
             587 + secure false
             465 + secure true
        ============================================= */

        port:
            SMTP_PORT,


        /* =============================================
           SECURE
        ============================================= */

        secure:
            SMTP_SECURE,


        /* =============================================
           AUTHENTICATION
        ============================================= */

        auth: {

            user:
                SMTP_USER,

            pass:
                SMTP_PASS,

        },


        /* =============================================
           CONNECTION TIMEOUTS
        ============================================= */

        connectionTimeout:
            15000,

        greetingTimeout:
            15000,

        socketTimeout:
            30000,

    });


/* =========================================================
   VERIFY SMTP CONNECTION
========================================================= */

const verifyEmailConnection =
    async () => {

        /* =============================================
           CHECK SMTP USER
        ============================================= */

        if (!SMTP_USER) {

            throw new Error(
                "SMTP_USER is missing in .env"
            );

        }


        /* =============================================
           CHECK SMTP PASSWORD
        ============================================= */

        if (!SMTP_PASS) {

            throw new Error(
                "SMTP_PASS is missing in .env"
            );

        }


        try {

            /* =========================================
               VERIFY SMTP SERVER
            ========================================= */

            await transporter.verify();


            console.log(
                "✅ Nodemailer SMTP connected successfully."
            );


            console.log(
                `📧 SMTP User: ${SMTP_USER}`
            );


            console.log(
                `📡 SMTP Server: ${SMTP_HOST}:${SMTP_PORT}`
            );


            return true;

        } catch (error) {

            console.error("");

            console.error(
                "=============================================="
            );

            console.error(
                "❌ NODEMAILER SMTP CONNECTION FAILED"
            );

            console.error(
                "=============================================="
            );

            console.error(
                `📧 SMTP User: ${SMTP_USER}`
            );

            console.error(
                `📡 SMTP Server: ${SMTP_HOST}:${SMTP_PORT}`
            );

            console.error(
                "Reason:",
                error?.message || error
            );

            console.error(
                "=============================================="
            );

            console.error("");

            /* =========================================
               IMPORTANT
               -----------------------------------------
               Throw the error so server.js does NOT
               start when SMTP is broken.
            ========================================= */

            throw error;

        }

    };


/* =========================================================
   SEND EMAIL
========================================================= */

const sendEmail =
    async ({
        to,
        subject,
        text,
        html,
    }) => {

        /* =============================================
           VALIDATE RECIPIENT
        ============================================= */

        if (!to) {

            throw new Error(
                "Email recipient (to) is required."
            );

        }


        /* =============================================
           VALIDATE SUBJECT
        ============================================= */

        if (!subject) {

            throw new Error(
                "Email subject is required."
            );

        }


        /* =============================================
           EMAIL CONTENT
        ============================================= */

        const mailOptions = {

            from:
                SMTP_USER,

            to,

            subject,

            text:
                text || "",

            html:
                html || undefined,

        };


        try {

            const info =
                await transporter.sendMail(
                    mailOptions
                );


            console.log(
                `📧 Email sent successfully to ${to}`
            );


            console.log(
                `📨 Message ID: ${info.messageId}`
            );


            return info;

        } catch (error) {

            console.error(
                "❌ Email sending failed."
            );

            console.error(
                "Recipient:",
                to
            );

            console.error(
                "Reason:",
                error?.message || error
            );

            throw error;

        }

    };


/* =========================================================
   SEND OTP EMAIL
   ---------------------------------------------------------
   Generic helper for seller registration/login OTP.
========================================================= */

const sendOtpEmail =
    async ({
        to,
        otp,
        purpose = "verification",
        expiresInMinutes = 10,
    }) => {

        if (!to) {

            throw new Error(
                "OTP email recipient is required."
            );

        }


        if (!otp) {

            throw new Error(
                "OTP is required."
            );

        }


        const subject =
            purpose === "login"
                ? "SJR CROWNIA - Seller Login OTP"
                : "SJR CROWNIA - Seller Verification OTP";


        const text =
            [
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

    <meta
        name="viewport"
        content="width=device-width, initial-scale=1.0"
    >

    <title>SJR CROWNIA OTP</title>

</head>

<body>

    <div
        style="
            font-family: Arial, sans-serif;
            max-width: 600px;
            margin: 0 auto;
            padding: 30px;
            background: #f5f5f5;
        "
    >

        <div
            style="
                background: #ffffff;
                padding: 30px;
                border-radius: 10px;
                text-align: center;
            "
        >

            <h1>
                SJR CROWNIA
            </h1>

            <h2>
                Verification Code
            </h2>

            <p>
                Your one-time password is:
            </p>

            <div
                style="
                    font-size: 32px;
                    font-weight: bold;
                    letter-spacing: 8px;
                    margin: 25px 0;
                "
            >
                ${otp}
            </div>

            <p>
                This OTP will expire in
                <strong>
                    ${expiresInMinutes} minutes
                </strong>.
            </p>

            <p>
                Do not share this OTP with anyone.
            </p>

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
