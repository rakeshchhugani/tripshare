import { env } from '../config/env.js';

const BASE_URL = 'https://2factor.in/API/V1';

export async function sendPhoneOtp(phoneWithCountryCode) {
  if (!env.twoFactorApiKey) {
    console.log(`[sms] TWOFACTOR_API_KEY not set. Would send OTP to ${phoneWithCountryCode}`);
    return null;
  }
  const url = `${BASE_URL}/${env.twoFactorApiKey}/SMS/${encodeURIComponent(phoneWithCountryCode)}/AUTOGEN`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.Status !== 'Success') {
    throw new Error(data.Details || 'Failed to send OTP');
  }
  return data.Details; // session id
}

export async function verifyPhoneOtp(sessionId, otp) {
  if (!env.twoFactorApiKey) return false;
  const url = `${BASE_URL}/${env.twoFactorApiKey}/SMS/VERIFY/${encodeURIComponent(sessionId)}/${encodeURIComponent(otp)}`;
  const res = await fetch(url);
  const data = await res.json();
  return data.Status === 'Success';
}
