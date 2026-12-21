import type {
  DishInsightDto,
  InsightsQuery,
  InsightsRange,
  RecordViewsInput,
  RestaurantInsightDto,
} from '@scanzaa/shared';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../utils/AppError';
import { dateOnly, istDateString } from '../../utils/time';
import { publicRestaurantId } from '../restaurants/restaurants.service';
import { tenantSiteUrl } from '../../lib/tenantUrl';

/**
 * Dish insights (SCANZAA.md Prompt 33): views are counted per dish per IST day when a guest opens the dish on the
 * website; orders come from the orders themselves. Only the Super Admin can read them.
 */

/** Adds the views in one statement (a busy menu sends many small batches). Unknown dishes are skipped. */
export async function recordViews(
  slug: string,
  input: RecordViewsInput,
): Promise<{ counted: number }> {
  const restaurantId = await publicRestaurantId(slug);
  const counts = new Map<string, number>();
  for (const id of input.dishIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  const known = await prisma.dish.findMany({
    where: { id: { in: [...counts.keys()] }, restaurantId, deletedAt: null },
    select: { id: true },
  });
  if (known.length === 0) return { counted: 0 };
  const ids = known.map((d) => d.id);
  const views = ids.map((id) => counts.get(id)!);
  const day = dateOnly(istDateString());
  await prisma.$executeRaw`
    INSERT INTO "DishViewDay" ("dishId", "day", "restaurantId", "views")
    SELECT v.id, ${day}::date, ${restaurantId}, v.n
    FROM unnest(${ids}::text[], ${views}::int[]) AS v(id, n)
    ON CONFLICT ("dishId", "day") DO UPDATE SET "views" = "DishViewDay"."views" + EXCLUDED."views"`;
  return { counted: views.reduce((a, b) => a + b, 0) };
}

const IST_MS = 5.5 * 3_600_000;
const addDays = (ymd: string, n: number) =>
  new Date(new Date(`${ymd}T00:00:00.000Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
/** IST days → the date range for view rows and the instant range for orders. */
function rangeOf(q: InsightsQuery) {
  const to = q.to ?? istDateString();
  const from = q.from ?? addDays(to, -29);
  const start = new Date(new Date(`${from}T00:00:00.000Z`).getTime() - IST_MS);
  const end = new Date(new Date(`${addDays(to, 1)}T00:00:00.000Z`).getTime() - IST_MS);
  return { from, to, fromDay: dateOnly(from), toDay: dateOnly(to), start, end };
}

type OrderAgg = { key: string; orders: bigint; quantity: bigint; revenue: bigint };
const n = (v: bigint | number | null | undefined) => Number(v ?? 0);

/** Every restaurant (not deleted), busiest first. */
export async function restaurantInsights(
  q: InsightsQuery,
): Promise<{ items: RestaurantInsightDto[]; range: InsightsRange }> {
  const r = rangeOf(q);
  const [restaurants, views, orders] = await Promise.all([
    prisma.restaurant.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, slug: true, status: true },
    }),
    prisma.dishViewDay.groupBy({
      by: ['restaurantId'],
      where: { day: { gte: r.fromDay, lte: r.toDay } },
      _sum: { views: true },
    }),
    prisma.$queryRaw<OrderAgg[]>`
      SELECT o."restaurantId" AS key,
             COUNT(DISTINCT o.id) AS orders,
             COALESCE(SUM(i.quantity), 0) AS quantity,
             COALESCE(SUM(i.quantity * i."pricePaise"), 0) AS revenue
      FROM "Order" o JOIN "OrderItem" i ON i."orderId" = o.id
      WHERE o.status <> 'CANCELLED' AND o."createdAt" >= ${r.start} AND o."createdAt" < ${r.end}
      GROUP BY o."restaurantId"`,
  ]);
  const v = new Map(views.map((x) => [x.restaurantId, x._sum.views ?? 0]));
  const o = new Map(orders.map((x) => [x.key, x]));
  const items = restaurants
    .map((x) => ({
      restaurantId: x.id,
      name: x.name,
      slug: x.slug,
      status: x.status,
      siteUrl: tenantSiteUrl(x.slug),
      views: v.get(x.id) ?? 0,
      orders: n(o.get(x.id)?.orders),
      quantity: n(o.get(x.id)?.quantity),
      revenuePaise: n(o.get(x.id)?.revenue),
    }))
    .sort((a, b) => b.orders - a.orders || b.views - a.views || a.name.localeCompare(b.name));
  return { items, range: { from: r.from, to: r.to } };
}

/** Every dish of one restaurant (deleted ones too when they had views or orders in the range). */
export async function dishInsights(
  restaurantId: string,
  q: InsightsQuery,
): Promise<{
  restaurant: { id: string; name: string; siteUrl: string };
  items: DishInsightDto[];
  range: InsightsRange;
}> {
  const r = rangeOf(q);
  const restaurant = await prisma.restaurant.findFirst({
    where: { id: restaurantId, deletedAt: null },
    select: { id: true, name: true, slug: true },
  });
  if (!restaurant) throw AppError.notFound('Restaurant not found');
  const [dishes, views, orders] = await Promise.all([
    prisma.dish.findMany({
      where: { restaurantId },
      select: {
        id: true,
        name: true,
        isAvailable: true,
        deletedAt: true,
        category: { select: { name: true } },
      },
    }),
    prisma.dishViewDay.groupBy({
      by: ['dishId'],
      where: { restaurantId, day: { gte: r.fromDay, lte: r.toDay } },
      _sum: { views: true },
    }),
    prisma.$queryRaw<OrderAgg[]>`
      SELECT i."dishId" AS key,
             COUNT(DISTINCT o.id) AS orders,
             COALESCE(SUM(i.quantity), 0) AS quantity,
             COALESCE(SUM(i.quantity * i."pricePaise"), 0) AS revenue
      FROM "Order" o JOIN "OrderItem" i ON i."orderId" = o.id
      WHERE o."restaurantId" = ${restaurantId} AND o.status <> 'CANCELLED'
        AND o."createdAt" >= ${r.start} AND o."createdAt" < ${r.end}
      GROUP BY i."dishId"`,
  ]);
  const v = new Map(views.map((x) => [x.dishId, x._sum.views ?? 0]));
  const o = new Map(orders.map((x) => [x.key, x]));
  const items = dishes
    .map((d) => ({
      dishId: d.id,
      name: d.name,
      category: d.category?.name ?? null,
      isAvailable: d.isAvailable,
      deleted: d.deletedAt !== null,
      views: v.get(d.id) ?? 0,
      orders: n(o.get(d.id)?.orders),
      quantity: n(o.get(d.id)?.quantity),
      revenuePaise: n(o.get(d.id)?.revenue),
    }))
    .filter((d) => !d.deleted || d.views > 0 || d.orders > 0)
    .sort((a, b) => b.orders - a.orders || b.views - a.views || a.name.localeCompare(b.name));
  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      siteUrl: tenantSiteUrl(restaurant.slug),
    },
    items,
    range: { from: r.from, to: r.to },
  };
}
