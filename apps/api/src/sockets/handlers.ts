import {
  joinMenuSchema,
  joinRestaurantSchema,
  joinSessionSchema,
  rooms,
  type ClientToServerEvents,
  type RestaurantRole,
  type ServerToClientEvents,
  type SocketAck,
} from '@scanzaa/shared';
import type { Socket } from 'socket.io';
import type { z } from 'zod';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { findTrackableSession } from '../modules/orders/orders.service';
import { publicRestaurantId } from '../modules/restaurants/restaurants.service';
import { AppError } from '../utils/AppError';
import type { SocketData } from './instance';

type ScanzaaSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

/** Each socket may join at most this many times (rooms are few; this stops join floods). */
const MAX_JOINS = 30;

const fail = (code: string, message: string): SocketAck => ({
  ok: false,
  error: { code, message },
});

/** Which rooms a role gets (SCANZAA.md "Realtime rooms"); platform admins may watch both. */
function roomsFor(restaurantId: string, role: RestaurantRole | 'PLATFORM_ADMIN'): string[] {
  switch (role) {
    case 'OWNER':
    case 'WAITER':
    case 'CASHIER': // live orders for billing (Prompt 21)
      return [rooms.staff(restaurantId)];
    case 'CHEF':
      return [rooms.kitchen(restaurantId)];
    case 'MANAGER':
    case 'PLATFORM_ADMIN':
      return [rooms.staff(restaurantId), rooms.kitchen(restaurantId)];
  }
}

/** Same rule as requireRestaurantRole: active membership of an active user in a live restaurant; admins pass. */
async function restaurantRole(socket: ScanzaaSocket, restaurantId: string) {
  const auth = socket.data.auth;
  if (!auth || auth.expiresAt <= Date.now()) throw AppError.unauthorized();
  if (auth.site && auth.site !== restaurantId) {
    throw AppError.forbidden('You are signed in for another restaurant');
  }
  if (auth.platformRole === 'SUPER_ADMIN' || auth.platformRole === 'ADMIN') {
    const exists = await prisma.restaurant.count({ where: { id: restaurantId, deletedAt: null } });
    if (!exists) throw AppError.notFound('Restaurant not found');
    return 'PLATFORM_ADMIN' as const;
  }
  const member = await prisma.restaurantMember.findFirst({
    where: {
      userId: auth.userId,
      restaurantId,
      isActive: true,
      user: { isActive: true, deletedAt: null },
      restaurant: { deletedAt: null },
    },
    select: { role: true },
  });
  if (!member) throw AppError.forbidden('You do not have access to this restaurant');
  return member.role;
}

/**
 * Wraps a join handler: validates the payload, counts joins, turns errors into `{ ok: false }` acks and
 * never lets a bad client crash the server.
 */
function handler<S extends z.ZodType>(
  socket: ScanzaaSocket,
  schema: S,
  run: (payload: z.infer<S>) => Promise<string[]>,
) {
  return async (payload: unknown, ack: unknown) => {
    const reply = typeof ack === 'function' ? (ack as (res: SocketAck) => void) : () => undefined;
    try {
      if (++socket.data.joins > MAX_JOINS) {
        reply(fail('RATE_LIMITED', 'Too many requests on this connection'));
        return;
      }
      const parsed = schema.safeParse(payload);
      if (!parsed.success) {
        reply(fail('VALIDATION_ERROR', 'Invalid payload'));
        return;
      }
      reply({ ok: true, rooms: await run(parsed.data) });
    } catch (err) {
      if (err instanceof AppError) reply(fail(err.code, err.message));
      else {
        logger.error({ err }, 'socket handler failed');
        reply(fail('INTERNAL_ERROR', 'Something went wrong'));
      }
    }
  };
}

export function registerHandlers(socket: ScanzaaSocket) {
  // Super admins follow the platform activity feed automatically.
  if (socket.data.auth?.platformRole === 'SUPER_ADMIN') void socket.join(rooms.platformAdmins);

  socket.on(
    'join:restaurant',
    handler(socket, joinRestaurantSchema, async ({ restaurantId }) => {
      const joined = roomsFor(restaurantId, await restaurantRole(socket, restaurantId));
      await socket.join(joined);
      return joined;
    }),
  );

  socket.on(
    'leave:restaurant',
    handler(socket, joinRestaurantSchema, async ({ restaurantId }) => {
      const left = [rooms.staff(restaurantId), rooms.kitchen(restaurantId)];
      await Promise.all(left.map((r) => socket.leave(r)));
      return [];
    }),
  );

  socket.on(
    'join:session',
    handler(socket, joinSessionSchema, async ({ sessionId, qrToken }) => {
      await findTrackableSession(sessionId, qrToken);
      const room = rooms.session(sessionId);
      await socket.join(room);
      return [room];
    }),
  );

  socket.on(
    'join:menu',
    handler(socket, joinMenuSchema, async ({ slug }) => {
      const room = rooms.menu(await publicRestaurantId(slug));
      await socket.join(room);
      return [room];
    }),
  );
}
