import { z } from 'zod';
import { PlatformRole } from '../enums';
import { emailSchema } from './auth';
import { nameSchema, paginationQuerySchema, phoneSchema, searchSchema } from './common';

/** Roles the Super Admin can create / assign from the dashboard. SUPER_ADMINs come from the seed. */
export const MANAGEABLE_PLATFORM_ROLES = [
  PlatformRole.ADMIN,
  PlatformRole.SALES_EXECUTIVE,
] as const;

export const createPlatformUserSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  phone: phoneSchema.optional(),
  platformRole: z.enum(MANAGEABLE_PLATFORM_ROLES),
});
export type CreatePlatformUserInput = z.infer<typeof createPlatformUserSchema>;

export const updatePlatformUserSchema = z
  .object({
    name: nameSchema,
    phone: phoneSchema.nullable(),
    platformRole: z.enum(MANAGEABLE_PLATFORM_ROLES),
    isActive: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export type UpdatePlatformUserInput = z.infer<typeof updatePlatformUserSchema>;

export const listPlatformUsersQuerySchema = paginationQuerySchema.extend({
  search: searchSchema.optional(),
  role: z.enum(PlatformRole).optional(),
  isActive: z.stringbool().optional(),
});
export type ListPlatformUsersQuery = z.infer<typeof listPlatformUsersQuerySchema>;
