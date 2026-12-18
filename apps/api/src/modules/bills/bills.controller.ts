import type { DayReportQuery } from '@scanzaa/shared';
import type { Request, Response } from 'express';
import { ok } from '../../utils/response';
import type {
  AddBillItemInput,
  CreateBillInput,
  ListBillsQuery,
  PayBillInput,
  QuickBillInput,
  SetDiscountInput,
  VoidBillInput,
} from './bills.schema';
import * as report from './bills.report';
import * as service from './bills.service';

const rid = (req: Request) => req.params.rid as string;
const id = (req: Request) => req.params.id as string;

export async function waiting(req: Request, res: Response) {
  ok(res, await service.listWaiting(rid(req)));
}
export async function list(req: Request, res: Response) {
  const { items, summary, meta } = await service.listBills(
    rid(req),
    req.query as unknown as ListBillsQuery,
  );
  ok(res, items, 200, { ...meta, summary });
}
export async function create(req: Request, res: Response) {
  ok(res, await service.createBill(req, rid(req), req.body as CreateBillInput), 201);
}
export async function get(req: Request, res: Response) {
  ok(res, await service.getBill(rid(req), id(req)));
}
export async function addItem(req: Request, res: Response) {
  ok(res, await service.addItem(req, rid(req), id(req), req.body as AddBillItemInput), 201);
}
export async function removeItem(req: Request, res: Response) {
  ok(res, await service.removeItem(req, rid(req), id(req), req.params.itemId as string));
}
export async function setDiscount(req: Request, res: Response) {
  ok(res, await service.setDiscount(req, rid(req), id(req), req.body as SetDiscountInput));
}
export async function clearDiscount(req: Request, res: Response) {
  ok(res, await service.clearDiscount(req, rid(req), id(req)));
}
export async function print(req: Request, res: Response) {
  ok(res, await service.recordPrint(req, rid(req), id(req)));
}
export async function pay(req: Request, res: Response) {
  ok(res, await service.markPaid(req, rid(req), id(req), req.body as PayBillInput));
}
export async function voidIt(req: Request, res: Response) {
  ok(res, await service.voidBill(req, rid(req), id(req), req.body as VoidBillInput));
}
export async function menu(req: Request, res: Response) {
  ok(res, await service.billMenu(rid(req)));
}
export async function quick(req: Request, res: Response) {
  ok(res, await service.quickBill(req, rid(req), req.body as QuickBillInput), 201);
}
export async function dayReport(req: Request, res: Response) {
  ok(res, await report.dayReport(rid(req), (req.query as unknown as DayReportQuery).date));
}
