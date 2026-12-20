import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import {
  KIOSK_MAX_PER_RESTAURANT,
  KIOSK_ONLINE_WINDOW_MS,
  PAIRING_CODE_LENGTH,
  PAIRING_TTL_MINUTES,
  type CreateKioskInput,
  type KioskDto,
  type KioskOrderInput,
  type KioskOrderResultDto,
  type KioskPairingDto,
  type KioskSessionDto,
  type KioskStatus,
  type RenameKioskInput,
} from '@scanzaa/shared';
import type { Request } from 'express';
import { env } from '../../config/env';
import { logActivity } from '../../lib/activity';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../utils/AppError';
import { placeKioskOrder } from '../orders/orders.service';
import { getPublicRestaurant } from '../restaurants/restaurants.service';

/**
 * Self-order kiosks (SCANZAA.md Prompt 26). A device never stores a password: staff make a short-lived 6-digit code,
 * the tablet swaps it once for a long random token kept in an httpOnly cookie, and only hashes live in the database.
 */

const deviceSelect = {
  id: true,
  restaurantId: true,
  name: true,
  tokenHash: true,
  pairingCodeHash: true,
  pairingExpiresAt: true,
  pairedAt: true,
  lastSeenAt: true,
  createdAt: true,
} satisfies Prisma.KioskDeviceSelect;
type DeviceRow = Prisma.KioskDeviceGetPayload<{ select: typeof deviceSelect }>;

/** The token is random and long, so a plain hash is enough. */
export const hashDeviceToken = (token: string) => createHash('sha256').update(token).digest('hex');
/** A 6-digit code is guessable offline, so it is keyed with the server secret and the restaurant. */
const hashPairingCode = (restaurantId: string, code: string) =>
  createHmac('sha256', env.JWT_REFRESH_SECRET)
    .update(`kiosk:${restaurantId}:${code}`)
    .digest('hex');

function statusOf(d: DeviceRow, now = Date.now()): KioskStatus {
  if (d.tokenHash) return 'PAIRED';
  if (d.pairingCodeHash && d.pairingExpiresAt && d.pairingExpiresAt.getTime() > now)
    return 'WAITING';
  return 'NOT_CONNECTED';
}

function toDto(d: DeviceRow): KioskDto {
  const now = Date.now();
  const status = statusOf(d, now);
  return {
    id: d.id,
    name: d.name,
    status,
    isOnline:
      status === 'PAIRED' &&
      !!d.lastSeenAt &&
      now - d.lastSeenAt.getTime() <= KIOSK_ONLINE_WINDOW_MS,
    pairingExpiresAt: status === 'WAITING' ? (d.pairingExpiresAt?.toISOString() ?? null) : null,
    pairedAt: d.pairedAt?.toISOString() ?? null,
    lastSeenAt: d.lastSeenAt?.toISOString() ?? null,
    createdAt: d.createdAt.toISOString(),
  };
}

// ---------- staff ----------

async function assertKioskOrderingOn(restaurantId: string) {
  const r = await prisma.restaurant.findFirst({
    where: { id: restaurantId, deletedAt: null },
    select: { kioskOrdering: true },
  });
  if (!r) throw AppError.notFound('Restaurant not found');
  if (!r.kioskOrdering) {
    throw new AppError(
      409,
      'KIOSK_ORDERING_OFF',
      'Switch on kiosk ordering in the restaurant settings first',
    );
  }
}

async function getDevice(restaurantId: string, id: string) {
  const d = await prisma.kioskDevice.findFirst({
    where: { id, restaurantId },
    select: deviceSelect,
  });
  if (!d) throw AppError.notFound('Kiosk not found');
  return d;
}

export async function listKiosks(restaurantId: string): Promise<KioskDto[]> {
  const rows = await prisma.kioskDevice.findMany({
    where: { restaurantId },
    orderBy: { createdAt: 'asc' },
    select: deviceSelect,
  });
  return rows.map(toDto);
}

/** A fresh code; its hash must not be in use by another waiting kiosk of the same restaurant. */
async function newCode(restaurantId: string) {
  for (let i = 0; i < 5; i++) {
    const code = String(randomInt(0, 10 ** PAIRING_CODE_LENGTH)).padStart(PAIRING_CODE_LENGTH, '0');
    const hash = hashPairingCode(restaurantId, code);
    const clash = await prisma.kioskDevice.findFirst({
      where: { restaurantId, pairingCodeHash: hash, pairingExpiresAt: { gt: new Date() } },
      select: { id: true },
    });
    if (!clash) return { code, hash };
  }
  throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Could not make a code, please try again');
}

const expiryFromNow = () => new Date(Date.now() + PAIRING_TTL_MINUTES * 60_000);

export async function createKiosk(
  req: Request,
  restaurantId: string,
  input: CreateKioskInput,
): Promise<KioskPairingDto> {
  await assertKioskOrderingOn(restaurantId);
  const count = await prisma.kioskDevice.count({ where: { restaurantId } });
  if (count >= KIOSK_MAX_PER_RESTAURANT) {
    throw new AppError(
      409,
      'KIOSK_LIMIT',
      `A restaurant can have up to ${KIOSK_MAX_PER_RESTAURANT} kiosks`,
    );
  }
  const { code, hash } = await newCode(restaurantId);
  const expiresAt = expiryFromNow();
  const d = await prisma.kioskDevice.create({
    data: { restaurantId, name: input.name, pairingCodeHash: hash, pairingExpiresAt: expiresAt },
    select: deviceSelect,
  });
  await logActivity(req, {
    action: 'kiosk.create',
    entityType: 'KioskDevice',
    entityId: d.id,
    restaurantId,
    meta: { name: d.name },
  });
  return { kiosk: toDto(d), pairingCode: code, expiresAt: expiresAt.toISOString() };
}

export async function renameKiosk(
  req: Request,
  restaurantId: string,
  id: string,
  input: RenameKioskInput,
): Promise<KioskDto> {
  const before = await getDevice(restaurantId, id);
  const d = await prisma.kioskDevice.update({
    where: { id: before.id },
    data: { name: input.name },
    select: deviceSelect,
  });
  await logActivity(req, {
    action: 'kiosk.update',
    entityType: 'KioskDevice',
    entityId: id,
    restaurantId,
    meta: { name: before.name, diff: [{ field: 'name', from: before.name, to: d.name }] },
  });
  return toDto(d);
}

/** A new code for a kiosk that was disconnected or never paired (or to move it to another tablet). */
export async function newPairingCode(
  req: Request,
  restaurantId: string,
  id: string,
): Promise<KioskPairingDto> {
  await assertKioskOrderingOn(restaurantId);
  const before = await getDevice(restaurantId, id);
  const { code, hash } = await newCode(restaurantId);
  const expiresAt = expiryFromNow();
  const d = await prisma.kioskDevice.update({
    where: { id: before.id },
    data: { pairingCodeHash: hash, pairingExpiresAt: expiresAt },
    select: deviceSelect,
  });
  await logActivity(req, {
    action: 'kiosk.pairingCode',
    entityType: 'KioskDevice',
    entityId: id,
    restaurantId,
    meta: { name: d.name },
  });
  return { kiosk: toDto(d), pairingCode: code, expiresAt: expiresAt.toISOString() };
}

/** Forget the device: its cookie stops working at once, and the code (if any) is cancelled. */
export async function disconnectKiosk(
  req: Request,
  restaurantId: string,
  id: string,
): Promise<KioskDto> {
  const before = await getDevice(restaurantId, id);
  const d = await prisma.kioskDevice.update({
    where: { id: before.id },
    data: { tokenHash: null, pairingCodeHash: null, pairingExpiresAt: null, pairedAt: null },
    select: deviceSelect,
  });
  await logActivity(req, {
    action: 'kiosk.disconnect',
    entityType: 'KioskDevice',
    entityId: id,
    restaurantId,
    meta: { name: d.name },
  });
  return toDto(d);
}

/** Orders it placed stay (their kiosk link is cleared). */
export async function deleteKiosk(req: Request, restaurantId: string, id: string): Promise<void> {
  const before = await getDevice(restaurantId, id);
  await prisma.kioskDevice.delete({ where: { id: before.id } });
  await logActivity(req, {
    action: 'kiosk.delete',
    entityType: 'KioskDevice',
    entityId: id,
    restaurantId,
    meta: { name: before.name },
  });
}

// ---------- the device (no sign-in: the cookie is the credential) ----------

export type KioskContext = { id: string; name: string; restaurantId: string };

const HEARTBEAT_EVERY_MS = 30_000;

/** The restaurant behind {slug}, 404 / RESTAURANT_UNAVAILABLE like the public site. */
async function siteOf(slug: string) {
  const restaurant = await getPublicRestaurant(slug);
  const row = await prisma.restaurant.findUnique({ where: { slug }, select: { id: true } });
  if (!row) throw AppError.notFound('Restaurant not found');
  return { id: row.id, restaurant };
}

function sessionDto(
  name: string,
  r: Awaited<ReturnType<typeof getPublicRestaurant>>,
): KioskSessionDto {
  return {
    name,
    orderingEnabled: r.kioskOrdering,
    restaurant: {
      name: r.name,
      logoUrl: r.logoUrl,
      currency: r.currency,
      taxPercent: r.taxPercent,
      pricesIncludeTax: r.pricesIncludeTax,
    },
  };
}

/** Swap a pairing code for the device token. Single use; the cookie is set by the controller. */
export async function pairDevice(
  slug: string,
  code: string,
): Promise<{ token: string; session: KioskSessionDto }> {
  const { id: restaurantId, restaurant } = await siteOf(slug);
  const hash = hashPairingCode(restaurantId, code);
  const device = await prisma.kioskDevice.findFirst({
    where: { restaurantId, pairingCodeHash: hash, pairingExpiresAt: { gt: new Date() } },
    select: { id: true, name: true },
  });
  const invalid = () =>
    new AppError(
      400,
      'INVALID_PAIRING_CODE',
      'That code is wrong or has run out. Ask the manager for a new one.',
    );
  if (!device) throw invalid();
  const token = randomBytes(32).toString('base64url');
  // updateMany + the old hash in the filter makes it single use even if two tablets race.
  const claimed = await prisma.kioskDevice.updateMany({
    where: { id: device.id, pairingCodeHash: hash },
    data: {
      tokenHash: hashDeviceToken(token),
      pairingCodeHash: null,
      pairingExpiresAt: null,
      pairedAt: new Date(),
      lastSeenAt: new Date(),
    },
  });
  if (claimed.count !== 1) throw invalid();
  return { token, session: sessionDto(device.name, restaurant) };
}

/** The device behind the cookie, for this restaurant only. */
export async function authDevice(slug: string, token: string | undefined): Promise<KioskContext> {
  const notPaired = () =>
    new AppError(401, 'KIOSK_NOT_PAIRED', 'This screen is not connected. Pair it with a new code.');
  if (!token) throw notPaired();
  const d = await prisma.kioskDevice.findUnique({
    where: { tokenHash: hashDeviceToken(token) },
    select: {
      id: true,
      name: true,
      restaurantId: true,
      lastSeenAt: true,
      restaurant: { select: { slug: true } },
    },
  });
  if (!d || d.restaurant.slug !== slug) throw notPaired();
  if (!d.lastSeenAt || Date.now() - d.lastSeenAt.getTime() > HEARTBEAT_EVERY_MS) {
    await prisma.kioskDevice.update({ where: { id: d.id }, data: { lastSeenAt: new Date() } });
  }
  return { id: d.id, name: d.name, restaurantId: d.restaurantId };
}

export async function getSession(slug: string, device: KioskContext): Promise<KioskSessionDto> {
  const { restaurant } = await siteOf(slug);
  return sessionDto(device.name, restaurant);
}

export async function placeOrder(
  device: KioskContext,
  input: KioskOrderInput,
): Promise<KioskOrderResultDto> {
  return placeKioskOrder(device.restaurantId, device.id, {
    items: input.items,
    orderType: input.orderType,
    customerName: input.customerName,
  });
}
