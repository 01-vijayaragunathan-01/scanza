import type { Request, Response } from 'express';
import { clearAuthCookies, readRefreshCookie, setAuthCookies } from '../../lib/cookies';
import { AppError } from '../../utils/AppError';
import { ok } from '../../utils/response';
import type { ChangePasswordInput, LoginInput } from './auth.schema';
import * as authService from './auth.service';

export async function login(req: Request, res: Response) {
  const { tokens, me } = await authService.login(req, req.body as LoginInput);
  setAuthCookies(res, tokens.accessToken, tokens.refreshToken);
  ok(res, me);
}

export async function refresh(req: Request, res: Response) {
  const token = readRefreshCookie(req);
  if (!token) throw AppError.unauthorized('No session');
  try {
    const tokens = await authService.refresh(req, token);
    if (tokens) setAuthCookies(res, tokens.accessToken, tokens.refreshToken);
    ok(res, { rotated: tokens !== null });
  } catch (err) {
    if (err instanceof AppError && err.statusCode === 401) clearAuthCookies(res);
    throw err;
  }
}

export async function logout(req: Request, res: Response) {
  await authService.logout(req, readRefreshCookie(req));
  clearAuthCookies(res);
  ok(res, null);
}

export async function me(req: Request, res: Response) {
  ok(res, await authService.getMe(req.auth!.userId, req.auth!.site ?? null));
}

export async function changePassword(req: Request, res: Response) {
  const tokens = await authService.changePassword(
    req,
    req.auth!.userId,
    req.body as ChangePasswordInput,
  );
  setAuthCookies(res, tokens.accessToken, tokens.refreshToken);
  ok(res, null);
}
