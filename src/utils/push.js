import { GoogleAuth } from 'google-auth-library';
import { env } from '../config/env.js';

const FCM_ENDPOINT = 'https://fcm.googleapis.com/v1/projects/tripshare-4e403/messages:send';

let authClient = null;

async function getAccessToken() {
  if (!env.firebaseServiceAccount) {
    console.warn('[push] Skipping send: FIREBASE_SERVICE_ACCOUNT is not configured.');
    return null;
  }
  try {
    if (!authClient) {
      const serviceAccount = JSON.parse(env.firebaseServiceAccount);
      authClient = new GoogleAuth({
        credentials: serviceAccount,
        scopes: ['https://www.googleapis.com/auth/firebase.messaging']
      });
    }
    const client = await authClient.getClient();
    const tokenResponse = await client.getAccessToken();
    return tokenResponse.token;
  } catch (err) {
    console.error('[push] auth failed — check FIREBASE_SERVICE_ACCOUNT is valid JSON with messaging permissions:', err?.message ?? err);
    return null;
  }
}

export async function sendPushToTokens(tokens, title, body, data = {}) {
  if (!tokens?.length) return [];
  const accessToken = await getAccessToken();
  if (!accessToken) return [];
  console.log(`[push] sending "${title}" to ${tokens.length} device(s)`);

  const stringData = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)]));
  const unregistered = [];

  await Promise.allSettled(tokens.map(async (token) => {
    try {
      const res = await fetch(FCM_ENDPOINT, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: {
            token,
            notification: { title, body },
            data: stringData,
            android: { priority: 'high' }
          }
        })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const errorCode = err?.error?.details?.[0]?.errorCode;
        if (errorCode === 'UNREGISTERED') {
          unregistered.push(token);
        } else {
          console.error(`[push] token ${token.slice(0, 20)}... failed:`, JSON.stringify(err));
        }
      }
    } catch (err) {
      console.error(`[push] token ${token.slice(0, 20)}... error:`, err?.message ?? err);
    }
  }));

  return unregistered;
}
