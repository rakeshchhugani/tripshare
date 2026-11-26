function parseMysqlUrl(url) {
  try {
    const u = new URL(url);
    return {
      host: u.hostname,
      port: Number(u.port || 3306),
      database: u.pathname.replace(/^\//, ''),
      user: u.username,
      password: u.password
    };
  } catch {
    return null;
  }
}

const mysqlUrl = process.env.MYSQL_URL || process.env.DATABASE_URL;
const mysqlFromUrl = mysqlUrl ? parseMysqlUrl(mysqlUrl) : null;

export const env = {
  port: Number(process.env.PORT || 4000),
  useMockData: process.env.USE_MOCK_DATA !== 'false',
  resendApiKey: process.env.RESEND_API_KEY || '',
  appBaseUrl: process.env.APP_BASE_URL || 'http://localhost:4200',
  emailFrom: process.env.EMAIL_FROM || 'Tripshare <onboarding@resend.dev>',
  firebaseServiceAccount: process.env.FIREBASE_SERVICE_ACCOUNT || '',
  twoFactorApiKey: process.env.TWOFACTOR_API_KEY || '',
  internalCronSecret: process.env.INTERNAL_CRON_SECRET || '',
  adminEmail: process.env.ADMIN_EMAIL || '',
  // Booking fee a traveler pays CoRoute to confirm a seat (also unlocks chatting with the host).
  // 0 = switched off: no payment step anywhere. 'mock' provider = fake instant payment for testing.
  bookingFeeInr: Math.max(0, Math.round(Number(process.env.BOOKING_FEE_INR) || 0)),
  paymentProvider: process.env.PAYMENT_PROVIDER || 'mock',
  seatHoldHours: Number(process.env.SEAT_HOLD_HOURS) || 24,
  // OAuth client IDs whose Google ID tokens we accept (web, plus Android once added). Comma-separated.
  googleClientIds: (process.env.GOOGLE_CLIENT_IDS || '').split(',').map((s) => s.trim()).filter(Boolean),
  adminUserId: process.env.ADMIN_USER_ID ? Number(process.env.ADMIN_USER_ID) : null,
  nominatimUserAgent: process.env.NOMINATIM_USER_AGENT || 'CoRoute/1.0 (contact: rakesh.chhugani@gmail.com)',
  mysql: mysqlFromUrl || {
    host: process.env.MYSQL_HOST || process.env.MYSQLHOST || 'localhost',
    port: Number(process.env.MYSQL_PORT || process.env.MYSQLPORT || 3306),
    database: process.env.MYSQL_DATABASE || process.env.MYSQLDATABASE || 'tripshare',
    user: process.env.MYSQL_USER || process.env.MYSQLUSER || 'root',
    password: process.env.MYSQL_PASSWORD || process.env.MYSQLPASSWORD || ''
  }
};
