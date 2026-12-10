const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
    }
});

function generatePoolEmailTemplate({ userName, notificationText, buttonText = "Start Here", buttonUrl }) {
    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Pool Notification</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f4f5; font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f4f4f5; padding: 20px 0;">
        <tr>
            <td align="center">
                <table role="presentation" width="600" border="0" cellspacing="0" cellpadding="0" style="background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.05);">
                    
                    <!-- Header Banner -->
                    <tr>
                        <td align="center" style="background-color: #0b0f19; padding: 24px 20px;">
                            <div style="color: #ffffff; font-weight: 800; font-size: 16px; letter-spacing: 0.5px; text-transform: uppercase;">
                                🏆 Pool Play 🏊‍♂️
                            </div>
                        </td>
                    </tr>

                    <!-- Body Content -->
                    <tr>
                        <td style="padding: 32px 30px; color: #1e293b; font-size: 15px; line-height: 1.6;">
                            <p style="margin: 0 0 16px 0; font-weight: 700; font-size: 16px;">
                                Hello ${userName || "Participant"}!
                            </p>
                            <p style="margin: 0 0 24px 0; color: #475569; white-space: pre-line;">
                                ${notificationText}
                            </p>

                            <!-- Call To Action Button -->
                            <table role="presentation" border="0" cellspacing="0" cellpadding="0" width="100%">
                                <tr>
                                    <td align="center" style="padding: 16px 0;">
                                        <a href="${buttonUrl || "https://pool-play.herokuapp.com/"}" target="_blank" style="background-color: #7dd3fc; color: #0f172a; padding: 12px 32px; border-radius: 6px; font-weight: 800; font-size: 14px; text-decoration: none; display: inline-block; box-shadow: 0 2px 4px rgba(0,0,0,0.08);">
                                            ${buttonText}
                                        </a>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td align="center" style="padding: 20px; background-color: #f8fafc; color: #94a3b8; font-size: 12px; border-top: 1px solid #e2e8f0;">
                            You are receiving this email because you are a participant in Pool Play sports pools.
                        </td>
                    </tr>

                </table>
            </td>
        </tr>
    </table>
</body>
</html>
    `;
}

const sendEmail = async (to, subject, message, userName = "Participant", actionUrl = "https://pool-play.herokuapp.com/") => {
    try {
        // Automatically append Google Analytics / GTM UTM tracking parameters
        const separator = actionUrl.includes("?") ? "&" : "?";
        const trackedUrl = `${actionUrl}${separator}utm_source=email&utm_medium=pool_reminder&utm_campaign=cta_click`;

        const htmlContent = generatePoolEmailTemplate({
            userName,
            notificationText: message,
            buttonText: "Go to Pool Play",
            buttonUrl: trackedUrl
        });

        const info = await transporter.sendMail({
            from: '"Pool Play" <no-reply@poolplay.com>',
            to,
            subject,
            html: htmlContent,
        });
        console.log("✅ Email sent successfully! Message ID:", info.messageId);
        return true;
    } catch (error) {
        console.error("❌ Mailer error details:", error);
        return false;
    }
};

async function sendPasswordResetEmail(to, resetUrl) {
    const safeResetUrl = resetUrl.replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
    })[character]);

    return transporter.sendMail({
        from: '"Pool Play" <no-reply@poolplay.com>',
        to,
        subject: "Reset your Pool Play password",
        text: `We received a request to reset your Pool Play password. Use this link within 20 minutes:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
        html: `<p>We received a request to reset your Pool Play password.</p>
            <p><a href="${safeResetUrl}">Reset your password</a></p>
            <p>This link expires in 20 minutes and can only be used once. If you did not request this, you can ignore this email.</p>`,
    });
}

module.exports = { sendEmail, sendPasswordResetEmail };