import type { Request, Response } from 'express';
import { ok } from '../../utils/response';
import * as overviewService from './overview.service';

export async function get(req: Request, res: Response) {
  ok(res, await overviewService.getPlatformOverview(req.auth!));
}
