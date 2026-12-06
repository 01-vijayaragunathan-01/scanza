import { z } from 'zod';
import { LeadStatus } from '../enums';
import { emailSchema } from './auth';
import { nameSchema, paginationQuerySchema, phoneSchema, searchSchema } from './common';

const restaurantName = z.string().trim().min(2, 'At least 2 characters').max(120);
const city = z.string().trim().min(1).max(80);
const notes = z.string().trim().max(2000);
const userId = z.string().trim().min(1).max(64);

export const createLeadSchema = z.object({
  restaurantName,
  contactName: nameSchema,
  phone: phoneSchema,
  email: emailSchema.optional(),
  city: city.optional(),
  status: z.enum(LeadStatus).optional(),
  notes: notes.optional(),
  /** Admins must choose a sales executive; for a sales executive it is always themselves. */
  assignedToId: userId.optional(),
});
export type CreateLeadInput = z.infer<typeof createLeadSchema>;

export const updateLeadSchema = z
  .object({
    restaurantName,
    contactName: nameSchema,
    phone: phoneSchema,
    email: emailSchema.nullable(),
    city: city.nullable(),
    status: z.enum(LeadStatus),
    notes: notes.nullable(),
    assignedToId: userId,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export type UpdateLeadInput = z.infer<typeof updateLeadSchema>;

export const listLeadsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(LeadStatus).optional(),
  assignedToId: userId.optional(),
  search: searchSchema.optional(),
});
export type ListLeadsQuery = z.infer<typeof listLeadsQuerySchema>;
