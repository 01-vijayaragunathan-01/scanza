import { z } from 'zod';
import { RestaurantRole } from '../enums';
import { emailSchema } from './auth';
import { nameSchema, paginationQuerySchema, phoneSchema, searchSchema } from './common';

const id = z.string().trim().min(1).max(64);

export const staffParamSchema = z.object({ rid: id });
export const staffMemberParamSchema = z.object({ rid: id, memberId: id });

export const listStaffQuerySchema = paginationQuerySchema.extend({
  role: z.enum(RestaurantRole).optional(),
  isActive: z.stringbool().optional(),
  search: searchSchema.optional(),
});
export type ListStaffQuery = z.infer<typeof listStaffQuerySchema>;

export const createStaffSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  phone: phoneSchema.optional(),
  role: z.enum(RestaurantRole),
});
export type CreateStaffInput = z.infer<typeof createStaffSchema>;

export const updateStaffSchema = z
  .object({
    name: nameSchema,
    /** Their sign-in email (2026-12-24): only the Owner and the Scanzaa team may change it. */
    email: emailSchema,
    phone: phoneSchema.nullable(),
    role: z.enum(RestaurantRole),
    isActive: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;

export const STATS_RANGES = ['today', '7d', '30d'] as const;
export type StatsRange = (typeof STATS_RANGES)[number];

export const staffStatsQuerySchema = z.object({ range: z.enum(STATS_RANGES).default('today') });
export type StaffStatsQuery = z.infer<typeof staffStatsQuerySchema>;
