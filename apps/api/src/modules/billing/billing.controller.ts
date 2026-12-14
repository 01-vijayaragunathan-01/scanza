import type { Request, Response } from 'express';
import { ok } from '../../utils/response';
import type { UpdateBillingSettingsInput, VerifyComplianceInput } from './billing.schema';
import * as service from './billing.service';

const rid = (req: Request) => req.params.rid as string;

export async function get(req: Request, res: Response) {
  ok(res, await service.getBillingSettings(rid(req)));
}
export async function update(req: Request, res: Response) {
  ok(
    res,
    await service.updateBillingSettings(req, rid(req), req.body as UpdateBillingSettingsInput),
  );
}
export async function verify(req: Request, res: Response) {
  ok(res, await service.verifyCompliance(req, rid(req), req.body as VerifyComplianceInput));
}
