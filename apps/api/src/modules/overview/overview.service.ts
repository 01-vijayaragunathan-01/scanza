import {
  LeadStatus,
  RestaurantStatus,
  type PlatformOverviewDto,
  type PlatformRole,
} from '@scanzaa/shared';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { requestCounts } from '../leads/requests.service';
import type { AuthContext } from '../../types/express';
import { startOfIstDay } from '../../utils/time';

const zeroes = <K extends string>(keys: readonly K[]) =>
  Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;

/**
 * Counts for the platform dashboard (SCANZAA.md Prompt 15). Read-only.
 * Super admins / admins: every restaurant and lead, orders today across the platform, active team.
 * Sales executives: the restaurants from their own leads and their own leads only (same scoping as
 * GET /restaurants and GET /leads); no platform totals.
 */
export async function getPlatformOverview(auth: AuthContext): Promise<PlatformOverviewDto> {
  const isSales = auth.platformRole === 'SALES_EXECUTIVE';
  const restaurantWhere: Prisma.RestaurantWhereInput = {
    deletedAt: null,
    ...(isSales ? { lead: { assignedToId: auth.userId } } : {}),
  };
  const leadWhere: Prisma.LeadWhereInput = isSales ? { assignedToId: auth.userId } : {};

  const [restaurantGroups, leadGroups, ordersToday, teamGroups] = await Promise.all([
    prisma.restaurant.groupBy({ by: ['status'], where: restaurantWhere, _count: { _all: true } }),
    prisma.lead.groupBy({ by: ['status'], where: leadWhere, _count: { _all: true } }),
    // Platform-wide aggregate for the platform team only: deliberately not scoped to one restaurantId (Rule 6
    // covers restaurant-scoped reads; this returns a single number, no restaurant data).
    isSales
      ? Promise.resolve(null)
      : prisma.order.count({
          where: {
            createdAt: { gte: startOfIstDay() },
            status: { not: 'CANCELLED' },
            restaurant: { deletedAt: null },
          },
        }),
    isSales
      ? Promise.resolve(null)
      : prisma.user.groupBy({
          by: ['platformRole'],
          where: { isActive: true, deletedAt: null, platformRole: { not: null } },
          _count: { _all: true },
        }),
  ]);

  const restaurantsByStatus = zeroes(Object.values(RestaurantStatus));
  for (const g of restaurantGroups) restaurantsByStatus[g.status] = g._count._all;
  const leadsByStatus = zeroes(Object.values(LeadStatus));
  for (const g of leadGroups) leadsByStatus[g.status] = g._count._all;

  const teamCount = (role: PlatformRole) =>
    teamGroups?.find((g) => g.platformRole === role)?._count._all ?? 0;

  const requests = await requestCounts(auth);
  return {
    requests,
    restaurants: {
      total: Object.values(restaurantsByStatus).reduce((a, b) => a + b, 0),
      byStatus: restaurantsByStatus,
    },
    leads: {
      total: Object.values(leadsByStatus).reduce((a, b) => a + b, 0),
      byStatus: leadsByStatus,
    },
    ordersToday,
    team: teamGroups
      ? {
          superAdmins: teamCount('SUPER_ADMIN'),
          admins: teamCount('ADMIN'),
          salesExecutives: teamCount('SALES_EXECUTIVE'),
        }
      : null,
    generatedAt: new Date().toISOString(),
  };
}
