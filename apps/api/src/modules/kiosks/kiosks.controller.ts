import type {
  CreateKioskInput,
  KioskOrderInput,
  PairKioskInput,
  RenameKioskInput,
} from '@scanzaa/shared';
import type { CookieOptions, Request, Response } from 'express';
import { env, isProd } from '../../config/env';
import { ok } from '../../utils/response';
import * as service from './kiosks.service';

const rid = (req: Request) => req.params.rid as string;
const id = (req: Request) => req.params.id as string;
const slug = (req: Request) => req.params.slug as string;

export const KIOSK_COOKIE = 'scanzaa_kiosk';
const KIOSK_COOKIE_PATH = '/api/v1/public/kiosk';
const FIVE_YEARS_MS = 5 * 365 * 24 * 60 * 60 * 1000;

function cookieOpts(): CookieOptions {
  const opts: CookieOptions = {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: KIOSK_COOKIE_PATH,
  };
  if (env.COOKIE_DOMAIN) opts.domain = env.COOKIE_DOMAIN;
  return opts;
}

export function readKioskCookie(req: Request): string | undefined {
  const v = (req.cookies as Record<string, unknown> | undefined)?.[KIOSK_COOKIE];
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

// staff
export async function list(req: Request, res: Response) {
  ok(res, await service.listKiosks(rid(req)));
}
export async function create(req: Request, res: Response) {
  ok(res, await service.createKiosk(req, rid(req), req.body as CreateKioskInput), 201);
}
export async function rename(req: Request, res: Response) {
  ok(res, await service.renameKiosk(req, rid(req), id(req), req.body as RenameKioskInput));
}
export async function pairingCode(req: Request, res: Response) {
  ok(res, await service.newPairingCode(req, rid(req), id(req)));
}
export async function disconnect(req: Request, res: Response) {
  ok(res, await service.disconnectKiosk(req, rid(req), id(req)));
}
export async function remove(req: Request, res: Response) {
  await service.deleteKiosk(req, rid(req), id(req));
  ok(res, { id: id(req) });
}

// the device
export async function pair(req: Request, res: Response) {
  res.set('Cache-Control', 'no-store');
  const { token, session } = await service.pairDevice(slug(req), (req.body as PairKioskInput).code);
  res.cookie(KIOSK_COOKIE, token, { ...cookieOpts(), maxAge: FIVE_YEARS_MS });
  ok(res, session);
}
export async function session(req: Request, res: Response) {
  res.set('Cache-Control', 'no-store');
  ok(res, await service.getSession(slug(req), req.kiosk!));
}
export async function placeOrder(req: Request, res: Response) {
  res.set('Cache-Control', 'no-store');
  ok(res, await service.placeOrder(req.kiosk!, req.body as KioskOrderInput), 201);
}
/** The screen was unpaired by staff (or the user chose to): drop the cookie. */
export async function forget(_req: Request, res: Response) {
  res.clearCookie(KIOSK_COOKIE, cookieOpts());
  ok(res, { ok: true });
}
