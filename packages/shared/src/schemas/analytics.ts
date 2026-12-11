import { z } from 'zod';
import { STATS_RANGES } from './staff';

const id = z.string().trim().min(1).max(64);

export const analyticsParamSchema = z.object({ rid: id });

/** GET /restaurants/:rid/analytics/summary?range=today|7d|30d (IST calendar days, like staff stats). */
export const analyticsSummaryQuerySchema = z.object({
  range: z.enum(STATS_RANGES).default('today'),
});
export type AnalyticsSummaryQuery = z.infer<typeof analyticsSummaryQuerySchema>;

/** How many dishes the summary ranks. */
export const TOP_DISHES_LIMIT = 5;
