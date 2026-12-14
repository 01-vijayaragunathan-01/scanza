import type { Request, Response } from 'express';
import { ok } from '../../utils/response';
import type { UploadImageQuery } from './uploads.schema';
import * as service from './uploads.service';

export async function uploadImage(req: Request, res: Response) {
  const { restaurantId } = req.query as unknown as UploadImageQuery;
  ok(res, await service.saveImage(req, restaurantId, req.file), 201);
}
export async function uploadDocument(req: Request, res: Response) {
  const { restaurantId } = req.query as unknown as UploadImageQuery;
  ok(res, await service.saveDocument(req, restaurantId, req.file), 201);
}
