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

export async function sendHostNoShowEmail(toEmail, memberName, tripTitle, tripUrl) {
  const client = getClient();
  if (!client) {
    console.log(`[email] Host no-show notify → ${toEmail}: ${tripUrl}`);
    return;
  }
  await client.emails.send({
    from: env.emailFrom,
    to: toEmail,
    subject: `Host no-show confirmed: "${tripTitle}"`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#b24331;">Host no-show confirmed</h2>
        <p style="margin:0 0 24px;color:#475569;line-height:1.6;">
          Hi ${memberName}, participants confirmed that the host did not arrive for
          <strong>"${tripTitle}"</strong>. This trip has been marked as a verified host no-show.
        </p>
        <a href="${tripUrl}"
           style="display:inline-block;padding:14px 28px;background:#1269f3;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">
          View Trip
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

export async function sendWelcomeEmail(toEmail, name) {
  const client = getClient();
  if (!client) {
    console.log(`[email] RESEND_API_KEY not set. Welcome email skipped for ${toEmail}`);
    return;
  }
  await client.emails.send({
    from: env.emailFrom,
    to: toEmail,
    subject: 'Welcome to CoRoute! 🎉',
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#0f172a;">Welcome aboard, ${name}!</h2>
        <p style="margin:0 0 24px;color:#475569;line-height:1.6;">
          Thanks for joining CoRoute. Browse open trips, request to join one, or host your own —
          split costs, meet fellow travelers, and make the journey part of the trip.
        </p>
        <a href="${env.appBaseUrl}/discover"
           style="display:inline-block;padding:14px 28px;background:#1269f3;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">
          Browse Trips
        </a>
      </div>
    `
  });
}

export async function sendPasswordChangedEmail(toEmail, name) {
  const client = getClient();
  if (!client) {
    console.log(`[email] RESEND_API_KEY not set. Password-changed notice skipped for ${toEmail}`);
    return;
  }
  await client.emails.send({
    from: env.emailFrom,
    to: toEmail,
    subject: 'Your CoRoute password was changed',
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#0f172a;">Password changed</h2>
        <p style="margin:0 0 24px;color:#475569;line-height:1.6;">
          Hi ${name}, this confirms your CoRoute password was just changed.
          If this was you, no action is needed.
        </p>
        <p style="margin:0;color:#b24331;font-size:13px;line-height:1.6;">
          If you didn't make this change, please reset your password immediately and contact support.
        </p>
      </div>
    `
  });
}

export async function sendTripUpdatedEmail(toEmail, name, tripTitle, changedFieldsText, tripUrl) {
  const client = getClient();
  if (!client) {
    console.log(`[email] RESEND_API_KEY not set. Trip-updated notice skipped for ${toEmail}`);
    return;
  }
  await client.emails.send({
    from: env.emailFrom,
    to: toEmail,
    subject: `"${tripTitle}" was updated`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#0f172a;">⚠️ Trip details updated</h2>
        <p style="margin:0 0 24px;color:#475569;line-height:1.6;">
          Hi ${name}, the host updated <strong>${changedFieldsText}</strong> for
          <strong>"${tripTitle}"</strong>. Please review the changes.
        </p>
        <a href="${tripUrl}"
           style="display:inline-block;padding:14px 28px;background:#1269f3;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">
          View Trip
        </a>
      </div>
    `
  });
}

export async function sendReviewRequestEmail(toEmail, name, tripTitle, tripUrl) {
  const client = getClient();
  if (!client) {
    console.log(`[email] RESEND_API_KEY not set. Review-request notice skipped for ${toEmail}`);
    return;
  }
  await client.emails.send({
    from: env.emailFrom,
    to: toEmail,
    subject: `How was "${tripTitle}"?`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#0f172a;">✅ Trip complete — leave a review</h2>
        <p style="margin:0 0 24px;color:#475569;line-height:1.6;">
          Hi ${name}, hope <strong>"${tripTitle}"</strong> was a great trip!
          Take a minute to rate your host and fellow travelers — it helps keep CoRoute trustworthy for everyone.
        </p>
        <a href="${tripUrl}"
           style="display:inline-block;padding:14px 28px;background:#1269f3;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">
          Leave a Review
        </a>
      </div>
    `
  });
}

export async function sendTripReminderEmail(toEmail, name, tripTitle, origin, destination, departureDateStr, departureTimeStr, meetingPoint, tripUrl) {
  const client = getClient();
  if (!client) {
    console.log(`[email] RESEND_API_KEY not set. Reminder skipped for ${toEmail}`);
    return;
  }
  await client.emails.send({
    from: env.emailFrom,
    to: toEmail,
    subject: `Reminder: "${tripTitle}" departs tomorrow`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#0f172a;">🚗 Your trip is tomorrow!</h2>
        <p style="margin:0 0 16px;color:#475569;line-height:1.6;">
          Hi ${name}, just a reminder that <strong>"${tripTitle}"</strong> (${origin} → ${destination})
          departs <strong>${departureDateStr} at ${departureTimeStr}</strong>.
        </p>
        <p style="margin:0 0 24px;color:#475569;line-height:1.6;">
          Meeting point: <strong>${meetingPoint || 'Check the trip page'}</strong>
        </p>
        <a href="${tripUrl}"
           style="display:inline-block;padding:14px 28px;background:#1269f3;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">
          View Trip Details
        </a>
      </div>
    `
  });
}

export async function sendReportAlertEmail(adminEmail, report) {
  const client = getClient();
  if (!client) {
    console.log(`[email] RESEND_API_KEY not set. Report alert skipped (report #${report.id})`);
    return;
  }
  await client.emails.send({
    from: env.emailFrom,
    to: adminEmail,
    subject: `New report: ${report.reason}${report.severity === 'critical' ? ' [URGENT]' : ''}`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#0f172a;">🚩 New report filed</h2>
        <p style="margin:0 0 8px;color:#475569;line-height:1.6;"><strong>Reporter:</strong> ${report.reporterName}</p>
        <p style="margin:0 0 8px;color:#475569;line-height:1.6;"><strong>Reported user:</strong> ${report.reportedName || '(none — general/SOS report)'}</p>
        <p style="margin:0 0 8px;color:#475569;line-height:1.6;"><strong>Reason:</strong> ${report.reason}</p>
        ${report.tripId ? `<p style="margin:0 0 8px;color:#475569;line-height:1.6;"><strong>Trip:</strong> #${report.tripId}</p>` : ''}
        ${report.details ? `<p style="margin:16px 0 0;color:#475569;line-height:1.6;white-space:pre-wrap;">${report.details}</p>` : ''}
      </div>
    `
  });
}

export async function sendImageReviewSubmittedEmail(adminEmail, review) {
  const client = getClient();
  const reviewUrl = `${env.appBaseUrl}/admin/reviews`;
  if (!client) {
    console.log(`[email] RESEND_API_KEY not set. Image review alert skipped (review #${review.id})`);
    return;
  }
  await client.emails.send({
    from: env.emailFrom,
    to: adminEmail,
    subject: `New ${review.type} photo awaiting review`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#0f172a;">📷 New photo submitted for review</h2>
        <p style="margin:0 0 8px;color:#475569;line-height:1.6;"><strong>Type:</strong> ${review.type}</p>
        <p style="margin:0 0 8px;color:#475569;line-height:1.6;"><strong>Submitted by:</strong> ${review.submittedByName}</p>
        <a href="${reviewUrl}"
           style="display:inline-block;margin-top:16px;padding:14px 28px;background:#1269f3;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">
          Review Now
        </a>
      </div>
    `
  });
}

export async function sendImageReviewDecisionEmail(toEmail, name, type, approved, reason) {
  const client = getClient();
  if (!client) {
    console.log(`[email] RESEND_API_KEY not set. Image review decision skipped for ${toEmail}`);
    return;
  }
  const label = type === 'avatar' ? 'profile photo' : 'trip photo';
  await client.emails.send({
    from: env.emailFrom,
    to: toEmail,
    subject: approved ? `Your ${label} was approved` : `Your ${label} wasn't approved`,
    html: approved ? `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#0b5f4b;">Your ${label} is live ✅</h2>
        <p style="margin:0 0 24px;color:#475569;line-height:1.6;">Hi ${name}, your new ${label} passed review and is now visible to other travelers.</p>
      </div>
    ` : `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#0f172a;">Your ${label} wasn't approved</h2>
        <p style="margin:0 0 16px;color:#475569;line-height:1.6;">Hi ${name}, we weren't able to approve the ${label} you submitted.${reason ? ` Reason: <strong>${reason}</strong>.` : ''}</p>
        <p style="margin:0;color:#475569;line-height:1.6;">Feel free to try uploading a different photo.</p>
      </div>
    `
  });
}

export async function sendSosAlertEmail(adminEmail, sos) {
  const client = getClient();
  if (!client) {
    console.log(`[email] RESEND_API_KEY not set. SOS alert skipped (event #${sos.id})`);
    return;
  }
  const mapsLink = sos.latitude && sos.longitude
    ? `https://maps.google.com/?q=${sos.latitude},${sos.longitude}`
    : null;
  await client.emails.send({
    from: env.emailFrom,
    to: adminEmail,
    subject: `🆘 SOS triggered by ${sos.userName}`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 16px;color:#b91c1c;">🆘 SOS triggered</h2>
        <p style="margin:0 0 8px;color:#475569;line-height:1.6;"><strong>User:</strong> ${sos.userName} ${sos.userPhone ? `(${sos.userPhone})` : ''}</p>
        <p style="margin:0 0 8px;color:#475569;line-height:1.6;"><strong>Trip:</strong> "${sos.tripTitle}" (${sos.origin} → ${sos.destination})</p>
        ${mapsLink ? `<a href="${mapsLink}" style="display:inline-block;margin-top:16px;padding:14px 28px;background:#b91c1c;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;font-size:15px;">View Location</a>` : '<p style="margin:16px 0 0;color:#94a3b8;font-size:13px;">No location shared.</p>'}
      </div>
    `
  });
}
