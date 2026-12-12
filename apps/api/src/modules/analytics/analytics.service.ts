import { TOP_DISHES_LIMIT, type RestaurantAnalyticsDto } from '@scanzaa/shared';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { rangeStart } from '../../utils/time';
import type { AnalyticsSummaryQuery } from './analytics.schema';

const ACTIVE_STATUSES = ['PLACED', 'ACCEPTED', 'PREPARING', 'READY'] as const;

/**
 * Overview numbers for one restaurant (SCANZAA.md Prompt 17). Read-only; every query is scoped by restaurantId
 * (Rule 6). "Revenue" = total (incl. tax) of the range's non-cancelled orders, in-progress ones included, so the
 * number moves as orders come in; settled bills are a subset of it.
 */
export async function getSummary(
  restaurantId: string,
  query: AnalyticsSummaryQuery,
): Promise<RestaurantAnalyticsDto> {
  const now = new Date();
  const from = rangeStart(query.range, now);
  const inRange: Prisma.OrderWhereInput = { restaurantId, createdAt: { gte: from, lte: now } };

  const [kept, cancelledOrders, activeOrders, totalTables, occupied, top] = await Promise.all([
    prisma.order.aggregate({
      where: { ...inRange, status: { not: 'CANCELLED' } },
      _count: { _all: true },
      _sum: { totalPaise: true },
    }),
    prisma.order.count({ where: { ...inRange, status: 'CANCELLED' } }),
    prisma.order.count({ where: { restaurantId, status: { in: [...ACTIVE_STATUSES] } } }),
    prisma.table.count({ where: { restaurantId, isActive: true } }),
    prisma.tableSession.count({
      where: { restaurantId, closedAt: null, table: { isActive: true } },
    }),
    prisma.$queryRaw<{ dishId: string; name: string; quantity: bigint; revenue: bigint }[]>(
      Prisma.sql`
        SELECT oi."dishId" AS "dishId",
               d."name" AS "name",
               SUM(oi."quantity")::bigint AS "quantity",
               SUM(oi."quantity" * oi."pricePaise")::bigint AS "revenue"
        FROM "OrderItem" oi
        JOIN "Order" o ON o."id" = oi."orderId"
        JOIN "Dish" d ON d."id" = oi."dishId" AND d."restaurantId" = o."restaurantId"
        WHERE o."restaurantId" = ${restaurantId}
          AND o."status" <> 'CANCELLED'
          AND o."createdAt" >= ${from} AND o."createdAt" <= ${now}
        GROUP BY oi."dishId", d."name"
        ORDER BY "quantity" DESC, "revenue" DESC, d."name" ASC
        LIMIT ${TOP_DISHES_LIMIT}`,
    ),
  ]);

  const orders = kept._count._all;
  const revenuePaise = kept._sum.totalPaise ?? 0;
  return {
    range: query.range,
    from: from.toISOString(),
    to: now.toISOString(),
    orders,
    cancelledOrders,
    revenuePaise,
    avgOrderPaise: orders > 0 ? Math.round(revenuePaise / orders) : null,
    activeOrders,
    tables: { total: totalTables, occupied },
    topDishes: top.map((t) => ({
      dishId: t.dishId,
      name: t.name,
      quantity: Number(t.quantity),
      revenuePaise: Number(t.revenue),
    })),
    generatedAt: now.toISOString(),
  };
}
