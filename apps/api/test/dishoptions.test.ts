import type { BillDto, DishDto, OrderDto, PlatformRole, PublicMenuDto } from '@scanzaa/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { istDateString } from '../src/utils/time';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

/** Prompt 30: portions, dry / gravy, dish types, two photos — saved, shown and priced by the server. */
const app = createApp();
const as = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;

let owner: string, manager: string, chef: string, cashier: string;
let rid: string, slug: string, cat: string, qr: string, table: string;
const S = (p: string) => `/api/v1/restaurants/${rid}${p}`;
const data = <T>(r: { body: { data: unknown } }) => r.body.data as T;
const addDish = (body: Record<string, unknown>, c = owner) =>
  request(app)
    .post(S('/dishes'))
    .set('Cookie', c)
    .send({ categoryId: cat, isVeg: false, priceInPaise: 0, ...body });
const day = (offset: number) => istDateString(new Date(Date.now() + offset * 86_400_000));

let tikka: DishDto, curry: DishDto, biryani: DishDto;

beforeAll(async () => {
  const sa = await createTestUser({ platformRole: 'SUPER_ADMIN' });
  const r = await createTestRestaurant(sa.id);
  rid = r.id;
  slug = r.slug;
  await prisma.restaurant.update({
    where: { id: rid },
    data: { taxPercent: 5, waiterOrdering: true, kioskOrdering: true },
  });
  cat = (await prisma.menuCategory.create({ data: { restaurantId: rid, name: 'Grill' } })).id;
  qr = `qr-${rid}`;
  table = (await prisma.table.create({ data: { restaurantId: rid, label: 'T1', qrToken: qr } })).id;
  const mk = async (role: 'OWNER' | 'MANAGER' | 'CHEF' | 'CASHIER') => {
    const u = await createTestUser({ name: `D ${role}` });
    await addMember(u.id, rid, role);
    return as(u.id);
  };
  owner = await mk('OWNER');
  manager = await mk('MANAGER');
  chef = await mk('CHEF');
  cashier = await mk('CASHIER');
});
afterAll(async () => {
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('saving dishes with options', () => {
  it('portions: each option has its price; the dish shows "from" the cheapest', async () => {
    const res = await addDish({
      name: 'Chicken Tikka',
      pricing: 'PORTIONS',
      options: [
        { name: 'Quarter', priceInPaise: 12000 },
        { name: 'Half', priceInPaise: 22000 },
        { name: 'Full', priceInPaise: 40000 },
      ],
    });
    expect(res.status).toBe(201);
    tikka = data<DishDto>(res);
    expect(tikka).toMatchObject({ pricing: 'PORTIONS', priceInPaise: 12000 });
    expect(tikka.options.map((o) => o.name)).toEqual(['Quarter', 'Half', 'Full']);
  });

  it('dry & gravy by a manager; same price for both is fine', async () => {
    const res = await addDish(
      {
        name: 'Chilli Chicken',
        pricing: 'DRY_GRAVY',
        options: [
          { name: 'Dry', priceInPaise: 18000 },
          { name: 'Gravy', priceInPaise: 18000 },
        ],
      },
      manager,
    );
    expect(res.status).toBe(201);
    curry = data<DishDto>(res);
  });

  it('"Both": a regular and a special price; tag shown on the special one', async () => {
    const res = await addDish({
      name: 'Biryani',
      priceInPaise: 20000,
      dishType: 'BOTH',
      typeTag: 'Chef special',
      specialPriceInPaise: 26000,
    });
    expect(res.status).toBe(201);
    biryani = data<DishDto>(res);
    expect(biryani).toMatchObject({ dishType: 'BOTH', specialPriceInPaise: 26000 });
  });

  it('refuses what does not fit together', async () => {
    const bad: Record<string, unknown>[] = [
      { name: 'One option', pricing: 'PORTIONS', options: [{ name: 'Half', priceInPaise: 1 }] },
      {
        name: 'Same names',
        pricing: 'PORTIONS',
        options: [
          { name: 'Half', priceInPaise: 1 },
          { name: 'half', priceInPaise: 2 },
        ],
      },
      {
        name: 'Single with options',
        options: [
          { name: 'A', priceInPaise: 1 },
          { name: 'B', priceInPaise: 2 },
        ],
      },
      { name: 'Both without special price', dishType: 'BOTH' },
      { name: 'Dates backwards', dishType: 'SEASONAL', availableFrom: day(5), availableTo: day(1) },
    ];
    for (const b of bad) expect((await addDish(b)).status, JSON.stringify(b)).toBe(400);
    expect((await addDish({ name: 'By chef' }, chef)).status).toBe(403);
  });

  it('editing: change prices, back to a single price drops the options; recorded old → new', async () => {
    const res = await request(app)
      .patch(S(`/dishes/${tikka.id}`))
      .set('Cookie', owner)
      .send({
        options: [
          { name: 'Quarter', priceInPaise: 13000 },
          { name: 'Half', priceInPaise: 22000 },
          { name: 'Full', priceInPaise: 40000 },
        ],
      });
    expect(res.status).toBe(200);
    expect(data<DishDto>(res).priceInPaise).toBe(13000);
    const log = await prisma.activityLog.findFirst({
      where: { action: 'dish.update', entityId: tikka.id },
      orderBy: { createdAt: 'desc' },
    });
    expect(JSON.stringify(log?.meta)).toContain('13000');

    const temp = data<DishDto>(
      await addDish({
        name: 'Temp',
        pricing: 'PORTIONS',
        options: [
          { name: 'Small', priceInPaise: 100 },
          { name: 'Big', priceInPaise: 200 },
        ],
      }),
    );
    const single = await request(app)
      .patch(S(`/dishes/${temp.id}`))
      .set('Cookie', owner)
      .send({ pricing: 'SINGLE', priceInPaise: 150 });
    expect(data<DishDto>(single)).toMatchObject({
      pricing: 'SINGLE',
      priceInPaise: 150,
      options: [],
    });
    // "Both" can't be combined with portions
    const both = await request(app)
      .patch(S(`/dishes/${tikka.id}`))
      .set('Cookie', owner)
      .send({ dishType: 'BOTH', specialPriceInPaise: 1 });
    expect(both.status).toBe(400);
  });

  it('a second photo must be one of this restaurant’s uploads', async () => {
    const res = await request(app)
      .patch(S(`/dishes/${tikka.id}`))
      .set('Cookie', owner)
      .send({ topImageUrl: 'https://evil.example.com/x.png' });
    expect(res.status).toBe(400);
  });
});

describe('guests and staff order with options', () => {
  it('the public menu has the options; out-of-season specials are hidden', async () => {
    await addDish({
      name: 'Mango Lassi',
      priceInPaise: 9000,
      dishType: 'SEASONAL',
      availableFrom: day(10),
      availableTo: day(40),
    });
    await addDish({
      name: 'Winter Soup',
      priceInPaise: 9000,
      dishType: 'SEASONAL',
      availableFrom: day(-1),
      availableTo: day(1),
    });
    const menu = data<PublicMenuDto>(
      await request(app).get(`/api/v1/public/restaurants/${slug}/menu`),
    );
    const dishes = menu.categories.flatMap((c) => c.dishes);
    const names = dishes.map((d) => d.name);
    expect(names).toContain('Winter Soup');
    expect(names).not.toContain('Mango Lassi');
    expect(dishes.find((d) => d.name === 'Chicken Tikka')?.options).toHaveLength(3);
  });

  it('QR order: priced by the chosen option, named on the order', async () => {
    const res = await request(app)
      .post(`/api/v1/public/tables/${qr}/orders`)
      .send({
        items: [
          { dishId: tikka.id, quantity: 2, option: 'half' },
          { dishId: biryani.id, quantity: 1, option: 'Chef special' },
          { dishId: curry.id, quantity: 1, option: 'Dry' },
          { dishId: curry.id, quantity: 1, option: 'Gravy' },
        ],
      });
    expect(res.status).toBe(201);
    const items = await prisma.orderItem.findMany({
      where: { order: { restaurantId: rid } },
      orderBy: { pricePaise: 'asc' },
    });
    expect(items.map((i) => [i.nameSnapshot, i.optionName, i.pricePaise])).toEqual([
      ['Chilli Chicken (Dry)', 'Dry', 18000],
      ['Chilli Chicken (Gravy)', 'Gravy', 18000],
      ['Chicken Tikka (Half)', 'Half', 22000],
      ['Biryani (Chef special)', 'Chef special', 26000],
    ]);
  });

  it('a missing or unknown option is refused, a sold-out season too', async () => {
    const send = (items: object[]) =>
      request(app).post(`/api/v1/public/tables/${qr}/orders`).send({ items });
    const missing = await send([{ dishId: tikka.id, quantity: 1 }]);
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe('INVALID_OPTION');
    expect(missing.body.error.message).toContain('Quarter, Half, Full');
    expect((await send([{ dishId: tikka.id, quantity: 1, option: 'Jumbo' }])).status).toBe(400);
    const lassi = await prisma.dish.findFirstOrThrow({
      where: { restaurantId: rid, name: 'Mango Lassi' },
    });
    expect((await send([{ dishId: lassi.id, quantity: 1 }])).status).toBe(409);
  });

  it('waiter orders and quick bills take options too; the bill keeps Dry and Gravy apart', async () => {
    const staff = await request(app)
      .post(S('/orders'))
      .set('Cookie', owner)
      .send({ tableId: table, items: [{ dishId: tikka.id, quantity: 1, option: 'Full' }] });
    expect(data<OrderDto>(staff).items[0]?.name).toBe('Chicken Tikka (Full)');

    const quick = await request(app)
      .post(S('/bills/quick'))
      .set('Cookie', cashier)
      .send({
        orderType: 'TAKEAWAY',
        items: [
          { dishId: curry.id, quantity: 1, option: 'Dry' },
          { dishId: curry.id, quantity: 2, option: 'Gravy' },
        ],
      });
    expect(quick.status).toBe(201);
    const lines = data<BillDto>(quick).lines.map((i) => [i.name, i.quantity]);
    expect(lines).toEqual([
      ['Chilli Chicken (Dry)', 1],
      ['Chilli Chicken (Gravy)', 2],
    ]);
    // the counter's menu carries the options
    const menu = await request(app).get(S('/bills/menu')).set('Cookie', cashier);
    const counterDish = data<{ categories: { dishes: { name: string; options: unknown[] }[] }[] }>(
      menu,
    )
      .categories.flatMap((c) => c.dishes)
      .find((d) => d.name === 'Chicken Tikka');
    expect(counterDish?.options).toHaveLength(3);
  });

  it('a kiosk order takes the option too', async () => {
    const k = await request(app).post(S('/kiosks')).set('Cookie', owner).send({ name: 'Door' });
    const device = request.agent(app);
    const pair = await device
      .post(`/api/v1/public/kiosk/${slug}/pair`)
      .send({ code: (k.body.data as { pairingCode: string }).pairingCode });
    expect(pair.status).toBe(200);
    const res = await device.post(`/api/v1/public/kiosk/${slug}/orders`).send({
      orderType: 'TAKEAWAY',
      items: [{ dishId: tikka.id, quantity: 1, option: 'Quarter' }],
    });
    expect(res.status).toBe(201);
    // ₹130 + 5 % GST = ₹136.50
    expect(res.body.data).toMatchObject({ subtotalPaise: 13000, totalPaise: 13650 });
    const missing = await device
      .post(`/api/v1/public/kiosk/${slug}/orders`)
      .send({ orderType: 'TAKEAWAY', items: [{ dishId: tikka.id, quantity: 1 }] });
    expect(missing.status).toBe(400);
  });
});
