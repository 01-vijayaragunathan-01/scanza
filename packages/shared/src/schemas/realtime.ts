import { z } from 'zod';
import { slugSchema } from '../slug';

const id = z.string().trim().min(1).max(64);

export const joinRestaurantSchema = z.object({ restaurantId: id });
export const joinSessionSchema = z.object({
  sessionId: id,
  qrToken: z.string().regex(/^[A-Za-z0-9_-]{8,32}$/),
});
export const joinMenuSchema = z.object({ slug: slugSchema });
