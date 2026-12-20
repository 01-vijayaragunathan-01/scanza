import { z } from 'zod';
import { PlatformRole, RestaurantRole } from '../enums';
import { paginationQuerySchema } from './common';

export const listActivityQuerySchema = paginationQuerySchema
  .extend({
    actorId: z.string().trim().max(64).optional(),
    /** Part of a person's name or email. */
    who: z.string().trim().max(100).optional(),
    /** The role the person had when they did it. */
    role: z.enum({ ...PlatformRole, ...RestaurantRole }).optional(),
    /** Group ("order" matches order.create, not orderItem.status), or an exact action / prefix with a dot. */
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
