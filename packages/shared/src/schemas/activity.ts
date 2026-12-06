import { z } from 'zod';
import { paginationQuerySchema } from './common';

export const listActivityQuerySchema = paginationQuerySchema
  .extend({
    actorId: z.string().trim().max(64).optional(),
    /** Prefix match: "lead" matches lead.create, lead.update … */
    action: z.string().trim().max(100).optional(),
    entityType: z.string().trim().max(50).optional(),
    restaurantId: z.string().trim().max(64).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    path: ['to'],
    message: '"to" must be after "from"',
  });
export type ListActivityQuery = z.infer<typeof listActivityQuerySchema>;
