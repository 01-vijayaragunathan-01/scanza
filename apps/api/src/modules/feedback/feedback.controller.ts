import type { CreateFeedbackInput, ListFeedbackQuery } from '@scanzaa/shared';
import type { Request, Response } from 'express';
import { ok } from '../../utils/response';
import * as service from './feedback.service';

export async function submit(req: Request, res: Response) {
  res.set('Cache-Control', 'no-store');
  ok(
    res,
    await service.submitFeedback(req.params.slug as string, req.body as CreateFeedbackInput),
    201,
  );
}
export async function list(req: Request, res: Response) {
  const { items, summary, meta, range } = await service.listFeedback(
    req.params.rid as string,
    req.query as unknown as ListFeedbackQuery,
  );
  ok(res, items, 200, { ...meta, summary, range });
}
