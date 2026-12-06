import { z } from 'zod';

/** Route param `:id` (cuid). */
export const idParamSchema = z.object({ id: z.string().trim().min(1).max(64) });

/** `?page=&limit=` — every list endpoint (Rule 15). */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const phoneSchema = z
  .string()
  .trim()
  .min(6, 'Enter a valid phone number')
  .max(20, 'Enter a valid phone number')
  .regex(/^\+?[0-9 ()-]+$/, 'Enter a valid phone number');

export const nameSchema = z.string().trim().min(2, 'At least 2 characters').max(80);

export const searchSchema = z.string().trim().max(100);
