import { z } from 'zod';

/**
 * Dish insights (SCANZAA.md Prompt 33), for the Super Admin only: how often guests open each dish on the website
 * (anonymous daily counts) and how often it is ordered.
 */

export const MAX_VIEW_BATCH = 50;

/** POST /public/restaurants/:slug/views — dishes opened since the last send (repeats allowed). */
export const recordViewsSchema = z.object({
  dishIds: z.array(z.string().trim().min(1).max(64)).min(1).max(MAX_VIEW_BATCH),
});
export type RecordViewsInput = z.infer<typeof recordViewsSchema>;

const ymd = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine((v) => {
    const t = Date.parse(`${v}T00:00:00Z`);
    return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
  }, 'Not a real date');
/** IST calendar days, inclusive; default the last 30 days. */
export const insightsQuerySchema = z
  .object({ from: ymd.optional(), to: ymd.optional() })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    path: ['to'],
    message: 'The end is before the start',
  });
export type InsightsQuery = z.infer<typeof insightsQuerySchema>;
export const insightsRestaurantParamSchema = z.object({ rid: z.string().trim().min(1).max(64) });

type Counts = {
  /** Times the dish (or the restaurant's dishes) was opened on the website. */
  views: number;
  /** Orders that had it (cancelled ones left out). */
  orders: number;
  /** Units sold, free ones included. */
  quantity: number;
  revenuePaise: number;
};

export type RestaurantInsightDto = Counts & {
  restaurantId: string;
  name: string;
  slug: string;
  status: string;
  siteUrl: string;
};
export type DishInsightDto = Counts & {
  dishId: string;
  name: string;
  category: string | null;
  isAvailable: boolean;
  deleted: boolean;
};
export type InsightsRange = { from: string; to: string };

/** Orders per view, as a percent with one decimal; null when nobody opened it. */
export const viewToOrder = (c: Pick<Counts, 'views' | 'orders'>) =>
  c.views > 0 ? Math.round((c.orders / c.views) * 1000) / 10 : null;
