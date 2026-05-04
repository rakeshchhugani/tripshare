import { Resend } from 'resend';
import { env } from '../config/env.js';

let resendClient = null;

function getClient() {
  if (!resendClient && env.resendApiKey) {
    resendClient = new Resend(env.resendApiKey);
  }
  return resendClient;
}

export async function sendPasswordResetEmail(toEmail, resetUrl) {
  const client = getClient();
  if (!client) {
    // No API key configured — log the link so dev can test manually
    console.log(`[email] RESEND_API_KEY not set. Reset link for ${toEmail}:\n${resetUrl}`);
    return;
  }
  await client.emails.send({
    from: env.emailFrom,
    to: toEmail,
    subject: 'Reset your Tripshare password',
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#0f172a;">Reset your password</h2>
        <p style="margin:0 0 24px;color:#475569;line-height:1.6;">
          We received a request to reset your Tripshare password.
          Click the button below — this link expires in <strong>1 hour</strong>.
        </p>
        <a href="${resetUrl}"
           style="display:inline-block;padding:14px 28px;background:#1269f3;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">
          Reset Password
        </a>
        <p style="margin:24px 0 0;color:#94a3b8;font-size:13px;line-height:1.5;">
          If you didn't request this, you can safely ignore this email.
          Your password will not change.
        </p>
      </div>
    `
  });
}
