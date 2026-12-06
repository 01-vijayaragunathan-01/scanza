import type { Request, Response } from 'express';
import { ok } from '../../utils/response';

export function getHealth(_req: Request, res: Response) {
  ok(res, 'ok');
}
