import { orderPlaceLabel } from '@scanzaa/shared';
import type { KioskDto, KioskPairingDto, OrderDto, PlatformRole } from '@scanzaa/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

/** Self-order kiosks: pairing, the device cookie and kiosk orders (SCANZAA.md Prompt 26). */
const app = createApp();
const cookie = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;

type R = { id: string; slug: string; dosa: string; soldOut: string };
let adminId: string, admin: string;
let A: R, B: R;
let owner: string, manager: string, cashier: string, waiter: string, chef: string, outsider: string;

const S = (rid = A.id) => `/api/v1/restaurants/${rid}/kiosks`;
const P = (slug = A.slug) => `/api/v1/public/kiosk/${slug}`;
const data = <T>(res: { body: { data: unknown } }) => res.body.data as T;
/** The device's cookie jar: `agent` keeps what /pair sets. */
const device = () => request.agent(app);

async function member(rid: string, role: 'OWNER' | 'MANAGER' | 'WAITER' | 'CHEF' | 'CASHIER') {
  const u = await createTestUser({ name: `K ${role}` });
  await addMember(u.id, rid, role);
  return cookie(u.id);
}
async function restaurant(kioskOrdering = true): Promise<R> {
  const r = await createTestRestaurant(adminId);
  await prisma.restaurant.update({ where: { id: r.id }, data: { taxPercent: 5, kioskOrdering } });
  const cat = await prisma.menuCategory.create({ data: { restaurantId: r.id, name: 'Food' } });
  const mk = (name: string, price: number, extra: Record<string, unknown> = {}) =>
    prisma.dish
      .create({
        data: { restaurantId: r.id, categoryId: cat.id, name, priceInPaise: price, ...extra },
      })
      .then((d) => d.id);
  return {
    id: r.id,
    slug: r.slug,
    dosa: await mk('Dosa', 9000),
    soldOut: await mk('Sold out', 5000, { isAvailable: false }),
  };
}
async function newKiosk(c = owner, name = 'Counter kiosk', rid = A.id) {
  const res = await request(app).post(S(rid)).set('Cookie', c).send({ name });
  expect(res.status).toBe(201);
  return data<KioskPairingDto>(res);
}
/** A paired device (agent) for a restaurant. */
async function pairedDevice(r: R = A) {
  const k = await newKiosk(owner, 'Paired', r.id);
  const d = device();
  const res = await d.post(`${P(r.slug)}/pair`).send({ code: k.pairingCode });
  expect(res.status).toBe(200);
  return { d, kiosk: k.kiosk, res };
}

beforeAll(async () => {
  adminId = (await createTestUser({ platformRole: 'ADMIN' })).id;
  admin = cookie(adminId, 'ADMIN');
  A = await restaurant();
  B = await restaurant();
  owner = await member(A.id, 'OWNER');
  manager = await member(A.id, 'MANAGER');
  cashier = await member(A.id, 'CASHIER');
  waiter = await member(A.id, 'WAITER');
  chef = await member(A.id, 'CHEF');
  outsider = await member(B.id, 'OWNER');
});
afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('kiosk management (staff)', () => {
  it('Owner and Manager add a kiosk; the code is shown once and only a hash is kept', async () => {
    const k = await newKiosk(owner, 'Front door');
    expect(k.pairingCode).toMatch(/^\d{6}$/);
    expect(k.kiosk).toMatchObject({ name: 'Front door', status: 'WAITING', isOnline: false });
    expect(new Date(k.expiresAt).getTime()).toBeGreaterThan(Date.now() + 9 * 60_000);
    expect(new Date(k.expiresAt).getTime()).toBeLessThanOrEqual(Date.now() + 10 * 60_000);
    const row = await prisma.kioskDevice.findUniqueOrThrow({ where: { id: k.kiosk.id } });
    expect(JSON.stringify(row)).not.toContain(k.pairingCode);
    expect(row.pairingCodeHash).toMatch(/^[0-9a-f]{64}$/);
    const list = await request(app).get(S()).set('Cookie', manager);
    expect(list.status).toBe(200);
    expect(JSON.stringify(list.body)).not.toContain(k.pairingCode);
    expect(data<KioskDto[]>(list).some((x) => x.id === k.kiosk.id)).toBe(true);
    expect((await newKiosk(manager, 'Side door')).kiosk.status).toBe('WAITING');
  });

  it('others cannot: Cashier, Waiter, Chef, another restaurant', async () => {
    for (const c of [cashier, waiter, chef, outsider]) {
      expect((await request(app).get(S()).set('Cookie', c)).status).toBe(403);
      expect((await request(app).post(S()).set('Cookie', c).send({ name: 'Nope' })).status).toBe(
        403,
      );
    }
    expect((await request(app).get(S())).status).toBe(401);
    expect((await request(app).get(S()).set('Cookie', admin)).status).toBe(200);
  });

  it('needs kiosk ordering switched on, and a real name', async () => {
    const off = await restaurant(false);
    const o = await member(off.id, 'OWNER');
    const res = await request(app).post(S(off.id)).set('Cookie', o).send({ name: 'Door' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('KIOSK_ORDERING_OFF');
    for (const name of ['', 'x', 'y'.repeat(41)]) {
      expect((await request(app).post(S()).set('Cookie', owner).send({ name })).status).toBe(400);
    }
  });

  it('rename, new code and delete stay inside the restaurant', async () => {
    const k = await newKiosk(owner, 'Old name');
    const id = k.kiosk.id;
    const r = await request(app).patch(`${S()}/${id}`).set('Cookie', owner).send({ name: 'New' });
    expect(data<KioskDto>(r).name).toBe('New');
    const c = await request(app).post(`${S()}/${id}/pairing-code`).set('Cookie', manager);
    expect(data<KioskPairingDto>(c).pairingCode).toMatch(/^\d{6}$/);
    // another restaurant's owner cannot touch it (their own role passes, the kiosk is not theirs)
    const other = `/api/v1/restaurants/${B.id}/kiosks/${id}`;
    expect(
      (await request(app).patch(other).set('Cookie', outsider).send({ name: 'Hi' })).status,
    ).toBe(404);
    expect((await request(app).delete(other).set('Cookie', outsider)).status).toBe(404);
    expect((await request(app).delete(`${S()}/${id}`).set('Cookie', owner)).status).toBe(200);
    expect(await prisma.kioskDevice.count({ where: { id } })).toBe(0);
  });

  it('writes the activity log', async () => {
    const k = await newKiosk(owner, 'Logged');
    const rows = await prisma.activityLog.findMany({
      where: { restaurantId: A.id, entityId: k.kiosk.id },
    });
    expect(rows.map((r) => r.action)).toContain('kiosk.create');
  });
});

describe('pairing', () => {
  it('a code is swapped once for an httpOnly device cookie', async () => {
    const k = await newKiosk(owner, 'Pair me');
    const d = device();
    const bad = await d
      .post(`${P()}/pair`)
      .send({ code: k.pairingCode === '000000' ? '111111' : '000000' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('INVALID_PAIRING_CODE');
    const res = await d.post(`${P()}/pair`).send({ code: k.pairingCode });
    expect(res.status).toBe(200);
    expect(data<{ name: string; orderingEnabled: boolean }>(res)).toMatchObject({
      name: 'Pair me',
      orderingEnabled: true,
    });
    const set = (res.headers['set-cookie'] as unknown as string[]).find((c) =>
      c.startsWith('scanzaa_kiosk='),
    )!;
    expect(set).toMatch(/HttpOnly/i);
    expect(set).toMatch(/Path=\/api\/v1\/public\/kiosk/);
    // Only a hash of the token is stored, and the code stops working.
    const token = set.split(';')[0]!.split('=')[1]!;
    const row = await prisma.kioskDevice.findUniqueOrThrow({ where: { id: k.kiosk.id } });
    expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.tokenHash).not.toBe(token);
    expect(row).toMatchObject({ pairingCodeHash: null, pairingExpiresAt: null });
    expect((await device().post(`${P()}/pair`).send({ code: k.pairingCode })).status).toBe(400);
    const list = await request(app).get(S()).set('Cookie', owner);
    expect(data<KioskDto[]>(list).find((x) => x.id === k.kiosk.id)).toMatchObject({
      status: 'PAIRED',
      isOnline: true,
    });
  });

  it('an expired code, a code of another restaurant and a malformed code are refused', async () => {
    const k = await newKiosk(owner, 'Expiring');
    await prisma.kioskDevice.update({
      where: { id: k.kiosk.id },
      data: { pairingExpiresAt: new Date(Date.now() - 1000) },
    });
    expect((await device().post(`${P()}/pair`).send({ code: k.pairingCode })).status).toBe(400);
    const fresh = await newKiosk(owner, 'Wrong place');
    expect(
      (
        await device()
          .post(`${P(B.slug)}/pair`)
          .send({ code: fresh.pairingCode })
      ).status,
    ).toBe(400);
    const D = await restaurant(); // its own slug: these wrong tries must not use up A's allowance
    for (const code of ['12345', '1234567', 'abcdef', '', 123456]) {
      expect(
        (
          await device()
            .post(`${P(D.slug)}/pair`)
            .send({ code })
        ).status,
      ).toBe(400);
    }
    expect(
      (
        await device()
          .post(`${P('no-such-place')}/pair`)
          .send({ code: '123456' })
      ).status,
    ).toBe(404);
  });

  it('guessing is slowed down: too many wrong codes get 429', async () => {
    const C = await restaurant(); // its own slug, so the other tests are not counted
    let last = 0;
    for (let i = 0; i < 9; i++) {
      last = (
        await device()
          .post(`${P(C.slug)}/pair`)
          .send({ code: '123456' })
      ).status;
    }
    expect(last).toBe(429);
  });
});

describe('the paired device', () => {
  it('session works with the cookie only, for its own restaurant', async () => {
    const { d } = await pairedDevice();
    const ok = await d.get(`${P()}/session`);
    expect(ok.status).toBe(200);
    expect(data<{ restaurant: { taxPercent: number } }>(ok).restaurant.taxPercent).toBe(5);
    expect((await request(app).get(`${P()}/session`)).status).toBe(401);
    // the same cookie on another restaurant's address is not accepted
    const wrong = await d.get(`${P(B.slug)}/session`);
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe('KIOSK_NOT_PAIRED');
  });

  it('disconnecting stops the cookie at once; a new code pairs again', async () => {
    const { d, kiosk } = await pairedDevice();
    const gone = await request(app).post(`${S()}/${kiosk.id}/disconnect`).set('Cookie', manager);
    expect(data<KioskDto>(gone).status).toBe('NOT_CONNECTED');
    expect((await d.get(`${P()}/session`)).status).toBe(401);
    expect((await d.post(`${P()}/orders`).send(order(A.dosa))).status).toBe(401);
    const c = await request(app).post(`${S()}/${kiosk.id}/pairing-code`).set('Cookie', owner);
    expect(
      (await d.post(`${P()}/pair`).send({ code: data<KioskPairingDto>(c).pairingCode })).status,
    ).toBe(200);
    expect((await d.get(`${P()}/session`)).status).toBe(200);
  });

  it('pairing a second tablet replaces the first for the same kiosk', async () => {
    const { d: first, kiosk } = await pairedDevice();
    const c = await request(app).post(`${S()}/${kiosk.id}/pairing-code`).set('Cookie', owner);
    const second = device();
    expect(
      (await second.post(`${P()}/pair`).send({ code: data<KioskPairingDto>(c).pairingCode }))
        .status,
    ).toBe(200);
    expect((await second.get(`${P()}/session`)).status).toBe(200);
    expect((await first.get(`${P()}/session`)).status).toBe(401);
  });

  it('forget clears the cookie', async () => {
    const { d } = await pairedDevice();
    const res = await d.post(`${P()}/forget`);
    expect(res.status).toBe(200);
    expect((await d.get(`${P()}/session`)).status).toBe(401);
  });
});

const order = (dishId: string, extra: Record<string, unknown> = {}) => ({
  orderType: 'TAKEAWAY',
  items: [{ dishId, quantity: 2 }],
  ...extra,
});

describe('kiosk orders', () => {
  it('place an order: KIOSK source, no table, price worked out by the server', async () => {
    const { d, kiosk } = await pairedDevice();
    // A client cannot set prices, status or the kiosk: unknown fields are ignored.
    const res = await d
      .post(`${P()}/orders`)
      .send({ ...order(A.dosa, { customerName: 'Asha' }), totalPaise: 1, status: 'SERVED' });
    expect(res.status).toBe(201);
    const r = data<{ orderId: string; orderNumber: number; totalPaise: number }>(res);
    // 2 × ₹90 = ₹180 + 5 % GST = ₹189
    expect(r).toMatchObject({ orderType: 'TAKEAWAY', subtotalPaise: 18000, totalPaise: 18900 });
    expect(r.orderNumber).toBeGreaterThan(0);
    const row = await prisma.order.findUniqueOrThrow({ where: { id: r.orderId } });
    expect(row).toMatchObject({
      source: 'KIOSK',
      status: 'PLACED',
      orderType: 'TAKEAWAY',
      sessionId: null,
      kioskDeviceId: kiosk.id,
      customerName: 'Asha',
      restaurantId: A.id,
    });
    // Staff see it with a readable place, and Billing can bill it like any order.
    const live = await request(app).get(`/api/v1/restaurants/${A.id}/orders`).set('Cookie', waiter);
    const mine = (live.body.data as OrderDto[]).find((o) => o.id === r.orderId);
    expect(mine).toBeTruthy();
    expect(orderPlaceLabel(mine!)).toBe('Kiosk · Takeaway');
    const bill = await request(app)
      .post(`/api/v1/restaurants/${A.id}/bills`)
      .set('Cookie', cashier)
      .send({ orderId: r.orderId });
    expect(bill.status).toBe(201);
    expect(bill.body.data).toMatchObject({ totalPaise: 18900, isTable: false });
  });

  it('dine in works too, and order numbers keep counting', async () => {
    const { d } = await pairedDevice();
    const a = data<{ orderNumber: number }>(
      await d.post(`${P()}/orders`).send(order(A.dosa, { orderType: 'DINE_IN' })),
    );
    const b = data<{ orderNumber: number }>(await d.post(`${P()}/orders`).send(order(A.dosa)));
    expect(b.orderNumber).toBe(a.orderNumber + 1);
  });

  it('refuses bad input: empty, unavailable or foreign dishes, bad quantities, no type', async () => {
    const { d } = await pairedDevice();
    const other = B.dosa; // a dish of another restaurant
    const cases: [Record<string, unknown>, number][] = [
      [{ orderType: 'TAKEAWAY', items: [] }, 400],
      [{ items: [{ dishId: A.dosa, quantity: 1 }] }, 400],
      [{ orderType: 'TAKEAWAY', items: [{ dishId: A.dosa, quantity: 0 }] }, 400],
      [{ orderType: 'TAKEAWAY', items: [{ dishId: A.dosa, quantity: 1000 }] }, 400],
      [order(A.soldOut), 409],
      [order(other), 409],
      [order(A.dosa, { orderType: 'DELIVERY' }), 400],
    ];
    for (const [body, status] of cases) {
      const res = await d.post(`${P()}/orders`).send(body);
      expect(res.status, JSON.stringify(body)).toBe(status);
    }
  });

  it('stops when kiosk ordering is switched off, and the session says so', async () => {
    const { d } = await pairedDevice();
    await prisma.restaurant.update({ where: { id: A.id }, data: { kioskOrdering: false } });
    try {
      const s = await d.get(`${P()}/session`);
      expect(data<{ orderingEnabled: boolean }>(s).orderingEnabled).toBe(false);
      const res = await d.post(`${P()}/orders`).send(order(A.dosa));
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('ORDERING_DISABLED');
    } finally {
      await prisma.restaurant.update({ where: { id: A.id }, data: { kioskOrdering: true } });
    }
  });

  it('is limited per device, so one screen cannot flood the kitchen', async () => {
    const { d } = await pairedDevice();
    let last = 0;
    for (let i = 0; i < 11; i++) last = (await d.post(`${P()}/orders`).send({})).status;
    expect(last).toBe(429);
    // another device of the same restaurant is not slowed
    const { d: other } = await pairedDevice();
    expect((await other.get(`${P()}/session`)).status).toBe(200);
  });
});
