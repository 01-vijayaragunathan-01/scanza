import { z } from 'zod';

export { updateBillingSettingsSchema, verifyComplianceSchema } from '@scanzaa/shared';
export type { UpdateBillingSettingsInput, VerifyComplianceInput } from '@scanzaa/shared';

export const billingParamSchema = z.object({ rid: z.string().trim().min(1).max(64) });
