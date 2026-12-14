// First import: puts the .env in place before any other module reads it.
import './config/loadEnv.js';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';

import { dbStatus } from './config/db.js';
import farmsRouter from './modules/farms/farm.routes.js';
import fieldsRouter from './modules/fields/field.routes.js';
import cropsRouter from './modules/crops/crop.routes.js';
import soilRouter from './modules/soil/soil.routes.js';
import assistantRouter from './routes/assistant.js';
import marketRouter from './routes/market.js';
import weatherRouter from './routes/weather.js';
import authRouter from './routes/auth.js';
import communityRouter from './routes/community.js';
import activitiesRouter from './modules/activities/activity.routes.js';
import remindersRouter from './modules/reminders/reminder.routes.js';
import recommendationsRouter from './modules/recommendations/recommendation.routes.js';
import notificationsRouter from './modules/notifications/notification.routes.js';
import pushRouter from './routes/push.js';
import marketplaceRouter, { marketplaceAdminRouter, marketplacePublicRouter } from './modules/marketplace/marketplace.routes.js';
import { pushController } from './controllers/pushController.js';
import { authenticate, requireAuthInProduction } from './middleware/auth.js';
import { getAIProviderStatus } from './ai/index.js';
import { distillationStore } from './ai/distillation/distillationStore.js';
import { exportDistillationToAlpaca, generateOllamaDistilledModelfile } from './ai/distillation/distillationExporter.js';
import { ExpressError } from './utils/ExpressError.js';
import { withRequestCache } from './services/store.js';

export const app = express();

app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: false }));
const capacitorOrigins = ['https://localhost', 'http://localhost', 'capacitor://localhost'];
const configuredOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((v) => v.trim()).filter(Boolean)
  : ['http://localhost:5173', 'http://localhost:5180'];
app.use(
  cors({
    origin: Array.from(new Set([...configuredOrigins, ...capacitorOrigins])),
    credentials: true,
  }),
);
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
// Each request gets its own cache, so repeated owner lookups hit MongoDB once.
app.use((_req, _res, next) => withRequestCache(() => next()));
app.use(authenticate);

if (process.env.NODE_ENV !== 'test') {
  app.use(
    (pinoHttp as any)({
      autoLogging: { ignore: (req: any) => req.url === '/health' || req.url === '/api/v1/health' },
      quietReqLogger: true,
    }),
  );
}

app.use(
  rateLimit({
    windowMs: 60_000,
    max: process.env.NODE_ENV === 'production' ? 120 : 1000,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path === '/health' || req.path === '/api/v1/health' || req.path === '/api/v1/ai/health',
  }),
);

// Health & diagnostic endpoints
app.get(['/health', '/api/v1/health', '/api/v1/ai/health'], async (_req, res) => {
  const database = await dbStatus();
  const aiProviders = getAIProviderStatus();
  res.json({
    ok: true,
    service: 'api',
    version: '4',
    timestamp: new Date().toISOString(),
    dependencies: { database, ai: aiProviders.some((p) => p.available) },
  });
});

app.get('/api/v1/modules', (_req, res) => {
  res.json({
    modules: ['assistant', 'voice', 'scanner', 'crops', 'weather', 'market', 'soil', 'fertilizer', 'economics', 'alerts', 'expert'],
  });
});

app.get('/api/v1/ai/status', (_req, res) => {
  res.json({ providers: getAIProviderStatus() });
});

// Public VAPID key for web push subscription (not sensitive)
app.get('/api/v1/push/vapid-public-key', pushController.vapidKey);

// Auth & public/protected domain routers
app.use('/api/v1/auth', authRouter);

// The shop admin signs in with a password, not a farmer session, so this
// router is mounted before the farmer auth guard. Every route except /login
// checks the admin token itself.
app.use('/api/v1/marketplace/admin', marketplaceAdminRouter);
// Only the publishable key id and the mode, so the checkout page can start.
app.use('/api/v1/marketplace', marketplacePublicRouter);

const protectedRouters: Array<[string, express.Router]> = [
  ['/api/v1/market', marketRouter],
  ['/api/v1/marketplace', marketplaceRouter],
  ['/api/v1/weather', weatherRouter],
  ['/api/v1/community', communityRouter],
  ['/api/v1/assistant', assistantRouter],
  ['/api/v1/farms', farmsRouter],
  ['/api/v1/fields', fieldsRouter],
  ['/api/v1/crops', cropsRouter],
  ['/api/v1/soil', soilRouter],
  ['/api/v1/soil-tests', soilRouter],
  ['/api/v1/activities', activitiesRouter],
  ['/api/v1/reminders', remindersRouter],
  ['/api/v1/recommendations', recommendationsRouter],
  ['/api/v1/notifications', notificationsRouter],
  ['/api/v1/push', pushRouter],
];
for (const [mountPath, router] of protectedRouters) {
  app.use(mountPath, requireAuthInProduction, router);
}

// Cloud-to-local distillation pipeline
app.get('/api/v1/ai/distill', requireAuthInProduction, (_req, res) => {
  const pairs = distillationStore.getAll();
  res.json({ ok: true, totalGoldenPairs: pairs.length, pairs: pairs.slice(-10) });
});

app.post('/api/v1/ai/distill/export', requireAuthInProduction, (_req, res) => {
  const alpaca = exportDistillationToAlpaca();
  const modelfile = generateOllamaDistilledModelfile();
  res.json({
    ok: true,
    message: 'Distillation dataset exported successfully.',
    samplesCount: alpaca.count,
    alpacaPath: alpaca.filePath,
    modelfilePath: modelfile,
  });
});

// 404 & central error handling middleware
app.use((_req, _res, next) => {
  next(new ExpressError(404, 'Not found', 'NOT_FOUND'));
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[API Error]', error);

  if (error instanceof Error && (error.name === 'ZodError' || 'issues' in error)) {
    return res.status(400).json({
      ok: false,
      error: error.message,
      details: (error as any).issues || error.message,
      code: 'VALIDATION_ERROR',
    });
  }

  if (error instanceof ExpressError) {
    return res.status(error.statusCode).json({
      ok: false,
      error: error.message,
      code: error.code,
      ...(error.details !== undefined ? { details: error.details } : {}),
    });
  }

  const message = error instanceof Error ? error.message : 'Internal server error';
  const code = (error as any)?.code || 'INTERNAL_ERROR';
  const status = typeof (error as any)?.status === 'number' ? (error as any).status : 500;
  return res.status(status).json({ ok: false, error: message, code });
});

export default app;
