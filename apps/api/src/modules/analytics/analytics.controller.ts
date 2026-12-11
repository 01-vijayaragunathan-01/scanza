import type { Request, Response } from 'express';
import { ok } from '../../utils/response';
import type { AnalyticsSummaryQuery } from './analytics.schema';
import * as analyticsService from './analytics.service';

export async function summary(req: Request, res: Response) {
  const query = req.query as unknown as AnalyticsSummaryQuery;
  ok(res, await analyticsService.getSummary(String(req.params.rid), query));
}
