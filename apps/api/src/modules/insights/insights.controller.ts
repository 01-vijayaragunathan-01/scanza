import type { InsightsQuery, RecordViewsInput } from '@scanzaa/shared';
import type { Request, Response } from 'express';
import { ok } from '../../utils/response';
import * as service from './insights.service';

export async function record(req: Request, res: Response) {
  res.set('Cache-Control', 'no-store');
  ok(res, await service.recordViews(req.params.slug as string, req.body as RecordViewsInput), 202);
}
export async function restaurants(req: Request, res: Response) {
  const { items, range } = await service.restaurantInsights(req.query as unknown as InsightsQuery);
  ok(res, items, 200, { range });
}
export async function dishes(req: Request, res: Response) {
  const { items, range, restaurant } = await service.dishInsights(
    req.params.rid as string,
    req.query as unknown as InsightsQuery,
  );
  ok(res, items, 200, { range, restaurant });
}
