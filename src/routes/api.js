import { Router } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';
import { sendEmailVerificationEmail, sendPasswordResetEmail, sendNewRequestEmail, sendRequestStatusEmail, sendTripCancelledEmail, sendWelcomeEmail, sendPasswordChangedEmail, sendTripUpdatedEmail, sendReviewRequestEmail, sendTripReminderEmail, sendReportAlertEmail, sendSosAlertEmail, sendImageReviewSubmittedEmail, sendImageReviewDecisionEmail, sendHostNoShowEmail } from '../utils/email.js';
import { sendPushToTokens } from '../utils/push.js';
import { OAuth2Client } from 'google-auth-library';
import { sendPhoneOtp, verifyPhoneOtp } from '../utils/sms.js';
import { env } from '../config/env.js';
import { isValidEmail, isStrongPassword, isValidPhone, isNonEmptyString, isPositiveNumber, validateTripPayload, genderPreferenceError, EXPENSE_TYPES } from '../utils/validation.js';
import { parseIstTimestamp } from '../utils/dates.js';
import { tripSlug } from '../utils/trip-slug.js';

const UPLOADS_DIR = path.join(process.cwd(), 'uploads');
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      cb(new Error('Only JPEG, PNG, or WebP images are allowed'));
      return;
    }
    cb(null, true);
  }
});

async function saveResizedImage(buffer, subdir, idPrefix) {
  const filename = `${idPrefix}-${Date.now()}.webp`;
  const dir = path.join(UPLOADS_DIR, subdir);
  await fs.mkdir(dir, { recursive: true });
  await sharp(buffer).rotate().resize(400, 400, { fit: 'cover' }).webp({ quality: 85 }).toFile(path.join(dir, filename));
  return `/uploads/${subdir}/${filename}`;
}

async function deleteUploadedFile(relativeUrl) {
  if (!relativeUrl || !relativeUrl.startsWith('/uploads/')) return;
  try {
    await fs.unlink(path.join(UPLOADS_DIR, relativeUrl.replace('/uploads/', '')));
  } catch {
    // best-effort cleanup, ignore if already gone
  }
}

async function pushToUsers(service, userIds, title, body, data = {}) {
  if (!userIds?.length) return;
  const tokens = await service.getFcmTokensForUsers(userIds);
  if (!tokens.length) return;
  const unregistered = await sendPushToTokens(tokens, title, body, data);
  if (unregistered.length) {
    console.log(`[push] removing ${unregistered.length} stale token(s)`);
    service.deleteFcmTokens(unregistered).catch(() => {});
  }
}

function computeEqualShares(amount, participantIds) {
  const amountPaise = Math.round(amount * 100);
  const n = participantIds.length;
  const basePaise = Math.floor(amountPaise / n);
  const remainderPaise = amountPaise - basePaise * n;
  return participantIds.map((userId, idx) => ({
    userId,
    amount: (basePaise + (idx < remainderPaise ? 1 : 0)) / 100
  }));
}

function getBearerToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

export function createApiRouter(service, sessions, trackingService, bookingFees) {
  const router = Router();
  const googleOAuthClient = new OAuth2Client();

  // SSE registry: tripId (string) → Set of active response objects
  const tripSseClients = new Map();
  // SSE registry: conversationId (string) → Set of active response objects
  const conversationSseClients = new Map();
  // SSE registry: userId (string) → Set of active response objects, for the live notification bell
  const notificationSseClients = new Map();
  // SSE registry: tripId (string) → Set of active response objects, for live expense/balance updates
  const expenseSseClients = new Map();
  // SSE registry: tripId (string) → Set of active response objects, for live GPS tracking updates.
  // Each response also carries `res.locals.userId` (set at connect time) so TRAVELER_LOCATION
  // events can be filtered to the host's own connection(s) instead of fanned out to everyone.
  const trackingSseClients = new Map();

  function broadcastExpenseUpdate(tripId) {
    const clients = expenseSseClients.get(String(tripId));
    if (clients?.size) {
      const payload = `data: ${JSON.stringify({ type: 'expenses_changed' })}\n\n`;
      clients.forEach((client) => client.write(payload));
    }
  }

  function broadcastTracking(tripId, type, data, { hostOnlyUserId = null } = {}) {
    const clients = trackingSseClients.get(String(tripId));
    if (!clients?.size) return;
    const payload = `data: ${JSON.stringify({ type, ...data })}\n\n`;
    clients.forEach((client) => {
      if (hostOnlyUserId !== null && Number(client.locals.userId) !== Number(hostOnlyUserId)) return;
      client.write(payload);
    });
  }

  async function notifyUser(userId, type, title, body, tripId = null, conversationId = null) {
    const id = await service.createNotification(userId, type, title, body, tripId, conversationId);
    const clients = notificationSseClients.get(String(userId));
    if (clients?.size) {
      const payload = `data: ${JSON.stringify({ id, type, title, body, tripId, conversationId, readAt: null, createdAt: new Date().toISOString() })}\n\n`;
      clients.forEach((client) => client.write(payload));
    }
  }

  // Shared by the manual "Mark as Completed" action and the auto-complete sweep, so both
  // paths notify participants identically. `actingUserId` is excluded from notifications
  // (there's no acting user for the automated sweep, so it defaults to null = notify everyone).
  async function notifyTripCompleted(trip, actingUserId = null) {
    const ids = await service.getTripParticipantUserIds(trip.id);
    const others = ids.filter((id) => Number(id) !== Number(actingUserId));
    if (others.length) {
      await pushToUsers(service, others, 'Trip completed', `"${trip.title}" is complete. Leave a review!`, { tripId: trip.id })
        .catch((err) => console.error('[push] trip complete notify failed:', err?.message ?? err));
      others.forEach(uid => notifyUser(uid, 'trip_completed', '✅ Trip complete!', `"${trip.title}" is complete. Leave a review for your crew!`, trip.id).catch(() => {}));
    }
    const contacts = await service.getTripParticipantContacts(trip.id);
    const tripUrl = `${env.appBaseUrl}/trips/${trip.id}`;
    for (const contact of contacts) {
      if (Number(contact.id) === Number(actingUserId)) continue;
      sendReviewRequestEmail(contact.email, contact.name, trip.title, tripUrl)
        .catch((err) => console.error('[email] sendReviewRequestEmail failed:', err?.message ?? err));
    }
  }

  async function requireAuth(req, res, next) {
    try {
      const token = getBearerToken(req);
      const session = await sessions.resolve(token);
      if (!session) {
        res.status(401).json({ message: 'Authentication required' });
        return;
      }
      req.auth = session;
      req.token = token;
      next();
    } catch (err) {
      next(err);
    }
  }

  async function peekAuth(req, _res, next) {
    try {
      const token = getBearerToken(req);
      const session = token ? await sessions.resolve(token) : null;
      if (session) req.auth = session;
      next();
    } catch (err) {
      next(err);
    }
  }

  function requireAdmin(req, res, next) {
    if (!env.adminUserId || req.auth.userId !== env.adminUserId) {
      res.status(403).json({ message: 'Admin access required' });
      return;
    }
    next();
  }

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  router.get('/landing', async (_req, res, next) => {
    try {
      res.json(await service.getLandingData());
    } catch (error) {
      next(error);
    }
  });

  router.get('/hosts', async (_req, res, next) => {
    try {
      res.json(await service.getHostsDirectory());
    } catch (error) {
      next(error);
    }
  });

  router.get('/sitemap.xml', async (req, res, next) => {
    try {
      const trips = await service.getTrips();
      const escapeXml = (s) => String(s).replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&apos;', '"': '&quot;' }[c]));
      const staticUrls = ['', 'discover', 'help', 'hosts'];
      const tripUrls = trips
        .filter((t) => t.status === 'open')
        .map((t) => {
          const lastmod = t.updatedAt ? `<lastmod>${new Date(t.updatedAt).toISOString().slice(0, 10)}</lastmod>` : '';
          return `  <url><loc>${escapeXml(`${env.appBaseUrl}/trips/${tripSlug(t.origin, t.destination, t.id)}`)}</loc>${lastmod}<changefreq>daily</changefreq></url>`;
        });
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
        + staticUrls.map((p) => `  <url><loc>${escapeXml(`${env.appBaseUrl}/${p}`)}</loc><changefreq>weekly</changefreq></url>`).join('\n') + '\n'
        + tripUrls.join('\n') + '\n'
        + `</urlset>`;
      res.set('Content-Type', 'application/xml').send(xml);
    } catch (error) {
      next(error);
    }
  });

  router.get('/trips', peekAuth, async (req, res, next) => {
    try {
      const trips = await service.getTrips();
      if (!req.auth) { res.json(trips); return; }
      const blockedIds = new Set((await service.getBlockPairIds(req.auth.userId)).map(Number));
      const visible = blockedIds.size ? trips.filter((t) => !blockedIds.has(Number(t.hostId))) : trips;
      const myRequestStatusByTrip = await service.getUserRequestStatusMap(req.auth.userId);
      res.json(visible.map((t) => ({ ...t, myRequestStatus: myRequestStatusByTrip[t.id] ?? null })));
    } catch (error) {
      next(error);
    }
  });

  router.post('/trips', requireAuth, async (req, res, next) => {
    try {
      const isDraft = req.body.status === 'draft';
      const validationError = validateTripPayload(req.body, { partial: isDraft });
      if (validationError) {
        res.status(400).json({ message: validationError });
        return;
      }
      const host = await service.getCurrentUser(req.auth.userId);
      const genderError = genderPreferenceError(req.body.genderPreference, host?.gender, 'host');
      if (genderError) {
        res.status(403).json({ message: genderError });
        return;
      }
      res.status(201).json(await service.createTrip({ ...req.body, hostUserId: req.auth.userId }));
    } catch (error) {
      next(error);
    }
  });

  router.get('/trips/:tripId', async (req, res, next) => {
    try {
      // Release lapsed booking-fee holds here too, so seat counts are right even if cron hasn't run.
      await expireOverdueBookingHolds(req.params.tripId);
      const trip = await service.getTripDetail(req.params.tripId);
      if (!trip) {
        res.status(404).json({ message: 'Trip not found' });
        return;
      }
      const pendingImage = await service.getPendingImageReviewForTarget('trip', trip.id);
      res.json({ ...trip, pendingImageUrl: pendingImage?.imageUrl || null });
    } catch (error) {
      next(error);
    }
  });

  router.post('/trips/:tripId/image', requireAuth, (req, res, next) => {
    upload.single('image')(req, res, async (err) => {
      if (err) {
        res.status(400).json({ message: err.message });
        return;
      }
      try {
        const trip = await service.getTripById(req.params.tripId);
        if (!trip) {
          res.status(404).json({ message: 'Trip not found' });
          return;
        }
        if (trip.host.id !== req.auth.userId) {
          res.status(403).json({ message: 'Only the host can update this trip\'s photo' });
          return;
        }
        if (!req.file) {
          res.status(400).json({ message: 'No image file provided' });
          return;
        }
        let imageUrl;
        try {
          imageUrl = await saveResizedImage(req.file.buffer, 'trips', trip.id);
        } catch (err) {
          console.error('[upload] trip image saveResizedImage failed:', err);
          if (err?.code) {
            res.status(500).json({ message: 'Failed to save the image. Please try again shortly.' });
          } else {
            res.status(400).json({ message: 'That file could not be processed as an image' });
          }
          return;
        }
        const reviewId = await service.createImageReview({
          type: 'trip',
          targetId: trip.id,
          submittedByUserId: req.auth.userId,
          imageUrl
        });
        res.json({ pendingImageUrl: imageUrl });
        if (env.adminEmail) {
          sendImageReviewSubmittedEmail(env.adminEmail, { id: reviewId, type: 'trip', submittedByName: trip.host.name })
            .catch((e) => console.error('[email] sendImageReviewSubmittedEmail failed:', e?.message ?? e));
        }
      } catch (error) {
        next(error);
      }
    });
  });

  router.get('/trips/:tripId/requests', async (req, res, next) => {
    try {
      res.json(await service.getTripRequests(req.params.tripId));
    } catch (error) {
      next(error);
    }
  });

  router.post('/trips/:tripId/requests', requireAuth, async (req, res, next) => {
    try {
      if (!isNonEmptyString(req.body.intro, 2000) || !isNonEmptyString(req.body.pickupPreference, 180)) {
        res.status(400).json({ message: 'An intro and pickup preference are required (pickup preference must be 180 characters or fewer).' });
        return;
      }
      const trip = await service.getTripById(req.params.tripId);
      if (!trip) {
        res.status(404).json({ message: 'Trip not found.' });
        return;
      }
      if (Number(trip.host.id) === Number(req.auth.userId)) {
        res.status(400).json({ message: 'You cannot request to join your own trip.' });
        return;
      }
      if (trip.status !== 'open') {
        res.status(400).json({ message: 'This trip is not currently open for requests.' });
        return;
      }
      if (trip.seatsLeft <= 0) {
        res.status(400).json({ message: 'This trip is fully booked.' });
        return;
      }
      const traveler = await service.getCurrentUser(req.auth.userId);
      const genderError = genderPreferenceError(trip.genderPreference, traveler?.gender, 'traveler');
      if (genderError) {
        res.status(403).json({ message: genderError });
        return;
      }
      const hostContact = await service.getTripHostContact(req.params.tripId);
      if (hostContact && await service.isBlockedEitherWay(req.auth.userId, hostContact.hostUserId)) {
        res.status(403).json({ message: 'Unable to request this trip.' });
        return;
      }
      const request = await service.createJoinRequest(req.params.tripId, { ...req.body, travelerId: req.auth.userId });
      res.status(201).json(request);
      // Notify host (non-blocking)
      Promise.resolve(hostContact).then((contact) => {
        if (contact) {
          const tripUrl = `${env.appBaseUrl}/trips/${req.params.tripId}/requests`;
          console.log(`[email] Sending new request notify to ${contact.hostEmail} (${contact.hostName}) for "${contact.tripTitle}"`);
          sendNewRequestEmail(contact.hostEmail, contact.hostName, request.travelerName, contact.tripTitle, tripUrl)
            .catch((err) => console.error('[email] sendNewRequestEmail failed:', err?.message ?? err));
          pushToUsers(service, [contact.hostUserId], 'New join request', `${request.travelerName} wants to join your trip`, { tripId: req.params.tripId, page: 'requests' })
            .catch((err) => console.error('[push] new request notify failed:', err?.message ?? err));
          notifyUser(contact.hostUserId, 'new_request', 'New join request', `${request.travelerName} wants to join "${contact.tripTitle}"`, parseInt(req.params.tripId)).catch(() => {});
        }
      }).catch(() => {});
    } catch (error) {
      if (error.errno === 1062) {
        res.status(409).json({ message: 'You have already requested to join this trip.' });
        return;
      }
      next(error);
    }
  });

  router.get('/trips/:tripId/expenses', requireAuth, async (req, res, next) => {
    try {
      if (!(await isTripParticipant(req.params.tripId, req.auth.userId))) {
        res.status(403).json({ message: 'Not authorised.' });
        return;
      }
      res.json(await service.getTripExpenses(req.params.tripId));
    } catch (error) {
      next(error);
    }
  });

  router.get('/trips/:tripId/expenses/stream', async (req, res, next) => {
    try {
      const { tripId } = req.params;
      const session = await sessions.resolve(req.query.token);
      if (!session || !(await isTripParticipant(tripId, session.userId))) {
        res.status(403).end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      res.flushHeaders();

      if (!expenseSseClients.has(tripId)) expenseSseClients.set(tripId, new Set());
      expenseSseClients.get(tripId).add(res);

      const heartbeat = setInterval(() => res.write(':heartbeat\n\n'), 25000);
      req.on('close', () => {
        clearInterval(heartbeat);
        expenseSseClients.get(tripId)?.delete(res);
      });
    } catch (error) {
      next(error);
    }
  });

  async function isTripParticipant(tripId, userId) {
    const participantIds = await service.getTripParticipantUserIds(tripId);
    return participantIds.map(Number).includes(Number(userId));
  }

  async function getTripIfHost(tripId, userId) {
    const trip = await service.getTripById(tripId);
    if (!trip || Number(trip.host.id) !== Number(userId)) return null;
    return trip;
  }

  function formatHold(minutes) {
    if (minutes >= 120) return `${Math.floor(minutes / 60)} hours`;
    return minutes >= 60 ? '1 hour' : `${minutes} minutes`;
  }

  function notifyBookingFeeRefund(userId, tripId, tripTitle) {
    const body = `Your ₹${bookingFees.fee} booking fee for "${tripTitle}" is being refunded. It usually reaches your account in 5–7 working days.`;
    notifyUser(userId, 'booking_fee_refunded', 'Booking fee refunded', body, Number(tripId)).catch(() => {});
    pushToUsers(service, [userId], 'Booking fee refunded', body, { tripId: String(tripId) }).catch(() => {});
  }

  // Releases seats whose booking-fee hold has lapsed (all trips, or one trip on read) and tells both sides.
  async function expireOverdueBookingHolds(tripId = null) {
    const ids = await bookingFees.overdueHolds(tripId);
    for (const requestId of ids) {
      const info = await service.getRequestById(requestId);
      await service.updateRequestStatus(requestId, 'expired');
      if (!info) continue;
      const travelerBody = `Your seat on "${info.tripTitle}" was released because the booking fee wasn't paid in time. You can request again if seats are left.`;
      pushToUsers(service, [info.travelerUserId], 'Seat released', travelerBody, { tripId: String(info.tripId) }).catch(() => {});
      notifyUser(info.travelerUserId, 'booking_expired', 'Seat released', travelerBody, info.tripId).catch(() => {});
      notifyUser(info.hostUserId, 'booking_expired', 'Seat released', `${info.travelerName} didn't confirm their seat on "${info.tripTitle}" in time, so it's open again.`, info.tripId).catch(() => {});
    }
    return ids.length;
  }

  const NO_SHOW_REASONS = ['vehicle_breakdown', 'medical_emergency', 'weather_issue', 'accident', 'cancelled_forgot_update', 'other'];
  const VERIFICATION_WINDOW_MS = 24 * 60 * 60 * 1000;
  const NO_SHOW_DISPUTE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

  // Minimum arrival-confirmation responses needed before a verdict can be reached, scaled to
  // group size so one voice can't decide for a large group, but small groups aren't stuck
  // waiting on a unanimous response either.
  function computeMinResponses(approvedCount) {
    if (approvedCount <= 0) return 0;
    if (approvedCount <= 3) return approvedCount <= 1 ? 1 : 2;
    if (approvedCount <= 5) return 3;
    return Math.ceil(approvedCount / 2);
  }

  async function recomputeVerificationVerdict(tripId) {
    const ctx = await service.getVerificationContext(tripId);
    if (!ctx || ctx.verificationState !== 'waiting') return;

    const responses = await service.getArrivalConfirmations(tripId);
    const arrived = responses.filter((r) => r.response === 'arrived').length;
    const noShow = responses.filter((r) => r.response === 'no_show').length;
    const minRequired = computeMinResponses(ctx.approvedCount);
    const total = arrived + noShow;
    const deadlinePassed = ctx.verificationPromptSentAt
      && (Date.now() - parseIstTimestamp(ctx.verificationPromptSentAt).getTime()) >= VERIFICATION_WINDOW_MS;

    if (total < minRequired) {
      if (!deadlinePassed) return;
      await service.markVerificationVerdict(tripId, 'outcome_unknown');
      const trip = await service.getTripById(tripId);
      const ids = await service.getTripParticipantUserIds(tripId);
      pushToUsers(service, ids, 'Outcome unknown', `We couldn't verify what happened with "${trip.title}". No penalty either way.`, { tripId })
        .catch((err) => console.error('[push] outcome-unknown notify failed:', err?.message ?? err));
      ids.forEach((uid) => notifyUser(uid, 'trip_outcome_unknown', 'Outcome unknown', `We couldn't verify whether "${trip.title}" happened. No penalty either way.`, tripId).catch(() => {}));
      return;
    }

    if (arrived > noShow) {
      // Confirmed arrival means the host showed up late, not that the trip is over — resume it
      // as in_progress so the normal end-of-trip completion nudge/auto-complete flow still applies.
      await service.markVerificationVerdict(tripId, 'successful', 'in_progress');
      const trip = await service.getTripById(tripId);
      const ids = await service.getTripParticipantUserIds(tripId);
      pushToUsers(service, ids, 'Host confirmed', `Participants confirmed the host arrived for "${trip.title}" — trip is underway.`, { tripId })
        .catch((err) => console.error('[push] verified-successful notify failed:', err?.message ?? err));
      ids.forEach((uid) => notifyUser(uid, 'trip_verified_successful', '✅ Host confirmed', `Participants confirmed the host arrived for "${trip.title}" — trip is underway.`, tripId).catch(() => {}));
    } else if (noShow > arrived) {
      await service.markVerificationVerdict(tripId, 'host_no_show');
      const trip = await service.getTripById(tripId);
      const ids = await service.getTripParticipantUserIds(tripId);
      pushToUsers(service, ids, 'Host no-show confirmed', `"${trip.title}" was marked as a host no-show.`, { tripId })
        .catch((err) => console.error('[push] host-no-show notify failed:', err?.message ?? err));
      ids.forEach((uid) => notifyUser(uid, 'trip_host_no_show', '🚫 Host no-show confirmed', `"${trip.title}" was marked as a host no-show.`, tripId).catch(() => {}));
      service.getTripParticipantContacts(tripId).then((contacts) => {
        const tripUrl = `${env.appBaseUrl}/trips/${tripId}`;
        for (const contact of contacts) {
          if (Number(contact.id) === Number(trip.host.id)) continue;
          sendHostNoShowEmail(contact.email, contact.name, trip.title, tripUrl)
            .catch((err) => console.error('[email] sendHostNoShowEmail failed:', err?.message ?? err));
        }
      }).catch(() => {});
    } else {
      await service.markVerificationVerdict(tripId, 'under_review');
      const trip = await service.getTripById(tripId);
      notifyUser(trip.host.id, 'trip_under_review', 'Conflicting responses', `Participants gave conflicting reports on "${trip.title}" — it's under review, no penalty yet.`, tripId).catch(() => {});
    }
  }

  router.post('/trips/:tripId/arrival-confirmation', requireAuth, async (req, res, next) => {
    try {
      const { response } = req.body;
      if (!['arrived', 'no_show'].includes(response)) {
        res.status(400).json({ message: "Response must be 'arrived' or 'no_show'." });
        return;
      }
      const trip = await service.getTripById(req.params.tripId);
      if (!trip) { res.status(404).json({ message: 'Trip not found.' }); return; }
      if (Number(trip.host.id) === Number(req.auth.userId) || !(await isTripParticipant(req.params.tripId, req.auth.userId))) {
        res.status(403).json({ message: 'Only approved travelers can confirm arrival.' });
        return;
      }
      if (trip.verificationState !== 'waiting') {
        res.status(400).json({ message: 'This trip is not currently awaiting arrival confirmation.' });
        return;
      }
      await service.submitArrivalConfirmation(req.params.tripId, req.auth.userId, response);
      await recomputeVerificationVerdict(req.params.tripId);
      const updated = await service.getVerificationContext(req.params.tripId);
      res.json({ verificationState: updated.verificationState, outcome: updated.outcome, myResponse: response });
    } catch (error) {
      next(error);
    }
  });

  router.get('/trips/:tripId/arrival-confirmation', requireAuth, async (req, res, next) => {
    try {
      if (!(await isTripParticipant(req.params.tripId, req.auth.userId))) {
        res.status(403).json({ message: 'Not authorised.' });
        return;
      }
      const ctx = await service.getVerificationContext(req.params.tripId);
      if (!ctx) { res.status(404).json({ message: 'Trip not found.' }); return; }
      const responses = await service.getArrivalConfirmations(req.params.tripId);
      const mine = responses.find((r) => Number(r.userId) === Number(req.auth.userId));
      res.json({
        myResponse: mine ? mine.response : null,
        arrivedCount: responses.filter((r) => r.response === 'arrived').length,
        noShowCount: responses.filter((r) => r.response === 'no_show').length,
        minRequired: computeMinResponses(ctx.approvedCount),
        approvedCount: ctx.approvedCount,
        verificationState: ctx.verificationState,
        outcome: ctx.outcome
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/trips/:tripId/no-show-reason', requireAuth, async (req, res, next) => {
    try {
      const { reason, details } = req.body;
      if (!NO_SHOW_REASONS.includes(reason)) {
        res.status(400).json({ message: 'A valid reason is required.' });
        return;
      }
      if (details !== undefined && details !== null && String(details).length > 500) {
        res.status(400).json({ message: 'Details must be 500 characters or fewer.' });
        return;
      }
      if (!(await getTripIfHost(req.params.tripId, req.auth.userId))) {
        res.status(403).json({ message: 'Only the host can submit this.' });
        return;
      }
      const result = await service.submitNoShowReason(req.params.tripId, req.auth.userId, reason, details);
      if (!result) {
        res.status(400).json({ message: 'This trip is not currently marked as a host no-show.' });
        return;
      }
      res.json(result);
      if (result.disputed) {
        service.getTripParticipantUserIds(req.params.tripId).then((ids) => {
          const others = ids.filter((id) => Number(id) !== Number(req.auth.userId));
          others.forEach((uid) => notifyUser(uid, 'trip_no_show_disputed', 'Host disputed the no-show', 'The host has provided an explanation and this case is now under review.', parseInt(req.params.tripId)).catch(() => {}));
        }).catch(() => {});
      }
    } catch (error) {
      next(error);
    }
  });

  router.get('/users/:userId/reliability', async (req, res, next) => {
    try {
      res.json(await service.getHostReliability(req.params.userId));
    } catch (error) {
      next(error);
    }
  });

  function validateExpensePayload(req, participantIds) {
    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
      return { error: 'Amount must be a positive number up to ₹1,00,000.' };
    }
    const expenseType = String(req.body.expenseType || '');
    if (!EXPENSE_TYPES.includes(expenseType)) {
      return { error: 'A valid expense type is required.' };
    }
    const notes = String(req.body.notes || '').slice(0, 255);
    const paidBy = Number(req.body.paidBy);
    if (!Number.isFinite(paidBy) || !participantIds.includes(paidBy)) {
      return { error: 'Payer must be a participant on this trip.' };
    }
    const splitWith = Array.isArray(req.body.splitWith) ? [...new Set(req.body.splitWith.map(Number))] : [];
    if (splitWith.length === 0 || splitWith.some((id) => !participantIds.includes(id))) {
      return { error: 'Split must include at least one trip participant.' };
    }
    return { amount, expenseType, notes, paidBy, splitWith };
  }

  router.post('/trips/:tripId/expenses', requireAuth, async (req, res, next) => {
    try {
      const participantIds = (await service.getTripParticipantUserIds(req.params.tripId)).map(Number);
      if (!participantIds.includes(Number(req.auth.userId))) {
        res.status(403).json({ message: 'Only trip participants can add expenses.' });
        return;
      }
      const parsed = validateExpensePayload(req, participantIds);
      if (parsed.error) {
        res.status(400).json({ message: parsed.error });
        return;
      }
      const shares = computeEqualShares(parsed.amount, parsed.splitWith);
      const expense = await service.addExpense(req.params.tripId, {
        expenseType: parsed.expenseType, amount: parsed.amount, notes: parsed.notes, paidBy: parsed.paidBy, shares
      });
      res.status(201).json(expense);
      broadcastExpenseUpdate(req.params.tripId);

      const others = participantIds.filter((id) => id !== parsed.paidBy);
      if (others.length) {
        service.getTripById(req.params.tripId).then((trip) => {
          const tripTitle = trip?.title ?? 'a trip';
          const perHead = shares.find((s) => s.userId === others[0])?.amount;
          pushToUsers(service, others, `New expense on "${tripTitle}"`, `${expense.paidByName} added ₹${parsed.amount} for ${parsed.expenseType}${perHead ? ` — your share is ₹${perHead}` : ''}`, { tripId: req.params.tripId, page: 'expenses' })
            .catch((err) => console.error('[push] expense add notify failed:', err?.message ?? err));
          others.forEach((uid) => notifyUser(uid, 'expense_added', 'New expense added', `${expense.paidByName} added ₹${parsed.amount} for ${parsed.expenseType} on "${tripTitle}"`, parseInt(req.params.tripId)).catch(() => {}));
        }).catch(() => {});
      }
    } catch (error) {
      next(error);
    }
  });

  async function getModifiableExpense(tripId, expenseId, userId) {
    const expense = await service.getExpenseById(expenseId);
    if (!expense || Number(expense.tripId) !== Number(tripId)) return { error: 404 };
    const trip = await service.getTripById(tripId);
    const isHost = trip && Number(trip.host.id) === Number(userId);
    if (Number(expense.paidBy) !== Number(userId) && !isHost) return { error: 403 };
    return { expense, isHost };
  }

  router.put('/trips/:tripId/expenses/:expenseId', requireAuth, async (req, res, next) => {
    try {
      const { error, expense } = await getModifiableExpense(req.params.tripId, req.params.expenseId, req.auth.userId);
      if (error === 404) { res.status(404).json({ message: 'Expense not found.' }); return; }
      if (error === 403) { res.status(403).json({ message: 'Only the person who logged this expense, or the host, can edit it.' }); return; }
      const participantIds = (await service.getTripParticipantUserIds(req.params.tripId)).map(Number);
      const parsed = validateExpensePayload(req, participantIds);
      if (parsed.error) {
        res.status(400).json({ message: parsed.error });
        return;
      }
      const shares = computeEqualShares(parsed.amount, parsed.splitWith);
      const updated = await service.updateExpense(req.params.expenseId, {
        expenseType: parsed.expenseType, amount: parsed.amount, notes: parsed.notes, paidBy: parsed.paidBy, shares
      });
      res.json(updated);
      broadcastExpenseUpdate(req.params.tripId);
    } catch (error) {
      next(error);
    }
  });

  router.delete('/trips/:tripId/expenses/:expenseId', requireAuth, async (req, res, next) => {
    try {
      const { error } = await getModifiableExpense(req.params.tripId, req.params.expenseId, req.auth.userId);
      if (error === 404) { res.status(404).json({ message: 'Expense not found.' }); return; }
      if (error === 403) { res.status(403).json({ message: 'Only the person who logged this expense, or the host, can delete it.' }); return; }
      await service.deleteExpense(req.params.expenseId);
      res.status(204).end();
      broadcastExpenseUpdate(req.params.tripId);
    } catch (error) {
      next(error);
    }
  });

  router.post('/trips/:tripId/expenses/:expenseId/pay', requireAuth, async (req, res, next) => {
    try {
      if (!(await isTripParticipant(req.params.tripId, req.auth.userId))) {
        res.status(403).json({ message: 'Not authorised.' });
        return;
      }
      const updated = await service.markSharePaid(req.params.expenseId, req.auth.userId);
      res.json(updated);
      broadcastExpenseUpdate(req.params.tripId);
      if (updated) {
        notifyUser(updated.paidBy, 'expense_share_paid', 'Payment marked as sent', `${updated.shares.find(s => Number(s.userId) === Number(req.auth.userId))?.userName ?? 'A traveler'} marked their ₹${updated.shares.find(s => Number(s.userId) === Number(req.auth.userId))?.amount} share as paid for "${updated.notes || updated.expenseType}" — confirm once received.`, parseInt(req.params.tripId)).catch(() => {});
      }
    } catch (error) {
      next(error);
    }
  });

  router.post('/trips/:tripId/expenses/:expenseId/confirm', requireAuth, async (req, res, next) => {
    try {
      const expense = await service.getExpenseById(req.params.expenseId);
      if (!expense || Number(expense.paidBy) !== Number(req.auth.userId)) {
        res.status(403).json({ message: 'Only the person who paid can confirm receipt.' });
        return;
      }
      const debtorUserId = Number(req.body.debtorUserId);
      const updated = await service.confirmShareReceived(req.params.expenseId, debtorUserId);
      res.json(updated);
      broadcastExpenseUpdate(req.params.tripId);
      notifyUser(debtorUserId, 'expense_share_settled', 'Payment confirmed', `Your payment for "${updated?.notes || updated?.expenseType}" has been confirmed as received.`, parseInt(req.params.tripId)).catch(() => {});
    } catch (error) {
      next(error);
    }
  });

  router.post('/trips/:tripId/expenses/:expenseId/dispute', requireAuth, async (req, res, next) => {
    try {
      if (!(await isTripParticipant(req.params.tripId, req.auth.userId))) {
        res.status(403).json({ message: 'Not authorised.' });
        return;
      }
      const updated = await service.disputeShare(req.params.expenseId, req.auth.userId);
      res.json(updated);
      broadcastExpenseUpdate(req.params.tripId);
      if (updated) {
        const myShare = updated.shares.find((s) => Number(s.userId) === Number(req.auth.userId));
        notifyUser(updated.paidBy, 'expense_share_disputed', 'Expense share disputed', `${myShare?.userName ?? 'A traveler'} flagged their ₹${myShare?.amount ?? ''} share on "${updated.notes || updated.expenseType}" for review.`, parseInt(req.params.tripId)).catch(() => {});
      }
    } catch (error) {
      next(error);
    }
  });

  router.post('/trips/:tripId/remind/:userId', requireAuth, async (req, res, next) => {
    try {
      if (!(await getTripIfHost(req.params.tripId, req.auth.userId))) {
        res.status(403).json({ message: 'Only the host can send reminders.' });
        return;
      }
      const trip = await service.getTripById(req.params.tripId);
      notifyUser(req.params.userId, 'expense_reminder', 'Payment reminder', `${trip?.host?.name ?? 'The host'} reminded you about a pending balance on "${trip?.title ?? 'a trip'}".`, parseInt(req.params.tripId)).catch(() => {});
      pushToUsers(service, [req.params.userId], 'Payment reminder', `You have a pending balance on "${trip?.title ?? 'a trip'}"`, { tripId: req.params.tripId, page: 'expenses' })
        .catch((err) => console.error('[push] expense reminder failed:', err?.message ?? err));
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  router.get('/trips/:tripId/call-contacts', requireAuth, async (req, res, next) => {
    try {
      if (!(await isTripParticipant(req.params.tripId, req.auth.userId))) {
        res.status(403).json({ message: 'Not authorised.' });
        return;
      }
      res.json(await service.getTripCallContacts(req.params.tripId, req.auth.userId));
    } catch (error) {
      next(error);
    }
  });

  router.get('/trips/:tripId/messages', requireAuth, async (req, res, next) => {
    try {
      if (!(await isTripParticipant(req.params.tripId, req.auth.userId))) {
        res.status(403).json({ message: 'Not authorised.' });
        return;
      }
      res.json(await service.getTripMessages(req.params.tripId));
    } catch (error) {
      next(error);
    }
  });

  router.get('/trips/:tripId/messages/stream', async (req, res, next) => {
    try {
      const { tripId } = req.params;
      const session = await sessions.resolve(req.query.token);
      if (!session || !(await isTripParticipant(tripId, session.userId))) {
        res.status(403).end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      res.flushHeaders();

      if (!tripSseClients.has(tripId)) tripSseClients.set(tripId, new Set());
      tripSseClients.get(tripId).add(res);

      const heartbeat = setInterval(() => res.write(':heartbeat\n\n'), 25000);
      req.on('close', () => {
        clearInterval(heartbeat);
        tripSseClients.get(tripId)?.delete(res);
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/trips/:tripId/messages', requireAuth, async (req, res, next) => {
    try {
      if (!(await isTripParticipant(req.params.tripId, req.auth.userId))) {
        res.status(403).json({ message: 'Not authorised.' });
        return;
      }
      const message = await service.createMessage(req.params.tripId, { ...req.body, senderId: req.auth.userId });
      const clients = tripSseClients.get(req.params.tripId);
      if (clients) {
        const payload = `data: ${JSON.stringify(message)}\n\n`;
        clients.forEach((client) => client.write(payload));
      }
      res.status(201).json(message);
      // Notify other participants (non-blocking)
      service.getTripParticipantUserIds(req.params.tripId).then(async (participantIds) => {
        const others = participantIds.filter((id) => Number(id) !== Number(req.auth.userId));
        if (others.length) {
          const trip = await service.getTripById(req.params.tripId);
          const tripTitle = trip?.title ?? 'a trip';
          pushToUsers(service, others, `New message in "${tripTitle}"`, `${message.senderName}: ${message.message.slice(0, 80)}`, { tripId: req.params.tripId, page: 'chat' })
            .catch((err) => console.error('[push] chat notify failed:', err?.message ?? err));
          others.forEach(uid => notifyUser(uid, 'new_message', tripTitle, `${message.senderName}: ${message.message.slice(0, 80)}`, parseInt(req.params.tripId)).catch(() => {}));
        }
      }).catch(() => {});
    } catch (error) {
      next(error);
    }
  });

  // --- Live trip tracking (Phase A: start/stop/location + SSE stream) ---

  router.post('/trips/:tripId/tracking/start', requireAuth, async (req, res, next) => {
    try {
      const { tripId } = req.params;
      const trip = await getTripIfHost(tripId, req.auth.userId);
      if (!trip) {
        res.status(403).json({ message: 'Only the host can start live tracking.' });
        return;
      }
      if (trip.status !== 'in_progress') {
        res.status(400).json({ message: 'Set the trip status to "in progress" before starting live tracking.' });
        return;
      }
      const session = await trackingService.startSession(tripId, req.auth.userId);
      res.status(201).json(session);
      broadcastTracking(tripId, 'HOST_STARTED', { sessionId: session.id });
      service.getTripParticipantUserIds(tripId).then((ids) => {
        const others = ids.filter((id) => Number(id) !== Number(req.auth.userId));
        if (others.length) {
          pushToUsers(service, others, 'Host started the journey', `"${trip.title}" — live tracking is now on.`, { tripId })
            .catch((err) => console.error('[push] tracking start notify failed:', err?.message ?? err));
          others.forEach((uid) => notifyUser(uid, 'tracking_started', '🚗 Host started the journey', `"${trip.title}" — live tracking is now on.`, parseInt(tripId)).catch(() => {}));
        }
      }).catch(() => {});
    } catch (error) {
      next(error);
    }
  });

  router.post('/trips/:tripId/tracking/stop', requireAuth, async (req, res, next) => {
    try {
      const { tripId } = req.params;
      const trip = await getTripIfHost(tripId, req.auth.userId);
      if (!trip) {
        res.status(403).json({ message: 'Only the host can stop live tracking.' });
        return;
      }
      const session = await trackingService.getActiveSession(tripId);
      if (session) await trackingService.stopSession(session.id);
      res.json({ stopped: true });
      broadcastTracking(tripId, 'HOST_STOPPED', {});
    } catch (error) {
      next(error);
    }
  });

  router.get('/trips/:tripId/tracking/session', requireAuth, async (req, res, next) => {
    try {
      const { tripId } = req.params;
      if (!(await isTripParticipant(tripId, req.auth.userId))) {
        res.status(403).json({ message: 'Not authorised.' });
        return;
      }
      const session = await trackingService.getActiveSession(tripId);
      if (!session) {
        res.json({ session: null, hostPosition: null });
        return;
      }
      const ping = await trackingService.getLatestLocationPing(session.id, session.hostUserId);
      // Normalize to the same {lat,lng,...} shape the SSE stream's HOST_LOCATION event uses —
      // the ping table itself stores latitude/longitude, but the client's TrackingPosition
      // type (and route-map's live marker) expects lat/lng either way.
      const hostPosition = ping ? {
        userId: session.hostUserId, role: 'host',
        lat: ping.latitude, lng: ping.longitude,
        speedKmh: ping.speedKmh, heading: ping.heading, accuracyM: ping.accuracyM,
        recordedAt: ping.recordedAt
      } : null;
      res.json({ session, hostPosition });
    } catch (error) {
      next(error);
    }
  });

  router.post('/trips/:tripId/tracking/location', requireAuth, async (req, res, next) => {
    try {
      const { tripId } = req.params;
      if (!(await isTripParticipant(tripId, req.auth.userId))) {
        res.status(403).json({ message: 'Not authorised.' });
        return;
      }
      const trip = await service.getTripById(tripId);
      if (!trip) {
        res.status(404).json({ message: 'Trip not found' });
        return;
      }
      const session = await trackingService.getActiveSession(tripId);
      if (!session || session.status === 'cancelled' || session.status === 'completed') {
        res.status(400).json({ message: 'No active tracking session for this trip.' });
        return;
      }
      const points = Array.isArray(req.body.points) ? req.body.points : [req.body];
      if (!points.length || points.some((p) => typeof p.latitude !== 'number' || typeof p.longitude !== 'number')) {
        res.status(400).json({ message: 'latitude/longitude are required for every point.' });
        return;
      }
      const role = Number(trip.host.id) === Number(req.auth.userId) ? 'host' : 'traveler';
      if (role === 'traveler' && !trackingService.isTravelerSharing(session.id, req.auth.userId)) {
        res.status(400).json({ message: 'Location sharing is off — turn it on to share your position.' });
        return;
      }
      const result = await trackingService.recordLocation(session, trip, req.auth.userId, role, points);
      res.status(201).json({ stored: points.length, autoStopSharing: result.autoStopSharing });
      if (result.broadcast) {
        if (role === 'host') {
          broadcastTracking(tripId, 'HOST_LOCATION', result.point);
        } else {
          broadcastTracking(tripId, 'TRAVELER_LOCATION', result.point, { hostOnlyUserId: trip.host.id });
        }
      }
      for (const event of result.proximityEvents) {
        broadcastTracking(tripId, event.type, { distanceM: event.distanceM });
        service.getTripParticipantUserIds(tripId).then((ids) => {
          const travelers = ids.filter((id) => Number(id) !== Number(trip.host.id));
          if (!travelers.length) return;
          const title = event.type === 'ARRIVED_PICKUP' ? '🚗 Your ride has arrived' : '🚗 Host arriving soon';
          const body = event.type === 'ARRIVED_PICKUP' ? `"${trip.title}" — the host is at the pickup point.` : `"${trip.title}" — the host is close to the pickup point.`;
          pushToUsers(service, travelers, title, body, { tripId }).catch((err) => console.error('[push] proximity notify failed:', err?.message ?? err));
          travelers.forEach((uid) => notifyUser(uid, event.type.toLowerCase(), title, body, parseInt(tripId)).catch(() => {}));
        }).catch(() => {});
      }
    } catch (error) {
      next(error);
    }
  });

  router.post('/trips/:tripId/tracking/pause', requireAuth, async (req, res, next) => {
    try {
      const { tripId } = req.params;
      const trip = await getTripIfHost(tripId, req.auth.userId);
      if (!trip) {
        res.status(403).json({ message: 'Only the host can pause live tracking.' });
        return;
      }
      const session = await trackingService.getActiveSession(tripId);
      if (!session) {
        res.status(400).json({ message: 'No active tracking session for this trip.' });
        return;
      }
      const { reason, expectedMinutes } = req.body;
      const updated = await trackingService.pauseSession(session.id, reason, expectedMinutes);
      res.json(updated);
      broadcastTracking(tripId, 'STOP_STARTED', { reason: updated.pauseReason, expectedMinutes: updated.pauseExpectedMinutes, pauseStartedAt: updated.pauseStartedAt });
    } catch (error) {
      next(error);
    }
  });

  router.post('/trips/:tripId/tracking/resume', requireAuth, async (req, res, next) => {
    try {
      const { tripId } = req.params;
      const trip = await getTripIfHost(tripId, req.auth.userId);
      if (!trip) {
        res.status(403).json({ message: 'Only the host can resume live tracking.' });
        return;
      }
      const session = await trackingService.getActiveSession(tripId);
      if (!session) {
        res.status(400).json({ message: 'No active tracking session for this trip.' });
        return;
      }
      const updated = await trackingService.resumeSession(session.id);
      res.json(updated);
      broadcastTracking(tripId, 'STOP_ENDED', {});
    } catch (error) {
      next(error);
    }
  });

  router.post('/trips/:tripId/tracking/share', requireAuth, async (req, res, next) => {
    try {
      const { tripId } = req.params;
      const trip = await service.getTripById(tripId);
      if (!trip) {
        res.status(404).json({ message: 'Trip not found' });
        return;
      }
      if (Number(trip.host.id) === Number(req.auth.userId) || !(await isTripParticipant(tripId, req.auth.userId))) {
        res.status(403).json({ message: 'Not authorised.' });
        return;
      }
      const session = await trackingService.getActiveSession(tripId);
      if (!session) {
        res.status(400).json({ message: 'No active tracking session for this trip.' });
        return;
      }
      const sharing = !!req.body.sharing;
      trackingService.setTravelerSharing(session.id, req.auth.userId, sharing);
      res.json({ sharing });
    } catch (error) {
      next(error);
    }
  });

  router.get('/trips/:tripId/tracking/stream', async (req, res, next) => {
    try {
      const { tripId } = req.params;
      const session = await sessions.resolve(req.query.token);
      if (!session || !(await isTripParticipant(tripId, session.userId))) {
        res.status(403).end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      res.flushHeaders();
      res.locals.userId = session.userId;

      if (!trackingSseClients.has(tripId)) trackingSseClients.set(tripId, new Set());
      trackingSseClients.get(tripId).add(res);

      const heartbeat = setInterval(() => res.write(':heartbeat\n\n'), 25000);
      req.on('close', () => {
        clearInterval(heartbeat);
        trackingSseClients.get(tripId)?.delete(res);
      });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/trips/:tripId', requireAuth, async (req, res, next) => {
    try {
      const existing = await service.getTripById(req.params.tripId);
      if (!existing) {
        res.status(404).json({ message: 'Trip not found' });
        return;
      }
      if (Number(existing.host.id) !== Number(req.auth.userId)) {
        res.status(403).json({ message: 'Only the host can edit this trip.' });
        return;
      }
      // Trips auto-closed while a Host No-show verdict is still pending (verification 'waiting')
      // or disputed ('under_review') stay editable so the host can postpone to a new date —
      // only a genuinely resolved completion/cancellation is locked.
      const isResolvedTerminal = existing.status === 'cancelled'
        || (existing.status === 'completed' && existing.verificationState !== 'waiting' && existing.outcome !== 'under_review');
      if (isResolvedTerminal) {
        res.status(400).json({ message: `This trip is ${existing.status} and can no longer be edited.` });
        return;
      }
      const validationError = validateTripPayload(req.body, { partial: true });
      if (validationError) {
        res.status(400).json({ message: validationError });
        return;
      }
      // Only checked when the preference actually changes, so trips created before this rule
      // existed stay editable as-is.
      if (req.body.genderPreference !== undefined && req.body.genderPreference !== existing.genderPreference) {
        const host = await service.getCurrentUser(req.auth.userId);
        const genderError = genderPreferenceError(req.body.genderPreference, host?.gender, 'host');
        if (genderError) {
          res.status(403).json({ message: genderError });
          return;
        }
      }
      const trip = await service.updateTrip(req.params.tripId, req.body);
      if (!trip) {
        res.status(404).json({ message: 'Trip not found' });
        return;
      }
      res.json(trip);
      // Notify approved travelers if key trip details changed
      const FIELD_LABELS = { departureDate: 'departure date', departureTime: 'departure time', origin: 'origin', destination: 'destination', estimatedSplit: 'cost split', meetingPoint: 'meeting point' };
      const changedLabels = Object.keys(FIELD_LABELS).filter(f => f in req.body).map(f => FIELD_LABELS[f]);
      if (changedLabels.length) {
        service.getTripParticipantUserIds(req.params.tripId).then((ids) => {
          const others = ids.filter((id) => Number(id) !== Number(req.auth.userId));
          if (others.length) {
            const body = `Host updated: ${changedLabels.join(', ')}. Check the trip and withdraw if needed.`;
            pushToUsers(service, others, `"${trip.title}" updated`, body, { tripId: req.params.tripId })
              .catch((err) => console.error('[push] trip update notify failed:', err?.message ?? err));
            others.forEach(uid => notifyUser(uid, 'trip_updated', '⚠️ Trip details updated', `Host updated ${changedLabels.join(', ')} for "${trip.title}"`, parseInt(req.params.tripId)).catch(() => {}));
          }
        }).catch(() => {});
        service.getTripCancelContacts(req.params.tripId).then((contacts) => {
          const changedFieldsText = changedLabels.join(', ');
          const tripUrl = `${env.appBaseUrl}/trips/${req.params.tripId}`;
          for (const contact of contacts) {
            sendTripUpdatedEmail(contact.email, contact.name, trip.title, changedFieldsText, tripUrl)
              .catch((err) => console.error('[email] sendTripUpdatedEmail failed:', err?.message ?? err));
          }
        }).catch(() => {});
      }
    } catch (error) {
      next(error);
    }
  });

  router.get('/me/trips', requireAuth, async (req, res, next) => {
    try {
      res.json(await service.getUserTrips(req.auth.userId));
    } catch (error) {
      next(error);
    }
  });

  router.get('/me/hosting', requireAuth, async (req, res, next) => {
    try {
      const dashboard = await service.getHostDashboard(req.auth.userId);
      res.json(dashboard.trips ?? []);
    } catch (error) {
      next(error);
    }
  });

  const TRIP_STATUSES = ['draft', 'open', 'in_progress', 'completed', 'cancelled', 'closed'];

  router.patch('/trips/:tripId/status', requireAuth, async (req, res, next) => {
    try {
      const { status } = req.body;
      if (!TRIP_STATUSES.includes(status)) {
        res.status(400).json({ message: 'Invalid trip status.' });
        return;
      }
      const existingTrip = await getTripIfHost(req.params.tripId, req.auth.userId);
      if (!existingTrip) {
        res.status(403).json({ message: 'Only the host can change this trip\'s status.' });
        return;
      }
      if (status === 'in_progress') {
        // IST wall-clock correction, matching validateTripPayload's same-day check.
        const nowIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
        const todayIstStr = nowIst.toISOString().slice(0, 10);
        if (existingTrip.departureDate > todayIstStr) {
          res.status(400).json({ message: "This trip can't be started before its scheduled departure date." });
          return;
        }
      }
      // Fetch member contacts before updating (after update, approved list may change)
      const cancelContacts = status === 'cancelled'
        ? await service.getTripCancelContacts(req.params.tripId)
        : [];
      const trip = await service.updateTripStatus(req.params.tripId, status);
      if (!trip) {
        res.status(404).json({ message: 'Trip not found' });
        return;
      }
      // A host manually setting the status always overrides the Awaiting-Host/no-show
      // verification pipeline — direct action beats a crowdsourced guess.
      await service.clearVerification(req.params.tripId);
      if (status === 'cancelled') {
        await service.setOutcome(req.params.tripId, 'cancelled_by_host');
        for (const userId of await bookingFees.refundAllForTrip(req.params.tripId)) {
          notifyBookingFeeRefund(userId, req.params.tripId, existingTrip.title);
        }
      }
      if (status === 'completed') await service.setOutcome(req.params.tripId, 'successful');
      if (status === 'completed' || status === 'cancelled') {
        trackingService.endActiveSessionForTrip(req.params.tripId, status).then((session) => {
          if (session) broadcastTracking(req.params.tripId, 'TRIP_COMPLETED', {});
        }).catch((err) => console.error('[tracking] session teardown failed:', err?.message ?? err));
      }
      res.json(trip);
      // Notify approved members if cancelled (non-blocking)
      if (status === 'cancelled' && cancelContacts.length > 0) {
        const departureDateStr = new Date(cancelContacts[0].departureDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
        for (const member of cancelContacts) {
          sendTripCancelledEmail(member.email, member.name, member.title, member.origin, member.destination, departureDateStr)
            .catch((err) => console.error('[email] sendTripCancelledEmail failed:', err?.message ?? err));
        }
        service.getTripParticipantUserIds(req.params.tripId).then((ids) => {
          if (ids.length) {
            pushToUsers(service, ids, 'Trip cancelled', `Your trip "${cancelContacts[0].title}" has been cancelled`, { tripId: req.params.tripId })
              .catch((err) => console.error('[push] trip cancel notify failed:', err?.message ?? err));
            ids.forEach(uid => notifyUser(uid, 'trip_cancelled', '❌ Trip cancelled', `"${cancelContacts[0].title}" has been cancelled by the host.`, parseInt(req.params.tripId)).catch(() => {}));
          }
        }).catch(() => {});
      }
      // Notify approved travelers when trip starts
      if (status === 'in_progress') {
        service.getTripParticipantUserIds(req.params.tripId).then((ids) => {
          const others = ids.filter((id) => Number(id) !== Number(req.auth.userId));
          if (others.length) {
            pushToUsers(service, others, 'Trip is starting!', `"${trip.title}" is starting. Get ready!`, { tripId: req.params.tripId })
              .catch((err) => console.error('[push] trip start notify failed:', err?.message ?? err));
            others.forEach(uid => notifyUser(uid, 'trip_started', '🚗 Trip started!', `"${trip.title}" has started — have a great journey!`, parseInt(req.params.tripId)).catch(() => {}));
          }
        }).catch(() => {});
      }
      // Notify all participants when trip is completed (unlocks reviews)
      if (status === 'completed') {
        notifyTripCompleted(trip, req.auth.userId).catch(() => {});
      }
    } catch (error) {
      next(error);
    }
  });

  router.patch('/me', requireAuth, async (req, res, next) => {
    try {
      const { name, city, bio, vehicleInfo, languages, interests, role, emergencyContactName, emergencyContactPhone, emergencyContactEmail } = req.body;
      if (name !== undefined && !isNonEmptyString(name, 120)) {
        res.status(400).json({ message: 'Name must be 1-120 characters.' });
        return;
      }
      if (city !== undefined && city !== null && String(city).length > 80) {
        res.status(400).json({ message: 'City must be 80 characters or fewer.' });
        return;
      }
      if (bio !== undefined && bio !== null && String(bio).length > 2000) {
        res.status(400).json({ message: 'Bio must be 2000 characters or fewer.' });
        return;
      }
      if (vehicleInfo !== undefined && vehicleInfo !== null && String(vehicleInfo).length > 255) {
        res.status(400).json({ message: 'Vehicle info must be 255 characters or fewer.' });
        return;
      }
      if (languages !== undefined && languages !== null && (!Array.isArray(languages) || languages.length > 20)) {
        res.status(400).json({ message: 'Languages must be a list of up to 20 items.' });
        return;
      }
      if (interests !== undefined && interests !== null && (!Array.isArray(interests) || interests.length > 20)) {
        res.status(400).json({ message: 'Interests must be a list of up to 20 items.' });
        return;
      }
      if (role && !['host', 'traveler', 'both'].includes(role)) {
        res.status(400).json({ message: 'Invalid role.' });
        return;
      }
      if (emergencyContactName !== undefined && emergencyContactName !== null && String(emergencyContactName).length > 120) {
        res.status(400).json({ message: 'Emergency contact name must be 120 characters or fewer.' });
        return;
      }
      if (emergencyContactPhone !== undefined && emergencyContactPhone !== null && emergencyContactPhone !== '' && !isValidPhone(emergencyContactPhone)) {
        res.status(400).json({ message: 'Emergency contact phone number looks invalid.' });
        return;
      }
      if (emergencyContactEmail !== undefined && emergencyContactEmail !== null && emergencyContactEmail !== '' && !isValidEmail(emergencyContactEmail)) {
        res.status(400).json({ message: 'Emergency contact email looks invalid.' });
        return;
      }
      const newRole = req.body.role;
      if (newRole === 'traveler') {
        const currentUser = await service.getCurrentUser(req.auth.userId);
        const isDowngrade = currentUser?.role === 'host' || currentUser?.role === 'both';
        if (isDowngrade) {
          const dashboard = await service.getHostDashboard(req.auth.userId);
          const activeTrips = (dashboard.trips ?? []).filter(
            t => t.status === 'open' || t.status === 'in_progress'
          );
          if (activeTrips.length > 0) {
            return res.status(400).json({
              error: 'role_downgrade_blocked',
              message: `You have ${activeTrips.length} active trip${activeTrips.length > 1 ? 's' : ''} as a host. Cancel or complete them before switching to Traveler role.`,
              activeTrips: activeTrips.map(t => ({ id: t.id, title: t.title, status: t.status }))
            });
          }
        }
      }
      const user = await service.updateProfile(req.auth.userId, req.body);
      res.json(user);
    } catch (error) {
      next(error);
    }
  });

  router.delete('/me', requireAuth, async (req, res, next) => {
    try {
      await service.deleteAccount(req.auth.userId);
      await sessions.revokeAll(req.auth.userId);
      res.json({ success: true });
    } catch (error) {
      if (error.code === 'ACTIVE_TRIPS') {
        res.status(400).json({ message: error.message });
        return;
      }
      next(error);
    }
  });

  router.post('/me/avatar', requireAuth, (req, res, next) => {
    upload.single('avatar')(req, res, async (err) => {
      if (err) {
        res.status(400).json({ message: err.message });
        return;
      }
      try {
        if (!req.file) {
          res.status(400).json({ message: 'No image file provided' });
          return;
        }
        let imageUrl;
        try {
          imageUrl = await saveResizedImage(req.file.buffer, 'avatars', req.auth.userId);
        } catch (err) {
          console.error('[upload] avatar saveResizedImage failed:', err);
          if (err?.code) {
            res.status(500).json({ message: 'Failed to save the image. Please try again shortly.' });
          } else {
            res.status(400).json({ message: 'That file could not be processed as an image' });
          }
          return;
        }
        const reviewId = await service.createImageReview({
          type: 'avatar',
          targetId: req.auth.userId,
          submittedByUserId: req.auth.userId,
          imageUrl
        });
        res.json({ pendingAvatarUrl: imageUrl });
        if (env.adminEmail) {
          const me = await service.getCurrentUser(req.auth.userId);
          sendImageReviewSubmittedEmail(env.adminEmail, { id: reviewId, type: 'avatar', submittedByName: me?.name || 'A user' })
            .catch((e) => console.error('[email] sendImageReviewSubmittedEmail failed:', e?.message ?? e));
        }
      } catch (error) {
        next(error);
      }
    });
  });

  router.delete('/me/avatar', requireAuth, async (req, res, next) => {
    try {
      const pending = await service.getPendingImageReviewForTarget('avatar', req.auth.userId);
      if (pending) {
        await deleteUploadedFile(pending.imageUrl);
      }
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  router.get('/admin/reviews', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      res.json(await service.getPendingImageReviews());
    } catch (error) {
      next(error);
    }
  });

  router.post('/admin/reviews/:id/approve', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      const review = await service.approveImageReview(req.params.id, req.auth.userId);
      if (!review) {
        res.status(404).json({ message: 'Review not found or already decided' });
        return;
      }
      res.json({ success: true });
      service.getCurrentUser(review.submittedByUserId).then((user) => {
        if (user?.email) {
          sendImageReviewDecisionEmail(user.email, user.name, review.type, true)
            .catch((e) => console.error('[email] sendImageReviewDecisionEmail failed:', e?.message ?? e));
        }
      }).catch(() => {});
    } catch (error) {
      next(error);
    }
  });

  router.post('/admin/reviews/:id/reject', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      const review = await service.rejectImageReview(req.params.id, req.auth.userId, req.body?.reason);
      if (!review) {
        res.status(404).json({ message: 'Review not found or already decided' });
        return;
      }
      await deleteUploadedFile(review.imageUrl);
      res.json({ success: true });
      service.getCurrentUser(review.submittedByUserId).then((user) => {
        if (user?.email) {
          sendImageReviewDecisionEmail(user.email, user.name, review.type, false, req.body?.reason)
            .catch((e) => console.error('[email] sendImageReviewDecisionEmail failed:', e?.message ?? e));
        }
      }).catch(() => {});
    } catch (error) {
      next(error);
    }
  });

  router.patch('/requests/:requestId', requireAuth, async (req, res, next) => {
    try {
      const { status } = req.body;
      const info = await service.getRequestById(req.params.requestId);
      if (!info) { res.status(404).json({ message: 'Request not found.' }); return; }

      const userId = req.auth.userId;
      const isHost = Number(info.hostUserId) === Number(userId);
      const isTraveler = Number(info.travelerUserId) === Number(userId);

      if (!isHost && !isTraveler) {
        res.status(403).json({ message: 'Not authorised.' }); return;
      }
      if (isTraveler && status !== 'withdrawn') {
        res.status(403).json({ message: 'Travelers can only withdraw their own request.' }); return;
      }
      if (isHost && !['approved', 'rejected', 'removed'].includes(status)) {
        res.status(400).json({ message: 'Invalid status.' }); return;
      }
      if (status === 'approved' && info.status === 'awaiting_payment') {
        res.status(400).json({ message: 'Already approved — waiting for the traveler to pay the booking fee.' }); return;
      }
      if (status === 'removed' && info.status !== 'approved' && info.status !== 'awaiting_payment') {
        res.status(400).json({ message: 'Only an approved traveler can be removed.' }); return;
      }
      if (status === 'withdrawn' && new Date(info.departureDate) <= new Date()) {
        res.status(400).json({ message: 'Cannot withdraw after the trip departure date.' }); return;
      }
      // With a booking fee on, approval holds the seat until the traveler pays (unless already paid).
      let newStatus = status;
      let paymentDueMinutes = null;
      if (status === 'approved' && info.status !== 'approved') {
        const trip = await service.getTripById(info.tripId);
        if (!trip || trip.seatsLeft <= 0) {
          res.status(400).json({ message: 'This trip is already fully booked.' }); return;
        }
        if (await bookingFees.isRequired(info.tripId, info.travelerUserId)) {
          newStatus = 'awaiting_payment';
          paymentDueMinutes = bookingFees.holdMinutes(trip);
        }
      }

      const updated = await service.updateRequestStatus(req.params.requestId, newStatus, { paymentDueMinutes });
      res.json(updated);
      // Refund a paid booking fee per the refund policy (withdrawals only when ≥48h before departure).
      if (['withdrawn', 'removed', 'rejected'].includes(status)) {
        bookingFees.refundIfEligible(info.tripId, info.travelerUserId, status, info.departureDate).then((refunded) => {
          if (refunded) notifyBookingFeeRefund(info.travelerUserId, info.tripId, info.tripTitle);
        }).catch((err) => console.error('[booking-fee] refund failed:', err?.message ?? err));
      }
      // Notify traveler on approved/rejected (non-blocking)
      if (isHost && (status === 'approved' || status === 'rejected')) {
        const tripUrl = `${env.appBaseUrl}/trips/${info.tripId}`;
        console.log(`[email] Sending request ${status} notify to ${info.travelerEmail} (${info.travelerName}) for "${info.tripTitle}"`);
        sendRequestStatusEmail(info.travelerEmail, info.travelerName, status === 'approved', info.tripTitle, tripUrl)
          .catch((err) => console.error('[email] sendRequestStatusEmail failed:', err?.message ?? err));
        const pushTitle = status === 'approved' ? 'Request approved!' : 'Request update';
        const pushBody = newStatus === 'awaiting_payment'
          ? `You're approved for "${info.tripTitle}"! Pay the ₹${bookingFees.fee} booking fee within ${formatHold(paymentDueMinutes)} to confirm your seat.`
          : status === 'approved'
            ? `You have been approved to join "${info.tripTitle}"`
            : `Your request for "${info.tripTitle}" was not approved`;
        pushToUsers(service, [info.travelerUserId], pushTitle, pushBody, { tripId: String(info.tripId) })
          .catch((err) => console.error('[push] request status notify failed:', err?.message ?? err));
        notifyUser(info.travelerUserId, status === 'approved' ? 'request_approved' : 'request_rejected', status === 'approved' ? '🎉 Request approved!' : 'Request not approved', pushBody, info.tripId).catch(() => {});
      }
      // Notify host when traveler withdraws (non-blocking)
      if (isTraveler && status === 'withdrawn') {
        pushToUsers(service, [info.hostUserId], 'Traveler withdrew', `${info.travelerName} withdrew their request for "${info.tripTitle}"`, { tripId: String(info.tripId) })
          .catch((err) => console.error('[push] withdraw notify failed:', err?.message ?? err));
        notifyUser(info.hostUserId, 'request_withdrawn', 'Traveler withdrew', `${info.travelerName} withdrew their request for "${info.tripTitle}"`, info.tripId).catch(() => {});
      }
      // Notify traveler when host removes them (non-blocking)
      if (isHost && status === 'removed') {
        pushToUsers(service, [info.travelerUserId], 'Removed from trip', `The host removed you from "${info.tripTitle}"`, { tripId: String(info.tripId) })
          .catch((err) => console.error('[push] removal notify failed:', err?.message ?? err));
        notifyUser(info.travelerUserId, 'request_removed', '🚫 Removed from trip', `The host removed you from "${info.tripTitle}"`, info.tripId).catch(() => {});
      }
    } catch (error) {
      next(error);
    }
  });

  // ── Direct (1:1) messaging ──────────────────────────────────────────────
  router.get('/conversations', requireAuth, async (req, res, next) => {
    try {
      res.json(await service.getUserConversations(req.auth.userId));
    } catch (error) {
      next(error);
    }
  });

  router.get('/me/trip-chats', requireAuth, async (req, res, next) => {
    try {
      res.json(await service.getMyTripChats(req.auth.userId));
    } catch (error) {
      next(error);
    }
  });

  router.post('/conversations', requireAuth, async (req, res, next) => {
    try {
      const otherUserId = Number(req.body.otherUserId);
      if (!otherUserId || otherUserId === Number(req.auth.userId)) {
        res.status(400).json({ message: 'A valid otherUserId is required.' });
        return;
      }
      if (await service.isBlockedEitherWay(req.auth.userId, otherUserId)) {
        res.status(403).json({ message: 'Unable to message this user.' });
        return;
      }
      // With a booking fee on, messaging a host you have no trip connection with requires booking.
      if (bookingFees.enabled && !(await bookingFees.canMessageWithoutFee(req.auth.userId, otherUserId))) {
        res.status(402).json({ code: 'BOOKING_FEE_REQUIRED', tripId: req.body.tripId || null, fee: bookingFees.fee, message: `Book a seat on one of their trips (₹${bookingFees.fee} booking fee) to message this host.` });
        return;
      }
      const conversation = await service.findOrCreateConversation(req.auth.userId, otherUserId, req.body.tripId || null);
      res.status(201).json(conversation);
    } catch (error) {
      next(error);
    }
  });

  async function requireConversationAccess(req, res, next) {
    try {
      const conversation = await service.getConversationById(req.params.conversationId);
      if (!conversation) { res.status(404).json({ message: 'Conversation not found.' }); return; }
      const uid = Number(req.auth.userId);
      if (uid !== Number(conversation.userOneId) && uid !== Number(conversation.userTwoId)) {
        res.status(403).json({ message: 'Not authorised.' }); return;
      }
      req.conversation = conversation;
      next();
    } catch (error) {
      next(error);
    }
  }

  router.get('/conversations/:conversationId/messages', requireAuth, requireConversationAccess, async (req, res, next) => {
    try {
      res.json(await service.getConversationMessages(req.params.conversationId));
    } catch (error) {
      next(error);
    }
  });

  router.get('/conversations/:conversationId/messages/stream', async (req, res, next) => {
    try {
      const token = req.query.token;
      const session = await sessions.resolve(token);
      if (!session) { res.status(401).end(); return; }
      const conversation = await service.getConversationById(req.params.conversationId);
      const uid = Number(session.userId);
      if (!conversation || (uid !== Number(conversation.userOneId) && uid !== Number(conversation.userTwoId))) {
        res.status(403).end(); return;
      }
      const { conversationId } = req.params;
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      res.flushHeaders();

      if (!conversationSseClients.has(conversationId)) conversationSseClients.set(conversationId, new Set());
      conversationSseClients.get(conversationId).add(res);

      const heartbeat = setInterval(() => res.write(':heartbeat\n\n'), 25000);
      req.on('close', () => {
        clearInterval(heartbeat);
        conversationSseClients.get(conversationId)?.delete(res);
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/conversations/:conversationId/messages', requireAuth, requireConversationAccess, async (req, res, next) => {
    try {
      const text = (req.body.message || '').trim();
      if (!text) { res.status(400).json({ message: 'message is required.' }); return; }
      const otherPartyId = Number(req.conversation.userOneId) === Number(req.auth.userId) ? req.conversation.userTwoId : req.conversation.userOneId;
      if (await service.isBlockedEitherWay(req.auth.userId, otherPartyId)) {
        res.status(403).json({ message: 'Unable to message this user.' });
        return;
      }
      const message = await service.createDirectMessage(req.params.conversationId, req.auth.userId, text);
      const clients = conversationSseClients.get(req.params.conversationId);
      if (clients) {
        const payload = `data: ${JSON.stringify(message)}\n\n`;
        clients.forEach((client) => client.write(payload));
      }
      res.status(201).json(message);
      pushToUsers(service, [otherPartyId], `New message from ${message.senderName}`, text.slice(0, 80), { conversationId: req.params.conversationId, page: 'dm' })
        .catch((err) => console.error('[push] dm notify failed:', err?.message ?? err));
      notifyUser(otherPartyId, 'direct_message', `New message from ${message.senderName}`, text.slice(0, 80), null, Number(req.params.conversationId)).catch(() => {});
    } catch (error) {
      next(error);
    }
  });

  router.patch('/conversations/:conversationId/read', requireAuth, requireConversationAccess, async (req, res, next) => {
    try {
      await service.markConversationRead(req.params.conversationId, req.auth.userId);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  router.get('/hosts/:hostId/dashboard', async (req, res, next) => {
    try {
      res.json(await service.getHostDashboard(req.params.hostId));
    } catch (error) {
      next(error);
    }
  });

  router.post('/auth/login', async (req, res, next) => {
    try {
      const user = await service.login(req.body);
      if (!user) {
        res.status(401).json({ message: 'Invalid email or password' });
        return;
      }
      const token = await sessions.create(user.id);
      res.json({ token, user: { ...user, isAdmin: !!env.adminUserId && user.id === env.adminUserId } });
    } catch (error) {
      next(error);
    }
  });

  router.post('/auth/register', async (req, res, next) => {
    try {
      const { name, email, phone, city, password, role, gender } = req.body;
      if (!isNonEmptyString(name, 120)) {
        res.status(400).json({ message: 'Name is required and must be 120 characters or fewer.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ message: 'A valid email address is required.' });
        return;
      }
      if (!isValidPhone(phone)) {
        res.status(400).json({ message: 'A valid phone number is required.' });
        return;
      }
      if (!isNonEmptyString(city, 80)) {
        res.status(400).json({ message: 'City is required and must be 80 characters or fewer.' });
        return;
      }
      if (!isStrongPassword(password)) {
        res.status(400).json({ message: 'Password must be at least 8 characters and include a letter and a number.' });
        return;
      }
      if (role && !['host', 'traveler', 'both'].includes(role)) {
        res.status(400).json({ message: 'Invalid role.' });
        return;
      }
      if (gender && !['female', 'male', 'prefer_not_to_say'].includes(gender)) {
        res.status(400).json({ message: 'Invalid gender value.' });
        return;
      }
      const user = await service.register(req.body);
      const token = await sessions.create(user.id);
      // Send verification email (non-blocking — don't fail registration if email fails)
      service.createEmailVerificationToken(user.id).then((result) => {
        if (result) {
          const verifyUrl = `${env.appBaseUrl}/verify-email?token=${result.rawToken}`;
          console.log(`[email] Sending verification to ${result.email}: ${verifyUrl}`);
          sendEmailVerificationEmail(result.email, verifyUrl).catch((err) => {
            console.error(`[email] Verification send failed for ${result.email}:`, err?.message ?? err);
            console.log(`[email] Manual verify link: ${verifyUrl}`);
          });
        }
      }).catch((err) => console.error('[email] createEmailVerificationToken error:', err?.message ?? err));
      sendWelcomeEmail(user.email, user.name).catch((err) => console.error('[email] sendWelcomeEmail failed:', err?.message ?? err));
      res.status(201).json({ token, user });
    } catch (error) {
      if (error.code === 'EMAIL_EXISTS' || error.errno === 1062) {
        res.status(409).json({ message: 'This email address is already registered.' });
        return;
      }
      next(error);
    }
  });

  // ── Booking fee ─────────────────────────────────────────────────────────────

  router.get('/config', (req, res) => {
    res.json({ bookingFee: bookingFees.fee, paymentProvider: env.paymentProvider });
  });

  router.get('/trips/:tripId/booking-fee', requireAuth, async (req, res, next) => {
    try {
      const paid = bookingFees.enabled ? await bookingFees.hasPaid(req.params.tripId, req.auth.userId) : false;
      res.json({ fee: bookingFees.fee, required: bookingFees.enabled && !paid, paid });
    } catch (error) {
      next(error);
    }
  });

  router.post('/trips/:tripId/booking-fee/order', requireAuth, async (req, res, next) => {
    try {
      if (!bookingFees.enabled) {
        res.status(400).json({ message: 'There is no booking fee right now.' });
        return;
      }
      const trip = await service.getTripById(req.params.tripId);
      if (!trip) {
        res.status(404).json({ message: 'Trip not found.' });
        return;
      }
      if (Number(trip.host.id) === Number(req.auth.userId)) {
        res.status(400).json({ message: 'Hosts don\'t pay a booking fee on their own trip.' });
        return;
      }
      if (await bookingFees.hasPaid(trip.id, req.auth.userId)) {
        res.status(409).json({ message: 'You have already paid the booking fee for this trip.' });
        return;
      }
      if (await service.isBlockedEitherWay(req.auth.userId, trip.host.id)) {
        res.status(403).json({ message: 'Unable to book this trip.' });
        return;
      }
      const request = await bookingFees.getRequestForTripUser(trip.id, req.auth.userId);
      const holdingSeat = request?.status === 'awaiting_payment';
      if (!holdingSeat) {
        // Paying up front (e.g. to message the host) — same eligibility as requesting to join.
        if (trip.status !== 'open') {
          res.status(400).json({ message: 'This trip is not open for bookings.' });
          return;
        }
        const traveler = await service.getCurrentUser(req.auth.userId);
        const genderError = genderPreferenceError(trip.genderPreference, traveler?.gender, 'traveler');
        if (genderError) {
          res.status(403).json({ message: genderError });
          return;
        }
      }
      const order = await bookingFees.createOrder(trip.id, req.auth.userId);
      res.status(201).json({ orderId: order.id, amount: order.amount, provider: order.provider });
    } catch (error) {
      next(error);
    }
  });

  // Test-only stand-in for a real gateway: instantly marks the order paid.
  router.post('/booking-fee/orders/:orderId/mock-pay', requireAuth, async (req, res, next) => {
    try {
      if (env.paymentProvider !== 'mock') {
        res.status(404).json({ message: 'Not found.' });
        return;
      }
      const order = await bookingFees.getOrder(req.params.orderId);
      if (!order || Number(order.userId) !== Number(req.auth.userId)) {
        res.status(404).json({ message: 'Order not found.' });
        return;
      }
      const result = await bookingFees.confirmPayment(order, `mock_${order.id}_${Date.now()}`);
      if (!result) {
        res.status(409).json({ message: 'This order was already processed.' });
        return;
      }
      res.json({ paid: true, confirmedSeat: result.confirmedSeat });
      if (result.confirmedSeat) {
        const info = await service.getRequestById(result.requestId);
        if (info) {
          notifyUser(info.hostUserId, 'booking_confirmed', 'Seat confirmed', `${info.travelerName} paid and confirmed their seat on "${info.tripTitle}".`, info.tripId).catch(() => {});
          pushToUsers(service, [info.hostUserId], 'Seat confirmed', `${info.travelerName} confirmed their seat on "${info.tripTitle}"`, { tripId: String(info.tripId) }).catch(() => {});
        }
      }
    } catch (error) {
      next(error);
    }
  });

  router.post('/auth/google', async (req, res, next) => {
    try {
      if (!env.googleClientIds.length) {
        res.status(503).json({ message: 'Google sign-in is not configured.' });
        return;
      }
      const { idToken } = req.body;
      if (!isNonEmptyString(idToken, 4096)) {
        res.status(400).json({ message: 'idToken is required.' });
        return;
      }
      let payload;
      try {
        const ticket = await googleOAuthClient.verifyIdToken({ idToken, audience: env.googleClientIds });
        payload = ticket.getPayload();
      } catch {
        res.status(401).json({ message: 'Google sign-in failed. Please try again.' });
        return;
      }
      if (!payload?.sub || !payload.email) {
        res.status(401).json({ message: 'Google sign-in failed. Please try again.' });
        return;
      }
      const result = await service.loginWithGoogle({
        sub: payload.sub,
        email: payload.email.toLowerCase(),
        emailVerified: payload.email_verified === true,
        name: payload.name
      });
      if (!result) {
        res.status(403).json({ message: 'This account has been deleted.' });
        return;
      }
      const { user, created } = result;
      const token = await sessions.create(user.id);
      if (created) {
        sendWelcomeEmail(user.email, user.name).catch((err) => console.error('[email] sendWelcomeEmail failed:', err?.message ?? err));
      }
      res.status(created ? 201 : 200).json({
        token,
        user: { ...user, isAdmin: !!env.adminUserId && user.id === env.adminUserId },
        needsProfile: !user.phone || !user.city
      });
    } catch (error) {
      if (error.code === 'GOOGLE_EMAIL_UNVERIFIED') {
        res.status(400).json({ message: error.message });
        return;
      }
      next(error);
    }
  });

  // Fills phone/city/gender for accounts created via Google. Only usable while the profile is
  // still incomplete — afterwards these fields go through PATCH /me and the phone OTP flow.
  router.post('/me/complete-profile', requireAuth, async (req, res, next) => {
    try {
      const current = await service.getCurrentUser(req.auth.userId);
      if (!current) {
        res.status(404).json({ message: 'User not found.' });
        return;
      }
      if (current.phone && current.city) {
        res.status(409).json({ message: 'Your profile is already complete.' });
        return;
      }
      const { phone, city, gender, role } = req.body;
      if (!isValidPhone(phone)) {
        res.status(400).json({ message: 'A valid phone number is required.' });
        return;
      }
      if (!isNonEmptyString(city, 80)) {
        res.status(400).json({ message: 'City is required and must be 80 characters or fewer.' });
        return;
      }
      if (!current.gender && !['female', 'male', 'prefer_not_to_say'].includes(gender)) {
        res.status(400).json({ message: 'Please select how you identify.' });
        return;
      }
      if (role && !['host', 'traveler', 'both'].includes(role)) {
        res.status(400).json({ message: 'Invalid role.' });
        return;
      }
      const user = await service.completeProfile(req.auth.userId, { phone, city: city.trim(), gender, role });
      res.json(user);
    } catch (error) {
      next(error);
    }
  });

  router.post('/auth/logout', requireAuth, async (req, res) => {
    await sessions.revoke(req.token);
    res.json({ success: true });
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const user = await service.getCurrentUser(req.auth.userId);
      const pendingAvatar = await service.getPendingImageReviewForTarget('avatar', req.auth.userId);
      res.json({
        ...user,
        isAdmin: !!env.adminUserId && req.auth.userId === env.adminUserId,
        pendingAvatarUrl: pendingAvatar?.imageUrl || null
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/me/notifications', requireAuth, async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      res.json(await service.getNotifications(req.auth.userId));
    } catch (error) { next(error); }
  });

  router.get('/me/notifications/unread-count', requireAuth, async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store');
      const count = await service.getUnreadCount(req.auth.userId);
      res.json({ count });
    } catch (error) { next(error); }
  });

  router.patch('/me/notifications/read-all', requireAuth, async (req, res, next) => {
    try {
      await service.markAllNotificationsRead(req.auth.userId);
      res.json({ ok: true });
    } catch (error) { next(error); }
  });

  router.get('/me/notifications/stream', async (req, res, next) => {
    try {
      const session = await sessions.resolve(req.query.token);
      if (!session) { res.status(401).end(); return; }
      const uid = String(session.userId);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      res.flushHeaders();

      if (!notificationSseClients.has(uid)) notificationSseClients.set(uid, new Set());
      notificationSseClients.get(uid).add(res);

      const heartbeat = setInterval(() => res.write(':heartbeat\n\n'), 25000);
      req.on('close', () => {
        clearInterval(heartbeat);
        notificationSseClients.get(uid)?.delete(res);
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/me/fcm-token', requireAuth, async (req, res, next) => {
    try {
      const { token } = req.body;
      if (!token) { res.status(400).json({ message: 'token is required' }); return; }
      await service.saveFcmToken(req.auth.userId, token);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  router.post('/me/phone/send-otp', requireAuth, async (req, res, next) => {
    try {
      const digits = (req.body.phone || '').replace(/\D/g, '').slice(-10);
      if (digits.length !== 10) {
        res.status(400).json({ message: 'Enter a valid 10-digit phone number.' });
        return;
      }
      const sessionId = await sendPhoneOtp(`+91${digits}`);
      if (!sessionId) {
        res.status(503).json({ message: 'SMS verification is not configured yet.' });
        return;
      }
      await service.createPhoneVerificationSession(req.auth.userId, digits, sessionId);
      res.json({ ok: true });
    } catch (error) {
      console.error('[sms] send OTP failed:', error?.message ?? error);
      res.status(502).json({ message: 'Failed to send OTP. Please try again.' });
    }
  });

  router.post('/me/phone/verify-otp', requireAuth, async (req, res, next) => {
    try {
      const otp = (req.body.otp || '').trim();
      if (!otp) { res.status(400).json({ message: 'Enter the code sent to your phone.' }); return; }
      const session = await service.getPhoneVerificationSession(req.auth.userId);
      if (!session) {
        res.status(400).json({ message: 'No pending verification. Please request a new code.' });
        return;
      }
      const matched = await verifyPhoneOtp(session.sessionId, otp);
      if (!matched) {
        res.status(400).json({ message: 'Incorrect code. Please try again.' });
        return;
      }
      await service.markPhoneVerified(req.auth.userId, session.phone);
      res.json(await service.getCurrentUser(req.auth.userId));
    } catch (error) {
      console.error('[sms] verify OTP failed:', error?.message ?? error);
      res.status(502).json({ message: 'Verification failed. Please try again.' });
    }
  });

  router.get('/trips/:tripId/reviews', async (req, res, next) => {
    try {
      res.json(await service.getTripReviews(req.params.tripId));
    } catch (error) {
      next(error);
    }
  });

  router.post('/trips/:tripId/reviews', requireAuth, async (req, res, next) => {
    try {
      const { revieweeUserId, rating, comment } = req.body;
      if (!revieweeUserId || !Number.isInteger(Number(rating)) || rating < 1 || rating > 5) {
        res.status(400).json({ message: 'revieweeUserId and a whole-number rating (1–5) are required.' });
        return;
      }
      if (comment !== undefined && comment !== null && String(comment).length > 2000) {
        res.status(400).json({ message: 'Comment must be 2000 characters or fewer.' });
        return;
      }
      const result = await service.submitReview(req.params.tripId, req.auth.userId, revieweeUserId, rating, comment);
      res.status(201).json(result);
    } catch (error) {
      if (error.code === 'TRIP_NOT_COMPLETED') {
        res.status(400).json({ message: 'Reviews can only be submitted for completed trips.' });
        return;
      }
      if (error.code === 'NOT_PARTICIPANT') {
        res.status(403).json({ message: 'You must be a participant to review this trip.' });
        return;
      }
      if (error.code === 'SELF_REVIEW') {
        res.status(400).json({ message: 'You cannot review yourself.' });
        return;
      }
      if (error.errno === 1062) {
        res.status(409).json({ message: 'You have already reviewed this person for this trip.' });
        return;
      }
      next(error);
    }
  });

  router.get('/users/:userId', async (req, res, next) => {
    try {
      const user = await service.getUserById(req.params.userId);
      if (!user) {
        res.status(404).json({ message: 'User not found' });
        return;
      }
      res.json(user);
    } catch (error) {
      next(error);
    }
  });

  router.get('/users/:userId/reviews', async (req, res, next) => {
    try {
      res.json(await service.getUserReviews(req.params.userId));
    } catch (error) {
      next(error);
    }
  });

  router.get('/users/:userId/trips', async (req, res, next) => {
    try {
      res.json(await service.getPublicUserTrips(req.params.userId));
    } catch (error) {
      next(error);
    }
  });

  router.post('/auth/verify-email', async (req, res, next) => {
    try {
      const { token } = req.body;
      if (!token) { res.status(400).json({ message: 'Token is required.' }); return; }
      const ok = await service.verifyEmailToken(token);
      if (!ok) {
        res.status(400).json({ message: 'This verification link is invalid or has expired. Please request a new one.' });
        return;
      }
      res.json({ message: 'Email verified successfully.' });
    } catch (error) {
      next(error);
    }
  });

  router.post('/auth/resend-verification', requireAuth, async (req, res, next) => {
    try {
      const result = await service.createEmailVerificationToken(req.auth.userId);
      if (result) {
        const verifyUrl = `${env.appBaseUrl}/verify-email?token=${result.rawToken}`;
        await sendEmailVerificationEmail(result.email, verifyUrl);
      }
      res.json({ message: 'Verification email sent.' });
    } catch (error) {
      next(error);
    }
  });

  router.post('/auth/forgot-password', async (req, res, next) => {
    try {
      const { email } = req.body;
      if (!email) { res.status(400).json({ message: 'Email is required.' }); return; }
      const result = await service.createPasswordResetToken(email);
      if (result) {
        const resetUrl = `${env.appBaseUrl}/reset-password?token=${result.rawToken}`;
        await sendPasswordResetEmail(result.email, resetUrl);
      }
      // Always respond with success to avoid revealing whether the email exists
      res.json({ message: 'If that email is registered, a reset link has been sent.' });
    } catch (error) {
      next(error);
    }
  });

  router.post('/auth/reset-password', async (req, res, next) => {
    try {
      const { token, password } = req.body;
      if (!token || !isStrongPassword(password)) {
        res.status(400).json({ message: 'A valid token and a password of at least 8 characters, including a letter and a number, are required.' });
        return;
      }
      const user = await service.resetPasswordByToken(token, password);
      if (!user) {
        res.status(400).json({ message: 'This reset link is invalid or has expired. Please request a new one.' });
        return;
      }
      sendPasswordChangedEmail(user.email, user.name).catch((err) => console.error('[email] sendPasswordChangedEmail failed:', err?.message ?? err));
      res.json({ message: 'Password updated successfully. You can now sign in.' });
    } catch (error) {
      next(error);
    }
  });

  router.get('/me/saved', requireAuth, async (req, res, next) => {
    try {
      const trips = await service.getSavedTrips(req.auth.userId);
      res.json(trips);
    } catch (err) { next(err); }
  });

  router.post('/me/saved/:tripId', requireAuth, async (req, res, next) => {
    try {
      await service.saveTrip(req.auth.userId, Number(req.params.tripId));
      res.json({ saved: true });
    } catch (err) { next(err); }
  });

  router.delete('/me/saved/:tripId', requireAuth, async (req, res, next) => {
    try {
      await service.unsaveTrip(req.auth.userId, Number(req.params.tripId));
      res.json({ saved: false });
    } catch (err) { next(err); }
  });

  router.get('/me/saved/:tripId', requireAuth, async (req, res, next) => {
    try {
      const saved = await service.isTripSaved(req.auth.userId, Number(req.params.tripId));
      res.json({ saved });
    } catch (err) { next(err); }
  });

  router.post('/users/:userId/block', requireAuth, async (req, res, next) => {
    try {
      const blockedUserId = Number(req.params.userId);
      if (!blockedUserId || blockedUserId === Number(req.auth.userId)) {
        res.status(400).json({ message: 'A valid userId is required.' });
        return;
      }
      await service.blockUser(req.auth.userId, blockedUserId);
      res.status(201).json({ blocked: true });
    } catch (error) { next(error); }
  });

  router.delete('/users/:userId/block', requireAuth, async (req, res, next) => {
    try {
      await service.unblockUser(req.auth.userId, Number(req.params.userId));
      res.json({ blocked: false });
    } catch (error) { next(error); }
  });

  router.get('/me/blocks', requireAuth, async (req, res, next) => {
    try {
      res.json(await service.getMyBlockedUsers(req.auth.userId));
    } catch (error) { next(error); }
  });

  const REPORT_REASONS = ['harassment', 'unsafe_behavior', 'no_show', 'fake_profile', 'spam', 'sos_triggered', 'other'];

  router.post('/reports', requireAuth, async (req, res, next) => {
    try {
      const { reportedUserId, tripId, conversationId, reason, details, alsoBlock } = req.body;
      if (!REPORT_REASONS.includes(reason)) {
        res.status(400).json({ message: 'A valid reason is required.' });
        return;
      }
      if (details !== undefined && details !== null && String(details).length > 1000) {
        res.status(400).json({ message: 'Details must be 1000 characters or fewer.' });
        return;
      }
      const report = await service.createReport({
        reporterUserId: req.auth.userId,
        reportedUserId: reportedUserId ? Number(reportedUserId) : null,
        tripId: tripId ? Number(tripId) : null,
        conversationId: conversationId ? Number(conversationId) : null,
        reason, details
      });
      if (alsoBlock && reportedUserId) {
        await service.blockUser(req.auth.userId, Number(reportedUserId));
      }
      res.status(201).json({ id: report.id });
      if (env.adminEmail) {
        sendReportAlertEmail(env.adminEmail, report).catch((err) => console.error('[email] sendReportAlertEmail failed:', err?.message ?? err));
      }
      if (env.adminUserId) {
        pushToUsers(service, [env.adminUserId], `New report: ${reason}`, `From ${report.reporterName}`, {})
          .catch((err) => console.error('[push] report alert failed:', err?.message ?? err));
        notifyUser(env.adminUserId, 'report_filed', '🚩 New report filed', `${report.reporterName} reported ${report.reportedName || 'an issue'} (${reason})`, report.tripId).catch(() => {});
      }
    } catch (error) { next(error); }
  });

  router.post('/trips/:tripId/sos', requireAuth, async (req, res, next) => {
    try {
      const tripId = Number(req.params.tripId);
      const participantIds = await service.getTripParticipantUserIds(tripId);
      if (!participantIds.map(Number).includes(Number(req.auth.userId))) {
        res.status(403).json({ message: 'You are not a participant on this trip.' });
        return;
      }
      const { latitude, longitude } = req.body;
      const sos = await service.createSosEvent({ userId: req.auth.userId, tripId, latitude, longitude });
      await service.createReport({
        reporterUserId: req.auth.userId,
        reportedUserId: null,
        tripId,
        reason: 'sos_triggered',
        details: latitude && longitude ? `SOS at ${latitude}, ${longitude}` : 'SOS triggered (no location shared)',
        severity: 'critical'
      });
      res.status(201).json({ ok: true });
      if (env.adminEmail) {
        sendSosAlertEmail(env.adminEmail, sos).catch((err) => console.error('[email] sendSosAlertEmail failed:', err?.message ?? err));
      }
      if (env.adminUserId) {
        pushToUsers(service, [env.adminUserId], '🆘 SOS triggered!', `${sos.userName} on "${sos.tripTitle}"`, { tripId })
          .catch((err) => console.error('[push] SOS alert failed:', err?.message ?? err));
        notifyUser(env.adminUserId, 'sos_triggered', '🆘 SOS triggered!', `${sos.userName} triggered SOS on "${sos.tripTitle}"`, tripId).catch(() => {});
      }
    } catch (error) { next(error); }
  });

  router.post('/contact', async (req, res, next) => {
    try {
      const { name, email, subject, message } = req.body;
      if (!isNonEmptyString(name, 255)) {
        res.status(400).json({ message: 'Name is required and must be 255 characters or fewer.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ message: 'A valid email address is required.' });
        return;
      }
      if (!isNonEmptyString(subject, 255)) {
        res.status(400).json({ message: 'Subject is required and must be 255 characters or fewer.' });
        return;
      }
      if (!isNonEmptyString(message, 5000)) {
        res.status(400).json({ message: 'Message is required and must be 5000 characters or fewer.' });
        return;
      }
      await service.submitContactMessage({ name, email, subject, message });
      res.status(201).json({ message: 'Message received. We\'ll get back to you shortly.' });
    } catch (error) {
      next(error);
    }
  });

  router.post('/internal/send-reminders', async (req, res, next) => {
    try {
      if (!env.internalCronSecret || req.headers['x-internal-secret'] !== env.internalCronSecret) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }

      const results = { sent24h: 0, sentShort: 0, bookingHoldsExpired: 0, bookingFeeReminders: 0 };

      results.bookingHoldsExpired = await expireOverdueBookingHolds();
      for (const requestId of await bookingFees.claimHoldsNeedingReminder(240)) {
        const info = await service.getRequestById(requestId);
        if (!info) continue;
        const body = `Only a few hours left to pay the ₹${bookingFees.fee} booking fee and confirm your seat on "${info.tripTitle}".`;
        pushToUsers(service, [info.travelerUserId], 'Confirm your seat', body, { tripId: String(info.tripId) }).catch(() => {});
        notifyUser(info.travelerUserId, 'booking_fee_reminder', '⏳ Confirm your seat', body, info.tripId).catch(() => {});
        results.bookingFeeReminders++;
      }

      const trips24h = await service.getTripsNeeding24hReminder();
      for (const trip of trips24h) {
        const contacts = await service.getTripParticipantContacts(trip.id);
        const tripUrl = `${env.appBaseUrl}/trips/${trip.id}`;
        const departureDateStr = new Date(trip.departureDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
        const departureTimeStr = (trip.departureTime || '').slice(0, 5);
        for (const contact of contacts) {
          sendTripReminderEmail(contact.email, contact.name, trip.title, trip.origin, trip.destination, departureDateStr, departureTimeStr, trip.meetingPoint, tripUrl)
            .catch((err) => console.error('[email] sendTripReminderEmail failed:', err?.message ?? err));
        }
        const ids = contacts.map((c) => c.id);
        pushToUsers(service, ids, 'Trip tomorrow!', `"${trip.title}" departs tomorrow at ${departureTimeStr}.`, { tripId: trip.id })
          .catch((err) => console.error('[push] 24h reminder failed:', err?.message ?? err));
        ids.forEach((uid) => notifyUser(uid, 'trip_reminder_24h', '🚗 Trip tomorrow!', `"${trip.title}" departs tomorrow at ${departureTimeStr}.`, trip.id).catch(() => {}));
        await service.markReminderSent(trip.id, '24h');
        results.sent24h++;
      }

      const tripsShort = await service.getTripsNeedingShortReminder();
      for (const trip of tripsShort) {
        const departureTimeStr = (trip.departureTime || '').slice(0, 5);
        const ids = await service.getTripParticipantUserIds(trip.id);
        pushToUsers(service, ids, 'Trip starting soon!', `"${trip.title}" departs at ${departureTimeStr}. Get ready!`, { tripId: trip.id })
          .catch((err) => console.error('[push] short reminder failed:', err?.message ?? err));
        ids.forEach((uid) => notifyUser(uid, 'trip_reminder_short', '⏰ Trip starting soon!', `"${trip.title}" departs at ${departureTimeStr}. Get ready!`, trip.id).catch(() => {}));
        await service.markReminderSent(trip.id, 'short');
        results.sentShort++;
      }

      // 3. Departure grace period passed: auto-close 0-participant trips, kick off
      //    arrival-confirmation verification for everyone else.
      const pastGrace = await service.getTripsPastGraceAwaitingAction();
      for (const trip of pastGrace) {
        if (Number(trip.approvedCount) === 0) {
          await service.expireTripNoParticipants(trip.id);
          notifyUser(trip.hostUserId, 'trip_expired', 'Trip expired', `"${trip.title}" had no travelers and was automatically closed.`, trip.id).catch(() => {});
        } else {
          await service.kickoffVerification(trip.id);
          const ids = await service.getTripParticipantUserIds(trip.id);
          const travelerIds = ids.filter((id) => Number(id) !== Number(trip.hostUserId));
          pushToUsers(service, travelerIds, 'Has the host arrived?', `Please confirm whether the host showed up for "${trip.title}".`, { tripId: trip.id })
            .catch((err) => console.error('[push] verification kickoff notify failed:', err?.message ?? err));
          travelerIds.forEach((uid) => notifyUser(uid, 'host_arrival_check', 'Has the host arrived?', `Please confirm whether the host showed up for "${trip.title}".`, trip.id).catch(() => {}));
          notifyUser(trip.hostUserId, 'trip_verification_kickoff', 'Participants are confirming your arrival', `Your participants are being asked to confirm whether you arrived for "${trip.title}". You can still start or cancel the trip yourself at any time.`, trip.id).catch(() => {});
        }
      }
      results.pastGrace = pastGrace.length;

      // 4. Recompute verdicts for trips still awaiting verification (catches the 24h timeout).
      const pendingIds = await service.getTripsNeedingVerificationRecompute();
      for (const id of pendingIds) await recomputeVerificationVerdict(id);
      results.verificationRecomputed = pendingIds.length;

      // 5. Nudge the host once a trip's end date has passed with no completion.
      const needsPrompt = await service.getTripsForCompletionPrompt();
      for (const trip of needsPrompt) {
        await service.markCompletionPromptSent(trip.id);
        notifyUser(trip.hostUserId, 'trip_completion_prompt', 'Mark this trip as completed?', `Looks like "${trip.title}" has ended. Mark it as completed.`, trip.id).catch(() => {});
      }
      results.completionPrompted = needsPrompt.length;

      // 6. Auto-complete if the host still hasn't acted 24h after that nudge.
      const needsAutoComplete = await service.getTripsForAutoComplete();
      for (const trip of needsAutoComplete) {
        await service.autoCompleteTrip(trip.id);
        notifyTripCompleted(trip, null).catch(() => {});
      }
      results.autoCompleted = needsAutoComplete.length;

      res.json(results);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
