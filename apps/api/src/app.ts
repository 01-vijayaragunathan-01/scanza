import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import { uploadRoot } from './lib/uploads';
import helmet from 'helmet';
import hpp from 'hpp';
import { env } from './config/env';
import { corsMiddleware } from './middlewares/cors';
import { errorHandler } from './middlewares/errorHandler';
import { httpLogger } from './middlewares/httpLogger';
import { materializeQuery } from './middlewares/materializeQuery';
import { notFound } from './middlewares/notFound';
import { globalRateLimit } from './middlewares/rateLimit';
import { requestId } from './middlewares/requestId';
import { apiRouter } from './routes';

function parseTrustProxy(value: string): boolean | number | string {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value; // e.g. "loopback", "10.0.0.0/8"
}

export function createApp(): Express {
  const app = express();

  app.set('trust proxy', parseTrustProxy(env.TRUST_PROXY));
  app.disable('x-powered-by');

  app.use(requestId);
  app.use(httpLogger);
  app.use(helmet());
  // Uploaded images: Nginx serves /uploads in production (SCANZAA.md Part 10); the API does it elsewhere.
  // CORP cross-origin so the web app (another origin in dev) may show them.
  if (env.NODE_ENV !== 'production') {
    app.use(
      '/uploads',
      (_req, res, next) => {
        res.set('Cross-Origin-Resource-Policy', 'cross-origin');
        next();
      },
      express.static(uploadRoot(), {
        index: false,
        dotfiles: 'deny',
        immutable: true,
        maxAge: '30d',
      }),
    );
  }
  app.use(corsMiddleware);
  app.use(globalRateLimit);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(materializeQuery);
  app.use(hpp());

  app.use('/api/v1', apiRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
