import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  SOCKET_PATH,
  type ClientToServerEvents,
  type PlatformRole,
  type ServerToClientEvents,
  type SocketAck,
} from '@scanzaa/shared';
import jwt from 'jsonwebtoken';
import { nanoid } from 'nanoid';
import { io as connectClient, type Socket } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE, JWT_AUDIENCE, JWT_ISSUER } from '../src/config/auth';
import { env } from '../src/config/env';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { closeSockets, initSockets } from '../src/sockets/io';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
type EventName = keyof ServerToClientEvents;

const app = createApp();
const server = http.createServer(app);
let url: string;
const clients: Client[] = [];

const cookie = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;

let ipCounter = 1;
const nextIp = () => `10.8.0.${ipCounter++}`;

async function connect(cookieHeader?: string): Promise<Client> {
  const socket: Client = connectClient(url, {
    path: SOCKET_PATH,
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
    ...(cookieHeader ? { extraHeaders: { Cookie: cookieHeader } } : {}),
  });
  clients.push(socket);
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', reject);
  });
  return socket;
}

const join = (
  s: Client,
  event: 'join:restaurant' | 'join:session' | 'join:menu',
  payload: object,
) =>
  (
    s.timeout(5000) as unknown as { emitWithAck: (e: string, p: object) => Promise<SocketAck> }
  ).emitWithAck(event, payload);

/** Resolves with the next `event` payload (rejects after 5 s). */
function next<E extends EventName>(
  s: Client,
  event: E,
): Promise<Parameters<ServerToClientEvents[E]>[0]> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no ${event} within 5s`)), 5000);
    s.once(
      event as 'auth:expired',
      ((payload: unknown) => {
        clearTimeout(timer);
        resolve(payload as Parameters<ServerToClientEvents[E]>[0]);
      }) as () => void,
    );
  });
}

/** Collects every `event` payload for `ms` milliseconds. */
async function collect(s: Client, event: EventName, ms = 1500): Promise<unknown[]> {
  const got: unknown[] = [];
  const fn = (p: unknown) => got.push(p);
  s.on(event as 'auth:expired', fn as unknown as () => void);
  await new Promise((r) => setTimeout(r, ms));
  s.off(event as 'auth:expired', fn as unknown as () => void);
  return got;
}

let R: { id: string; slug: string };
let B: { id: string; slug: string };
let owner: string,
  manager: string,
  waiter: string,
  chef: string,
  waiterB: string,
  admin: string,
  superAdmin: string;
let dishId: string;
let table: { id: string; qrToken: string };

beforeAll(async () => {
  await initSockets(server);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  url = `http://localhost:${(server.address() as AddressInfo).port}`;

  const a = await createTestUser({ platformRole: 'ADMIN' });
  admin = cookie(a.id, 'ADMIN');
  const sa = await createTestUser({ platformRole: 'SUPER_ADMIN' });
  superAdmin = cookie(sa.id, 'SUPER_ADMIN');
  R = await createTestRestaurant(a.id);
  B = await createTestRestaurant(a.id);
  const m = async (rid: string, role: 'OWNER' | 'MANAGER' | 'WAITER' | 'CHEF') => {
    const u = await createTestUser();
    await addMember(u.id, rid, role);
    return cookie(u.id);
  };
  owner = await m(R.id, 'OWNER');
  manager = await m(R.id, 'MANAGER');
  waiter = await m(R.id, 'WAITER');
  chef = await m(R.id, 'CHEF');
  waiterB = await m(B.id, 'WAITER');
  const cat = await prisma.menuCategory.create({ data: { restaurantId: R.id, name: 'Food' } });
  dishId = (
    await prisma.dish.create({
      data: { restaurantId: R.id, categoryId: cat.id, name: 'Idli', priceInPaise: 6000 },
    })
  ).id;
  table = await prisma.table.create({
    data: { restaurantId: R.id, label: 'RT1', qrToken: nanoid(12) },
  });
});

afterAll(async () => {
  for (const c of clients) c.disconnect();
  await closeSockets();
  await new Promise((r) => server.close(r));
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('joining rooms', () => {
  it('assigns rooms by role and refuses guests and strangers', async () => {
    const rid = R.id;
    expect(await join(await connect(waiter), 'join:restaurant', { restaurantId: rid })).toEqual({
      ok: true,
      rooms: [`restaurant:${rid}:staff`],
    });
    expect(await join(await connect(chef), 'join:restaurant', { restaurantId: rid })).toEqual({
      ok: true,
      rooms: [`restaurant:${rid}:kitchen`],
    });
    expect((await join(await connect(manager), 'join:restaurant', { restaurantId: rid })).ok).toBe(
      true,
    );
    expect(await join(await connect(admin), 'join:restaurant', { restaurantId: rid })).toEqual({
      ok: true,
      rooms: [`restaurant:${rid}:staff`, `restaurant:${rid}:kitchen`],
    });

    const guest = await join(await connect(), 'join:restaurant', { restaurantId: rid });
    expect(guest).toMatchObject({ ok: false, error: { code: 'UNAUTHORIZED' } });
    const stranger = await join(await connect(waiterB), 'join:restaurant', { restaurantId: rid });
    expect(stranger).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    const bad = await join(await connect(waiter), 'join:restaurant', { restaurantId: 42 });
    expect(bad).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
    const forged = await join(await connect(`${ACCESS_COOKIE}=not-a-jwt`), 'join:restaurant', {
      restaurantId: rid,
    });
    expect(forged).toMatchObject({ ok: false, error: { code: 'UNAUTHORIZED' } });
  });

  it('a deactivated member cannot join', async () => {
    const u = await createTestUser();
    const m = await addMember(u.id, R.id, 'WAITER');
    await prisma.restaurantMember.update({ where: { id: m.id }, data: { isActive: false } });
    const res = await join(await connect(cookie(u.id)), 'join:restaurant', { restaurantId: R.id });
    expect(res).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
  });

  it('session rooms need the matching table token', async () => {
    const scan = await request(app).get(`/api/v1/public/tables/${table.qrToken}`);
    const sessionId = scan.body.data.openSessionId as string;
    const guest = await connect();
    expect(await join(guest, 'join:session', { sessionId, qrToken: 'WRONGTOKEN12' })).toMatchObject(
      {
        ok: false,
        error: { code: 'NOT_FOUND' },
      },
    );
    expect(await join(guest, 'join:session', { sessionId, qrToken: table.qrToken })).toEqual({
      ok: true,
      rooms: [`session:${sessionId}`],
    });
  });
});

describe('order events', () => {
  it('order:created reaches staff, kitchen and the customer; other restaurants hear nothing', async () => {
    const staff = await connect(waiter);
    const kitchen = await connect(chef);
    const other = await connect(waiterB);
    await join(staff, 'join:restaurant', { restaurantId: R.id });
    await join(kitchen, 'join:restaurant', { restaurantId: R.id });
    await join(other, 'join:restaurant', { restaurantId: B.id });
    const scan = await request(app).get(`/api/v1/public/tables/${table.qrToken}`);
    const customer = await connect();
    await join(customer, 'join:session', {
      sessionId: scan.body.data.openSessionId,
      qrToken: table.qrToken,
    });

    const staffEvt = next(staff, 'order:created');
    const kitchenEvt = next(kitchen, 'order:created');
    const customerEvt = next(customer, 'order:created');
    const otherEvts = collect(other, 'order:created');
    const placed = await request(app)
      .post(`/api/v1/public/tables/${table.qrToken}/orders`)
      .set('X-Forwarded-For', nextIp())
      .send({ items: [{ dishId, quantity: 2 }], customerPhone: '+91 92222 22222' });
    expect(placed.status).toBe(201);

    const s = (await staffEvt) as {
      restaurantId: string;
      order: { id: string; customerPhone: string };
    };
    expect(s).toMatchObject({
      restaurantId: R.id,
      order: { id: placed.body.data.id, customerPhone: '+91 92222 22222' },
    });
    expect(((await kitchenEvt) as { order: { id: string } }).order.id).toBe(placed.body.data.id);
    const c = (await customerEvt) as { order: Record<string, unknown> };
    expect(c.order.id).toBe(placed.body.data.id);
    expect(c.order.customerPhone).toBeUndefined();
    expect(c).not.toHaveProperty('restaurantId');
    expect(await otherEvts).toEqual([]);
  });

  it('status and item changes: order:updated / orderItem:updated to staff, kitchen and the customer', async () => {
    const t = await prisma.table.create({
      data: { restaurantId: R.id, label: 'RT2', qrToken: nanoid(12) },
    });
    const placed = await request(app)
      .post(`/api/v1/public/tables/${t.qrToken}/orders`)
      .set('X-Forwarded-For', nextIp())
      .send({ items: [{ dishId, quantity: 1 }] });
    const order = placed.body.data as { id: string; sessionId: string; items: { id: string }[] };

    const staff = await connect(owner);
    const kitchen = await connect(chef);
    const customer = await connect();
    await join(staff, 'join:restaurant', { restaurantId: R.id });
    await join(kitchen, 'join:restaurant', { restaurantId: R.id });
    await join(customer, 'join:session', { sessionId: order.sessionId, qrToken: t.qrToken });

    const updates = [
      next(staff, 'order:updated'),
      next(kitchen, 'order:updated'),
      next(customer, 'order:updated'),
    ];
    await request(app)
      .patch(`/api/v1/restaurants/${R.id}/orders/${order.id}/status`)
      .set('Cookie', manager)
      .send({ status: 'ACCEPTED' });
    for (const u of await Promise.all(updates)) {
      expect((u as { order: { status: string } }).order.status).toBe('ACCEPTED');
    }

    const itemEvt = next(customer, 'orderItem:updated');
    const kitchenItem = next(kitchen, 'orderItem:updated');
    const orderReady = next(customer, 'order:updated');
    await request(app)
      .patch(`/api/v1/restaurants/${R.id}/order-items/${order.items[0]!.id}/status`)
      .set('Cookie', chef)
      .send({ status: 'READY' });
    expect(await itemEvt).toMatchObject({
      orderId: order.id,
      itemId: order.items[0]!.id,
      status: 'READY',
    });
    expect((await kitchenItem).restaurantId).toBe(R.id);
    expect(((await orderReady) as { order: { status: string } }).order.status).toBe('READY');
  });

  it('table:called goes to the staff room only', async () => {
    const staff = await connect(waiter);
    const kitchen = await connect(chef);
    await join(staff, 'join:restaurant', { restaurantId: R.id });
    await join(kitchen, 'join:restaurant', { restaurantId: R.id });
    const called = next(staff, 'table:called');
    const kitchenGot = collect(kitchen, 'table:called');
    expect(
      (await request(app).post(`/api/v1/public/tables/${table.qrToken}/call-waiter`)).status,
    ).toBe(202);
    expect(await called).toMatchObject({
      restaurantId: R.id,
      tableId: table.id,
      tableLabel: 'RT1',
    });
    expect(await kitchenGot).toEqual([]);
  });
});

describe('menu, activity and token expiry', () => {
  it('dish:availability reaches public menu viewers and the kitchen', async () => {
    const viewer = await connect();
    expect(await join(viewer, 'join:menu', { slug: R.slug })).toEqual({
      ok: true,
      rooms: [`restaurant:${R.id}:menu`],
    });
    expect((await join(viewer, 'join:menu', { slug: 'no-such-place' })).ok).toBe(false);
    const kitchen = await connect(chef);
    await join(kitchen, 'join:restaurant', { restaurantId: R.id });
    const evt = next(viewer, 'dish:availability');
    const kEvt = next(kitchen, 'dish:availability');
    await request(app)
      .patch(`/api/v1/restaurants/${R.id}/dishes/${dishId}/availability`)
      .set('Cookie', chef)
      .send({ isAvailable: false });
    expect(await evt).toEqual({ restaurantId: R.id, dishId, isAvailable: false });
    expect((await kEvt).isAvailable).toBe(false);
  });

  it('activity:new goes to super admins only', async () => {
    const sa = await connect(superAdmin);
    const ad = await connect(admin);
    const evt = next(sa, 'activity:new');
    const adminGot = collect(ad, 'activity:new');
    await request(app)
      .post(`/api/v1/restaurants/${R.id}/categories`)
      .set('Cookie', owner)
      .send({ name: 'Live' });
    expect(await evt).toMatchObject({ action: 'category.create', restaurantId: R.id });
    expect(await adminGot).toEqual([]);
  });

  it('when the access token expires the socket is told and disconnected', async () => {
    const u = await createTestUser();
    await addMember(u.id, R.id, 'WAITER');
    const shortToken = jwt.sign({ pr: null, typ: 'access' }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      subject: u.id,
      expiresIn: 2,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    const s = await connect(`${ACCESS_COOKIE}=${shortToken}`);
    expect((await join(s, 'join:restaurant', { restaurantId: R.id })).ok).toBe(true);
    const disconnected = new Promise<string>((resolve) => s.once('disconnect', resolve));
    await next(s, 'auth:expired');
    expect(await disconnected).toBe('io server disconnect');
  });
});
