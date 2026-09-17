const nodemailer = require("nodemailer");


/* =========================================================
   SMTP CONFIG
========================================================= */

const SMTP_USER =
    String(
        process.env.SMTP_USER || ""
    ).trim();

const SMTP_PASS =
    String(
        process.env.SMTP_PASS || ""
    ).trim();

const SMTP_HOST =
    String(
        process.env.SMTP_HOST ||
        "smtp.gmail.com"
    ).trim();

const SMTP_PORT =
    Number(
        process.env.SMTP_PORT || 587
    );

const SMTP_SECURE =
    String(
        process.env.SMTP_SECURE || "false"
    ).toLowerCase() === "true";


/* =========================================================
   TRANSPORTER
========================================================= */

const transporter =
    nodemailer.createTransport({

        host:
            SMTP_HOST,

        port:
            SMTP_PORT,

        secure:
            SMTP_SECURE,

        auth: {

            user:
                SMTP_USER,

            pass:
                SMTP_PASS,

        },

    });


/* =========================================================
   VALIDATE EMAIL
========================================================= */

const validateEmail = (
    email
) => {

    const normalizedEmail =
        String(
            email || ""
        )
            .trim()
            .toLowerCase();


    if (!normalizedEmail) {

        throw new Error(
            "Seller email is required."
        );

    }


    const emailRegex =
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/;


    if (
        !emailRegex.test(
            normalizedEmail
        )
    ) {

        throw new Error(
            "Invalid seller email address."
        );

    }


    return normalizedEmail;

};


/* =========================================================
   VERIFY SMTP
========================================================= */

const verifyEmailConnection =
    async () => {

        if (
            !SMTP_USER ||
            !SMTP_PASS
        ) {

            console.warn(
                "⚠️ SMTP credentials are missing."
            );

            return false;

        }


        try {

            await transporter.verify();

            console.log(
                "✅ Seller SMTP connection successful."
            );

            return true;

        } catch (error) {

            console.error(
                "❌ Seller SMTP connection failed:",
                error.message
            );

            return false;

        }

    };


/* =========================================================
   SEND SELLER LOGIN OTP
========================================================= */

const sendSellerLoginOtpEmail =
    async ({
        email,
        firstName,
        otp,
        expiresInMinutes = 10,
    }) => {

        const normalizedEmail =
            validateEmail(
                email
            );


        const normalizedOtp =
            String(
                otp || ""
            ).trim();


        if (
            !/^\d{6}$/.test(
                normalizedOtp
            )
        ) {

            throw new Error(
                "Login OTP must contain exactly 6 digits."
            );

        }


        if (
            !SMTP_USER ||
            !SMTP_PASS
        ) {

            throw new Error(
                "Email service is not configured."
            );

        }


        const safeFirstName =
            String(
                firstName || "Seller"
            )
                .trim()
                .replace(
                    /[<>]/g,
                    ""
                ) ||
            "Seller";


        const safeExpiry =
            Number(
                expiresInMinutes
            ) > 0
                ? Number(
                    expiresInMinutes
                )
                : 10;


        const fromName =
            String(
                process.env.SMTP_FROM_NAME ||
                "SJR CROWNIA"
            ).trim();


        const fromAddress =
            process.env.SMTP_FROM
                ? String(
                    process.env.SMTP_FROM
                ).trim()
                : `"${fromName}" <${SMTP_USER}>`;


        const subject =
            "SJR CROWNIA - Seller Login OTP";


        const text = `
Hello ${safeFirstName},

A login attempt was made on your SJR CROWNIA seller account.

Your login verification OTP is:

${normalizedOtp}

This OTP will expire in ${safeExpiry} minutes.

Please do not share this OTP with anyone.

If you did not attempt this login,
please secure your account immediately.

Regards,
SJR CROWNIA
Seller Support
`;


        const html = `
<!DOCTYPE html>

<html lang="en">

<head>

<meta charset="UTF-8">

<meta
    name="viewport"
    content="width=device-width, initial-scale=1.0"
>

<title>SJR CROWNIA Seller Login OTP</title>

</head>

<body
style="
margin:0;
padding:0;
background:#f5f5f5;
font-family:Arial,Helvetica,sans-serif;
"
>

<table
width="100%"
cellpadding="0"
cellspacing="0"
border="0"
style="
padding:30px 10px;
background:#f5f5f5;
"
>

<tr>

<td align="center">

<table
width="100%"
cellpadding="0"
cellspacing="0"
border="0"
style="
max-width:600px;
background:#ffffff;
border-radius:12px;
overflow:hidden;
"
>

<tr>

<td
style="
background:#071d49;
padding:28px 20px;
text-align:center;
"
>

<h1
style="
margin:0;
color:#d4af37;
font-size:28px;
"
>
SJR CROWNIA
</h1>

<p
style="
margin:8px 0 0;
color:#ffffff;
font-size:14px;
"
>
Seller Login Verification
</p>

</td>

</tr>


<tr>

<td
style="
padding:35px 30px;
color:#17233c;
"
>

<h2
style="
margin:0 0 18px;
color:#071d49;
"
>
Hello ${safeFirstName},
</h2>


<p
style="
font-size:16px;
line-height:1.6;
"
>
A login attempt was made on your
<strong>SJR CROWNIA</strong> seller account.
</p>


<p
style="
font-size:16px;
line-height:1.6;
"
>
Use the following OTP to complete your login:
</p>


<table
width="100%"
cellpadding="0"
cellspacing="0"
border="0"
>

<tr>

<td
align="center"
style="
padding:20px;
background:#f8f6ef;
border:2px dashed #d4af37;
border-radius:10px;
"
>

<div
style="
font-size:36px;
font-weight:bold;
letter-spacing:8px;
color:#071d49;
"
>
${normalizedOtp}
</div>

</td>

</tr>

</table>


<p
style="
margin-top:22px;
font-size:14px;
color:#666666;
"
>
⏱ This OTP expires in
<strong>${safeExpiry} minutes</strong>.
</p>


<p
style="
font-size:14px;
color:#666666;
"
>
🔐 Never share this OTP with anyone.
</p>


<p
style="
font-size:14px;
color:#666666;
"
>
If you did not attempt this login,
please secure your account immediately.
</p>

</td>

</tr>


<tr>

<td
style="
background:#f8f6ef;
padding:20px;
text-align:center;
color:#666666;
font-size:13px;
"
>

© ${new Date().getFullYear()} SJR CROWNIA

<br>

Seller Support

</td>

</tr>

</table>

</td>

</tr>

</table>

</body>

</html>
`;


        try {

            const info =
                await transporter.sendMail({

                    from:
                        fromAddress,

                    to:
                        normalizedEmail,

                    subject,

                    text,

                    html,

                });


            console.log(
                `✅ Seller login OTP sent to ${normalizedEmail}`
            );


            return {

                success: true,

                messageId:
                    info.messageId,

                email:
                    normalizedEmail,

            };

        } catch (error) {

            console.error(
                "❌ Seller login OTP email failed:",
                error.message
            );


            throw new Error(
                "Unable to send seller login OTP email."
            );

        }

    };


/* =========================================================
   SEND REGISTRATION OTP
========================================================= */

const sendSellerEmailOtp =
    async ({
        email,
        firstName,
        otp,
        expiresInMinutes = 10,
    }) => {

        const normalizedEmail =
            validateEmail(
                email
            );


        const normalizedOtp =
            String(
                otp || ""
            ).trim();


        if (
            !/^\d{6}$/.test(
                normalizedOtp
            )
        ) {

            throw new Error(
                "OTP must contain exactly 6 digits."
            );

        }


        if (
            !SMTP_USER ||
            !SMTP_PASS
        ) {

            throw new Error(
                "Email service is not configured."
            );

        }


        const safeFirstName =
            String(
                firstName || "Seller"
            )
                .trim()
                .replace(
                    /[<>]/g,
                    ""
                ) ||
            "Seller";


        const subject =
            "SJR CROWNIA - Seller Registration OTP";


        const text = `
Hello ${safeFirstName},

Welcome to SJR CROWNIA.

Your seller registration verification OTP is:

${normalizedOtp}

This OTP will expire in ${expiresInMinutes} minutes.

Please do not share this OTP with anyone.

Regards,
SJR CROWNIA
Seller Support
`;


        const html = `
<!DOCTYPE html>

<html>

<body
style="
font-family:Arial;
background:#f5f5f5;
padding:30px;
"
>

<div
style="
max-width:600px;
margin:auto;
background:white;
padding:30px;
border-radius:12px;
"
>

<h1
style="
color:#071d49;
"
>
SJR CROWNIA
</h1>

<h2>
Hello ${safeFirstName},
</h2>

<p>
Thank you for registering as a seller.
</p>

<p>
Your registration OTP is:
</p>

<div
style="
font-size:36px;
font-weight:bold;
letter-spacing:8px;
padding:20px;
background:#f8f6ef;
border:2px dashed #d4af37;
text-align:center;
"
>
${normalizedOtp}
</div>

<p>
This OTP expires in
<strong>${expiresInMinutes} minutes</strong>.
</p>

<p>
Never share this OTP with anyone.
</p>

<p>
Regards,<br>
SJR CROWNIA Seller Support
</p>

</div>

</body>

</html>
`;


        const fromName =
            String(
                process.env.SMTP_FROM_NAME ||
                "SJR CROWNIA"
            ).trim();


        const fromAddress =
            process.env.SMTP_FROM
                ? String(
                    process.env.SMTP_FROM
                ).trim()
                : `"${fromName}" <${SMTP_USER}>`;


        try {

            const info =
                await transporter.sendMail({

                    from:
                        fromAddress,

                    to:
                        normalizedEmail,

                    subject,

                    text,

                    html,

                });


            console.log(
                `✅ Seller registration OTP sent to ${normalizedEmail}`
            );


            return {

                success: true,

                messageId:
                    info.messageId,

                email:
                    normalizedEmail,

            };

        } catch (error) {

            console.error(
                "❌ Seller registration OTP email failed:",
                error.message
            );


            throw new Error(
                "Unable to send seller registration OTP email."
            );

        }

    };


/* =========================================================
   EXPORT
========================================================= */

module.exports = {

    sendSellerEmailOtp,

    sendSellerLoginOtpEmail,

    verifyEmailConnection,

};