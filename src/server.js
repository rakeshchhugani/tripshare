import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { mockRepository } from './repositories/mock-repository.js';
import { createMysqlRepository } from './repositories/mysql-repository.js';
import { createApiRouter } from './routes/api.js';
import { createTripshareService } from './services/tripshare-service.js';
import { createDbSessionStore, createSessionStore } from './utils/auth.js';
import { errorHandler } from './utils/error-handler.js';

const repository = env.useMockData ? mockRepository : createMysqlRepository(env.mysql);
const service = createTripshareService(repository);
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
app.use('/api', createApiRouter(service, sessions));
app.use(errorHandler);

app.listen(env.port, () => {
  console.log(`Tripshare API listening on http://localhost:${env.port}`);
  console.log(`Data source: ${env.useMockData ? 'mock store' : 'mysql'}`);
  if (!env.firebaseServiceAccount) {
    console.warn('[push] FIREBASE_SERVICE_ACCOUNT is not set — push notifications are disabled. Set it in .env to enable Android push.');
  }
});
