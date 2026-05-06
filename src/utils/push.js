import admin from 'firebase-admin';
import { env } from '../config/env.js';

let messaging = null;

function getMessaging() {
  if (messaging) return messaging;
  if (!env.firebaseServiceAccount) return null;
  try {
    const serviceAccount = JSON.parse(env.firebaseServiceAccount);
    if (!admin.apps.length) {
      admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
    }
    messaging = admin.messaging();
  } catch (err) {
    console.error('[push] Firebase init failed:', err?.message ?? err);
    return null;
  }
  return messaging;
}

export async function sendPushToTokens(tokens, title, body, data = {}) {
  const m = getMessaging();
  if (!m || !tokens?.length) return;
  const stringData = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)]));
  try {
    const res = await m.sendEachForMulticast({
      notification: { title, body },
      data: stringData,
      tokens,
      android: { priority: 'high' }
    });
    if (res.failureCount > 0) {
      res.responses.forEach((r, i) => {
        if (!r.success) console.error(`[push] token ${tokens[i]} failed:`, r.error?.message);
      });
    }
  } catch (err) {
    console.error('[push] sendEachForMulticast failed:', err?.message ?? err);
  }
}
