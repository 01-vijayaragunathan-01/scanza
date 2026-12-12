import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { isProd } from '../config/env';
import { logger } from '../lib/logger';
import { AppError } from '../utils/AppError';
import { fail } from '../utils/response';

type WithProps = { type?: unknown; code?: unknown; name?: unknown; meta?: unknown };
const props = (err: unknown): WithProps =>
  typeof err === 'object' && err !== null ? (err as WithProps) : {};

/** Central error handler (SCANZAA.md Rule 13). Always answers with the unified error shape. */
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof AppError) {
    if (err.statusCode >= 500) logger.error({ err, requestId: res.locals.requestId }, err.message);
    fail(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    fail(res, 400, 'VALIDATION_ERROR', 'Validation failed', details);
    return;
  }

  const { type, code, name } = props(err);

  // body-parser errors
  if (type === 'entity.parse.failed') {
    fail(res, 400, 'INVALID_JSON', 'Request body is not valid JSON');
    return;
  }
  if (type === 'entity.too.large') {
    fail(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
    return;
  }

  // Prisma known request errors (checked by shape so this file doesn't depend on generated types)
  if (name === 'PrismaClientKnownRequestError') {
    if (code === 'P2002') {
      fail(res, 409, 'CONFLICT', 'A record with this value already exists', props(err).meta);
      return;
    }
    if (code === 'P2025') {
      fail(res, 404, 'NOT_FOUND', 'Record not found');
      return;
    }
    if (code === 'P2028') {
      logger.error({ err, requestId: res.locals.requestId }, 'Database transaction timed out');
      fail(res, 503, 'SERVICE_UNAVAILABLE', 'The server is busy. Please try again.');
      return;
    }
  }

  logger.error(
    { err, requestId: res.locals.requestId, method: req.method, url: req.originalUrl },
    'Unhandled error',
  );
  const message =
    !isProd && err instanceof Error ? err.message : 'Something went wrong. Please try again.';
  fail(res, 500, 'INTERNAL_ERROR', message);
};
