import type { CreateOfferInput, UpdateOfferInput } from '@scanzaa/shared';
import type { Request, Response } from 'express';
import { ok } from '../../utils/response';
import * as service from './offers.service';

const rid = (req: Request) => req.params.rid as string;
const id = (req: Request) => req.params.id as string;

export async function list(req: Request, res: Response) {
  ok(res, await service.listOffers(rid(req)));
}
export async function create(req: Request, res: Response) {
  ok(res, await service.createOffer(req, rid(req), req.body as CreateOfferInput), 201);
}
export async function update(req: Request, res: Response) {
  ok(res, await service.updateOffer(req, rid(req), id(req), req.body as UpdateOfferInput));
}
export async function remove(req: Request, res: Response) {
  ok(res, await service.deleteOffer(req, rid(req), id(req)));
}
