import { createHmac, randomBytes } from 'node:crypto';
import type { PlatformRole } from '@scanzaa/shared';
import jwt from 'jsonwebtoken';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  JWT_AUDIENCE,
  JWT_ISSUER,
  REFRESH_TOKEN_TTL_SECONDS,
} from '../config/auth';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

export type AccessTokenPayload = {
  userId: string;
  platformRole: PlatformRole | null;
  /** The restaurant whose website this session was signed in on (staff); absent for the Scanzaa team. */
  site?: string | null;
};

type JwtClaims = { sub: string; pr: PlatformRole | null; typ: 'access'; rid?: string };

export function signAccessToken({ userId, platformRole, site }: AccessTokenPayload): string {
  const claims: Omit<JwtClaims, 'sub'> = {
    pr: platformRole,
    typ: 'access',
    ...(site ? { rid: site } : {}),
  };
  return jwt.sign(claims, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: userId,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
}

/** Throws AppError 401 (TOKEN_EXPIRED or UNAUTHORIZED). */
export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    if (typeof decoded === 'string') throw new Error('Unexpected token payload');
    const claims = decoded as Partial<JwtClaims>;
    if (claims.typ !== 'access' || !claims.sub) throw new Error('Not an access token');
    return { userId: claims.sub, platformRole: claims.pr ?? null, site: claims.rid ?? null };
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new AppError(401, 'TOKEN_EXPIRED', 'Session expired, please refresh');
    }
    throw AppError.unauthorized('Invalid session');
  }
}

/** Opaque refresh token sent to the client; only its HMAC is stored. */
export function generateRefreshToken(): { token: string; tokenHash: string; expiresAt: Date } {
  const token = randomBytes(32).toString('base64url');
  return {
    token,
    tokenHash: hashRefreshToken(token),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000),
  };
}

export function hashRefreshToken(token: string): string {
  return createHmac('sha256', env.JWT_REFRESH_SECRET).update(token).digest('hex');
}
