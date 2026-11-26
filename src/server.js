import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { env } from './config/env.js';
import { mockRepository } from './repositories/mock-repository.js';
import { createMysqlRepository } from './repositories/mysql-repository.js';
import { createApiRouter } from './routes/api.js';
import { createTripshareService } from './services/tripshare-service.js';
import { createTrackingService } from './services/tracking-service.js';
import { createBookingFeeService } from './services/booking-fee-service.js';
import { createDbSessionStore, createSessionStore } from './utils/auth.js';
import { errorHandler } from './utils/error-handler.js';

const repository = env.useMockData ? mockRepository : createMysqlRepository(env.mysql);
const service = createTripshareService(repository);
const trackingService = createTrackingService(repository);
const bookingFees = createBookingFeeService(repository, env);
const sessions = (!env.useMockData && repository.pool)
  ? createDbSessionStore(repository.pool)
  : createSessionStore();

const app = express();
app.set('trust proxy', 1); // required behind Nginx

const ALLOWED_ORIGINS = [
  'https://coroute.in',
  'https://www.coroute.in',
  'http://localhost:4200',
  'http://localhost',      // Capacitor Android (androidScheme: http)
  'https://localhost',     // Capacitor Android (androidScheme: https)
  'capacitor://localhost', // Capacitor iOS / older Android
];
app.use(cors({
  origin: (origin, cb) => cb(null, !origin || ALLOWED_ORIGINS.includes(origin)),
  credentials: true
}));
app.use(express.json());

const uploadsDir = path.join(process.cwd(), 'uploads');
fs.mkdirSync(path.join(uploadsDir, 'avatars'), { recursive: true });
fs.mkdirSync(path.join(uploadsDir, 'trips'), { recursive: true });
app.use('/uploads', express.static(uploadsDir));

app.use('/api', createApiRouter(service, sessions, trackingService, bookingFees));
app.use(errorHandler);

app.listen(env.port, () => {
  console.log(`Tripshare API listening on http://localhost:${env.port}`);
  console.log(`Data source: ${env.useMockData ? 'mock store' : 'mysql'}`);
  if (!env.firebaseServiceAccount) {
    console.warn('[push] FIREBASE_SERVICE_ACCOUNT is not set — push notifications are disabled. Set it in .env to enable Android push.');
  }
});
