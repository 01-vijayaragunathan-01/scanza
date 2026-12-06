import type { RequestHandler } from 'express';
import { readAccessCookie } from '../lib/cookies';
import { verifyAccessToken } from '../lib/tokens';
import { AppError } from '../utils/AppError';

/**
 * Verifies the access-token cookie and sets req.auth = { userId, platformRole }.
 * Stateless: deactivation takes effect within the 15-min access TTL (refresh re-checks the user,
 * and restaurant guards re-check membership on every request).
 */
export const authenticate: RequestHandler = (req, _res, next) => {
  const token = readAccessCookie(req);
  if (!token) {
    next(AppError.unauthorized());
    return;
  }
  req.auth = verifyAccessToken(token);
  next();
};
