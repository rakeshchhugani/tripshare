import { Resend } from 'resend';
import { env } from '../config/env.js';

let resendClient = null;

function getClient() {
  if (!resendClient && env.resendApiKey) {
    resendClient = new Resend(env.resendApiKey);
  }
  return resendClient;
}

export async function sendEmailVerificationEmail(toEmail, verifyUrl) {
  const client = getClient();
  if (!client) {
    console.log(`[email] RESEND_API_KEY not set. Verify link for ${toEmail}:\n${verifyUrl}`);
    return;
  }
  await client.emails.send({
    from: env.emailFrom,
    to: toEmail,
    subject: 'Verify your Tripshare email',
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#0f172a;">Verify your email</h2>
        <p style="margin:0 0 24px;color:#475569;line-height:1.6;">
          Thanks for joining Tripshare! Click below to verify your email address and unlock all features.
          This link expires in <strong>24 hours</strong>.
        </p>
        <a href="${verifyUrl}"
           style="display:inline-block;padding:14px 28px;background:#1269f3;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">
          Verify Email
        </a>
        <p style="margin:24px 0 0;color:#94a3b8;font-size:13px;line-height:1.5;">
          If you didn't create a Tripshare account, you can safely ignore this email.
        </p>
      </div>
    `
  });
}

export async function sendNewRequestEmail(toEmail, hostName, travelerName, tripTitle, tripUrl) {
  const client = getClient();
  if (!client) {
    console.log(`[email] New request notify → ${toEmail}: ${tripUrl}`);
    return;
  }
  await client.emails.send({
    from: env.emailFrom,
    to: toEmail,
    subject: `New join request for "${tripTitle}"`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#0f172a;">New join request</h2>
        <p style="margin:0 0 24px;color:#475569;line-height:1.6;">
          Hi ${hostName}, <strong>${travelerName}</strong> has requested to join your trip
          <strong>"${tripTitle}"</strong>. Review their request and approve or decline.
        </p>
        <a href="${tripUrl}"
           style="display:inline-block;padding:14px 28px;background:#1269f3;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">
          Review Request
        </a>
      </div>
    `
  });
}

export async function sendRequestStatusEmail(toEmail, travelerName, approved, tripTitle, tripUrl) {
  const client = getClient();
  if (!client) {
    console.log(`[email] Request ${approved ? 'approved' : 'rejected'} notify → ${toEmail}: ${tripUrl}`);
    return;
  }
  await client.emails.send({
    from: env.emailFrom,
    to: toEmail,
    subject: approved ? `You're in! Request approved for "${tripTitle}"` : `Request update for "${tripTitle}"`,
    html: approved ? `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#0b5f4b;">You're approved! 🎉</h2>
        <p style="margin:0 0 24px;color:#475569;line-height:1.6;">
          Hi ${travelerName}, great news — the host has approved your request to join
          <strong>"${tripTitle}"</strong>. Head to the trip page to access the group chat.
        </p>
        <a href="${tripUrl}"
           style="display:inline-block;padding:14px 28px;background:#1269f3;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">
          Open Trip
        </a>
      </div>
    ` : `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#0f172a;">Request not approved</h2>
        <p style="margin:0 0 24px;color:#475569;line-height:1.6;">
          Hi ${travelerName}, the host has reviewed your request for
          <strong>"${tripTitle}"</strong> and decided not to add you this time.
          Browse other trips and find your next adventure.
        </p>
        <a href="${env.appBaseUrl}/discover"
           style="display:inline-block;padding:14px 28px;background:#1269f3;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">
          Browse Trips
        </a>
      </div>
    `
  });
}

export async function sendTripCancelledEmail(toEmail, memberName, tripTitle, origin, destination, departureDate) {
  const client = getClient();
  if (!client) {
    console.log(`[email] Trip cancelled notify → ${toEmail}`);
    return;
  }
  await client.emails.send({
    from: env.emailFrom,
    to: toEmail,
    subject: `Trip cancelled: "${tripTitle}"`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#b24331;">Trip cancelled</h2>
        <p style="margin:0 0 24px;color:#475569;line-height:1.6;">
          Hi ${memberName}, unfortunately the host has cancelled the trip
          <strong>"${tripTitle}"</strong> (${origin} → ${destination}, ${departureDate}).
          Browse other trips to find an alternative.
        </p>
        <a href="${env.appBaseUrl}/discover"
           style="display:inline-block;padding:14px 28px;background:#1269f3;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">
          Browse Trips
        </a>
      </div>
    `
  });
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
