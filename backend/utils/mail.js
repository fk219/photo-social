const { resetTtlMinutes } = require("./recovery");

const escapeHtml = (value) =>
    String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

const frontendUrl = () => {
    const configured = (process.env.FRONTEND_URL || "").trim().replace(/\/$/, "");
    if (configured) return configured;

    return process.env.NODE_ENV === "production"
        ? "https://photosocial.furqankhan.dev"
        : "http://localhost:5173";
};

const isMailConfigured = () =>
    process.env.MAIL_MODE === "resend" && Boolean(process.env.RESEND_API_KEY);

/**
 * Development and tests log the link instead of sending it. Production fails
 * closed so the API never claims a recovery link was delivered when no mail
 * transport exists.
 */
const assertMailConfigured = () => {
    if (process.env.NODE_ENV !== "production" || isMailConfigured()) return;

    const error = new Error(
        "Email delivery is not configured on this deployment. Set MAIL_MODE=resend and RESEND_API_KEY."
    );
    error.statusCode = 503;
    error.code = "MAIL_NOT_CONFIGURED";
    throw error;
};

const send = async ({ to, subject, text, html }) => {
    if (!isMailConfigured()) {
        process.stdout.write(`[mail:log] to=${to} subject="${subject}"\n${text}\n`);
        return { delivered: false, mode: "log" };
    }

    const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            from: process.env.EMAIL_FROM || "no-reply@furqankhan.dev",
            to: [to],
            subject,
            text,
            ...(html ? { html } : {}),
        }),
    });

    if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`Resend failed (${response.status}): ${detail.slice(0, 200)}`);
    }

    return { delivered: true, mode: "resend" };
};

const shell = (title, body) => `<!doctype html>
<html>
  <body style="margin:0;background:#f4f0e8;color:#171512;font-family:Georgia,serif">
    <div style="max-width:560px;margin:0 auto;padding:36px 24px">
      <p style="font:11px/1.4 ui-monospace,monospace;letter-spacing:.16em;text-transform:uppercase;color:#c8442f">PhotoSocial / contact sheet</p>
      <h1 style="font-size:36px;font-weight:400;line-height:1.05;margin:18px 0">${title}</h1>
      <div style="font:15px/1.7 Georgia,serif;color:#3b352d">${body}</div>
      <p style="margin-top:32px;font:10px/1.5 ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;color:#8a8277">If you did not request this, you can ignore the message.</p>
    </div>
  </body>
</html>`;

const sendPasswordResetEmail = async ({ to, name, username, token }) => {
    const link = `${frontendUrl()}/reset-password?token=${encodeURIComponent(token)}`;
    const greeting = escapeHtml(name || username || "there");

    return send({
        to,
        subject: "Reset your PhotoSocial password",
        text: `Hello ${name || username || "there"},\n\nChoose a new password for @${username}:\n${link}\n\nThe link expires in ${resetTtlMinutes()} minutes and works once.`,
        html: shell(
            "A new key for the contact sheet.",
            `<p>Hello ${greeting},</p>
       <p>Choose a new password for <strong>@${escapeHtml(username)}</strong>.</p>
       <p><a href="${link}" style="display:inline-block;background:#171512;color:#f4f0e8;padding:12px 20px;text-decoration:none">Reset password</a></p>
       <p style="word-break:break-all;font-size:12px;color:#8a8277">${escapeHtml(link)}</p>`
        ),
    });
};

module.exports = {
    assertMailConfigured,
    isMailConfigured,
    sendPasswordResetEmail,
};
