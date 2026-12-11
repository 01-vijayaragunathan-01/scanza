import type { Request, Response } from 'express';
import { ok } from '../../utils/response';
import type {
  AssignWaiterInput,
  CreatePublicOrderInput,
  CreateStaffOrderInput,
  ListOrdersQuery,
  PublicSessionQuery,
  UpdateOrderItemStatusInput,
  UpdateOrderStatusInput,
} from './orders.schema';
import * as service from './orders.service';

const rid = (req: Request) => req.params.rid as string;
const id = (req: Request) => req.params.id as string;
const qrToken = (req: Request) => req.params.qrToken as string;

// staff
export async function list(req: Request, res: Response) {
  const { items, meta } = await service.listOrders(
    rid(req),
    req.query as unknown as ListOrdersQuery,
  );
  ok(res, items, 200, meta);
}
export async function get(req: Request, res: Response) {
  ok(res, await service.getOrder(rid(req), id(req)));
}
export async function create(req: Request, res: Response) {
  ok(res, await service.placeStaffOrder(req, rid(req), req.body as CreateStaffOrderInput), 201);
}
export async function updateStatus(req: Request, res: Response) {
  ok(
    res,
    await service.updateOrderStatus(req, rid(req), id(req), req.body as UpdateOrderStatusInput),
  );
}
export async function assignWaiter(req: Request, res: Response) {
  ok(res, await service.assignWaiter(req, rid(req), id(req), req.body as AssignWaiterInput));
}
export async function updateItemStatus(req: Request, res: Response) {
  const { status } = req.body as UpdateOrderItemStatusInput;
  ok(res, await service.updateOrderItemStatus(req, rid(req), id(req), status));
}
export async function closeSession(req: Request, res: Response) {
  ok(res, await service.closeSession(req, rid(req), id(req)));
}

// public
export async function placePublic(req: Request, res: Response) {
  res.set('Cache-Control', 'no-store');
  ok(res, await service.placePublicOrder(qrToken(req), req.body as CreatePublicOrderInput), 201);
}
export async function sessionOrders(req: Request, res: Response) {
  res.set('Cache-Control', 'no-store');
  const { qrToken: token } = req.query as unknown as PublicSessionQuery;
  ok(res, await service.getPublicSessionOrders(id(req), token));
}
export async function callWaiter(req: Request, res: Response) {
  ok(res, await service.callWaiter(qrToken(req)), 202);
}
