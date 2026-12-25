import type { Request, Response } from 'express';
import { ok } from '../../utils/response';
import type {
  CreateStaffInput,
  ListStaffQuery,
  StaffStatsQuery,
  UpdateStaffInput,
} from './staff.schema';
import * as service from './staff.service';

const rid = (req: Request) => req.params.rid as string;
const memberId = (req: Request) => req.params.memberId as string;

export async function list(req: Request, res: Response) {
  const { items, meta } = await service.listStaff(rid(req), req.query as unknown as ListStaffQuery);
  ok(res, items, 200, meta);
}

export async function create(req: Request, res: Response) {
  ok(res, await service.createStaff(req, rid(req), req.body as CreateStaffInput), 201);
}

export async function update(req: Request, res: Response) {
  ok(res, await service.updateStaff(req, rid(req), memberId(req), req.body as UpdateStaffInput));
}

export async function resetPassword(req: Request, res: Response) {
  ok(res, await service.resetStaffPassword(req, rid(req), memberId(req)));
}

export async function remove(req: Request, res: Response) {
  ok(res, await service.deactivateStaff(req, rid(req), memberId(req)));
}

export async function stats(req: Request, res: Response) {
  ok(
    res,
    await service.getStaffStats(
      req.auth!,
      rid(req),
      memberId(req),
      req.query as unknown as StaffStatsQuery,
    ),
  );
}
