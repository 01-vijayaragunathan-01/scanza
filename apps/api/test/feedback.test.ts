import type { FeedbackDto, FeedbackSummaryDto, PlatformRole } from '@scanzaa/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

/** Prompt 32: anonymous guest feedback, and the Feedback page's list and summary. */
const app = createApp();
const as = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;

let saId: string, sa: string, owner: string, manager: string, cashier: string, waiter: string;
let outsider: string;
const send = (slug: string, body: object) =>
  request(app).post(`/api/v1/public/restaurants/${slug}/feedback`).send(body);
const restaurant = async () => {
  const r = await createTestRestaurant(saId);
  return { id: r.id, slug: r.slug };
};
let R: { id: string; slug: string };
const list = (c: string, q: Record<string, string> = {}) =>
  request(app).get(`/api/v1/restaurants/${R.id}/feedback`).query(q).set('Cookie', c);

beforeAll(async () => {
  saId = (await createTestUser({ platformRole: 'SUPER_ADMIN' })).id;
  sa = as(saId, 'SUPER_ADMIN');
  R = await restaurant();
  const m = async (role: 'OWNER' | 'MANAGER' | 'CASHIER' | 'WAITER', rid = R.id) => {
    const u = await createTestUser({ name: `F ${role}` });
    await addMember(u.id, rid, role);
    return as(u.id);
  };
  owner = await m('OWNER');
  manager = await m('MANAGER');
  cashier = await m('CASHIER');
  waiter = await m('WAITER');
  outsider = await m('OWNER', (await restaurant()).id);
});
afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('guests leave feedback', () => {
  it('stars, chips and a comment are kept; nothing that identifies the guest', async () => {
    const res = await send(R.slug, {
      overall: 4,
      food: 5,
      service: 3,
      liked: ['Delicious food', 'Delicious food', 'Polite staff'],
      improve: ['Wait time'],
      comment: '  Lovely biryani, a bit slow  ',
      tableLabel: 'T4',
    });
    expect(res.status).toBe(201);
    const row = await prisma.feedback.findFirstOrThrow({ where: { restaurantId: R.id } });
    expect(row).toMatchObject({
      overall: 4,
      food: 5,
      service: 3,
      cleanliness: null,
      liked: ['Delicious food', 'Polite staff'],
      improve: ['Wait time'],
      comment: 'Lovely biryani, a bit slow',
      tableLabel: 'T4',
    });
    expect(Object.keys(row).sort()).toEqual(
      [
        'cleanliness',
        'comment',
        'createdAt',
        'food',
        'id',
        'improve',
        'liked',
        'overall',
        'restaurantId',
        'service',
        'tableLabel',
      ].sort(),
    );
  });

  it('refuses bad input; a filled hidden field is quietly dropped', async () => {
    const other = await restaurant();
    const bad: object[] = [
      {},
      { overall: 0 },
      { overall: 6 },
      { overall: 3, liked: ['Free beer'] },
      { overall: 3, comment: 'x'.repeat(1001) },
    ];
    for (const b of bad) expect((await send(other.slug, b)).status, JSON.stringify(b)).toBe(400);
    const bot = await send(other.slug, { overall: 5, website: 'http://spam.example' });
    expect(bot.status).toBe(201);
    expect(await prisma.feedback.count({ where: { restaurantId: other.id } })).toBe(0);
  });

  it('only for live restaurants; and limited to 3 per 10 minutes per guest', async () => {
    const draft = await restaurant();
    await prisma.restaurant.update({ where: { id: draft.id }, data: { status: 'DRAFT' } });
    expect((await send(draft.slug, { overall: 5 })).status).toBe(404);
    expect((await send('no-such-place', { overall: 5 })).status).toBe(404);
    const busy = await restaurant();
    const codes: number[] = [];
    for (let i = 0; i < 4; i++) codes.push((await send(busy.slug, { overall: 5 })).status);
    expect(codes).toEqual([201, 201, 201, 429]);
  });
});

describe('the Feedback page', () => {
  it('Owner, Manager and the Super Admin read it; Cashier, Waiter and others cannot', async () => {
    for (const c of [owner, manager, sa]) expect((await list(c)).status).toBe(200);
    for (const c of [cashier, waiter, outsider]) expect((await list(c)).status).toBe(403);
    expect((await request(app).get(`/api/v1/restaurants/${R.id}/feedback`)).status).toBe(401);
  });

  it('summary: averages, star counts, top chips and the daily trend; filters narrow the list only', async () => {
    const at = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000);
    await prisma.feedback.createMany({
      data: [
        {
          restaurantId: R.id,
          overall: 5,
          cleanliness: 5,
          liked: ['Delicious food'],
          createdAt: at(1),
        },
        {
          restaurantId: R.id,
          overall: 1,
          food: 2,
          improve: ['Wait time'],
          comment: 'Cold food',
          createdAt: at(1),
        },
        { restaurantId: R.id, overall: 3, createdAt: at(2) },
        { restaurantId: R.id, overall: 2, createdAt: at(60) }, // outside the last 30 days
      ],
    });
    const res = await list(owner);
    const s = res.body.meta.summary as FeedbackSummaryDto;
    // 4 (from the guest test) + 5 + 1 + 3
    expect(s.count).toBe(4);
    expect(s.overall).toBe(3.3);
    expect(s.food).toBe(3.5);
    expect(s.distribution).toEqual([1, 0, 1, 1, 1]);
    expect(s.liked[0]).toEqual({ label: 'Delicious food', count: 2 });
    expect(s.improve[0]).toEqual({ label: 'Wait time', count: 2 });
    expect(s.trend.reduce((n, d) => n + d.count, 0)).toBe(4);

    const ones = await list(owner, { stars: '1' });
    expect((ones.body.data as FeedbackDto[]).map((f) => f.comment)).toEqual(['Cold food']);
    expect((ones.body.meta.summary as FeedbackSummaryDto).count).toBe(4);
    const commented = await list(owner, { withComment: 'true' });
    expect(commented.body.meta.total).toBe(2);
    expect((await list(owner, { from: '2026-13-01' })).status).toBe(400);
  });
});
