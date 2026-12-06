import type { Request, Response } from 'express';
import { ok } from '../../utils/response';
import type { ListActivityQuery } from './activity.schema';
import * as activityService from './activity.service';

export async function list(req: Request, res: Response) {
  const { items, meta } = await activityService.listActivity(
    req.auth!,
    req.query as unknown as ListActivityQuery,
  );
  ok(res, items, 200, meta);
}
