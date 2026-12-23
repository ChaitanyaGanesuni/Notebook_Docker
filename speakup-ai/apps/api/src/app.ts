import path from 'node:path';
import { existsSync } from 'node:fs';
import cors from 'cors';
import express, { type Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { Deps } from './deps';
import { errorHandler, missingRoute } from './errors';
import { authRoutes } from './routes/auth';
import { learnerRoutes } from './routes/learner';
import { speechRoutes } from './routes/speech';

export function createApp(deps: Deps): Express {
  const { config, db } = deps;
  const app = express();
  app.disable('x-powered-by');
  if (config.TRUST_PROXY) app.set('trust proxy', config.TRUST_PROXY);
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'script-src': ["'self'"],
          // The browser hands recordings over as blob addresses, which the app reads back before uploading.
          'connect-src': ["'self'", 'blob:'],
          'media-src': ["'self'", 'blob:', 'data:'],
          'img-src': ["'self'", 'data:', 'blob:'],
          'style-src': ["'self'", "'unsafe-inline'"],
          'font-src': ["'self'", 'data:'],
          // A home server is often plain http on the local network.
          'upgrade-insecure-requests': null,
        },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      strictTransportSecurity: false,
    }),
  );
  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
    next();
  });
  // Tokens travel in a header, never a cookie, so another site cannot act as the learner.
  const dev = config.NODE_ENV !== 'production';
  app.use(cors({ origin: config.CORS_ORIGINS.length ? config.CORS_ORIGINS : dev ? true : false, maxAge: 600 }));
  app.use(express.json({ limit: '200kb' }));

  const test = config.NODE_ENV === 'test';
  const limited = (limit: number, minutes: number, message: string, failuresOnly = false) =>
    rateLimit({ windowMs: minutes * 60_000, limit, standardHeaders: 'draft-8', legacyHeaders: false, skipSuccessfulRequests: failuresOnly, skip: () => test && limit > 20, handler: (_req, res) => void res.status(429).json({ error: { code: 'RATE_LIMITED', message } }) });

  app.get('/health', async (_req, res) => {
    const ok = await db.$queryRaw`SELECT 1`.then(() => true, () => false);
    res.status(ok ? 200 : 503).json({ ok });
  });
  const v1 = express.Router();
  v1.use(authRoutes(deps, limited(10, 15, 'Too many sign-in attempts. Wait 15 minutes and try again.', true)));
  v1.use(learnerRoutes(deps));
  v1.use(speechRoutes(deps, limited(40, 1, 'That is a lot of requests. Wait a moment and try again.')));
  app.use('/v1', v1, missingRoute);

  // The same server can deliver the web app, so one address is all a phone browser needs.
  const web = config.WEB_DIST && path.resolve(config.WEB_DIST);
  if (web && existsSync(path.join(web, 'index.html'))) {
    app.use(express.static(web, { index: 'index.html', maxAge: '1h', setHeaders: (res, file) => file.endsWith('.html') && res.setHeader('Cache-Control', 'no-cache') }));
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(web, 'index.html'), { headers: { 'Cache-Control': 'no-cache' } }));
  }
  app.use(missingRoute, errorHandler);
  return app;
}
