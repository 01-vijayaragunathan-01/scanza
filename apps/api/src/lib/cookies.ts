import type { CookieOptions, Request, Response } from 'express';
import {
  ACCESS_COOKIE,
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_COOKIE,
  REFRESH_COOKIE_PATH,
  REFRESH_TOKEN_TTL_SECONDS,
} from '../config/auth';
import { env, isProd } from '../config/env';

/** httpOnly + SameSite=Lax; Secure in production; shared across subdomains via COOKIE_DOMAIN. */
function base(): CookieOptions {
  const opts: CookieOptions = { httpOnly: true, secure: isProd, sameSite: 'lax' };
  if (env.COOKIE_DOMAIN) opts.domain = env.COOKIE_DOMAIN;
  return opts;
}

const accessOpts = (): CookieOptions => ({ ...base(), path: '/' });
const refreshOpts = (): CookieOptions => ({ ...base(), path: REFRESH_COOKIE_PATH });

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
  res.cookie(ACCESS_COOKIE, accessToken, {
    ...accessOpts(),
    maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
  });
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...refreshOpts(),
    maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
  });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(ACCESS_COOKIE, accessOpts());
  res.clearCookie(REFRESH_COOKIE, refreshOpts());
}

function readCookie(req: Request, name: string): string | undefined {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const value = cookies?.[name];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export const readAccessCookie = (req: Request) => readCookie(req, ACCESS_COOKIE);
export const readRefreshCookie = (req: Request) => readCookie(req, REFRESH_COOKIE);
